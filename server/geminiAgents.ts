import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  AnalysisResponse,
  CodeIssue,
  DebugResponse,
  ExecutionResult,
  Language,
  SecurityReport,
  VerificationResult,
} from '../src/types/opstwin.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const isTransient =
        message.includes('429') ||
        message.includes('503') ||
        message.includes('RESOURCE_EXHAUSTED') ||
        message.includes('UNAVAILABLE');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function parseJsonSafe<T>(raw: string | undefined, fallbackError: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(fallbackError);
  }
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    throw new Error(`${fallbackError} (Invalid structured JSON returned by model)`);
  }
}

function addLineNumbers(code: string): string {
  return code
    .split('\n')
    .map((line, index) => `${index + 1}: ${line}`)
    .join('\n');
}

const LANGUAGE_LABELS: Record<Language, string> = {
  python: 'Python 3',
  javascript: 'JavaScript (ES2022)',
  java: 'Java 17',
  cpp: 'C++20',
};

/**
 * AGENT 1: Code Analyzer
 * Identifies syntax, logic, performance, and security issues with line numbers, severity, and quality scoring.
 */
export async function runCodeAnalyzerAgent(
  code: string,
  language: Language
): Promise<AnalysisResponse> {
  const ai = getAiClient();
  const numbered = addLineNumbers(code);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this ${LANGUAGE_LABELS[language]} source code thoroughly. Line numbers are prefixed for accuracy:\n\n${numbered}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        systemInstruction: `You are AGENT 1 (Code Analyzer) of OpsTwin AI 2.0.
Your job is to inspect source code for:
1. Syntax errors
2. Logical errors & edge-case crashes (e.g., empty collections, off-by-one bounds, async race conditions, null/undefined dereferences)
3. Performance problems
4. Security vulnerabilities

Rules:
- Report accurate 1-based line numbers matching the numbered input.
- Assign severity strictly from: "Critical", "High", "Medium", "Low".
- Assign category strictly from: "syntax", "logic", "performance", "security".
- Compute realistic 0-100 quality scores across readability, performance, maintainability, security, and errorHandling, plus an overall weighted score.
- Never fabricate issues if the code is genuinely clean; if clean, return an empty issues array and high quality scores.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Concise 1-2 sentence technical assessment of the code.',
            },
            issues: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  line: { type: Type.INTEGER },
                  endLine: { type: Type.INTEGER },
                  category: {
                    type: Type.STRING,
                    enum: ['syntax', 'logic', 'performance', 'security'],
                  },
                  severity: {
                    type: Type.STRING,
                    enum: ['Critical', 'High', 'Medium', 'Low'],
                  },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  rootCause: { type: Type.STRING },
                  suggestion: { type: Type.STRING },
                },
                required: [
                  'id',
                  'line',
                  'category',
                  'severity',
                  'title',
                  'description',
                  'rootCause',
                  'suggestion',
                ],
              },
            },
            qualityScore: {
              type: Type.OBJECT,
              properties: {
                overall: { type: Type.INTEGER },
                readability: { type: Type.INTEGER },
                performance: { type: Type.INTEGER },
                maintainability: { type: Type.INTEGER },
                security: { type: Type.INTEGER },
                errorHandling: { type: Type.INTEGER },
                rationale: { type: Type.STRING },
              },
              required: [
                'overall',
                'readability',
                'performance',
                'maintainability',
                'security',
                'errorHandling',
                'rationale',
              ],
            },
          },
          required: ['summary', 'issues', 'qualityScore'],
        },
      },
    })
  );

  return parseJsonSafe<AnalysisResponse>(
    response.text,
    'Code Analyzer Agent did not return a valid analysis payload.'
  );
}

/**
 * AGENT 2: Autonomous Debugging Agent
 * Generates corrected code, explains every modification, and handles self-correction attempts.
 */
export async function runDebuggingAgent(params: {
  code: string;
  language: Language;
  issues: CodeIssue[];
  attemptNumber: number;
  previousAttemptCode?: string;
  previousExecutionError?: string;
  previousVerificationHint?: string;
}): Promise<DebugResponse> {
  const ai = getAiClient();
  const {
    code,
    language,
    issues,
    attemptNumber,
    previousAttemptCode,
    previousExecutionError,
    previousVerificationHint,
  } = params;

  const isRetry = attemptNumber > 1 && Boolean(previousExecutionError);

  const promptParts = [
    `Target Language: ${LANGUAGE_LABELS[language]}`,
    `Debugging Attempt: ${attemptNumber} of 3`,
    `Original Code:\n${addLineNumbers(code)}`,
    `Detected Issues:\n${JSON.stringify(issues, null, 2)}`,
  ];

  if (isRetry) {
    promptParts.push(
      `PREVIOUS FIX FAILED EXECUTION!`,
      `Previous Attempted Code:\n${previousAttemptCode ?? ''}`,
      `Captured Execution Error / Failed Test Output:\n${previousExecutionError}`,
      previousVerificationHint
        ? `Verification Hint:\n${previousVerificationHint}`
        : ''
    );
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: promptParts.filter(Boolean).join('\n\n'),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        systemInstruction: `You are AGENT 2 (Autonomous Debugging Agent) of OpsTwin AI 2.0.
Workflow:
1. Read the submitted code and detected issues.
2. Identify the exact root cause. If this is attempt > 1, diagnose why the previous fix failed based on the captured execution error.
3. Produce complete, runnable, corrected ${LANGUAGE_LABELS[language]} code in \`fixedCode\`.
4. Preserve the original function/method names, signatures, and return types so existing test suites pass.
5. Do NOT wrap \`fixedCode\` in markdown fences (\`\`\`). Return pure source code only.
6. Document every modification with line numbers and clear explanations.
7. Never include fake tests or placeholder stubs—write production-grade fixes.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rootCauseAnalysis: {
              type: Type.STRING,
              description: 'Deep technical explanation of the root cause.',
            },
            whyPreviousFailed: {
              type: Type.STRING,
              description:
                'Explanation of why the prior debugging attempt failed (if attempt > 1, otherwise empty string).',
            },
            fixedCode: {
              type: Type.STRING,
              description: 'Complete corrected source code without markdown code fences.',
            },
            modifications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  line: { type: Type.INTEGER },
                  changeType: {
                    type: Type.STRING,
                    enum: ['added', 'modified', 'removed'],
                  },
                  summary: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['line', 'changeType', 'summary', 'explanation'],
              },
            },
            confidenceNote: {
              type: Type.STRING,
              description: 'Short note on edge cases addressed by the patch.',
            },
          },
          required: [
            'rootCauseAnalysis',
            'fixedCode',
            'modifications',
            'confidenceNote',
          ],
        },
      },
    })
  );

  return parseJsonSafe<DebugResponse>(
    response.text,
    'Debugging Agent did not return a valid fix payload.'
  );
}

/**
 * AGENT 3: Security Agent
 * Scans code specifically for security risks and recommends concrete patches.
 */
export async function runSecurityAgent(
  code: string,
  language: Language
): Promise<SecurityReport> {
  const ai = getAiClient();

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Perform a security audit on this ${LANGUAGE_LABELS[language]} code:\n\n${addLineNumbers(code)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        systemInstruction: `You are AGENT 3 (Security Agent) of OpsTwin AI 2.0.
Scan the code for real vulnerabilities including:
- SQL injection / command injection risks
- Hardcoded credentials, API keys, or tokens
- Unsafe input handling, buffer/array bounds issues, XSS, or path traversal
- Insecure functions (eval, exec, pickle, strcpy, gets, Math.random for tokens, etc.)
- Sensitive information exposure in logs or responses

Rules:
- Only report vulnerabilities genuinely evidenced in the provided code. Never fabricate findings.
- Provide concrete \`evidence\` (the exact offending snippet), \`impact\`, \`recommendation\`, and \`patchedSnippet\`.
- Compute an accurate \`securityScore\` (0-100) and \`riskLevel\` ("Critical", "High", "Medium", "Low", or "Clean").`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskLevel: {
              type: Type.STRING,
              enum: ['Critical', 'High', 'Medium', 'Low', 'Clean'],
            },
            securityScore: { type: Type.INTEGER },
            summary: { type: Type.STRING },
            vulnerabilities: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  line: { type: Type.INTEGER },
                  type: { type: Type.STRING },
                  severity: {
                    type: Type.STRING,
                    enum: ['Critical', 'High', 'Medium', 'Low'],
                  },
                  title: { type: Type.STRING },
                  evidence: { type: Type.STRING },
                  impact: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                  patchedSnippet: { type: Type.STRING },
                },
                required: [
                  'id',
                  'line',
                  'type',
                  'severity',
                  'title',
                  'evidence',
                  'impact',
                  'recommendation',
                  'patchedSnippet',
                ],
              },
            },
          },
          required: ['riskLevel', 'securityScore', 'summary', 'vulnerabilities'],
        },
      },
    })
  );

  return parseJsonSafe<SecurityReport>(
    response.text,
    'Security Agent did not return a valid report.'
  );
}

