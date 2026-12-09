import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { AuthUser, DeveloperSettings, ProjectSession } from '../src/types/opstwin.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.resolve(DATA_DIR, 'opstwin-db.json');

export interface StoredUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface DatabaseSchema {
  users: StoredUserRecord[];
  sessions: ProjectSession[];
  userSettings: Record<string, DeveloperSettings>;
}

const DEFAULT_SETTINGS: DeveloperSettings = {
  theme: 'dark',
  defaultLanguage: 'python',
  autoSelfCorrect: true,
  maxRetryAttempts: 3,
  showLineNumbers: true,
  tabSize: 2,
  autoSecurityScan: true,
};

function buildStarterSessions(ownerId: string): ProjectSession[] {
  return [
    {
      id: `seed-py-avg-${ownerId.slice(0, 8)}`,
      ownerId,
      name: 'metrics_aggregator.py',
      language: 'python',
      source: 'demo',
      originalCode: `def calculate_average(numbers):
    total = sum(numbers)
    return total / len(numbers)

print(calculate_average([10, 20, 30]))
print(calculate_average([]))`,
      fixedCode: `def calculate_average(numbers):
    if not numbers:
        return 0
    total = sum(numbers)
    return total / len(numbers)

print(calculate_average([10, 20, 30]))
print(calculate_average([]))`,
      testCases: [
        { id: 'tc-1', name: 'Non-empty list average', input: 'calculate_average([10, 20, 30])', expectedOutput: '20' },
        { id: 'tc-2', name: 'Empty list guard', input: 'calculate_average([])', expectedOutput: '0' },
      ],
      analysisSummary: 'Division by zero risk when an empty list is passed to calculate_average().',
      issues: [
        {
          id: 'issue-py-1',
          line: 3,
          category: 'logic',
          severity: 'Critical',
          title: 'ZeroDivisionError on empty list input',
          description: 'len(numbers) evaluates to 0 when numbers is empty, causing an unhandled ZeroDivisionError.',
          rootCause: 'Missing empty-collection guard before dividing total by len(numbers).',
          suggestion: 'Check `if not numbers: return 0` before performing division.',
        },
      ],
      qualityScore: {
        overall: 88,
        readability: 92,
        performance: 90,
        maintainability: 89,
        security: 95,
        errorHandling: 74,
        rationale: 'Clean function structure; guarding empty sequences resolves the crash vector.',
      },
      attempts: [],
      status: 'Verified',
      createdAt: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
      updatedAt: new Date(Date.now() - 1000 * 60 * 135).toISOString(),
    },
    {
      id: `seed-js-async-${ownerId.slice(0, 8)}`,
      ownerId,
      name: 'batchOrderProcessor.js',
      language: 'javascript',
      source: 'demo',
      originalCode: `async function fetchPrices(ids) {
  const results = [];
  ids.forEach(async (id) => {
    const price = await Promise.resolve(id * 15);
    results.push(price);
  });
  return results;
}`,
      fixedCode: `async function fetchPrices(ids) {
  const results = await Promise.all(
    ids.map(async (id) => {
      const price = await Promise.resolve(id * 15);
      return price;
    })
  );
  return results;
}`,
      testCases: [
        { id: 'tc-js-1', name: 'Resolve all batch prices', input: 'await fetchPrices([1, 2, 3])', expectedOutput: '[15,30,45]' },
      ],
      analysisSummary: 'Array.prototype.forEach does not await async callbacks, returning an empty array prematurely.',
      issues: [
        {
          id: 'issue-js-1',
          line: 3,
          category: 'logic',
          severity: 'High',
          title: 'Async callback ignored inside Array.forEach',
          description: 'forEach discards returned Promises, causing fetchPrices to resolve to [] before async operations finish.',
          rootCause: 'Improper async iteration using forEach instead of Promise.all with map or for..of.',
          suggestion: 'Replace ids.forEach with await Promise.all(ids.map(...)).',
        },
      ],
      qualityScore: {
        overall: 84,
        readability: 88,
        performance: 86,
        maintainability: 85,
        security: 92,
        errorHandling: 69,
        rationale: 'Using Promise.all preserves deterministic order and parallel execution.',
      },
      attempts: [],
      status: 'Verified',
      createdAt: new Date(Date.now() - 1000 * 60 * 80).toISOString(),
      updatedAt: new Date(Date.now() - 1000 * 60 * 75).toISOString(),
    },
    {
      id: `seed-cpp-bounds-${ownerId.slice(0, 8)}`,
      ownerId,
      name: 'array_checksum.cpp',
      language: 'cpp',
      source: 'demo',
      originalCode: `#include <iostream>
using namespace std;

int sumArray(int arr[], int n) {
    int total = 0;
    for (int i = 0; i <= n; i++) {
        total += arr[i];
    }
    return total;
}`,
      fixedCode: `#include <iostream>
using namespace std;

int sumArray(int arr[], int n) {
    int total = 0;
    for (int i = 0; i < n; i++) {
        total += arr[i];
    }
    return total;
}`,
      testCases: [
        { id: 'tc-cpp-1', name: 'Sum 4-element array safely', input: 'sumArray({4, 8, 15, 16}, 4)', expectedOutput: '43' },
      ],
      analysisSummary: 'Off-by-one loop boundary reads past the allocated array buffer at index n.',
      issues: [
        {
          id: 'issue-cpp-1',
          line: 6,
          category: 'security',
          severity: 'Critical',
          title: 'Out-of-bounds array read (off-by-one)',
          description: 'Condition i <= n accesses arr[n], which is one element past the valid 0..n-1 range.',
          rootCause: 'Inclusive loop upper bound <= instead of strict <.',
          suggestion: 'Change loop condition from i <= n to i < n.',
        },
      ],
      qualityScore: {
        overall: 82,
        readability: 86,
        performance: 92,
        maintainability: 84,
        security: 72,
        errorHandling: 76,
        rationale: 'Resolving the off-by-one loop prevents undefined behavior and memory over-reads.',
      },
      attempts: [],
      status: 'Verified',
      createdAt: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
      updatedAt: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
    },
  ];
}

