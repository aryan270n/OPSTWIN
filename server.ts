import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  hashPassword,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import {
  runCodeAnalyzerAgent,
  runDebuggingAgent,
  runSecurityAgent,
  runVerificationAgent,
} from './server/geminiAgents.ts';
import { fetchGitHubFileContent, fetchGitHubRepoTree } from './server/githubProxy.ts';
import {
  clearSessions,
  createUser,
  deleteSession,
  findUserByEmail,
  findUserById,
  getAllSessions,
  getSettings,
  updateSettings,
  upsertSession,
} from './server/storage.ts';
import type { AuthUser, Language, ProjectSession } from './src/types/opstwin.ts';

const VALID_LANGUAGES = new Set<Language>(['python', 'javascript', 'java', 'cpp']);

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
}

function validateCodePayload(body: unknown): { code: string; language: Language } {
  if (!body || typeof body !== 'object') {
    throw new Error('Request body must be a JSON object.');
  }
  const { code, language } = body as { code?: unknown; language?: unknown };
  if (typeof code !== 'string' || !code.trim()) {
    throw new Error('Source code must be a non-empty string.');
  }
  if (code.length > 100_000) {
    throw new Error('Source code exceeds 100KB limit.');
  }
  if (typeof language !== 'string' || !VALID_LANGUAGES.has(language as Language)) {
    throw new Error('Language must be one of: python, javascript, java, cpp.');
  }
  return { code, language: language as Language };
}

