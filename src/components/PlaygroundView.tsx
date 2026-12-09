import React, { useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ExecutionResult, Language, TestCase } from '../types/opstwin';
import { executeCodeSafely } from '../utils/safeExecutor';
import { CodeEditor } from './CodeEditor';

interface PlaygroundViewProps {
  initialCode: string;
  initialLanguage: Language;
  initialTestCases: TestCase[];
  fixedCode?: string;
  showLineNumbers: boolean;
  tabSize: 2 | 4;
}

export const PlaygroundView: React.FC<PlaygroundViewProps> = ({
  initialCode,
  initialLanguage,
  initialTestCases,
  fixedCode,
  showLineNumbers,
  tabSize,
}) => {
  const [code, setCode] = useState(fixedCode || initialCode);
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [stdin, setStdin] = useState('');
  const [testCases, setTestCases] = useState<TestCase[]>(initialTestCases);
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  // Sync when parent loads a new demo or fixed code
  React.useEffect(() => {
    setCode(fixedCode || initialCode);
    setLanguage(initialLanguage);
    setTestCases(initialTestCases);
    setResult(null);
  }, [initialCode, fixedCode, initialLanguage, initialTestCases]);

  const handleRun = async () => {
    setIsRunning(true);
    try {
      const res = await executeCodeSafely({
        code,
        language,
        stdin,
        testCases,
      });
      setResult(res);
    } finally {
      setIsRunning(false);
    }
  };

  const addTestCase = () => {
    setTestCases((prev) => [
      ...prev,
      {
        id: `tc-${Date.now()}`,
        name: `Custom check ${prev.length + 1}`,
        input: '',
        expectedOutput: '',
      },
    ]);
  };

  const updateTestCase = (id: string, patch: Partial<TestCase>) => {
    setTestCases((prev) => prev.map((tc) => (tc.id === id ? { ...tc, ...patch } : tc)));
  };

  const removeTestCase = (id: string) => {
    setTestCases((prev) => prev.filter((tc) => tc.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
            Sandboxed Code Playground
          </h1>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            Execute code safely in an isolated browser sandbox and validate assertions against test cases
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {fixedCode && (
            <div className="flex items-center gap-1 p-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => setCode(initialCode)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  code === initialCode
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setCode(fixedCode)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  code === fixedCode
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Fixed Version
              </button>
            </div>
          )}

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            aria-label="Playground language"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
          >
            <option value="python">Python</option>
            <option value="javascript">JavaScript</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
          </select>

          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning || !code.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {isRunning ? 'Executing...' : 'Run Code & Tests'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Editor + Stdin + Test Cases */}
        <div className="xl:col-span-7 space-y-5">
          <CodeEditor
            value={code}
            onChange={setCode}
            language={language}
            showLineNumbers={showLineNumbers}
            tabSize={tabSize}
            label="Playground Buffer"
            heightClass="h-[340px]"
          />

          <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-4 space-y-2">
            <label
              htmlFor="playground-stdin"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Standard Input (stdin)
            </label>
            <textarea
              id="playground-stdin"
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={2}
              placeholder="Optional input lines passed to input() or readline()..."
              className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Sample Test Cases
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Expressions evaluated after code execution (e.g. calculate_average([]))
                </p>
              </div>
              <button
                type="button"
                onClick={addTestCase}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Test
              </button>
            </div>

            {testCases.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3">
                No test cases configured. Click &ldquo;Add Test&rdquo; to assert function outputs.
              </p>
            ) : (
              <div className="space-y-2.5">
                {testCases.map((tc) => (
                  <div
                    key={tc.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center border border-[var(--border-subtle)] rounded-md p-2.5 bg-[var(--bg-code)]"
                  >
                    <input
                      type="text"
                      value={tc.name}
                      onChange={(e) => updateTestCase(tc.id, { name: e.target.value })}
                      placeholder="Test name"
                      className="md:col-span-4 px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      value={tc.input}
                      onChange={(e) => updateTestCase(tc.id, { input: e.target.value })}
                      placeholder="Call expression"
                      className="md:col-span-4 px-2.5 py-1.5 text-xs font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      value={tc.expectedOutput}
                      onChange={(e) => updateTestCase(tc.id, { expectedOutput: e.target.value })}
                      placeholder="Expected output"
                      className="md:col-span-3 px-2.5 py-1.5 text-xs font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => removeTestCase(tc.id)}
                      aria-label={`Delete test ${tc.name}`}
                      className="md:col-span-1 flex items-center justify-center p-1.5 text-[var(--text-muted)] hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Output Terminal & Test Results */}
        <div className="xl:col-span-5 space-y-5">
          <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Output Terminal</span>
              {result && (
                <div className="flex items-center gap-2 font-mono tabular-nums text-[var(--text-muted)]">
                  <span>{result.engine}</span>
                  <span aria-hidden="true">·</span>
                  <span>{result.durationMs}ms</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-[var(--bg-code)] min-h-[200px] font-mono text-xs space-y-3">
              {!result ? (
                <p className="text-[var(--text-muted)]">
                  Click &ldquo;Run Code &amp; Tests&rdquo; to execute safely and capture stdout/stderr.
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs font-medium">
                    {result.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400" />
                    )}
                    <span className={result.success ? 'text-emerald-400' : 'text-rose-400'}>
                      {result.success ? 'Execution completed (exit 0)' : 'Runtime Error Detected'}
                    </span>
                  </div>

                  {result.stdout && (
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)] mb-1">stdout</div>
                      <pre className="text-[var(--text-primary)] whitespace-pre-wrap break-words">
                        {result.stdout}
                      </pre>
                    </div>
                  )}

                  {result.stderr && (
                    <div>
                      <div className="text-[11px] text-rose-400 mb-1">stderr</div>
                      <pre className="p-2.5 rounded bg-rose-500/10 text-rose-300 whitespace-pre-wrap break-words">
                        {result.stderr}
                      </pre>
                    </div>
                  )}

                  {result.unsupportedNotice && (
                    <div className="p-2.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300">
                      {result.unsupportedNotice}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Test Case Results</span>
              {result && result.testResults.length > 0 && (
                <span
                  className={`font-mono tabular-nums font-medium ${
                    result.allPassed ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {result.testResults.filter((t) => t.passed).length}/{result.testResults.length}{' '}
                  passed
                </span>
              )}
            </div>

            <div className="p-4">
              {!result || result.testResults.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Run execution to verify expected vs. actual test outputs.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {result.testResults.map((tr) => (
                    <div key={tr.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{tr.name}</span>
                        <span
                          className={`font-mono font-semibold ${
                            tr.passed ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tr.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                        <div>Expected: {tr.expected}</div>
                        <div className={tr.passed ? 'text-emerald-400' : 'text-rose-400'}>
                          {tr.error ? `Error: ${tr.error}` : `Actual: ${tr.actual}`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
