import React, { useMemo, useState } from 'react';

export interface TelemetryPoint {
  label: string;
  cpu: number;
  mem: number;
}

export function TelemetryChart({ data }: { data: TelemetryPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 250;
  const pad = { top: 20, right: 18, bottom: 28, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { cpuPath, memPath, cpuArea, peakIdx, points } = useMemo(() => {
    const safe = data.length > 1 ? data : [{ label: '00:00', cpu: 40, mem: 60 }, { label: '00:05', cpu: 42, mem: 61 }];
    const pts = safe.map((d, i) => {
      const x = pad.left + (i / (safe.length - 1)) * plotW;
      const cy = pad.top + plotH - (Math.min(100, Math.max(0, d.cpu)) / 100) * plotH;
      const my = pad.top + plotH - (Math.min(100, Math.max(0, d.mem)) / 100) * plotH;
      return { x, cy, my, ...d };
    });
    const cPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');
    const mPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.my.toFixed(1)}`).join(' ');
    const cArea = `${cPath} L${pts[pts.length - 1].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

    let maxI = 0;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].cpu > pts[maxI].cpu) maxI = i;
    }
    return { cpuPath: cPath, memPath: mPath, cpuArea: cArea, peakIdx: maxI, points: pts };
  }, [data, plotH, plotW]);

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[peakIdx];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
        <div className="flex items-center gap-4 text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 rounded bg-secondary inline-block" />
            CPU %
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 rounded bg-accent inline-block" />
            Memory %
          </span>
        </div>
        {activePoint && (
          <div className="font-mono tabular-nums text-[11px] text-ink-muted">
            {hoverIdx !== null ? activePoint.label : `Peak ${activePoint.label}`} · CPU{' '}
            <span className="text-ink font-medium">{activePoint.cpu.toFixed(1)}%</span> · RAM{' '}
            <span className="text-ink font-medium">{activePoint.mem.toFixed(1)}%</span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Live CPU and memory utilization chart"
      >
        <defs>
          <linearGradient id="cpuFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scace-secondary)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--scace-secondary)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = pad.top + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--scace-line)"
                strokeOpacity="0.55"
                strokeDasharray="3 4"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-ink-subtle font-mono text-[10px]"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <path d={cpuArea} fill="url(#cpuFill)" />
        <path
          d={memPath}
          fill="none"
          stroke="var(--scace-accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d={cpuPath}
          fill="none"
          stroke="var(--scace-secondary)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="var(--scace-line-strong)"
              strokeDasharray="2 3"
            />
            <circle cx={activePoint.x} cy={activePoint.cy} r="4" fill="var(--scace-secondary)" />
            <circle cx={activePoint.x} cy={activePoint.my} r="4" fill="var(--scace-accent)" />
          </g>
        )}

        {points.map((p, i) => {
          const showLabel = i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 6) === 0;
          return (
            <g key={`${p.label}-${i}`}>
              {showLabel && (
                <text
                  x={p.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-ink-subtle font-mono text-[10px]"
                >
                  {p.label}
                </text>
              )}
              <rect
                x={p.x - plotW / Math.max(1, points.length * 2)}
                y={pad.top}
                width={plotW / Math.max(1, points.length)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
