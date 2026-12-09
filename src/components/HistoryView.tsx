import React, { useState } from 'react';
import { FolderOpen, Search, Trash2 } from 'lucide-react';
import type { Language, ProjectSession, SessionStatus } from '../types/opstwin';

interface HistoryViewProps {
  sessions: ProjectSession[];
  onOpenSession: (session: ProjectSession) => void;
  onDeleteSession: (id: string) => Promise<void>;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  sessions,
  onOpenSession,
  onDeleteSession,
}) => {
  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | Language>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SessionStatus>('all');

  const filtered = React.useMemo(() => {
    return sessions.filter((s) => {
      if (langFilter !== 'all' && s.language !== langFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          (s.analysisSummary ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sessions, search, langFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
            Project History
          </h1>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            Persistent archive of analyzed files, detected bugs, and verified repairs
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
          {filtered.length} of {sessions.length} sessions shown
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project name or summary..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value as 'all' | Language)}
            aria-label="Filter by language"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
          >
            <option value="all">All Languages</option>
            <option value="python">Python</option>
            <option value="javascript">JavaScript</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SessionStatus)}
            aria-label="Filter by fix status"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
          >
            <option value="all">All Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Analyzed">Analyzed</option>
            <option value="Debugging">Debugging</option>
            <option value="Failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[var(--text-secondary)]">
            No matching debugging sessions found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-5 font-medium">Project Name</th>
                  <th className="py-3 px-4 font-medium">Language</th>
                  <th className="py-3 px-4 font-medium text-right">Bugs Found</th>
                  <th className="py-3 px-4 font-medium text-right">Quality</th>
                  <th className="py-3 px-4 font-medium">Fix Status</th>
                  <th className="py-3 px-4 font-medium">Last Updated</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-elevated)]/50 transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-[var(--text-primary)]">{s.name}</div>
                      {s.analysisSummary && (
                        <div className="text-xs text-[var(--text-muted)] truncate max-w-xs mt-0.5">
                          {s.analysisSummary}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs uppercase text-[var(--text-secondary)]">
                      {s.language}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[var(--text-primary)]">
                      {s.issues.length}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {s.qualityScore ? `${s.qualityScore.overall}/100` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium">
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
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      {new Date(s.updatedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenSession(s)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(s.id)}
                          aria-label={`Delete session ${s.name}`}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