/**
 * AGENT 4: Verification Agent
 * Evaluates REAL execution results and test outputs. Never claims success unless execution confirms it.
 */
export async function runVerificationAgent(params: {
  originalCode: string;
  fixedCode: string;
  language: Language;
  executionResult: ExecutionResult;
}): Promise<VerificationResult> {
  const ai = getAiClient();
  const { originalCode, fixedCode, language, executionResult } = params;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Verify whether the proposed fix actually succeeded based ONLY on the real execution telemetry below.

Language: ${LANGUAGE_LABELS[language]}

Original Code:
${originalCode}

Proposed Fixed Code:
${fixedCode}

REAL Execution Telemetry:
${JSON.stringify(executionResult, null, 2)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        systemInstruction: `You are AGENT 4 (Verification Agent) of OpsTwin AI 2.0.
CRITICAL VERIFICATION INVARIANT:
- You must NEVER claim code is verified/fixed unless \`executionResult.success === true\` AND \`executionResult.allPassed === true\` AND there is no \`unsupportedNotice\` blocking verification.
- If any test failed, stderr is non-empty, or execution crashed, \`verified\` MUST be \`false\`, and you must provide a concrete \`nextCorrectionHint\` explaining what broke so the Debugging Agent can self-correct on the next attempt.
- Never fabricate test passes.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verified: { type: Type.BOOLEAN },
            verdict: { type: Type.STRING },
            testAnalysis: { type: Type.STRING },
            remainingRisks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            nextCorrectionHint: { type: Type.STRING },
          },
          required: [
            'verified',
            'verdict',
            'testAnalysis',
            'remainingRisks',
            'nextCorrectionHint',
          ],
        },
      },
    })
  );

  const parsed = parseJsonSafe<VerificationResult>(
    response.text,
    'Verification Agent did not return a valid verification payload.'
  );

  // Enforce hard server-side guardrail: never allow verified=true if execution failed
  if (!executionResult.success || !executionResult.allPassed) {
    parsed.verified = false;
  }

  return parsed;
}
