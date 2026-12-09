import React from 'react';
import type { QualityScore } from '../types/opstwin';

interface QualityScoreCardProps {
  score: QualityScore;
}

const DIMENSIONS: Array<{ key: keyof Omit<QualityScore, 'overall' | 'rationale'>; label: string }> = [
  { key: 'readability', label: 'Readability' },
  { key: 'performance', label: 'Performance' },
  { key: 'maintainability', label: 'Maintainability' },
  { key: 'security', label: 'Security' },
  { key: 'errorHandling', label: 'Error Handling' },
];

export const QualityScoreCard: React.FC<QualityScoreCardProps> = ({ score }) => {
  const cx = 110;
  const cy = 110;
  const maxR = 72;

  const getPoint = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / DIMENSIONS.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = DIMENSIONS.map((d, i) => {
    const pt = getPoint(i, score[d.key]);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  const rings = [25, 50, 75, 100];

  const getScoreTone = (val: number) => {
    if (val >= 85) return 'text-emerald-400';
    if (val >= 65) return 'text-blue-400';
    if (val >= 45) return 'text-amber-400';
    return 'text-rose-400';
  };

  const getBarColor = (val: number) => {
    if (val >= 85) return 'bg-emerald-500';
    if (val >= 65) return 'bg-blue-500';
    if (val >= 45) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  return (
    <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Code Quality Score
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Composite evaluation across five engineering dimensions
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className={`text-2xl font-bold font-mono tabular-nums ${getScoreTone(score.overall)}`}>
            {score.overall}
            <span className="text-sm text-[var(--text-muted)] font-normal">/100</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-5 items-center">
        <div className="md:col-span-5 flex justify-center">
          <svg
            viewBox="0 0 220 220"
            className="w-52 h-52 overflow-visible"
            role="img"
            aria-label={`Code quality radar chart showing overall score ${score.overall} out of 100`}
          >
            {rings.map((ring) => {
              const pts = DIMENSIONS.map((_, i) => {
                const pt = getPoint(i, ring);
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              }).join(' ');
              return (
                <polygon
                  key={ring}
                  points={pts}
                  fill="none"
                  stroke="currentColor"
                  className="text-[var(--border-strong)]"
                  strokeWidth="1"
                />
              );
            })}

            {DIMENSIONS.map((dim, i) => {
              const end = getPoint(i, 100);
              const labelPt = getPoint(i, 126);
              return (
                <g key={dim.key}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={end.x}
                    y2={end.y}
                    stroke="currentColor"
                    className="text-[var(--border-subtle)]"
                    strokeWidth="1"
                  />
                  <text
                    x={labelPt.x}
                    y={labelPt.y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fill-[var(--text-secondary)] text-[10px] font-medium"
                  >
                    {dim.label}
                  </text>
                </g>
              );
            })}

            <polygon
              points={polygonPoints}
              fill="rgba(59, 130, 246, 0.22)"
              stroke="#3b82f6"
              strokeWidth="2"
            />
            {DIMENSIONS.map((dim, i) => {
              const pt = getPoint(i, score[dim.key]);
              return (
                <circle
                  key={dim.key}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.5"
                  fill="#8b5cf6"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              );
            })}
          </svg>
        </div>

        <div className="md:col-span-7 space-y-3">
          {DIMENSIONS.map((dim) => {
            const val = score[dim.key];
            return (
              <div key={dim.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{dim.label}</span>
                  <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
                    {val}/100
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${getBarColor(val)}`}
                    style={{ width: `${Math.max(4, Math.min(100, val))}%` }}
                  />
                </div>
              </div>
            );
          })}
          {score.rationale && (
            <p className="text-xs text-[var(--text-secondary)] pt-2 leading-relaxed">
              {score.rationale}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
