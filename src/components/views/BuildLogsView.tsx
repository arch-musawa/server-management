import React, { useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Clock,
  GitMerge,
  Copy,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import type { DeploymentItem, ScaceState } from '../../types/scace.ts';
import { Button, Card, ProgressBar, StatusText } from '../ui/Primitives.tsx';

export function BuildLogsView({
  deployment,
  state,
  onSelectDeployment,
  onRebuild,
  onRollback,
  onToast,
}: {
  deployment: DeploymentItem;
  state: ScaceState;
  onSelectDeployment: (deployId: string) => void;
  onRebuild: (serviceName: string) => void;
  onRollback: (deployId: string) => void;
  onToast: (msg: string) => void;
}) {
  const [termTab, setTermTab] = useState<'build' | 'stdout' | 'traefik'>('build');

  const svc = state.services.find((s) => s.name === deployment.serviceName);
  const stages = [
    { id: 1, title: '1. Git & Nixpacks', done: 'Completed in 8s', active: 'Detecting build plan...', idle: 'Queued' },
    { id: 2, title: '2. Docker BuildKit', done: 'Image cached & pushed', active: 'Exporting OCI layers...', idle: 'Waiting for source' },
    { id: 3, title: '3. Healthcheck', done: 'Readiness 200 OK', active: 'Probing container port...', idle: 'Waiting for image' },
    { id: 4, title: '4. Traefik Edge Cutover', done: 'Zero-downtime live', active: 'Swapping router rules...', idle: 'Pending TLS route' },
  ];

  const runtimeLogs = [
    `04:31:52.104 [INFO] Server listening on 0.0.0.0:${svc?.containerPort ?? 3000}`,
    `04:31:52.420 [INFO] Connected to pg-primary.ecommerce-core.internal:5432 (pool=10)`,
    `04:31:53.012 [INFO] GET /api/health 200 1.8ms`,
    `04:31:58.911 [INFO] POST /api/webhooks/stripe 200 14.2ms`,
    `04:32:04.229 [INFO] Metrics exporter serving /metrics`,
  ];

  const traefikLogs = [
    `level=info msg="Adding router ${deployment.serviceName}@docker" entryPoint=websecure`,
    `level=info msg="Rule Host(\`${deployment.url}\`) bound to TLS 1.3 resolver letsencrypt"`,
    `level=info msg="Middleware chain [rate-limit-api, compress-gzip, security-headers] attached"`,
    `level=info msg="Healthcheck ${svc?.healthPath ?? '/healthz'} -> UP (10.42.0.11:${svc?.containerPort ?? 3000})"`,
  ];

  const shownLogs =
    termTab === 'build' ? deployment.logs : termTab === 'stdout' ? runtimeLogs : traefikLogs;

  const copyLogs = async () => {
    try {
      await navigator.clipboard.writeText(shownLogs.join('\n'));
      onToast('Logs copied to clipboard');
    } catch {
      onToast('Logs ready to copy');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {deployment.serviceName}
            </h1>
            <StatusText status={`${deployment.status} · ${deployment.duration}`} />
            {deployment.previewLabel && (
              <span className="text-xs font-medium text-secondary">
                {deployment.previewLabel}
              </span>
            )}
          </div>
          <p className="text-xs font-mono text-ink-muted">
            {deployment.branch} @ {deployment.commitSha} · &quot;{deployment.commitMsg}&quot; · {deployment.nodeName}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={deployment.id}
            onChange={(e) => onSelectDeployment(e.target.value)}
            aria-label="Select deployment run"
            className="px-3 py-2 text-xs font-mono bg-surface border border-line rounded-[5px] text-ink"
          >
            {state.deployments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.serviceName} · {d.releaseTag} ({d.status})
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={() => onRollback(deployment.id)}>
            <RotateCcw className="w-3.5 h-3.5" />
            Rollback to a84f91c
          </Button>
          <Button variant="primary" size="sm" onClick={() => onRebuild(deployment.serviceName)}>
            <RefreshCw className="w-3.5 h-3.5" />
            Trigger rebuild
          </Button>
        </div>
      </div>

      {/* 4-Stage Pipeline Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {stages.map((st) => {
          const isDone = deployment.stage > st.id || (deployment.status === 'Ready' && deployment.stage >= st.id);
          const isActive = deployment.status === 'Building' && deployment.stage === st.id;
          const isFail = deployment.status === 'Failed' && deployment.stage === st.id;
          return (
            <div
              key={st.id}
              className={`rounded-[6px] border p-4 bg-surface space-y-1.5 ${
                isActive
                  ? 'border-secondary'
                  : isFail
                    ? 'border-rose-500'
                    : 'border-line'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${isActive ? 'text-secondary' : 'text-ink'}`}>
                  {st.title}
                </span>
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : isActive ? (
                  <Loader2 className="w-4 h-4 text-secondary animate-spin shrink-0" />
                ) : st.id === 4 ? (
                  <GitMerge className="w-4 h-4 text-ink-subtle shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-ink-subtle shrink-0" />
                )}
              </div>
              <p className="text-[11px] font-mono text-ink-muted">
                {isDone ? st.done : isActive ? st.active : isFail ? 'Stage failed — see logs' : st.idle}
              </p>
            </div>
          );
        })}
      </div>

      {/* Split Terminal & Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 rounded-[6px] overflow-hidden border border-line bg-terminal">
          <div className="px-4 py-2.5 bg-terminal-header border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4">
              {([
                ['build', 'Build logs'],
                ['stdout', 'Runtime stdout'],
                ['traefik', 'Traefik router'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTermTab(key)}
                  className={`text-xs font-medium pb-1 border-b-2 cursor-pointer whitespace-nowrap ${
                    termTab === key
                      ? 'border-accent text-white'
                      : 'border-transparent text-terminal-muted hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              onClick={copyLogs}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 text-terminal-ink hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
          </div>
          <div className="p-4 font-mono text-xs leading-relaxed space-y-1 max-h-[460px] overflow-y-auto">
            {shownLogs.map((line, i) => {
              const isWarn = line.includes('[WARN]');
              const isErr = line.includes('[ERROR]');
              const isHit = line.includes('[CACHE HIT]') || line.includes('succeeded') || line.includes('completed');
              return (
                <p
                  key={i}
                  className={
                    isErr
                      ? 'text-rose-400'
                      : isWarn
                        ? 'text-amber-300'
                        : isHit
                          ? 'text-emerald-300'
                          : 'text-terminal-ink'
                  }
                >
                  {line}
                </p>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">Deployment spec</h3>
              <span className="text-[11px] font-mono text-ink-subtle">BuildKit v0.16</span>
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Endpoint</dt>
                <dd className="font-mono text-secondary truncate">{deployment.url}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Target node</dt>
                <dd className="font-mono text-ink">{deployment.nodeName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Image tag</dt>
                <dd className="font-mono text-ink truncate">{deployment.imageTag}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Port mapping</dt>
                <dd className="font-mono text-ink">{deployment.portMapping}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">Container limits</h3>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                Within quota
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono tabular-nums">
                <span className="text-ink-muted">vCPU usage</span>
                <span className="text-ink">{svc?.cpuUsed ?? 1.4} / {svc?.cpuLimit ?? 2.0} vCPU</span>
              </div>
              <ProgressBar pct={((svc?.cpuUsed ?? 1.4) / (svc?.cpuLimit ?? 2.0)) * 100} />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono tabular-nums">
                <span className="text-ink-muted">Memory</span>
                <span className="text-ink">{svc?.memUsedMb ?? 840} MB / {svc?.memLimitMb ?? 2048} MB</span>
              </div>
              <ProgressBar pct={((svc?.memUsedMb ?? 840) / (svc?.memLimitMb ?? 2048)) * 100} tone="accent" />
            </div>
          </Card>

          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">Injected environment</h3>
              <span className="text-[11px] font-mono text-ink-subtle">6 keys</span>
            </div>
            <dl className="space-y-1.5 text-xs font-mono">
              <div className="flex justify-between">
                <dt className="text-ink-muted">NODE_ENV</dt>
                <dd className="text-ink">production</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">DATABASE_URL</dt>
                <dd className="text-ink-subtle">••••••••••</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">STRIPE_WEBHOOK_SECRET</dt>
                <dd className="text-ink-subtle">••••••••••</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
