import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  SearchCode,
  Settings,
  ShieldAlert,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { AnalyzerView } from './components/AnalyzerView';
import { DashboardView } from './components/DashboardView';
import { DebuggerView } from './components/DebuggerView';
import { GitHubModal } from './components/GitHubModal';
import { HistoryView } from './components/HistoryView';
import { LiveDemoView } from './components/LiveDemoView';
import { LoginView } from './components/LoginView';
import { PlaygroundView } from './components/PlaygroundView';
import { SecurityCenterView } from './components/SecurityCenterView';
import { SettingsView } from './components/SettingsView';
import { DEMO_EXAMPLES } from './data/demoExamples';
import type {
  AuthUser,
  DebugAttempt,
  DemoExample,
  DeveloperSettings,
  ProjectSession,
} from './types/opstwin';
import { apiClient, setApiAuthToken, setOnUnauthorizedHandler } from './utils/apiClient';
import { executeCodeSafely } from './utils/safeExecutor';

type TabId =
  | 'dashboard'
  | 'live-demo'
  | 'analyzer'
  | 'debugger'
  | 'playground'
  | 'security'
  | 'history'
  | 'settings';

const NAV_ITEMS: Array<{ id: TabId; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'live-demo', label: 'Live AI Demo', Icon: Activity },
  { id: 'analyzer', label: 'AI Code Analyzer', Icon: SearchCode },
  { id: 'debugger', label: 'Autonomous Debugger', Icon: Wrench },
  { id: 'playground', label: 'Code Playground', Icon: Terminal },
  { id: 'security', label: 'Security Center', Icon: ShieldAlert },
  { id: 'history', label: 'Project History', Icon: History },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

const DEFAULT_SETTINGS: DeveloperSettings = {
  theme: 'dark',
  defaultLanguage: 'python',
  autoSelfCorrect: true,
  maxRetryAttempts: 3,
  showLineNumbers: true,
  tabSize: 2,
  autoSecurityScan: true,
};

