import React from 'react';
import {
  ArrowRight,
  Bug,
  CheckCircle2,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DEMO_EXAMPLES } from '../data/demoExamples';
import type { DemoExample, ProjectSession } from '../types/opstwin';

interface DashboardViewProps {
  sessions: ProjectSession[];
  onNavigate: (tab: string) => void;
  onLaunchDemo: (demo: DemoExample) => void;
  onOpenSession: (session: ProjectSession) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  sessions,
  onNavigate,
  onLaunchDemo,
  onOpenSession,
}) => {
  const totalProjects = sessions.length;
  const totalBugsDetected = sessions.reduce((acc, s) => acc + s.issues.length, 0);
  const verifiedSessions = sessions.filter((s) => s.status === 'Verified');
  const bugsFixed = verifiedSessions.reduce(
    (acc, s) => acc + Math.max(s.issues.length, s.fixedCode ? 1 : 0),
    0
  );
  const verificationRate =
    totalProjects > 0 ? Math.round((verifiedSessions.length / totalProjects) * 100) : 0;

  const avgQuality =
    sessions.filter((s) => s.qualityScore).length > 0
      ? Math.round(
          sessions.reduce((acc, s) => acc + (s.qualityScore?.overall ?? 0), 0) /
            sessions.filter((s) => s.qualityScore).length
        )
      : 0;

  const languageBreakdown = React.useMemo(() => {
    const counts: Record<string, number> = { python: 0, javascript: 0, cpp: 0, java: 0 };
    for (const s of sessions) {
      counts[s.language] = (counts[s.language] ?? 0) + 1;
    }
    return counts;
  }, [sessions]);

  const formatTime = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-8">
      {/* Top Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Autonomous Engineering Command Center
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5 max-w-2xl">
            Find Bugs. Fix Code. Verify Everything. Analyze source code with Gemini AI, execute patches in an isolated sandbox, and verify every fix automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('live-demo')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-500 hover:to-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Watch Live AI Demo
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analyzer')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analyze New Code
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Total Projects Analyzed</span>
            <Sparkles className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {totalProjects}
          </div>
          <div className="mt-1.5 text-xs text-[var(--text-muted)]">
            Persisted sessions across 4 languages
          </div>
        </div>

        <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Bugs Detected</span>
            <Bug className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {totalBugsDetected}
          </div>
          <div className="mt-1.5 text-xs text-[var(--text-muted)]">
            Syntax, logic, performance, and security
          </div>
        </div>

        <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Bugs Fixed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {bugsFixed}
          </div>
          <div className="mt-1.5 text-xs text-[var(--text-muted)]">
            Confirmed by sandboxed test execution
          </div>
        </div>

        <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Verification Rate</span>
            <ShieldCheck className="w-4 h-4 text-violet-400" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {verificationRate}%
          </div>
          <div className="mt-1.5 text-xs text-[var(--text-muted)]">
            Avg quality score: {avgQuality}/100
          </div>
        </div>
      </div>

      {/* Main Content Split: Recent Activity Table + Language Coverage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Recent Debugging Activity
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Click any session to inspect its diagnostics, diff, and verification logs
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All History
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                No debugging sessions recorded yet. Analyze a snippet or launch a demo example to begin.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('analyzer')}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors cursor-pointer"
              >
                Open Code Analyzer
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                    <th className="py-2.5 px-5 font-medium">Project</th>
                    <th className="py-2.5 px-4 font-medium">Language</th>
                    <th className="py-2.5 px-4 font-medium text-right">Bugs</th>
                    <th className="py-2.5 px-4 font-medium text-right">Quality</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-5 font-medium text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {sessions.slice(0, 6).map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => onOpenSession(s)}
                      className="hover:bg-[var(--bg-elevated)]/60 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5 font-medium text-[var(--text-primary)] truncate max-w-[200px]">
                        {s.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs uppercase text-[var(--text-secondary)]">
                        {s.language}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {s.issues.length}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {s.qualityScore ? `${s.qualityScore.overall}/100` : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            s.status === 'Verified'
                              ? 'text-emerald-400'
                              : s.status === 'Failed'
                              ? 'text-rose-400'
                              : 'text-blue-400'
                          }
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right text-xs font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                        {formatTime(s.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Runtime Coverage
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Analyzed files by language engine
            </p>
            <div className="mt-5 space-y-4">
              {(['python', 'javascript', 'cpp', 'java'] as const).map((lang) => {
                const count = languageBreakdown[lang] ?? 0;
                const pct = totalProjects > 0 ? Math.round((count / totalProjects) * 100) : 0;
                return (
                  <div key={lang} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono uppercase text-[var(--text-primary)]">{lang}</span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                        {count} sessions ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500"
                        style={{ width: `${Math.max(count > 0 ? 8 : 0, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-medium text-[var(--text-primary)]">
              Autonomous Self-Correction Loop
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Every generated fix executes in an isolated sandbox. If tests fail, OpsTwin feeds the stack trace back to Gemini for up to 3 self-correction attempts.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Demo Mode Quick Launch */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Predefined Bug Examples (Demo Mode)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Run one-click autonomous diagnosis, repair, and sandbox verification without authentication
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEMO_EXAMPLES.map((demo) => (
            <div
              key={demo.id}
              className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-mono">
                  <span className="uppercase text-blue-400">{demo.language}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-400">{demo.severity}</span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mt-2">
                  {demo.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                  {demo.subtitle}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
                <span className="text-xs font-mono text-[var(--text-muted)] truncate">
                  {demo.fileName}
                </span>
                <button
                  type="button"
                  onClick={() => onLaunchDemo(demo)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-blue-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run Demo
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
