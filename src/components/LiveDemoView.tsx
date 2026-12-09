import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Cpu,
  FileCheck2,
  Loader2,
  Play,
  RotateCcw,
  Terminal,
  Wrench,
} from 'lucide-react';
import { DEMO_EXAMPLES } from '../data/demoExamples';
import type {
  AnalysisResponse,
  DebugResponse,
  DemoExample,
  ExecutionResult,
  ProjectSession,
  VerificationResult,
} from '../types/opstwin';
import { apiClient } from '../utils/apiClient';
import { executeCodeSafely } from '../utils/safeExecutor';
import { DiffViewer } from './DiffViewer';

interface LiveDemoViewProps {
  onSessionCompleted: (session: ProjectSession) => void;
  activeDemoId?: string;
}

const PIPELINE_STEPS = [
  { id: 0, label: 'CODE SUBMITTED', detail: 'Ingesting broken source & test suite', Icon: Code2 },
  { id: 1, label: 'AI ANALYZING', detail: 'Agent 1 inspecting AST & control flow', Icon: Cpu },
  { id: 2, label: 'BUG DETECTED', detail: 'Locating line numbers & severity', Icon: AlertTriangle },
  { id: 3, label: 'ROOT CAUSE IDENTIFIED', detail: 'Diagnosing failure mechanism', Icon: Wrench },
  { id: 4, label: 'AI GENERATING FIX', detail: 'Agent 2 synthesizing minimal patch', Icon: Wrench },
  { id: 5, label: 'CODE EXECUTED', detail: 'Running fixed code in isolated sandbox', Icon: Terminal },
  { id: 6, label: 'TESTS PASSED', detail: 'Asserting expected outputs deterministically', Icon: FileCheck2 },
  { id: 7, label: 'BUG RESOLVED', detail: 'Agent 4 verifying runtime telemetry', Icon: CheckCircle2 },
];