let writeQueue = Promise.resolve();

async function ensureDb(): Promise<DatabaseSchema> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      userSettings:
        parsed.userSettings && typeof parsed.userSettings === 'object'
          ? parsed.userSettings
          : {},
    };
  } catch {
    const initial: DatabaseSchema = {
      users: [],
      sessions: [],
      userSettings: {},
    };
    await writeAtomic(initial);
    return initial;
  }
}

async function writeAtomic(data: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${DB_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmpPath, DB_PATH);
}

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function findUserByEmail(email: string): Promise<StoredUserRecord | undefined> {
  const db = await ensureDb();
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === normalized);
}

export async function findUserById(id: string): Promise<AuthUser | undefined> {
  const db = await ensureDb();
  const found = db.users.find((u) => u.id === id);
  if (!found) return undefined;
  return {
    id: found.id,
    name: found.name,
    email: found.email,
    createdAt: found.createdAt,
  };
}

export async function createUser(params: {
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
}): Promise<AuthUser> {
  return enqueueWrite(async () => {
    const db = await ensureDb();
    const normalizedEmail = params.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const record: StoredUserRecord = {
      id,
      name: params.name.trim(),
      email: normalizedEmail,
      passwordHash: params.passwordHash,
      salt: params.salt,
      createdAt,
    };
    db.users.push(record);
    // Seed 3 starter demo sessions scoped strictly to this user
    db.sessions.unshift(...buildStarterSessions(id));
    db.userSettings[id] = { ...DEFAULT_SETTINGS };
    await writeAtomic(db);

    return { id, name: record.name, email: record.email, createdAt };
  });
}

export async function getAllSessions(ownerId: string): Promise<ProjectSession[]> {
  const db = await ensureDb();
  return db.sessions
    .filter((s) => s.ownerId === ownerId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export async function upsertSession(
  session: ProjectSession,
  ownerId: string
): Promise<ProjectSession> {
  return enqueueWrite(async () => {
    const db = await ensureDb();
    const index = db.sessions.findIndex((s) => s.id === session.id);
    if (index >= 0 && db.sessions[index].ownerId && db.sessions[index].ownerId !== ownerId) {
      throw new Error('Forbidden: you do not have access to modify this session.');
    }
    const updated: ProjectSession = {
      ...session,
      ownerId,
      updatedAt: new Date().toISOString(),
    };
    if (index >= 0) {
      db.sessions[index] = updated;
    } else {
      db.sessions.unshift(updated);
    }
    await writeAtomic(db);
    return updated;
  });
}

export async function deleteSession(id: string, ownerId: string): Promise<boolean> {
  return enqueueWrite(async () => {
    const db = await ensureDb();
    const target = db.sessions.find((s) => s.id === id);
    if (!target || target.ownerId !== ownerId) return false;
    db.sessions = db.sessions.filter((s) => s.id !== id);
    await writeAtomic(db);
    return true;
  });
}

export async function clearSessions(ownerId: string): Promise<void> {
  return enqueueWrite(async () => {
    const db = await ensureDb();
    db.sessions = db.sessions.filter((s) => s.ownerId !== ownerId);
    await writeAtomic(db);
  });
}

export async function getSettings(ownerId: string): Promise<DeveloperSettings> {
  const db = await ensureDb();
  return db.userSettings[ownerId]
    ? { ...DEFAULT_SETTINGS, ...db.userSettings[ownerId] }
    : { ...DEFAULT_SETTINGS };
}

export async function updateSettings(
  patch: Partial<DeveloperSettings>,
  ownerId: string
): Promise<DeveloperSettings> {
  return enqueueWrite(async () => {
    const db = await ensureDb();
    const current = db.userSettings[ownerId] ?? { ...DEFAULT_SETTINGS };
    const next = { ...current, ...patch };
    db.userSettings[ownerId] = next;
    await writeAtomic(db);
    return next;
  });
}
