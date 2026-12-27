import React, { useState } from 'react';
import {
  RotateCw,
  Rocket,
  TerminalSquare,
  Copy,
  Eye,
  EyeOff,
  RotateCcw,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ScaceState, ServiceItem } from '../../types/scace.ts';
import { Button, Card, StatusText, InputField, SelectField, ConfirmDialog } from '../ui/Primitives.tsx';

export function ServiceDetailView({
  service,
  state,
  onRestart,
  onRedeploy,
  onOpenLogs,
  onRollback,
  onUpdateService,
  onAddEnvVar,
  onDeleteEnvVar,
  onAddDomain,
  onRenewTls,
  onPurgeCache,
  onDeleteService,
  onToast,
}: {
  service: ServiceItem;
  state: ScaceState;
  onRestart: () => void;
  onRedeploy: () => void;
  onOpenLogs: (deployId?: string) => void;
  onRollback: (deployId: string) => void;
  onUpdateService: (patch: Partial<ServiceItem>) => void;
  onAddEnvVar: (key: string, value: string, scope: 'Runtime' | 'Build + Runtime') => void;
  onDeleteEnvVar: (envId: string) => void;
  onAddDomain: (hostname: string, targetService: string, nodeName: string) => void;
  onRenewTls: () => void;
  onPurgeCache: () => void;
  onDeleteService: () => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'overview' | 'env' | 'domains' | 'build' | 'settings'>('overview');
  const [reveal, setReveal] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [showAddEnv, setShowAddEnv] = useState(false);

  const [buildPack, setBuildPack] = useState(service.buildPack);
  const [rootDir, setRootDir] = useState(service.rootDir);
  const [buildCmd, setBuildCmd] = useState(service.buildCommand);
  const [startCmd, setStartCmd] = useState(service.startCommand);
  const [replicas, setReplicas] = useState(String(service.replicas));
  const [nodeName, setNodeName] = useState(service.nodeName);
  const [cpuLimit, setCpuLimit] = useState(String(service.cpuLimit));
  const [memLimit, setMemLimit] = useState(String(service.memLimitMb));
  const [healthPath, setHealthPath] = useState(service.healthPath);
  const [healthInterval, setHealthInterval] = useState(service.healthInterval);
  const [healthRetries, setHealthRetries] = useState(String(service.healthRetries));
  const [svcName, setSvcName] = useState(service.name);
  const [branch, setBranch] = useState(service.branch);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAddDomain, setShowAddDomain] = useState(false);
  const [newHostname, setNewHostname] = useState('');

  React.useEffect(() => {
    setBuildPack(service.buildPack);
    setRootDir(service.rootDir);
    setBuildCmd(service.buildCommand);
    setStartCmd(service.startCommand);
    setReplicas(String(service.replicas));
    setNodeName(service.nodeName);
    setCpuLimit(String(service.cpuLimit));
    setMemLimit(String(service.memLimitMb));
    setHealthPath(service.healthPath);
    setHealthInterval(service.healthInterval);
    setHealthRetries(String(service.healthRetries));
    setSvcName(service.name);
    setBranch(service.branch);
  }, [service]);

  const releases = state.deployments.filter((d) => d.serviceName === service.name);
  const serviceEnvs = state.envVars.filter((e) => e.level === 'service' && e.serviceName === service.name);
  const inheritedEnvs = state.envVars.filter((e) => e.level === 'project' && e.projectKey === service.projectKey);
  const serviceDomains = state.domains.filter((d) => d.targetService === service.name);
  const cpuPct = service.cpuLimit > 0 ? (service.cpuUsed / service.cpuLimit) * 100 : 0;

  const traefikLabels = [
    `traefik.enable=true`,
    `traefik.http.routers.${service.name}.rule=Host(\`${service.domain}\`)`,
    `traefik.http.routers.${service.name}.entrypoints=websecure`,
    `traefik.http.routers.${service.name}.tls.certresolver=letsencrypt`,
    `traefik.http.routers.${service.name}.middlewares=rate-limit-api,compress-gzip,security-headers`,
    `traefik.http.services.${service.name}.loadbalancer.server.port=${service.containerPort}`,
    `traefik.http.services.${service.name}.loadbalancer.healthcheck.path=${service.healthPath}`,
  ].join('\n');

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      onToast(`${label} copied to clipboard`);
    } catch {
      onToast(`Ready to copy ${label}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-ink">{service.name}</h1>
            <StatusText status={`${service.status} · ${service.replicas} replica${service.replicas > 1 ? 's' : ''}`} />
          </div>
          <p className="text-xs sm:text-sm font-mono text-ink-muted">
            <span className="text-secondary">https://{service.domain}</span>
            <span className="mx-2 text-ink-subtle">·</span>
            {service.repo} ({service.branch} @ {service.commitSha})
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="secondary" size="sm" onClick={() => onOpenLogs(releases[0]?.id)}>
            <TerminalSquare className="w-3.5 h-3.5" />
            Live logs
          </Button>
          <Button variant="secondary" size="sm" onClick={onRestart}>
            <RotateCw className="w-3.5 h-3.5" />
            Restart
          </Button>
          <Button variant="primary" size="sm" onClick={onRedeploy}>
            <Rocket className="w-3.5 h-3.5" />
            Redeploy
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-line overflow-x-auto">
        {([
          ['overview', 'Overview & deployments'],
          ['env', 'Environment & secrets'],
          ['domains', 'Domains & Traefik'],
          ['build', 'Build & resources'],
          ['settings', 'Settings & danger'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`pb-3 text-xs sm:text-sm font-medium whitespace-nowrap border-b-2 -mb-px cursor-pointer ${
              tab === key
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-5 space-y-1">
              <p className="text-xs text-ink-muted">Container telemetry</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-ink">
                {cpuPct.toFixed(1)}% CPU · {service.memUsedMb} MB
              </p>
              <p className="text-xs font-mono text-ink-subtle">
                {service.nodeName} · Uptime {service.uptime}
              </p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-ink-muted">Build configuration</p>
              <p className="text-xl font-semibold text-ink">{service.buildPack}</p>
              <p className="text-xs font-mono text-ink-subtle">
                Port {service.containerPort} → 443 · Health {service.healthPath}
              </p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-ink-muted">Auto-deploy &amp; previews</p>
              <p className="text-xl font-semibold text-emerald-700 dark:text-emerald-400">
                {service.autoDeploy ? `Enabled on ${service.branch}` : 'Manual trigger'}
              </p>
              <p className="text-xs font-mono text-ink-subtle">
                {service.prPreviews ? 'PR preview URLs active' : 'PR previews disabled'}
              </p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                    <th className="py-2.5 px-5">Release</th>
                    <th className="py-2.5 px-4">Commit</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Duration</th>
                    <th className="py-2.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {releases.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-muted">
                        No releases recorded yet. Click Redeploy to create the first release.
                      </td>
                    </tr>
                  ) : (
                    releases.map((rel, idx) => (
                      <tr key={rel.id} className="hover:bg-surface-low/40">
                        <td className="py-3 px-5 font-mono font-semibold text-ink">
                          {rel.releaseTag} {idx === 0 ? '(Current)' : ''}
                        </td>
                        <td className="py-3 px-4 font-mono text-ink-muted">
                          {rel.commitSha} · {rel.commitMsg}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={idx === 0 && rel.status === 'Ready' ? 'Active' : rel.status} />
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-ink-muted">
                          {rel.duration}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {idx === 0 ? (
                            <Button variant="secondary" size="sm" onClick={() => onOpenLogs(rel.id)}>
                              View logs
                            </Button>
                          ) : (
                            <Button variant="secondary" size="sm" onClick={() => onRollback(rel.id)}>
                              <RotateCcw className="w-3.5 h-3.5" />
                              Rollback
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'env' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">
              Service-scoped variables override inherited project keys at runtime.
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setReveal((v) => !v)}>
                {reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {reveal ? 'Hide secrets' : 'Reveal secrets'}
              </Button>
              <Button variant="primary" size="sm" onClick={() => setShowAddEnv((v) => !v)}>
                <Plus className="w-3.5 h-3.5" />
                Add secret
              </Button>
            </div>
          </div>

          {showAddEnv && (
            <Card className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <InputField
                label="Key"
                placeholder="WEBHOOK_SIGNING_KEY"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase())}
              />
              <InputField
                label="Value"
                placeholder="whsec_..."
                value={newVal}
                onChange={(e) => setNewVal(e.target.value)}
              />
              <Button
                variant="primary"
                onClick={() => {
                  if (!newKey.trim()) return;
                  onAddEnvVar(newKey.trim(), newVal, 'Runtime');
                  setNewKey('');
                  setNewVal('');
                  setShowAddEnv(false);
                }}
              >
                Save secret
              </Button>
            </Card>
          )}

          <Card className="overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                  <th className="py-2.5 px-5">Key</th>
                  <th className="py-2.5 px-4">Value</th>
                  <th className="py-2.5 px-4">Scope</th>
                  <th className="py-2.5 px-5 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {serviceEnvs.map((env) => (
                  <tr key={env.id}>
                    <td className="py-3 px-5 font-mono font-semibold text-ink">{env.keyName}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">
                      {reveal ? env.secretValue : env.valueMasked}
                    </td>
                    <td className="py-3 px-4 text-ink-muted">{env.scope}</td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                      <span className="font-mono text-ink-subtle">{env.updatedLabel}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${env.keyName}`}
                        onClick={() => onDeleteEnvVar(env.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="p-4 space-y-2">
            <p className="text-xs font-medium text-ink">Inherited from project vault</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-secondary">
              {inheritedEnvs.map((e) => (
                <span key={e.id}>{e.keyName}</span>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'domains' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Custom domains &amp; redirects</h3>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={onRenewTls}>
                  Renew TLS
                </Button>
                <Button variant="primary" size="sm" onClick={() => setShowAddDomain((v) => !v)}>
                  <Plus className="w-3.5 h-3.5" />
                  Add domain
                </Button>
              </div>
            </div>
            {showAddDomain && (
              <div className="px-5 py-3.5 border-b border-line bg-surface-low/50 flex flex-wrap items-end gap-2">
                <InputField
                  label="Hostname"
                  placeholder={`app-${service.name}.scace.dev`}
                  value={newHostname}
                  onChange={(e) => setNewHostname(e.target.value)}
                  className="flex-1 min-w-[220px]"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!newHostname.trim()) return;
                    onAddDomain(newHostname.trim(), service.name, service.nodeName);
                    setNewHostname('');
                    setShowAddDomain(false);
                  }}
                >
                  Attach domain
                </Button>
              </div>
            )}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                  <th className="py-2.5 px-5">Hostname</th>
                  <th className="py-2.5 px-4">TLS</th>
                  <th className="py-2.5 px-4">Routing</th>
                  <th className="py-2.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {serviceDomains.length === 0 ? (
                  <tr>
                    <td className="py-3 px-5 font-mono text-secondary">{service.domain}</td>
                    <td className="py-3 px-4 text-ink-muted">TLS 1.3 Valid</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">→ :{service.containerPort}</td>
                    <td className="py-3 px-5 text-right"><StatusText status="200 OK" /></td>
                  </tr>
                ) : (
                  serviceDomains.map((dom) => (
                    <tr key={dom.id}>
                      <td className="py-3 px-5 font-mono text-secondary">{dom.hostname}</td>
                      <td className="py-3 px-4 text-ink-muted">{dom.tlsStatus}</td>
                      <td className="py-3 px-4 font-mono text-ink-muted">
                        {dom.redirectTarget ? `301 → ${dom.redirectTarget}` : `→ :${service.containerPort}`}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <StatusText status={dom.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>

          <Card className="p-4 space-y-2">
            <h3 className="text-sm font-semibold text-ink">Active Traefik middlewares</h3>
            <p className="text-xs font-mono text-ink-muted">
              rate-limit-api (250 rps) · compress-gzip · security-headers (HSTS, nosniff)
            </p>
          </Card>

          <div className="rounded-[6px] overflow-hidden border border-line bg-terminal">
            <div className="px-4 py-2.5 bg-terminal-header border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-mono text-terminal-muted">Generated Traefik router labels</span>
              <button
                onClick={() => copyText(traefikLabels, 'Traefik labels')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 text-terminal-ink hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
            </div>
            <pre className="p-4 text-xs font-mono text-terminal-ink overflow-x-auto leading-relaxed">
              {traefikLabels}
            </pre>
          </div>
        </div>
      )}

      {tab === 'build' && (
        <div className="space-y-4">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">Build pipeline &amp; commands</h3>
              <span className="text-xs font-mono text-ink-subtle">{service.buildPack}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SelectField
                label="Build pack"
                value={buildPack}
                onChange={(e) => setBuildPack(e.target.value)}
              >
                <option value="Nixpacks (Go 1.23)">Nixpacks (Auto-detect)</option>
                <option value="Dockerfile">Dockerfile</option>
                <option value="Docker Compose">Docker Compose</option>
                <option value="Static / Vite / Astro">Static / Vite / Astro</option>
              </SelectField>
              <InputField
                label="Root directory"
                value={rootDir}
                onChange={(e) => setRootDir(e.target.value)}
              />
              <InputField
                label="Build command"
                value={buildCmd}
                onChange={(e) => setBuildCmd(e.target.value)}
                className="font-mono"
              />
              <InputField
                label="Start command"
                value={startCmd}
                onChange={(e) => setStartCmd(e.target.value)}
                className="font-mono"
              />
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-6 space-y-4">
              <h3 className="text-base font-semibold text-ink">Compute limits &amp; replicas</h3>
              <div className="grid grid-cols-2 gap-4">
                <InputField
                  label="Replicas"
                  type="number"
                  min={1}
                  max={16}
                  value={replicas}
                  onChange={(e) => setReplicas(e.target.value)}
                />
                <SelectField
                  label="Target node"
                  value={nodeName}
                  onChange={(e) => setNodeName(e.target.value)}
                >
                  {state.nodes.map((n) => (
                    <option key={n.id} value={n.name}>
                      {n.name}
                    </option>
                  ))}
                </SelectField>
                <InputField
                  label="CPU limit (vCPU)"
                  type="number"
                  step="0.5"
                  value={cpuLimit}
                  onChange={(e) => setCpuLimit(e.target.value)}
                />
                <InputField
                  label="Memory limit (MB)"
                  type="number"
                  step="128"
                  value={memLimit}
                  onChange={(e) => setMemLimit(e.target.value)}
                />
              </div>
            </Card>

            <Card className="p-6 space-y-4">
              <h3 className="text-base font-semibold text-ink">Healthcheck &amp; rolling deploy</h3>
              <InputField
                label="HTTP readiness path"
                value={healthPath}
                onChange={(e) => setHealthPath(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-4">
                <InputField
                  label="Interval / Timeout"
                  value={healthInterval}
                  onChange={(e) => setHealthInterval(e.target.value)}
                />
                <InputField
                  label="Retries before unhealthy"
                  type="number"
                  value={healthRetries}
                  onChange={(e) => setHealthRetries(e.target.value)}
                />
              </div>
            </Card>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setBuildPack(service.buildPack);
                setRootDir(service.rootDir);
                setBuildCmd(service.buildCommand);
                setStartCmd(service.startCommand);
                setReplicas(String(service.replicas));
                setCpuLimit(String(service.cpuLimit));
                setMemLimit(String(service.memLimitMb));
                onToast('Reset form to active values');
              }}
            >
              Reset defaults
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                onUpdateService({
                  buildPack,
                  rootDir,
                  buildCommand: buildCmd,
                  startCommand: startCmd,
                  replicas: Number(replicas) || 1,
                  nodeName,
                  cpuLimit: Number(cpuLimit) || 1,
                  memLimitMb: Number(memLimit) || 1024,
                  healthPath,
                  healthInterval,
                  healthRetries: Number(healthRetries) || 3,
                })
              }
            >
              Save &amp; apply limits
            </Button>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-4">
          <Card className="p-6 space-y-4">
            <h3 className="text-base font-semibold text-ink">Service configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField label="Service name" value={svcName} onChange={(e) => setSvcName(e.target.value)} />
              <InputField label="Production Git branch" value={branch} onChange={(e) => setBranch(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink">Deploy webhook URL</span>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={`https://console.scace.dev${service.webhookPath}`}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-surface-low border border-line rounded-[5px] text-ink-muted"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => copyText(`https://console.scace.dev${service.webhookPath}`, 'Webhook URL')}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </Button>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onUpdateService({ name: svcName, branch })}
              >
                Save settings
              </Button>
            </div>
          </Card>

          <Card className="p-6 border-rose-300 dark:border-rose-900/80 space-y-3">
            <h3 className="text-base font-semibold text-rose-700 dark:text-rose-400">Danger zone</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={onPurgeCache}>
                Purge cache
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onUpdateService({ status: service.status === 'Paused' ? 'Ready' : 'Paused' })}
              >
                {service.status === 'Paused' ? 'Start containers' : 'Stop containers'}
              </Button>
              <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="w-3.5 h-3.5" />
                Delete service
              </Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${service.name}?`}
        message="This stops all running replicas and removes the Traefik route for this service."
        confirmLabel="Delete service"
        onConfirm={onDeleteService}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