function createStarterSession(demo: DemoExample = DEMO_EXAMPLES[0]): ProjectSession {
  const now = new Date().toISOString();
  return {
    id: `session-${Date.now()}`,
    name: demo.fileName,
    language: demo.language,
    source: 'demo',
    originalCode: demo.brokenCode,
    testCases: demo.testCases,
    issues: [],
    attempts: [],
    status: 'Analyzed',
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [githubModalOpen, setGithubModalOpen] = useState(false);

  const [sessions, setSessions] = useState<ProjectSession[]>([]);
  const [activeSession, setActiveSession] = useState<ProjectSession>(() =>
    createStarterSession(DEMO_EXAMPLES[0])
  );
  const [activeDemoId, setActiveDemoId] = useState<string | undefined>(undefined);

  const [settings, setSettings] = useState<DeveloperSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<{
    status: string;
    geminiConfigured: boolean;
    model: string;
    persistence: string;
  } | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDebugging, setIsDebugging] = useState(false);
  const [debugStageLabel, setDebugStageLabel] = useState('');
  const [isScanningSecurity, setIsScanningSecurity] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Apply theme to <html> root cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
      root.removeAttribute('data-theme');
    } else if (settings.theme === 'midnight') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'midnight');
    } else {
      root.classList.add('dark');
      root.removeAttribute('data-theme');
    }
  }, [settings.theme]);

  // Register global 401 handler to clear in-memory session cleanly
  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setApiAuthToken(null);
      setAuthUser(null);
      setSessions([]);
    });
  }, []);

  // Hydrate authenticated user's sessions and settings from backend persistence
  useEffect(() => {
    if (!authUser) return;
    let mounted = true;
    (async () => {
      try {
        const [healthRes, sessionsRes, settingsRes] = await Promise.all([
          apiClient.getHealth(),
          apiClient.getSessions(),
          apiClient.getSettings(),
        ]);
        if (!mounted) return;
        setHealth(healthRes);
        setSessions(sessionsRes.sessions);
        setSettings(settingsRes.settings);
      } catch {
        // Backend check failed gracefully; UI remains functional
      }
    })();
    return () => {
      mounted = false;
    };
  }, [authUser]);

  const handleAuthenticated = (token: string, user: AuthUser) => {
    setApiAuthToken(token);
    setAuthUser(user);
    setActiveTab('dashboard');
    setActionError(null);
  };

  const handleSignOut = async () => {
    try {
      await apiClient.logout();
    } catch {
      // Ignore network errors during logout
    }
    setApiAuthToken(null);
    setAuthUser(null);
    setSessions([]);
    setActionError(null);
    setMobileNavOpen(false);
  };

  const persistSession = useCallback(async (sessionToSave: ProjectSession) => {
    try {
      const { session: saved } = await apiClient.saveSession(sessionToSave);
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        return exists
          ? prev.map((s) => (s.id === saved.id ? saved : s))
          : [saved, ...prev];
      });
      setActiveSession(saved);
      return saved;
    } catch {
      // Update local state even if disk persistence temporarily fails
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === sessionToSave.id);
        return exists
          ? prev.map((s) => (s.id === sessionToSave.id ? sessionToSave : s))
          : [sessionToSave, ...prev];
      });
      return sessionToSave;
    }
  }, []);

  const handleUpdateActiveSession = (patch: Partial<ProjectSession>) => {
    setActiveSession((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAnalyze = async () => {
    if (!activeSession.originalCode.trim()) return;
    setIsAnalyzing(true);
    setActionError(null);
    try {
      const result = await apiClient.analyzeCode(
        activeSession.originalCode,
        activeSession.language
      );
      const updated: ProjectSession = {
        ...activeSession,
        analysisSummary: result.summary,
        issues: result.issues,
        qualityScore: result.qualityScore,
        status: 'Analyzed',
        updatedAt: new Date().toISOString(),
      };
      setActiveSession(updated);
      await persistSession(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const executeDebugLoop = async (
    startingAttempt: number,
    existingAttempts: DebugAttempt[]
  ) => {
    setIsDebugging(true);
    setActionError(null);

    let currentSession = { ...activeSession, attempts: [...existingAttempts] };
    let issues = currentSession.issues;

    try {
      // Ensure we have initial analysis issues before generating fixes
      if (issues.length === 0) {
        setDebugStageLabel('Analyzing Code...');
        const analysis = await apiClient.analyzeCode(
          currentSession.originalCode,
          currentSession.language
        );
        issues = analysis.issues;
        currentSession = {
          ...currentSession,
          analysisSummary: analysis.summary,
          issues: analysis.issues,
          qualityScore: analysis.qualityScore,
        };
      }

      const maxAttempts = settings.autoSelfCorrect ? 3 : startingAttempt;
      let attemptNum = startingAttempt;
      let prevAttempt = existingAttempts[existingAttempts.length - 1];

      while (attemptNum <= maxAttempts) {
        setDebugStageLabel(`Attempt ${attemptNum}/3 · Generating Fix...`);
        const prevErrorStr = prevAttempt?.executionResult
          ? [
              prevAttempt.executionResult.stderr,
              ...prevAttempt.executionResult.testResults
                .filter((t) => !t.passed)
                .map((t) => `${t.name}: expected ${t.expected}, got ${t.error || t.actual}`),
            ]
              .filter(Boolean)
              .join('\n')
          : undefined;

        const debugRes = await apiClient.debugCode({
          code: currentSession.originalCode,
          language: currentSession.language,
          issues,
          attemptNumber: attemptNum,
          previousAttemptCode: prevAttempt?.fixedCode,
          previousExecutionError: prevErrorStr,
          previousVerificationHint: prevAttempt?.verification?.nextCorrectionHint,
        });

        setDebugStageLabel(`Attempt ${attemptNum}/3 · Executing Sandbox...`);
        const execRes = await executeCodeSafely({
          code: debugRes.fixedCode,
          language: currentSession.language,
          testCases: currentSession.testCases,
        });

        setDebugStageLabel(`Attempt ${attemptNum}/3 · Verifying Results...`);
        const verifyRes = await apiClient.verifyFix({
          originalCode: currentSession.originalCode,
          fixedCode: debugRes.fixedCode,
          language: currentSession.language,
          executionResult: execRes,
        });

        const attemptRecord: DebugAttempt = {
          attemptNumber: attemptNum,
          timestamp: new Date().toISOString(),
          whyPreviousFailed: debugRes.whyPreviousFailed || undefined,
          rootCauseAnalysis: debugRes.rootCauseAnalysis,
          fixedCode: debugRes.fixedCode,
          modifications: debugRes.modifications,
          executionResult: execRes,
          verification: verifyRes,
          status: verifyRes.verified ? 'passed' : 'failed',
        };

        currentSession = {
          ...currentSession,
          fixedCode: debugRes.fixedCode,
          attempts: [...currentSession.attempts, attemptRecord],
          status: verifyRes.verified ? 'Verified' : 'Debugging',
          updatedAt: new Date().toISOString(),
        };
        setActiveSession(currentSession);
        prevAttempt = attemptRecord;

        if (verifyRes.verified) {
          break;
        }
        attemptNum++;
      }

      const lastAttempt = currentSession.attempts[currentSession.attempts.length - 1];
      const finalStatus = lastAttempt?.status === 'passed' ? 'Verified' : 'Failed';
      currentSession = { ...currentSession, status: finalStatus };
      setActiveSession(currentSession);
      await persistSession(currentSession);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Autonomous debugging failed.');
      const failedSession: ProjectSession = {
        ...currentSession,
        status: 'Failed',
        updatedAt: new Date().toISOString(),
      };
      setActiveSession(failedSession);
      await persistSession(failedSession);
    } finally {
      setIsDebugging(false);
      setDebugStageLabel('');
    }
  };

  const handleRunAutonomousDebug = async () => {
    setActiveTab('debugger');
    await executeDebugLoop(1, []);
  };

  const handleRetryAttempt = async () => {
    const nextAttempt = activeSession.attempts.length + 1;
    if (nextAttempt > 3) return;
    await executeDebugLoop(nextAttempt, activeSession.attempts);
  };

  const handleScanSecurity = async () => {
    if (!activeSession.originalCode.trim()) return;
    setIsScanningSecurity(true);
    setActionError(null);
    try {
      const report = await apiClient.scanSecurity(
        activeSession.originalCode,
        activeSession.language
      );
      const updated: ProjectSession = {
        ...activeSession,
        securityReport: report,
        updatedAt: new Date().toISOString(),
      };
      setActiveSession(updated);
      await persistSession(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Security scan failed.');
    } finally {
      setIsScanningSecurity(false);
    }
  };

  const handleApplySecuritySnippet = (evidence: string, patchedSnippet: string) => {
    const base = activeSession.originalCode;
    const nextCode = base.includes(evidence)
      ? base.replace(evidence, patchedSnippet)
      : `${base}\n\n${patchedSnippet}`;
    handleUpdateActiveSession({ originalCode: nextCode, fixedCode: nextCode });
    setActiveTab('analyzer');
  };

  const handleLaunchDemo = (demo: DemoExample) => {
    setActiveDemoId(demo.id);
    setActiveTab('live-demo');
  };

  const handleOpenSession = (session: ProjectSession) => {
    setActiveSession(session);
    setActionError(null);
    setActiveTab(session.attempts.length > 0 || session.fixedCode ? 'debugger' : 'analyzer');
  };

  const handleDeleteSession = async (id: string) => {
    await apiClient.deleteSession(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleClearHistory = async () => {
    await apiClient.clearSessions();
    setSessions([]);
  };

  const handleUpdateSettings = async (patch: Partial<DeveloperSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      const res = await apiClient.updateSettings(patch);
      setSettings(res.settings);
    } catch {
      // Keep optimistic local preference if network request fails
    }
  };

  const handleNewSession = () => {
    setActionError(null);
    const now = new Date().toISOString();
    setActiveSession({
      id: `session-${Date.now()}`,
      name: `untitled.${settings.defaultLanguage === 'python' ? 'py' : settings.defaultLanguage === 'javascript' ? 'js' : settings.defaultLanguage === 'java' ? 'java' : 'cpp'}`,
      language: settings.defaultLanguage,
      source: 'manual',
      originalCode: '',
      testCases: [],
      issues: [],
      attempts: [],
      status: 'Analyzed',
      createdAt: now,
      updatedAt: now,
    });
    setActiveTab('analyzer');
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  if (!authUser) {
    return <LoginView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar Rail */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[252px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="text-left font-display font-bold text-lg tracking-tight text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
          >
            OpsTwin AI 2.0
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/20 to-violet-600/15 text-[var(--text-primary)] border border-blue-500/30'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : ''}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] space-y-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-medium text-[var(--text-primary)] truncate">
              {authUser.name}
            </div>
            <div className="text-[var(--text-muted)] truncate">
              {authUser.email}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left — Actions Right */}
        <header className="h-16 px-4 md:px-8 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--text-muted)] hidden sm:inline whitespace-nowrap">
                OpsTwin AI 2.0
              </span>
              <span className="text-[var(--text-muted)] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[var(--text-primary)] truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setGithubModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderGit2 className="w-3.5 h-3.5 text-violet-400" />
              GitHub Import
            </button>
            <button
              type="button"
              onClick={handleNewSession}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Session
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              sessions={sessions}
              onNavigate={(tab) => setActiveTab(tab as TabId)}
              onLaunchDemo={handleLaunchDemo}
              onOpenSession={handleOpenSession}
            />
          )}

          {activeTab === 'live-demo' && (
            <LiveDemoView
              activeDemoId={activeDemoId}
              onSessionCompleted={(saved) => {
                void persistSession(saved);
              }}
            />
          )}

          {activeTab === 'analyzer' && (
            <AnalyzerView
              session={activeSession}
              onUpdateSession={handleUpdateActiveSession}
              onAnalyze={handleAnalyze}
              onStartDebug={handleRunAutonomousDebug}
              onOpenGitHubModal={() => setGithubModalOpen(true)}
              isAnalyzing={isAnalyzing}
              error={actionError}
              showLineNumbers={settings.showLineNumbers}
              tabSize={settings.tabSize}
            />
          )}

          {activeTab === 'debugger' && (
            <DebuggerView
              session={activeSession}
              onRunAutonomousDebug={handleRunAutonomousDebug}
              onRetryAttempt={handleRetryAttempt}
              onOpenInPlayground={() => setActiveTab('playground')}
              isDebugging={isDebugging}
              debugStageLabel={debugStageLabel}
              error={actionError}
            />
          )}

          {activeTab === 'playground' && (
            <PlaygroundView
              initialCode={activeSession.originalCode}
              initialLanguage={activeSession.language}
              initialTestCases={activeSession.testCases}
              fixedCode={activeSession.fixedCode}
              showLineNumbers={settings.showLineNumbers}
              tabSize={settings.tabSize}
            />
          )}

          {activeTab === 'security' && (
            <SecurityCenterView
              session={activeSession}
              onScanSecurity={handleScanSecurity}
              onApplySecuritySnippet={handleApplySecuritySnippet}
              isScanning={isScanningSecurity}
              error={actionError}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              sessions={sessions}
              onOpenSession={handleOpenSession}
              onDeleteSession={handleDeleteSession}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onClearHistory={handleClearHistory}
              health={health}
            />
          )}
        </main>
      </div>

      <GitHubModal
        isOpen={githubModalOpen}
        onClose={() => setGithubModalOpen(false)}
        onImportFile={({ repoUrl, filePath, language, code, fixedCode, analysis }) => {
          const now = new Date().toISOString();
          const imported: ProjectSession = {
            id: `gh-${Date.now()}`,
            name: filePath.split('/').pop() || filePath,
            language,
            source: 'github',
            repoUrl,
            filePath,
            originalCode: code,
            fixedCode,
            testCases: [],
            analysisSummary: analysis?.summary,
            issues: analysis?.issues ?? [],
            qualityScore: analysis?.qualityScore,
            attempts: [],
            status: 'Analyzed',
            createdAt: now,
            updatedAt: now,
          };
          setActiveSession(imported);
          void persistSession(imported);
          setActiveTab(fixedCode ? 'debugger' : 'analyzer');
        }}
      />
    </div>
  );
}