export const LiveDemoView: React.FC<LiveDemoViewProps> = ({
  onSessionCompleted,
  activeDemoId,
}) => {
  const [selectedDemo, setSelectedDemo] = useState<DemoExample>(
    () => DEMO_EXAMPLES.find((d) => d.id === activeDemoId) ?? DEMO_EXAMPLES[0]
  );
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [debugRes, setDebugRes] = useState<DebugResponse | null>(null);
  const [brokenExec, setBrokenExec] = useState<ExecutionResult | null>(null);
  const [fixedExec, setFixedExec] = useState<ExecutionResult | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);

  React.useEffect(() => {
    if (activeDemoId) {
      const match = DEMO_EXAMPLES.find((d) => d.id === activeDemoId);
      if (match) {
        setSelectedDemo(match);
        setCurrentStep(-1);
        setAnalysis(null);
        setDebugRes(null);
        setBrokenExec(null);
        setFixedExec(null);
        setVerification(null);
        setError(null);
      }
    }
  }, [activeDemoId]);

  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const runLivePipeline = async (demo: DemoExample = selectedDemo) => {
    setIsRunning(true);
    setError(null);
    setAnalysis(null);
    setDebugRes(null);
    setBrokenExec(null);
    setFixedExec(null);
    setVerification(null);

    try {
      // Step 0: Code Submitted + capture baseline failure in real sandbox
      setCurrentStep(0);
      const baseline = await executeCodeSafely({
        code: demo.brokenCode,
        language: demo.language,
        testCases: demo.testCases,
      });
      setBrokenExec(baseline);
      await pause(300);

      // Step 1: AI Analyzing
      setCurrentStep(1);
      const analysisData = await apiClient.analyzeCode(demo.brokenCode, demo.language);
      setAnalysis(analysisData);

      // Step 2: Bug Detected
      setCurrentStep(2);
      await pause(350);

      // Step 3: Root Cause Identified -> Step 4: AI Generating Fix
      setCurrentStep(3);
      await pause(250);
      setCurrentStep(4);

      let attemptNum = 1;
      let fixData = await apiClient.debugCode({
        code: demo.brokenCode,
        language: demo.language,
        issues: analysisData.issues,
        attemptNumber: attemptNum,
      });
      setDebugRes(fixData);

      // Step 5: Code Executed
      setCurrentStep(5);
      let execData = await executeCodeSafely({
        code: fixData.fixedCode,
        language: demo.language,
        testCases: demo.testCases,
      });
      setFixedExec(execData);

      // Self-correction if first attempt failed
      while ((!execData.success || !execData.allPassed) && attemptNum < 3) {
        attemptNum++;
        const errContext = [
          execData.stderr,
          ...execData.testResults
            .filter((t) => !t.passed)
            .map((t) => `${t.name}: expected ${t.expected}, got ${t.error || t.actual}`),
        ]
          .filter(Boolean)
          .join('\n');

        fixData = await apiClient.debugCode({
          code: demo.brokenCode,
          language: demo.language,
          issues: analysisData.issues,
          attemptNumber: attemptNum,
          previousAttemptCode: fixData.fixedCode,
          previousExecutionError: errContext,
        });
        setDebugRes(fixData);

        execData = await executeCodeSafely({
          code: fixData.fixedCode,
          language: demo.language,
          testCases: demo.testCases,
        });
        setFixedExec(execData);
      }

      if (!execData.success || !execData.allPassed) {
        throw new Error(
          execData.stderr || 'Generated fix did not pass all test cases after 3 attempts.'
        );
      }

      // Step 6: Tests Passed
      setCurrentStep(6);
      const verifyData = await apiClient.verifyFix({
        originalCode: demo.brokenCode,
        fixedCode: fixData.fixedCode,
        language: demo.language,
        executionResult: execData,
      });
      setVerification(verifyData);

      if (!verifyData.verified) {
        throw new Error(verifyData.verdict || 'Verification agent rejected fix.');
      }

      // Step 7: Bug Resolved
      setCurrentStep(7);

      const newSession: ProjectSession = {
        id: `demo-${demo.id}-${Date.now()}`,
        name: demo.fileName,
        language: demo.language,
        source: 'demo',
        originalCode: demo.brokenCode,
        fixedCode: fixData.fixedCode,
        testCases: demo.testCases,
        analysisSummary: analysisData.summary,
        issues: analysisData.issues,
        qualityScore: analysisData.qualityScore,
        attempts: [
          {
            attemptNumber: attemptNum,
            timestamp: new Date().toISOString(),
            rootCauseAnalysis: fixData.rootCauseAnalysis,
            fixedCode: fixData.fixedCode,
            modifications: fixData.modifications,
            executionResult: execData,
            verification: verifyData,
            status: 'passed',
          },
        ],
        status: 'Verified',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      onSessionCompleted(newSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live pipeline failed.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
            Live AI Debugging Demo
          </h1>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            End-to-end autonomous pipeline: real Gemini diagnosis, patch synthesis, sandbox execution, and verification
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCurrentStep(-1);
              setAnalysis(null);
              setDebugRes(null);
              setBrokenExec(null);
              setFixedExec(null);
              setVerification(null);
              setError(null);
            }}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => runLivePipeline(selectedDemo)}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {isRunning ? 'Running Live Pipeline...' : 'Run Live AI Pipeline'}
          </button>
        </div>
      </div>

      {/* 3 Predefined Demo Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {DEMO_EXAMPLES.map((demo) => {
          const active = selectedDemo.id === demo.id;
          return (
            <button
              key={demo.id}
              type="button"
              disabled={isRunning}
              onClick={() => {
                setSelectedDemo(demo);
                setCurrentStep(-1);
                setAnalysis(null);
                setDebugRes(null);
                setBrokenExec(null);
                setFixedExec(null);
                setVerification(null);
                setError(null);
              }}
              className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="uppercase text-blue-400">{demo.language}</span>
                <span className="text-rose-400">{demo.severity}</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                {demo.title}
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {demo.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* 8-Stage Animated Pipeline */}
      <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Autonomous Verification Pipeline
          </h2>
          <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
            {currentStep < 0
              ? 'Ready'
              : `Stage ${Math.min(currentStep + 1, 8)} of 8`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PIPELINE_STEPS.map((step) => {
            const isCompleted = currentStep > step.id || (currentStep === 7 && step.id === 7);
            const isActive = currentStep === step.id && isRunning;
            const Icon = step.Icon;

            return (
              <motion.div
                key={step.id}
                initial={{ opacity: 0.75, scale: 0.99 }}
                animate={{
                  opacity: currentStep >= step.id || currentStep < 0 ? 1 : 0.45,
                  scale: isActive ? 1.01 : 1,
                }}
                transition={{ duration: 0.2 }}
                className={`p-3.5 rounded-lg border transition-colors ${
                  isCompleted
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : isActive
                    ? 'border-blue-500 bg-blue-500/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-code)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold tracking-wide text-[var(--text-primary)]">
                    {step.label}
                  </span>
                  {isActive ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                  ) : isCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1.5">
                  {step.detail}
                </p>
              </motion.div>
            );
          })}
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

      {/* Live Telemetry & Before/After Code Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 space-y-4">
          <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Baseline Broken Execution
            </h3>
            {brokenExec ? (
              <div className="space-y-2 text-xs font-mono">
                {brokenExec.stderr && (
                  <pre className="p-2.5 rounded bg-rose-500/10 text-rose-300 whitespace-pre-wrap">
                    {brokenExec.stderr}
                  </pre>
                )}
                {brokenExec.testResults.map((tr) => (
                  <div key={tr.id} className="flex items-center justify-between gap-2 py-1">
                    <span className="text-[var(--text-secondary)] truncate">{tr.name}</span>
                    <span className={tr.passed ? 'text-emerald-400' : 'text-rose-400'}>
                      {tr.passed ? 'PASS' : `FAIL (${tr.error || tr.actual})`}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Run the live pipeline to capture the exact failing trace before AI patching.
              </p>
            )}
          </div>

          {analysis && (
            <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Root Cause &amp; Explanation
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {debugRes?.rootCauseAnalysis || analysis.summary}
              </p>
            </div>
          )}

          {fixedExec && (
            <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Verified Post-Fix Execution
                </h3>
                <span className="text-xs font-mono text-emerald-400 tabular-nums">
                  {fixedExec.durationMs}ms
                </span>
              </div>
              {fixedExec.stdout && (
                <pre className="p-2.5 rounded bg-[var(--bg-code)] font-mono text-xs text-[var(--text-primary)]">
                  {fixedExec.stdout}
                </pre>
              )}
              <div className="space-y-1 font-mono text-xs">
                {fixedExec.testResults.map((tr) => (
                  <div key={tr.id} className="flex items-center justify-between gap-2 py-1">
                    <span className="text-[var(--text-secondary)] truncate">{tr.name}</span>
                    <span className={tr.passed ? 'text-emerald-400' : 'text-rose-400'}>
                      {tr.passed ? `PASS (${tr.actual})` : `FAIL (${tr.error || tr.actual})`}
                    </span>
                  </div>
                ))}
              </div>
              {verification && (
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-emerald-300">
                  {verification.verdict}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="xl:col-span-7">
          <DiffViewer
            originalCode={selectedDemo.brokenCode}
            fixedCode={debugRes?.fixedCode || selectedDemo.brokenCode}
            originalLabel={`Before (${selectedDemo.fileName})`}
            fixedLabel={
              debugRes?.fixedCode
                ? 'After (AI Patched & Verified)'
                : 'Awaiting AI Patch...'
            }
          />
        </div>
      </div>
    </div>
  );
};
