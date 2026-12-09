import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  GitBranch,
  Info,
  Loader2,
  SearchCode,
  ShieldAlert,
} from 'lucide-react';
import { DEMO_EXAMPLES } from '../data/demoExamples';
import type { CodeIssue, Language, ProjectSession, Severity } from '../types/opstwin';
import { CodeEditor } from './CodeEditor';
import { QualityScoreCard } from './QualityScoreCard';

interface AnalyzerViewProps {
  session: ProjectSession;
  onUpdateSession: (patch: Partial<ProjectSession>) => void;
  onAnalyze: () => Promise<void>;
  onStartDebug: () => Promise<void>;
  onOpenGitHubModal: () => void;
  isAnalyzing: boolean;
  error: string | null;
  showLineNumbers: boolean;
  tabSize: 2 | 4;
}

const LANGUAGES: Array<{ value: Language; label: string }> = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
];

const SEVERITY_ORDER: Severity[] = ['Critical', 'High', 'Medium', 'Low'];

export const AnalyzerView: React.FC<AnalyzerViewProps> = ({
  session,
  onUpdateSession,
  onAnalyze,
  onStartDebug,
  onOpenGitHubModal,
  isAnalyzing,
  error,
  showLineNumbers,
  tabSize,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');

  const filteredIssues = React.useMemo(() => {
    const base =
      severityFilter === 'All'
        ? session.issues
        : session.issues.filter((i) => i.severity === severityFilter);
    return [...base].sort(
      (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
    );
  }, [session.issues, severityFilter]);

  const highlightedLines = React.useMemo(
    () => session.issues.map((i) => i.line),
    [session.issues]
  );

  const getSeverityStyles = (severity: Severity) => {
    switch (severity) {
      case 'Critical':
        return { text: 'text-rose-400', Icon: ShieldAlert };
      case 'High':
        return { text: 'text-orange-400', Icon: AlertTriangle };
      case 'Medium':
        return { text: 'text-amber-400', Icon: AlertCircle };
      case 'Low':
        return { text: 'text-blue-400', Icon: Info };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
            AI Code Analyzer
          </h1>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            Detect syntax defects, logic bugs, performance bottlenecks, and security flaws with line-level precision
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenGitHubModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GitBranch className="w-3.5 h-3.5 text-violet-400" />
            Import from GitHub
          </button>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing || !session.originalCode.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAnalyzing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <SearchCode className="w-3.5 h-3.5" />
            )}
            {isAnalyzing ? 'Analyzing Code...' : 'Analyze Code'}
          </button>
        </div>
      </div>

      {/* Controls Row */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-4">
          <label
            htmlFor="analyzer-project-name"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Project / File Name
          </label>
          <input
            id="analyzer-project-name"
            type="text"
            value={session.name}
            onChange={(e) => onUpdateSession({ name: e.target.value })}
            placeholder="e.g. payment_service.py"
            className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Programming Language
          </label>
          <div className="flex items-center gap-1 p-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.value}
                type="button"
                onClick={() => onUpdateSession({ language: lang.value })}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  session.language === lang.value
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-4">
          <label
            htmlFor="analyzer-preset"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Load Demo Bug Preset
          </label>
          <select
            id="analyzer-preset"
            value=""
            onChange={(e) => {
              const demo = DEMO_EXAMPLES.find((d) => d.id === e.target.value);
              if (demo) {
                onUpdateSession({
                  name: demo.fileName,
                  language: demo.language,
                  source: 'demo',
                  originalCode: demo.brokenCode,
                  fixedCode: undefined,
                  testCases: demo.testCases,
                  issues: [],
                  attempts: [],
                  analysisSummary: undefined,
                  qualityScore: undefined,
                  status: 'Analyzed',
                });
              }
            }}
            className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
          >
            <option value="">Choose a broken demo example...</option>
            {DEMO_EXAMPLES.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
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

      {/* Main Split: Editor + Diagnostic Report */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-4">
          <CodeEditor
            value={session.originalCode}
            onChange={(code) => onUpdateSession({ originalCode: code })}
            language={session.language}
            onLanguageDetected={(lang, fileName) =>
              onUpdateSession({ language: lang, name: fileName, source: 'upload' })
            }
            highlightedLines={highlightedLines}
            showLineNumbers={showLineNumbers}
            tabSize={tabSize}
            allowUpload
            label={session.name || 'Source Input'}
            heightClass="h-[440px]"
          />

          {session.qualityScore && <QualityScoreCard score={session.qualityScore} />}
        </div>

        <div className="xl:col-span-5 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Diagnostic Report
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                {session.issues.length} issue{session.issues.length === 1 ? '' : 's'} detected
              </p>
            </div>

            {session.issues.length > 0 && (
              <button
                type="button"
                onClick={onStartDebug}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Auto-Fix with Debugger
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Severity Filter Bar */}
          <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] flex items-center gap-1 overflow-x-auto">
            {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  severityFilter === sev
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4 max-h-[680px] overflow-y-auto">
            {session.analysisSummary && (
              <div className="pb-4 border-b border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed">
                <span className="font-semibold text-[var(--text-primary)]">AI Summary: </span>
                {session.analysisSummary}
              </div>
            )}

            {isAnalyzing ? (
              <div className="py-12 text-center space-y-3">
                <Loader2 className="w-6 h-6 animate-spin text-blue-400 mx-auto" />
                <p className="text-sm text-[var(--text-secondary)]">
                  Agent 1 is inspecting syntax, control flow, and edge cases...
                </p>
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {session.analysisSummary
                    ? 'No matching issues found'
                    : 'Ready to analyze'}
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto">
                  {session.analysisSummary
                    ? 'No defects matched the active severity filter.'
                    : 'Paste your code or select a demo preset, then click Analyze Code to generate line-by-line diagnostics.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {filteredIssues.map((issue: CodeIssue) => {
                  const { text, Icon } = getSeverityStyles(issue.severity);
                  return (
                    <div key={issue.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className={`inline-flex items-center gap-1.5 font-medium ${text}`}>
                          <Icon className="w-3.5 h-3.5" />
                          <span>{issue.severity}</span>
                        </div>
                        <div className="font-mono text-[var(--text-muted)] tabular-nums">
                          <span>Line {issue.line}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="capitalize">{issue.category}</span>
                        </div>
                      </div>

                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {issue.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {issue.description}
                      </p>

                      <div className="pt-1 text-xs space-y-1">
                        <div>
                          <span className="font-medium text-[var(--text-primary)]">Root Cause: </span>
                          <span className="text-[var(--text-secondary)]">{issue.rootCause}</span>
                        </div>
                        <div>
                          <span className="font-medium text-blue-400">Fix Strategy: </span>
                          <span className="text-[var(--text-secondary)]">{issue.suggestion}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
