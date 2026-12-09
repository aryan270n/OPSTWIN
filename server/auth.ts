import crypto from 'crypto';
import type { AuthUser } from '../src/types/opstwin.ts';

const IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = process.env.AUTH_SESSION_SECRET;
  return envSecret && envSecret.trim().length >= 16 ? envSecret.trim() : IN_MEMORY_SESSION_SECRET;
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const revokedTokenIds = new Set<string>();

interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  jti: string;
  exp: number;
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as TokenPayload;
    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.name !== 'string' ||
      typeof payload.jti !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    if (revokedTokenIds.has(payload.jti)) return null;

    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      createdAt: '',
    };
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const parts = token.split('.');
  if (parts.length !== 2) return;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[0], 'base64url').toString('utf-8')
    ) as Partial<TokenPayload>;
    if (typeof payload.jti === 'string') {
      revokedTokenIds.add(payload.jti);
    }
  } catch {
    // Ignore malformed tokens during logout
  }
}
