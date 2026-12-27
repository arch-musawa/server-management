import React, { useMemo, useState } from 'react';
import { Plus, RotateCw, TerminalSquare, RefreshCw, AlertTriangle } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, Card, ProgressBar, StatusText } from '../ui/Primitives.tsx';

export function ServerNodesView({
  state,
  onAddNode,
  onOpenServiceLogs,
  onRestartService,
  onToast,
}: {
  state: ScaceState;
  onAddNode: () => void;
  onOpenServiceLogs: (serviceName: string) => void;
  onRestartService: (serviceId: string) => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'containers' | 'routes'>('containers');
  const [nodeFilter, setNodeFilter] = useState('all');

  const containers = useMemo(() => {
    return nodeFilter === 'all'
      ? state.services
      : state.services.filter((s) => s.nodeName === nodeFilter);
  }, [state.services, nodeFilter]);

  const routes = useMemo(() => {
    return nodeFilter === 'all'
      ? state.domains
      : state.domains.filter((d) => d.nodeName === nodeFilter);
  }, [state.domains, nodeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Server nodes &amp; Docker resources
          </h1>
          <p className="text-sm text-ink-muted">
            Monitor bare-metal VPS nodes, running containers, and live Traefik edge routes.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onAddNode}>
          <Plus className="w-3.5 h-3.5" />
          Add server node
        </Button>
      </div>

      {/* Per-node telemetry cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {state.nodes.map((node) => {
          const ramPct = (node.ramUsedGb / node.ramTotalGb) * 100;
          const diskPct = (node.diskUsedGb / node.diskTotalGb) * 100;
          return (
            <Card key={node.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold font-mono text-ink">{node.name}</h2>
                  <p className="text-xs text-ink-muted">
                    {node.region} · {node.role}
                  </p>
                </div>
                <StatusText status={node.status} />
              </div>

              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between font-mono tabular-nums">
                    <span className="text-ink-muted">CPU utilization</span>
                    <span className="text-ink">{node.cpuPct.toFixed(1)}%</span>
                  </div>
                  <ProgressBar pct={node.cpuPct} tone={node.cpuPct > 75 ? 'warning' : 'secondary'} />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between font-mono tabular-nums">
                    <span className="text-ink-muted">Memory</span>
                    <span className="text-ink">
                      {node.ramUsedGb.toFixed(1)} / {node.ramTotalGb} GB
                    </span>
                  </div>
                  <ProgressBar pct={ramPct} tone={ramPct > 80 ? 'warning' : 'accent'} />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between font-mono tabular-nums">
                    <span className="text-ink-muted">NVMe disk</span>
                    <span className="text-ink">
                      {node.diskUsedGb} / {node.diskTotalGb} GB ({diskPct.toFixed(0)}%)
                    </span>
                  </div>
                  <ProgressBar pct={diskPct} tone="success" />
                </div>
              </div>

              <div className="pt-3 border-t border-line/70 flex items-center justify-between text-[11px] font-mono text-ink-subtle">
                <span>{node.host}</span>
                <span>{node.containersCount} containers</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Tabs + Node Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setTab('containers')}
            className={`pb-3 text-xs sm:text-sm font-medium border-b-2 -mb-px whitespace-nowrap cursor-pointer ${
              tab === 'containers'
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Running containers ({containers.length})
          </button>
          <button
            onClick={() => setTab('routes')}
            className={`pb-3 text-xs sm:text-sm font-medium border-b-2 -mb-px whitespace-nowrap cursor-pointer ${
              tab === 'routes'
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Traefik routing &amp; TLS ({routes.length})
          </button>
        </div>

        <div className="flex items-center gap-1 pb-2 overflow-x-auto">
          <button
            onClick={() => setNodeFilter('all')}
            className={`px-2.5 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap ${
              nodeFilter === 'all' ? 'bg-surface-mid text-ink font-medium' : 'text-ink-muted hover:text-ink'
            }`}
          >
            All nodes
          </button>
          {state.nodes.map((n) => (
            <button
              key={n.id}
              onClick={() => setNodeFilter(n.name)}
              className={`px-2.5 py-1 text-xs font-mono rounded-md cursor-pointer whitespace-nowrap ${
                nodeFilter === n.name ? 'bg-surface-mid text-ink font-medium' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {n.name}
            </button>
          ))}
        </div>
      </div>

      {tab === 'containers' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                  <th className="py-2.5 px-5">Container</th>
                  <th className="py-2.5 px-4">Image</th>
                  <th className="py-2.5 px-4">Node</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Mem / CPU</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {containers.map((svc) => (
                  <tr key={svc.id} className="hover:bg-surface-low/40">
                    <td className="py-3 px-5 font-mono font-semibold text-ink">{svc.name}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">{svc.imageTag}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">{svc.nodeName}</td>
                    <td className="py-3 px-4">
                      <StatusText status={svc.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-ink-muted">
                      {svc.memUsedMb} MB · {svc.cpuUsed.toFixed(2)} vCPU
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-1">
                      <Button variant="secondary" size="sm" onClick={() => onOpenServiceLogs(svc.name)}>
                        <TerminalSquare className="w-3.5 h-3.5" />
                        Logs
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => onRestartService(svc.id)}>
                        <RotateCw className="w-3.5 h-3.5" />
                        Restart
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onToast(`Reloaded Traefik config for ${svc.name}`)}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Reload
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                  <th className="py-2.5 px-5">Hostname rule</th>
                  <th className="py-2.5 px-4">Target service</th>
                  <th className="py-2.5 px-4">Entrypoint</th>
                  <th className="py-2.5 px-4">TLS cert</th>
                  <th className="py-2.5 px-4">Node</th>
                  <th className="py-2.5 px-5 text-right">Route status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {routes.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-low/40">
                    <td className="py-3 px-5 font-mono text-secondary">{r.hostname}</td>
                    <td className="py-3 px-4 font-mono text-ink">{r.targetService}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">{r.entrypoint}</td>
                    <td className="py-3 px-4 text-ink-muted">{r.tlsStatus}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">{r.nodeName}</td>
                    <td className="py-3 px-5 text-right">
                      {r.status.includes('502') ? (
                        <button
                          onClick={() => onOpenServiceLogs(r.targetService)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {r.status}
                        </button>
                      ) : (
                        <StatusText status={r.status} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
