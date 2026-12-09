import React from 'react';
import {
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import type { ProjectSession, Severity } from '../types/opstwin';

interface SecurityCenterViewProps {
  session: ProjectSession;
  onScanSecurity: () => Promise<void>;
  onApplySecuritySnippet: (evidence: string, patchedSnippet: string) => void;
  isScanning: boolean;
  error: string | null;
}

const VULNERABLE_SAMPLE = `import sqlite3
API_SECRET = "sk_live_98412a9bc8f71e"

def get_user(username):
    conn = sqlite3.connect("users.db")
    query = f"SELECT * FROM users WHERE username = '{username}'"
    return conn.execute(query).fetchall()`;

export const SecurityCenterView: React.FC<SecurityCenterViewProps> = ({
  session,
  onScanSecurity,
  onApplySecuritySnippet,
  isScanning,
  error,
}) => {
  const report = session.securityReport;

  const getSeverityColor = (sev: Severity | 'Clean') => {
    switch (sev) {
      case 'Critical':
        return 'text-rose-400';
      case 'High':
        return 'text-orange-400';
      case 'Medium':
        return 'text-amber-400';
      case 'Low':
        return 'text-blue-400';
      case 'Clean':
        return 'text-emerald-400';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
            Security Center
          </h1>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            Audit source code for SQL injection, hardcoded credentials, unsafe functions, and sensitive data exposure
          </p>
        </div>

        <button
          type="button"
          onClick={onScanSecurity}
          disabled={isScanning || !session.originalCode.trim()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isScanning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5" />
          )}
          {isScanning ? 'Scanning Code...' : `Scan ${session.name || 'Active Code'}`}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {!report ? (
        <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-8 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Agent 3 Security Audit Ready
              </h2>
              <p className="text-xs text-[var(--text-secondary)] max-w-xl">
                Scanning inspects <span className="font-mono text-[var(--text-primary)]">{session.name}</span> ({session.language}) for injection vectors, hardcoded secrets, buffer/bounds flaws, and insecure APIs.
              </p>
            </div>
            <button
              type="button"
              onClick={onScanSecurity}
              disabled={isScanning}
              className="px-4 py-2 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Run Security Scan Now
            </button>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Common Vulnerability Coverage
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-[var(--text-secondary)]">
              <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-code)]">
                SQL &amp; Command Injection
              </div>
              <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-code)]">
                Hardcoded Keys &amp; Secrets
              </div>
              <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-code)]">
                Unsafe Input &amp; Memory Bounds
              </div>
              <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-code)]">
                Sensitive Data Exposure
              </div>
            </div>
          </div>
          <div className="text-xs text-[var(--text-muted)] font-mono">
            Tip: Try pasting SQL/credential samples in the Code Analyzer (e.g.{' '}
            <span className="text-[var(--text-secondary)]">{VULNERABLE_SAMPLE.split('\n')[1]}</span>) to test remediation patches.
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
              <div className="text-xs text-[var(--text-secondary)]">Overall Risk Level</div>
              <div className={`mt-2 text-2xl font-bold ${getSeverityColor(report.riskLevel)}`}>
                {report.riskLevel}
              </div>
            </div>
            <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
              <div className="text-xs text-[var(--text-secondary)]">Security Score</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {report.securityScore}
                <span className="text-sm font-normal text-[var(--text-muted)]">/100</span>
              </div>
            </div>
            <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
              <div className="text-xs text-[var(--text-secondary)]">Findings Count</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {report.vulnerabilities.length}
              </div>
            </div>
          </div>

          <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {report.summary}
            </p>
          </div>

          {report.vulnerabilities.length === 0 ? (
            <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-8 text-center space-y-2">
              <ShieldCheck className="w-7 h-7 text-emerald-400 mx-auto" />
              <div className="text-base font-semibold text-[var(--text-primary)]">
                No Security Vulnerabilities Detected
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Agent 3 did not find SQL injection, hardcoded credentials, or unsafe sink calls in this file.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {report.vulnerabilities.map((vuln) => (
                <div
                  key={vuln.id}
                  className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-semibold ${getSeverityColor(vuln.severity)}`}>
                        {vuln.severity}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] font-mono">
                        Line {vuln.line} · {vuln.type}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplySecuritySnippet(vuln.evidence, vuln.patchedSnippet)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-colors cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Apply Recommended Patch
                    </button>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {vuln.title}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {vuln.impact}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-rose-400">Detected Pattern</div>
                      <pre className="p-3 rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-xs text-rose-300 overflow-x-auto">
                        {vuln.evidence}
                      </pre>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-emerald-400">Recommended Fix</div>
                      <pre className="p-3 rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-xs text-emerald-300 overflow-x-auto">
                        {vuln.patchedSnippet}
                      </pre>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)] pt-1">
                    <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <span>{vuln.recommendation}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
