import React from 'react';
import { computeSideBySideDiff } from '../utils/diff';

interface DiffViewerProps {
  originalCode: string;
  fixedCode: string;
  originalLabel?: string;
  fixedLabel?: string;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  originalCode,
  fixedCode,
  originalLabel = 'Original Code',
  fixedLabel = 'AI Corrected Code',
}) => {
  const rows = React.useMemo(
    () => computeSideBySideDiff(originalCode, fixedCode),
    [originalCode, fixedCode]
  );

  const stats = React.useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const r of rows) {
      if (r.type === 'added') added++;
      else if (r.type === 'removed') removed++;
      else if (r.type === 'modified') {
        added++;
        removed++;
      }
    }
    return { added, removed };
  }, [rows]);

  return (
    <div className="border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-code)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-4 text-xs">
          <span className="font-medium text-[var(--text-primary)]">{originalLabel}</span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            vs
          </span>
          <span className="font-medium text-blue-400">{fixedLabel}</span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
          <span className="text-emerald-400">+{stats.added} added</span>
          <span className="text-rose-400">-{stats.removed} removed</span>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
        <table className="w-full border-collapse font-mono text-[12.5px] leading-6">
          <tbody>
            {rows.map((row, idx) => {
              const leftBg =
                row.type === 'removed' || row.type === 'modified'
                  ? 'bg-rose-500/10 text-rose-200 dark:text-rose-200'
                  : 'text-[var(--text-secondary)]';
              const rightBg =
                row.type === 'added' || row.type === 'modified'
                  ? 'bg-emerald-500/10 text-emerald-200 dark:text-emerald-200'
                  : 'text-[var(--text-primary)]';

              return (
                <tr key={idx} className="border-b border-[var(--border-subtle)]/40 last:border-b-0">
                  <td className="w-10 px-2.5 text-right select-none text-[var(--text-muted)] border-r border-[var(--border-subtle)] tabular-nums">
                    {row.leftLineNumber ?? ''}
                  </td>
                  <td className={`w-1/2 px-3 whitespace-pre align-top border-r border-[var(--border-subtle)] ${leftBg}`}>
                    {row.type === 'removed' || row.type === 'modified' ? (
                      <span className="text-rose-400 mr-1.5 select-none">-</span>
                    ) : (
                      <span className="mr-1.5 select-none opacity-0"> </span>
                    )}
                    {row.leftText}
                  </td>
                  <td className="w-10 px-2.5 text-right select-none text-[var(--text-muted)] border-r border-[var(--border-subtle)] tabular-nums">
                    {row.rightLineNumber ?? ''}
                  </td>
                  <td className={`w-1/2 px-3 whitespace-pre align-top ${rightBg}`}>
                    {row.type === 'added' || row.type === 'modified' ? (
                      <span className="text-emerald-400 mr-1.5 select-none">+</span>
                    ) : (
                      <span className="mr-1.5 select-none opacity-0"> </span>
                    )}
                    {row.rightText}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
