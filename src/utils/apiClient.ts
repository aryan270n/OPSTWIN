import type {
  AnalysisResponse,
  AuthUser,
  CodeIssue,
  DebugResponse,
  DeveloperSettings,
  ExecutionResult,
  GitHubRepoInfo,
  Language,
  ProjectSession,
  SecurityReport,
  VerificationResult,
} from '../types/opstwin';

let inMemoryAuthToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setApiAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function setOnUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string> | undefined) ?? {}),
  };

  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401 && inMemoryAuthToken && !url.startsWith('/api/auth/')) {
    inMemoryAuthToken = null;
    unauthorizedHandler?.();
  }

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const apiClient = {
  getHealth: () =>
    requestJson<{ status: string; geminiConfigured: boolean; model: string; persistence: string }>(
      '/api/health'
    ),

  register: (payload: { name: string; email: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => requestJson<{ user: AuthUser }>('/api/auth/me'),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  analyzeCode: (code: string, language: Language) =>
    requestJson<AnalysisResponse>('/api/ai/analyze', {
      method: 'POST',
      body: JSON.stringify({ code, language }),
    }),

  debugCode: (params: {
    code: string;
    language: Language;
    issues: CodeIssue[];
    attemptNumber: number;
    previousAttemptCode?: string;
    previousExecutionError?: string;
    previousVerificationHint?: string;
  }) =>
    requestJson<DebugResponse>('/api/ai/debug', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  scanSecurity: (code: string, language: Language) =>
    requestJson<SecurityReport>('/api/ai/security', {
      method: 'POST',
      body: JSON.stringify({ code, language }),
    }),

  verifyFix: (params: {
    originalCode: string;
    fixedCode: string;
    language: Language;
    executionResult: ExecutionResult;
  }) =>
    requestJson<VerificationResult>('/api/ai/verify', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  fetchGitHubTree: (repoUrl: string, token?: string) =>
    requestJson<GitHubRepoInfo>('/api/github/tree', {
      method: 'POST',
      headers: token ? { 'X-GitHub-Token': token } : undefined,
      body: JSON.stringify({ repoUrl }),
    }),

  fetchGitHubFile: (repoUrl: string, filePath: string, branch?: string, token?: string) =>
    requestJson<{ content: string }>('/api/github/file', {
      method: 'POST',
      headers: token ? { 'X-GitHub-Token': token } : undefined,
      body: JSON.stringify({ repoUrl, filePath, branch }),
    }),

  getSessions: () => requestJson<{ sessions: ProjectSession[] }>('/api/sessions'),

  saveSession: (session: ProjectSession) =>
    requestJson<{ session: ProjectSession }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(session),
    }),

  deleteSession: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearSessions: () =>
    requestJson<{ cleared: boolean }>('/api/sessions', {
      method: 'DELETE',
    }),

  getSettings: () => requestJson<{ settings: DeveloperSettings }>('/api/settings'),

  updateSettings: (patch: Partial<DeveloperSettings>) =>
    requestJson<{ settings: DeveloperSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
};
