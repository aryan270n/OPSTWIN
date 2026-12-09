import React from 'react';
import {
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { DebugAttempt, ProjectSession } from '../types/opstwin';
import { DiffViewer } from './DiffViewer';

interface DebuggerViewProps {
  session: ProjectSession;
  onRunAutonomousDebug: () => Promise<void>;
  onRetryAttempt: () => Promise<void>;
  onOpenInPlayground: () => void;
  isDebugging: boolean;
  debugStageLabel: string;
  error: string | null;
}

export const DebuggerView: React.FC<DebuggerViewProps> = ({
  session,
  onRunAutonomousDebug,
  onRetryAttempt,
  onOpenInPlayground,
  isDebugging,
  debugStageLabel,
  error,
}) => {
  const latestAttempt: DebugAttempt | undefined =
    session.attempts[session.attempts.length - 1];
  const fixedCode = session.fixedCode ?? latestAttempt?.fixedCode ?? '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
            Autonomous Debugger
          </h1>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            Root-cause synthesis, side-by-side patching, and self-correcting execution loop (up to 3 attempts)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {fixedCode && (
            <button
              type="button"
              onClick={onOpenInPlayground}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              Open in Playground
            </button>
          )}

          {session.attempts.length > 0 && session.attempts.length < 3 && (
            <button
              type="button"
              onClick={onRetryAttempt}
              disabled={isDebugging}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Attempt
            </button>
          )}

          <button
            type="button"
            onClick={onRunAutonomousDebug}
            disabled={isDebugging || !session.originalCode.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDebugging ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wrench className="w-3.5 h-3.5" />
            )}
            {isDebugging ? debugStageLabel || 'Debugging...' : 'Run Autonomous Fix & Verify'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Side-by-Side Diff */}
      {fixedCode ? (
        <DiffViewer
          originalCode={session.originalCode}
          fixedCode={fixedCode}
          originalLabel={`Original (${session.name})`}
          fixedLabel={`Patched · Attempt ${latestAttempt?.attemptNumber ?? 1}`}
        />
      ) : (
        <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-10 text-center space-y-3">
          <Wrench className="w-7 h-7 text-blue-400 mx-auto" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            No Patch Generated Yet
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
            Click &ldquo;Run Autonomous Fix &amp; Verify&rdquo; to have Gemini diagnose the root cause, generate a patch, execute it in the sandbox, and self-correct if any test fails.
          </p>
          <button
            type="button"
            onClick={onRunAutonomousDebug}
            disabled={isDebugging}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Start Autonomous Debugging
          </button>
        </div>
      )}

      {/* Root Cause & Modification Explanations + Self-Correction Timeline */}
      {session.attempts.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Self-Correction Debugging Timeline */}
          <div className="xl:col-span-6 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Self-Correction Debugging Timeline
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Every fix attempt is executed against real test cases before verification
              </p>
            </div>

            <div className="space-y-4">
              {session.attempts.map((attempt) => {
                const passed = attempt.status === 'passed';
                const failed = attempt.status === 'failed' || attempt.status === 'error';
                return (
                  <div
                    key={attempt.attemptNumber}
                    className="border border-[var(--border-subtle)] rounded-lg p-4 bg-[var(--bg-code)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                        {passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : failed ? (
                          <XCircle className="w-4 h-4 text-rose-400" />
                        ) : (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                        )}
                        <span className="font-mono tabular-nums">
                          Attempt {attempt.attemptNumber} of 3
                        </span>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          passed
                            ? 'text-emerald-400'
                            : failed
                            ? 'text-rose-400'
                            : 'text-blue-400'
                        }`}
                      >
                        {passed ? 'Verified Passed' : failed ? 'Verification Failed' : 'Executing'}
                      </span>
                    </div>

                    {attempt.whyPreviousFailed && (
                      <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-md p-2.5">
                        <span className="font-semibold">Why previous attempt failed: </span>
                        {attempt.whyPreviousFailed}
                      </div>
                    )}

                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {attempt.rootCauseAnalysis}
                    </p>

                    {attempt.executionResult && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                        <div className="flex items-center justify-between text-[var(--text-muted)] font-mono tabular-nums">
                          <span>Sandbox: {attempt.executionResult.engine}</span>
                          <span>{attempt.executionResult.durationMs}ms</span>
                        </div>

                        {attempt.executionResult.stderr && (
                          <pre className="p-2.5 rounded bg-rose-500/10 text-rose-300 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                            {attempt.executionResult.stderr}
                          </pre>
                        )}

                        {attempt.executionResult.testResults.length > 0 && (
                          <div className="space-y-1">
                            {attempt.executionResult.testResults.map((tc) => (
                              <div
                                key={tc.id}
                                className="flex items-center justify-between gap-2 font-mono text-[11px] py-1"
                              >
                                <span className="text-[var(--text-secondary)] truncate">
                                  {tc.name}
                                </span>
                                <span
                                  className={
                                    tc.passed ? 'text-emerald-400 shrink-0' : 'text-rose-400 shrink-0'
                                  }
                                >
                                  {tc.passed
                                    ? `PASS (${tc.actual})`
                                    : `FAIL (${tc.error || `got ${tc.actual}, expected ${tc.expected}`})`}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {attempt.verification && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] text-xs">
                        <span className="font-medium text-[var(--text-primary)]">
                          Verification Agent:{' '}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {attempt.verification.verdict}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Modification Explanations */}
          <div className="xl:col-span-6 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Modification Breakdown
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Every change made by the Debugging Agent explained line by line
              </p>
            </div>

            {latestAttempt && (
              <div className="divide-y divide-[var(--border-subtle)]">
                {latestAttempt.modifications.map((mod, idx) => (
                  <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span
                        className={
                          mod.changeType === 'added'
                            ? 'text-emerald-400'
                            : mod.changeType === 'removed'
                            ? 'text-rose-400'
                            : 'text-blue-400'
                        }
                      >
                        {mod.changeType.toUpperCase()}
                      </span>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        Line {mod.line}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      {mod.summary}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {mod.explanation}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