function sendError(res: Response, err: unknown, status = 500): void {
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  res.status(status).json({ error: message });
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.authUser = verified;
  req.authToken = token;
  next();
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Health & API Configuration Check (never exposes secret values)
  app.get('/api/health', (_req: Request, res: Response) => {
    const key = process.env.GEMINI_API_KEY;
    const geminiConfigured = Boolean(key && key.trim() && key !== 'MY_GEMINI_API_KEY');
    res.json({
      status: 'ok',
      geminiConfigured,
      model: 'gemini-4-hydrogen',
      persistence: 'server-store',
    });
  });

  // Authentication Routes
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const { name, email, password } = (req.body ?? {}) as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
      };
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
        return res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      }
      if (
        typeof email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        email.trim().length > 160
      ) {
        return res.status(400).json({ error: 'Please provide a valid email address.' });
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res
          .status(400)
          .json({ error: 'Password must be between 8 and 128 characters.' });
      }

      const { salt, hash } = hashPassword(password);
      const user = await createUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        passwordHash: hash,
        salt,
      });
      const token = signSessionToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed.';
      const status = message.includes('already exists') ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = (req.body ?? {}) as {
        email?: unknown;
        password?: unknown;
      };
      if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
      const record = await findUserByEmail(email);
      if (!record || !verifyPassword(password, record.salt, record.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const user: AuthUser = {
        id: record.id,
        name: record.name,
        email: record.email,
        createdAt: record.createdAt,
      };
      const token = signSessionToken(user);
      res.json({ token, user });
    } catch (err) {
      sendError(res, err, 500);
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser ? await findUserById(req.authUser.id) : undefined;
    if (!user) {
      return res.status(401).json({ error: 'User account not found.' });
    }
    res.json({ user });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.authToken) {
      revokeSessionToken(req.authToken);
    }
    res.json({ ok: true });
  });

  // AGENT 1: Code Analyzer (Protected)
  app.post('/api/ai/analyze', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { code, language } = validateCodePayload(req.body);
      const analysis = await runCodeAnalyzerAgent(code, language);
      res.json(analysis);
    } catch (err) {
      sendError(res, err, err instanceof Error && err.message.includes('must be') ? 400 : 500);
    }
  });

  // AGENT 2: Autonomous Debugging Agent (Protected)
  app.post('/api/ai/debug', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { code, language } = validateCodePayload(req.body);
      const body = req.body as {
        issues?: unknown;
        attemptNumber?: unknown;
        previousAttemptCode?: unknown;
        previousExecutionError?: unknown;
        previousVerificationHint?: unknown;
      };
      const attemptNumber =
        typeof body.attemptNumber === 'number' && body.attemptNumber >= 1 && body.attemptNumber <= 3
          ? body.attemptNumber
          : 1;
      const result = await runDebuggingAgent({
        code,
        language,
        issues: Array.isArray(body.issues) ? body.issues : [],
        attemptNumber,
        previousAttemptCode:
          typeof body.previousAttemptCode === 'string' ? body.previousAttemptCode : undefined,
        previousExecutionError:
          typeof body.previousExecutionError === 'string'
            ? body.previousExecutionError
            : undefined,
        previousVerificationHint:
          typeof body.previousVerificationHint === 'string'
            ? body.previousVerificationHint
            : undefined,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err, 500);
    }
  });

  // AGENT 3: Security Scanner Agent (Protected)
  app.post('/api/ai/security', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { code, language } = validateCodePayload(req.body);
      const report = await runSecurityAgent(code, language);
      res.json(report);
    } catch (err) {
      sendError(res, err, 500);
    }
  });

  // AGENT 4: Verification Agent (Protected)
  app.post('/api/ai/verify', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        originalCode?: unknown;
        fixedCode?: unknown;
        language?: unknown;
        executionResult?: unknown;
      };
      if (
        typeof body.originalCode !== 'string' ||
        typeof body.fixedCode !== 'string' ||
        typeof body.language !== 'string' ||
        !VALID_LANGUAGES.has(body.language as Language) ||
        !body.executionResult ||
        typeof body.executionResult !== 'object'
      ) {
        return res.status(400).json({ error: 'Invalid verification payload.' });
      }
      const verification = await runVerificationAgent({
        originalCode: body.originalCode,
        fixedCode: body.fixedCode,
        language: body.language as Language,
        executionResult: body.executionResult as Parameters<typeof runVerificationAgent>[0]['executionResult'],
      });
      res.json(verification);
    } catch (err) {
      sendError(res, err, 500);
    }
  });

  // GitHub Integration (Protected)
  app.post('/api/github/tree', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { repoUrl } = req.body as { repoUrl?: unknown };
      if (typeof repoUrl !== 'string' || !repoUrl.trim()) {
        return res.status(400).json({ error: 'GitHub repository URL is required.' });
      }
      const tokenHeader = req.headers['x-github-token'];
      const token = typeof tokenHeader === 'string' ? tokenHeader : undefined;
      const tree = await fetchGitHubRepoTree(repoUrl, token);
      res.json(tree);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post('/api/github/file', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { repoUrl, filePath, branch } = req.body as {
        repoUrl?: unknown;
        filePath?: unknown;
        branch?: unknown;
      };
      if (typeof repoUrl !== 'string' || typeof filePath !== 'string') {
        return res.status(400).json({ error: 'repoUrl and filePath are required.' });
      }
      const tokenHeader = req.headers['x-github-token'];
      const token = typeof tokenHeader === 'string' ? tokenHeader : undefined;
      const content = await fetchGitHubFileContent({
        repoUrl,
        filePath,
        branch: typeof branch === 'string' ? branch : undefined,
        token,
      });
      res.json({ content });
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  // Persistent Project Sessions (Protected & scoped by ownerId)
  app.get('/api/sessions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessions = await getAllSessions(req.authUser!.id);
      res.json({ sessions });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/sessions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const session = req.body as ProjectSession;
      if (!session || typeof session.id !== 'string' || typeof session.name !== 'string') {
        return res.status(400).json({ error: 'Invalid session payload.' });
      }
      const saved = await upsertSession(session, req.authUser!.id);
      res.json({ session: saved });
    } catch (err) {
      const status =
        err instanceof Error && err.message.startsWith('Forbidden') ? 403 : 500;
      sendError(res, err, status);
    }
  });

  app.delete(
    '/api/sessions/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { id } = req.params;
        if (!id || typeof id !== 'string') {
          return res.status(400).json({ error: 'Session ID required.' });
        }
        const deleted = await deleteSession(id, req.authUser!.id);
        res.json({ deleted });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  app.delete('/api/sessions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await clearSessions(req.authUser!.id);
      res.json({ cleared: true });
    } catch (err) {
      sendError(res, err);
    }
  });

  // Persistent Developer Settings (Protected & scoped by ownerId)
  app.get('/api/settings', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const settings = await getSettings(req.authUser!.id);
      res.json({ settings });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/settings', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const settings = await updateSettings(req.body ?? {}, req.authUser!.id);
      res.json({ settings });
    } catch (err) {
      sendError(res, err);
    }
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpsTwin AI 2.0 server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OpsTwin AI 2.0 server:', err);
  process.exit(1);
});
