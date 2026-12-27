import React, { useMemo, useState } from 'react';
import {
  GitBranch,
  ArrowUpRight,
  RotateCcw,
  TerminalSquare,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, Card, StatusText, EmptyState } from '../ui/Primitives.tsx';

export function ProjectsOverview({
  state,
  onOpenProject,
  onOpenService,
  onOpenBuildLog,
  onRollback,
  onCreateProject,
  onAddService,
}: {
  state: ScaceState;
  onOpenProject: (projectKey: string) => void;
  onOpenService: (serviceId: string) => void;
  onOpenBuildLog: (deployId: string) => void;
  onRollback: (deployId: string) => void;
  onCreateProject: () => void;
  onAddService: (projectKey: string) => void;
}) {
  const [nodeFilter, setNodeFilter] = useState<string>('all');
  const [depTab, setDepTab] = useState<'all' | 'Production' | 'Preview'>('all');

  const filteredServices = useMemo(() => {
    if (nodeFilter === 'all') return state.services;
    return state.services.filter((s) => s.nodeName === nodeFilter);
  }, [state.services, nodeFilter]);

  const filteredDeps = useMemo(() => {
    return state.deployments.filter((d) => {
      if (nodeFilter !== 'all' && d.nodeName !== nodeFilter) return false;
      if (depTab !== 'all' && d.environment !== depTab) return false;
      return true;
    });
  }, [state.deployments, nodeFilter, depTab]);

  const avgCpu = useMemo(() => {
    if (state.nodes.length === 0) return 0;
    return state.nodes.reduce((acc, n) => acc + n.cpuPct, 0) / state.nodes.length;
  }, [state.nodes]);

  const totalRamUsed = state.nodes.reduce((a, n) => a + n.ramUsedGb, 0);
  const totalRamCap = state.nodes.reduce((a, n) => a + n.ramTotalGb, 0);
  const validTlsCount = state.domains.filter((d) => d.tlsStatus.toLowerCase().includes('valid') || d.tlsStatus.toLowerCase().includes('wildcard')).length;
  const activeCount = state.services.filter((s) => s.status !== 'Paused').length;
  const buildingCount = state.services.filter((s) => s.status === 'Building').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Projects &amp; deployments
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Zero-downtime Git deployments, preview routes, and Docker workloads across {state.nodes.length} cluster nodes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onOpenProject(state.projects[0]?.id || 'proj_9f2a4c')}>
            Open ecommerce-core
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Button>
          <Button variant="primary" size="sm" onClick={onCreateProject}>
            <Plus className="w-3.5 h-3.5" />
            New project
          </Button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-ink-muted">Active services</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">{activeCount}</p>
          <p className="text-xs text-ink-subtle">
            {state.projects.length} projects · {buildingCount} building now
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-ink-muted">Deployments (24h)</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">{state.deployments.length + 14}</p>
          <p className="text-xs text-ink-subtle">
            Median build 42s · Instant rollback ready
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-ink-muted">Cluster capacity</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {avgCpu.toFixed(1)}%
          </p>
          <p className="text-xs text-ink-subtle tabular-nums">
            {totalRamUsed.toFixed(1)} / {totalRamCap} GB RAM allocated
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-ink-muted">TLS &amp; routing</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {validTlsCount} routes
          </p>
          <p className="text-xs text-ink-subtle">
            Traefik v3 · Auto-SSL HTTP/3
          </p>
        </Card>
      </div>

      {/* Node filter segmented bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-[5px] bg-surface-low border border-line overflow-x-auto">
          <button
            onClick={() => setNodeFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-[4px] whitespace-nowrap cursor-pointer ${
              nodeFilter === 'all'
                ? 'bg-surface text-ink shadow-xs border border-line/70'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            All nodes ({state.services.length})
          </button>
          {state.nodes.map((node) => {
            const count = state.services.filter((s) => s.nodeName === node.name).length;
            return (
              <button
                key={node.id}
                onClick={() => setNodeFilter(node.name)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  nodeFilter === node.name
                    ? 'bg-surface text-ink shadow-xs border border-line/70'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {node.name} ({count})
              </button>
            );
          })}
        </div>
        {state.projects[0] && (
          <Button variant="ghost" size="sm" onClick={() => onAddService(state.projects[0].id)}>
            <Plus className="w-3.5 h-3.5" />
            Add service to {state.projects[0].slug}
          </Button>
        )}
      </div>

      {/* Service cards grid */}
      {filteredServices.length === 0 ? (
        <EmptyState
          title="No services on this node"
          description="Select another node filter or deploy a new service onto this server."
          action={
            <Button variant="secondary" size="sm" onClick={() => setNodeFilter('all')}>
              Show all nodes
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredServices.map((svc) => (
            <button
              key={svc.id}
              onClick={() => onOpenService(svc.id)}
              className="text-left bg-surface border border-line hover:border-line-strong rounded-[6px] p-5 space-y-3 cursor-pointer group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-ink group-hover:text-secondary truncate">
                    {svc.name}
                  </h2>
                  <p className="text-xs font-mono text-secondary truncate mt-0.5">
                    {svc.domain}
                  </p>
                </div>
                <StatusText status={svc.status} />
              </div>

              <div className="flex items-center gap-2 text-xs text-ink-muted truncate">
                <GitBranch className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                <span className="font-mono text-ink shrink-0">{svc.branch}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono shrink-0">{svc.commitSha}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{svc.commitMsg}</span>
              </div>

              <div className="pt-3 border-t border-line/70 flex items-center justify-between text-[11px] font-mono text-ink-subtle tabular-nums">
                <span>{svc.nodeName}</span>
                <span>{svc.replicas} replica{svc.replicas > 1 ? 's' : ''} · {svc.updatedAge}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Recent Deployments & Instant Rollback table */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Recent deployments &amp; instant rollback
            </h2>
            <p className="text-xs text-ink-muted">
              Stream live build logs or revert Traefik routing to a previous image tag.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-[5px] bg-surface-low border border-line">
            {([
              ['all', 'All deployments'],
              ['Production', 'Production'],
              ['Preview', 'Previews'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setDepTab(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  depTab === key
                    ? 'bg-surface text-ink border border-line/70 shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-low/50 text-xs font-medium text-ink-muted">
                <th className="py-2.5 px-5">Service &amp; release</th>
                <th className="py-2.5 px-4">Branch &amp; commit</th>
                <th className="py-2.5 px-4">Node</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Duration</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-xs">
              {filteredDeps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-ink-muted">
                    No deployments match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredDeps.map((dep) => (
                  <tr key={dep.id} className="hover:bg-surface-low/40">
                    <td className="py-3 px-5">
                      <p className="font-semibold text-ink">{dep.serviceName}</p>
                      <p className="text-[11px] font-mono text-ink-subtle">
                        {dep.releaseTag} · {dep.environment}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-mono text-ink">
                        {dep.branch} @ {dep.commitSha}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate max-w-[260px]">
                        {dep.commitMsg}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-ink-muted whitespace-nowrap">
                      {dep.nodeName}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={dep.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-ink-muted whitespace-nowrap">
                      {dep.duration}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => onOpenBuildLog(dep.id)}>
                          {dep.status === 'Failed' ? (
                            <>
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              Inspect error
                            </>
                          ) : (
                            <>
                              <TerminalSquare className="w-3.5 h-3.5" />
                              Stream logs
                            </>
                          )}
                        </Button>
                        {dep.status !== 'Building' && (
                          <Button variant="ghost" size="sm" onClick={() => onRollback(dep.id)}>
                            <RotateCcw className="w-3.5 h-3.5" />
                            Rollback
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
