import React, { useMemo, useState } from 'react';
import { Download, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { TelemetryChart, type TelemetryPoint } from '../charts/TelemetryChart.tsx';
import { Button, Card, ProgressBar, StatusText } from '../ui/Primitives.tsx';

export function MonitoringView({
  state,
  telemetryHistory,
  onToast,
}: {
  state: ScaceState;
  telemetryHistory: TelemetryPoint[];
  onToast: (msg: string) => void;
}) {
  const [nodeFilter, setNodeFilter] = useState('all');
  const [range, setRange] = useState<'15m' | '1h' | '6h' | '24h' | '7d'>('1h');
  const [containerFilter, setContainerFilter] = useState<'all' | 'warnings'>('all');

  const activeNodes = useMemo(() => {
    return nodeFilter === 'all'
      ? state.nodes
      : state.nodes.filter((n) => n.name === nodeFilter);
  }, [state.nodes, nodeFilter]);

  const aggCpu =
    activeNodes.reduce((a, n) => a + n.cpuPct, 0) / Math.max(1, activeNodes.length);
  const aggRamUsed = activeNodes.reduce((a, n) => a + n.ramUsedGb, 0);
  const aggRamTot = activeNodes.reduce((a, n) => a + n.ramTotalGb, 0);
  const aggRamPct = (aggRamUsed / Math.max(1, aggRamTot)) * 100;
  const aggDiskIo = activeNodes.reduce((a, n) => a + n.diskIoMb, 0);
  const aggNet = activeNodes.reduce((a, n) => a + n.netMbps, 0);

  const visibleContainers = useMemo(() => {
    return state.services.filter((s) => {
      if (nodeFilter !== 'all' && s.nodeName !== nodeFilter) return false;
      const memPct = (s.memUsedMb / Math.max(1, s.memLimitMb)) * 100;
      if (containerFilter === 'warnings' && memPct < 75 && s.status !== 'Failed') return false;
      return true;
    });
  }, [state.services, nodeFilter, containerFilter]);

  const exportCsv = () => {
    const header = 'service,node,status,cpu_used,cpu_limit,mem_used_mb,mem_limit_mb\n';
    const rows = visibleContainers
      .map((s) => `${s.name},${s.nodeName},${s.status},${s.cpuUsed},${s.cpuLimit},${s.memUsedMb},${s.memLimitMb}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scace-metrics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Exported metrics CSV (${range})`);
  };

  const rangeAdjustedHistory = useMemo(() => {
    const offset = range === '15m' ? 2 : range === '6h' ? -4 : range === '24h' ? -2 : range === '7d' ? 5 : 0;
    return telemetryHistory.map((p) => ({
      ...p,
      cpu: Math.max(5, Math.min(95, p.cpu + offset)),
    }));
  }, [telemetryHistory, range]);

  const warningCount = state.services.filter(
    (s) => (s.memUsedMb / Math.max(1, s.memLimitMb)) * 100 >= 75 || s.status === 'Failed',
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Resource monitoring &amp; telemetry
          </h1>
          <p className="text-sm text-ink-muted">
            Live aggregate CPU, memory, disk I/O, and network throughput updating continuously.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={nodeFilter}
            onChange={(e) => setNodeFilter(e.target.value)}
            className="px-3 py-2 text-xs font-mono bg-surface border border-line rounded-[5px] text-ink"
            aria-label="Filter telemetry by node"
          >
            <option value="all">All cluster nodes</option>
            {state.nodes.map((n) => (
              <option key={n.id} value={n.name}>
                {n.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-0.5 p-1 rounded-[5px] bg-surface-low border border-line">
            {(['15m', '1h', '6h', '24h', '7d'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md cursor-pointer ${
                  range === r ? 'bg-surface text-ink border border-line/70 shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Aggregate CPU</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {aggCpu.toFixed(1)}%
          </p>
          <p className="text-xs text-ink-subtle">{activeNodes.length} node(s) streaming</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Aggregate memory</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {aggRamPct.toFixed(1)}%
          </p>
          <p className="text-xs font-mono tabular-nums text-ink-subtle">
            {aggRamUsed.toFixed(1)} / {aggRamTot} GB
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Disk I/O</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {aggDiskIo} MB/s
          </p>
          <p className="text-xs text-ink-subtle">NVMe read/write combined</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Network bandwidth</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {aggNet} Mbps
          </p>
          <p className="text-xs text-ink-subtle">Traefik edge + overlay mesh</p>
        </Card>
      </div>

      {/* Chart + per-node load breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="xl:col-span-2 p-5">
          <h2 className="text-sm font-semibold text-ink mb-3">
            CPU &amp; memory utilization ({range})
          </h2>
          <TelemetryChart data={rangeAdjustedHistory} />
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-ink">Per-node load &amp; I/O</h2>
          <div className="space-y-4">
            {activeNodes.map((n) => (
              <div key={n.id} className="space-y-1.5 pb-3 border-b border-line/60 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-ink">{n.name}</span>
                  <span className="font-mono tabular-nums text-ink-muted">{n.cpuPct.toFixed(1)}% CPU</span>
                </div>
                <ProgressBar pct={n.cpuPct} />
                <div className="flex justify-between text-[11px] font-mono text-ink-subtle tabular-nums">
                  <span>Load {n.loadAvg}</span>
                  <span>{n.diskIoMb} MB/s · {n.netMbps} Mbps</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Alerts & threshold rules */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-ink">High memory pressure</p>
            <p className="text-xs text-ink-muted">
              worker-billing at 87% RAM limit (1,790 / 2,048 MB) on nyc-do-02.
            </p>
          </div>
        </Card>
        <Card className="p-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-ink">CPU saturation guard</p>
            <p className="text-xs text-ink-muted">
              Rule active: notify Slack when 5m average exceeds 85% across any node.
            </p>
          </div>
        </Card>
        <Card className="p-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-ink">NVMe &amp; OOM watchdog</p>
            <p className="text-xs text-ink-muted">
              All volumes below 80% threshold; zero OOM kills recorded in 24h.
            </p>
          </div>
        </Card>
      </div>

      {/* Container consumption table */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setContainerFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                containerFilter === 'all' ? 'bg-surface-mid text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              All ({state.services.length})
            </button>
            <button
              onClick={() => setContainerFilter('warnings')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                containerFilter === 'warnings' ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Warnings ({warningCount})
            </button>
          </div>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                <th className="py-2.5 px-5">Service</th>
                <th className="py-2.5 px-4">Node</th>
                <th className="py-2.5 px-4">CPU usage</th>
                <th className="py-2.5 px-4">Memory usage</th>
                <th className="py-2.5 px-4 text-right">Net RX / TX</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {visibleContainers.map((s) => {
                const memPct = (s.memUsedMb / Math.max(1, s.memLimitMb)) * 100;
                const cpuPct = (s.cpuUsed / Math.max(0.1, s.cpuLimit)) * 100;
                return (
                  <tr key={s.id} className="hover:bg-surface-low/40">
                    <td className="py-3 px-5 font-mono font-semibold text-ink">{s.name}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">{s.nodeName}</td>
                    <td className="py-3 px-4 min-w-[140px]">
                      <div className="space-y-1">
                        <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                          {s.cpuUsed.toFixed(2)} / {s.cpuLimit.toFixed(1)} vCPU
                        </span>
                        <ProgressBar pct={cpuPct} />
                      </div>
                    </td>
                    <td className="py-3 px-4 min-w-[150px]">
                      <div className="space-y-1">
                        <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                          {s.memUsedMb} / {s.memLimitMb} MB ({memPct.toFixed(0)}%)
                        </span>
                        <ProgressBar pct={memPct} tone={memPct >= 75 ? 'warning' : 'accent'} />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-ink-muted">
                      {Math.round(s.cpuUsed * 92 + 12)} / {Math.round(s.cpuUsed * 64 + 8)} Mbps
                    </td>
                    <td className="py-3 px-5 text-right">
                      <StatusText status={memPct >= 75 ? 'Warning' : s.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
