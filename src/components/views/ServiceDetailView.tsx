import React, { useEffect, useState } from 'react';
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
  Pencil,
  Check,
  X,
  Upload,
  PauseCircle,
  PlayCircle,
  Zap,
} from 'lucide-react';
import type { EnvVarItem, ScaceState, ServiceItem } from '../../types/scace.ts';
import { Button, Card, StatusText, InputField, SelectField, ConfirmDialog } from '../ui/Primitives.tsx';

const AVAILABLE_MIDDLEWARES = [
  { id: 'rate-limit-api', label: 'Rate limit (250 rps)' },
  { id: 'compress-gzip', label: 'Gzip compression' },
  { id: 'compress-brotli', label: 'Brotli compression' },
  { id: 'security-headers', label: 'Security headers (HSTS)' },
  { id: 'force-https', label: 'Force HTTPS redirect' },
  { id: 'cors-allow', label: 'CORS headers' },
];

export function ServiceDetailView({
  service,
  state,
  onRestart,
  onRedeploy,
  onOpenLogs,
  onRollback,
  onUpdateService,
  onAddEnvVar,
  onUpdateEnvVar,
  onDeleteEnvVar,
  onBulkImportEnv,
  onAddDomain,
  onDeleteDomain,
  onRenewTls,
  onPurgeCache,
  onDeleteService,
  onToast,
}: {
  service: ServiceItem;
  state: ScaceState;
  onRestart: () => void;
  onRedeploy: (opts?: { noCache?: boolean }) => void;
  onOpenLogs: (deployId?: string) => void;
  onRollback: (deployId: string) => void;
  onUpdateService: (patch: Partial<ServiceItem>) => void;
  onAddEnvVar: (key: string, value: string, scope: 'Runtime' | 'Build + Runtime') => void;
  onUpdateEnvVar: (
    envId: string,
    patch: Partial<Pick<EnvVarItem, 'keyName' | 'secretValue' | 'scope'>>,
  ) => void;
  onDeleteEnvVar: (envId: string) => void;
  onBulkImportEnv: (raw: string) => void;
  onAddDomain: (hostname: string, targetService: string, nodeName: string, redirectTarget?: string) => void;
  onDeleteDomain: (domainId: string) => void;
  onRenewTls: () => void;
  onPurgeCache: () => void;
  onDeleteService: () => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'overview' | 'env' | 'domains' | 'build' | 'settings'>('overview');
  const [reveal, setReveal] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [newScope, setNewScope] = useState<'Runtime' | 'Build + Runtime'>('Runtime');
  const [showAddEnv, setShowAddEnv] = useState(false);
  const [showBulkEnv, setShowBulkEnv] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const [editingEnvId, setEditingEnvId] = useState<string | null>(null);
  const [editEnvKey, setEditEnvKey] = useState('');
  const [editEnvVal, setEditEnvVal] = useState('');
  const [editEnvScope, setEditEnvScope] = useState<'Runtime' | 'Build + Runtime'>('Runtime');

  // Build & Docker paths state
  const [buildPack, setBuildPack] = useState(service.buildPack);
  const [rootDir, setRootDir] = useState(service.rootDir);
  const [dockerfilePath, setDockerfilePath] = useState(service.dockerfilePath || './Dockerfile');
  const [composePath, setComposePath] = useState(service.composePath || './docker-compose.yml');
  const [composeYaml, setComposeYaml] = useState(service.composeYaml || '');
  const [imageTag, setImageTag] = useState(service.imageTag);
  const [registryUrl, setRegistryUrl] = useState(service.registryUrl || '');
  const [installCmd, setInstallCmd] = useState(service.installCommand || '');
  const [buildCmd, setBuildCmd] = useState(service.buildCommand);
  const [startCmd, setStartCmd] = useState(service.startCommand);
  const [watchPaths, setWatchPaths] = useState(service.watchPaths || '');
  const [containerPort, setContainerPort] = useState(String(service.containerPort));

  // Resources & healthcheck state
  const [replicas, setReplicas] = useState(String(service.replicas));
  const [nodeName, setNodeName] = useState(service.nodeName);
  const [cpuLimit, setCpuLimit] = useState(String(service.cpuLimit));
  const [memLimit, setMemLimit] = useState(String(service.memLimitMb));
  const [memRes, setMemRes] = useState(String(service.memReservationMb ?? Math.round(service.memLimitMb / 2)));
  const [restartPolicy, setRestartPolicy] = useState<'unless-stopped' | 'always' | 'on-failure' | 'no'>(
    service.restartPolicy || 'unless-stopped',
  );
  const [healthPath, setHealthPath] = useState(service.healthPath);
  const [healthInterval, setHealthInterval] = useState(service.healthInterval);
  const [healthRetries, setHealthRetries] = useState(String(service.healthRetries));
  const [gracePeriod, setGracePeriod] = useState(String(service.gracePeriodSec ?? 30));

  // General settings state
  const [svcName, setSvcName] = useState(service.name);
  const [svcRepo, setSvcRepo] = useState(service.repo);
  const [branch, setBranch] = useState(service.branch);
  const [projectKey, setProjectKey] = useState(service.projectKey);
  const [autoDeploy, setAutoDeploy] = useState(service.autoDeploy);
  const [prPreviews, setPrPreviews] = useState(service.prPreviews);
  const [rollingDeploy, setRollingDeploy] = useState(service.rollingDeploy ?? true);

  // Domains & Traefik state
  const [showAddDomain, setShowAddDomain] = useState(false);
  const [newHostname, setNewHostname] = useState('');
  const [newRedirect, setNewRedirect] = useState('');
  const [middlewares, setMiddlewares] = useState<string[]>(
    service.traefikMiddlewares || ['rate-limit-api', 'compress-gzip', 'security-headers', 'force-https'],
  );

  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setBuildPack(service.buildPack);
    setRootDir(service.rootDir);
    setDockerfilePath(service.dockerfilePath || './Dockerfile');
    setComposePath(service.composePath || './docker-compose.yml');
    setComposeYaml(service.composeYaml || '');
    setImageTag(service.imageTag);
    setRegistryUrl(service.registryUrl || '');
    setInstallCmd(service.installCommand || '');
    setBuildCmd(service.buildCommand);
    setStartCmd(service.startCommand);
    setWatchPaths(service.watchPaths || '');
    setContainerPort(String(service.containerPort));
    setReplicas(String(service.replicas));
    setNodeName(service.nodeName);
    setCpuLimit(String(service.cpuLimit));
    setMemLimit(String(service.memLimitMb));
    setMemRes(String(service.memReservationMb ?? Math.round(service.memLimitMb / 2)));
    setRestartPolicy(service.restartPolicy || 'unless-stopped');
    setHealthPath(service.healthPath);
    setHealthInterval(service.healthInterval);
    setHealthRetries(String(service.healthRetries));
    setGracePeriod(String(service.gracePeriodSec ?? 30));
    setSvcName(service.name);
    setSvcRepo(service.repo);
    setBranch(service.branch);
    setProjectKey(service.projectKey);
    setAutoDeploy(service.autoDeploy);
    setPrPreviews(service.prPreviews);
    setRollingDeploy(service.rollingDeploy ?? true);
    setMiddlewares(
      service.traefikMiddlewares || ['rate-limit-api', 'compress-gzip', 'security-headers', 'force-https'],
    );
  }, [service]);

  const releases = state.deployments.filter((d) => d.serviceName === service.name);
  const serviceEnvs = state.envVars.filter((e) => e.level === 'service' && e.serviceName === service.name);
  const inheritedEnvs = state.envVars.filter((e) => e.level === 'project' && e.projectKey === service.projectKey);
  const serviceDomains = state.domains.filter((d) => d.targetService === service.name);
  const cpuPct = service.cpuLimit > 0 ? (service.cpuUsed / service.cpuLimit) * 100 : 0;

  const activeMw = middlewares.length > 0 ? middlewares.join(',') : 'none';
  const traefikLabels = [
    `traefik.enable=true`,
    `traefik.http.routers.${service.name}.rule=Host(\`${service.domain}\`)`,
    `traefik.http.routers.${service.name}.entrypoints=websecure`,
    `traefik.http.routers.${service.name}.tls.certresolver=letsencrypt`,
    `traefik.http.routers.${service.name}.middlewares=${activeMw}`,
    `traefik.http.services.${service.name}.loadbalancer.server.port=${service.containerPort}`,
    `traefik.http.services.${service.name}.loadbalancer.healthcheck.path=${service.healthPath}`,
  ].join('\n');

  const toggleMiddleware = (id: string) => {
    const next = middlewares.includes(id)
      ? middlewares.filter((m) => m !== id)
      : [...middlewares, id];
    setMiddlewares(next);
    onUpdateService({ traefikMiddlewares: next });
  };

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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onUpdateService({ status: service.status === 'Paused' ? 'Ready' : 'Paused' })}
          >
            {service.status === 'Paused' ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
            {service.status === 'Paused' ? 'Start' : 'Stop'}
          </Button>
          <Button variant="secondary" size="sm" onClick={onRestart}>
            <RotateCw className="w-3.5 h-3.5" />
            Restart
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onRedeploy({ noCache: true })}>
            Rebuild (no cache)
          </Button>
          <Button variant="primary" size="sm" onClick={() => onRedeploy()}>
            <Rocket className="w-3.5 h-3.5" />
            Redeploy
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-line overflow-x-auto">
        {([
          ['overview', 'Overview & deployments'],
          ['env', `Environment & secrets (${serviceEnvs.length})`],
          ['domains', `Domains & Traefik (${Math.max(1, serviceDomains.length)})`],
          ['build', 'Build & Docker paths'],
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
              <p className="text-xs text-ink-muted">Build &amp; source</p>
              <p className="text-xl font-semibold text-ink">{service.buildPack}</p>
              <p className="text-xs font-mono text-ink-subtle truncate">
                {service.composePath
                  ? service.composePath
                  : service.dockerfilePath
                    ? service.dockerfilePath
                    : `Port ${service.containerPort} → 443 · Health ${service.healthPath}`}
              </p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-ink-muted">Auto-deploy &amp; previews</p>
              <p className={`text-xl font-semibold ${service.autoDeploy ? 'text-emerald-700 dark:text-emerald-400' : 'text-ink-muted'}`}>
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
                        <td className="py-3 px-5 text-right whitespace-nowrap space-x-1">
                          <Button variant="secondary" size="sm" onClick={() => onOpenLogs(rel.id)}>
                            View logs
                          </Button>
                          {idx > 0 && (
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
              Service-scoped variables override inherited project keys at runtime. Edit any secret inline.
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="secondary" size="sm" onClick={() => setReveal((v) => !v)}>
                {reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {reveal ? 'Hide' : 'Reveal'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowBulkEnv((v) => !v)}>
                <Upload className="w-3.5 h-3.5" />
                Bulk .env
              </Button>
              <Button variant="primary" size="sm" onClick={() => setShowAddEnv((v) => !v)}>
                <Plus className="w-3.5 h-3.5" />
                Add secret
              </Button>
            </div>
          </div>

          {showAddEnv && (
            <Card className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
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
              <SelectField
                label="Scope"
                value={newScope}
                onChange={(e) => setNewScope(e.target.value as 'Runtime' | 'Build + Runtime')}
              >
                <option value="Runtime">Runtime</option>
                <option value="Build + Runtime">Build + Runtime</option>
              </SelectField>
              <Button
                variant="primary"
                onClick={() => {
                  if (!newKey.trim()) return;
                  onAddEnvVar(newKey.trim(), newVal, newScope);
                  setNewKey('');
                  setNewVal('');
                  setShowAddEnv(false);
                }}
              >
                Save secret
              </Button>
            </Card>
          )}

          {showBulkEnv && (
            <Card className="p-4 space-y-3">
              <p className="text-xs font-medium text-ink">Paste .env entries (KEY=VALUE per line)</p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'API_TIMEOUT_MS=5000\nENABLE_DEBUG=false'}
                className="w-full p-3 rounded-[5px] bg-terminal text-terminal-ink font-mono text-xs border border-line outline-none"
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowBulkEnv(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onBulkImportEnv(bulkText);
                    setBulkText('');
                    setShowBulkEnv(false);
                  }}
                >
                  Import keys
                </Button>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                    <th className="py-2.5 px-5">Key</th>
                    <th className="py-2.5 px-4">Value</th>
                    <th className="py-2.5 px-4">Scope</th>
                    <th className="py-2.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {serviceEnvs.map((env) => {
                    const isEditing = editingEnvId === env.id;
                    return (
                      <tr key={env.id}>
                        <td className="py-3 px-5 font-mono font-semibold text-ink">
                          {isEditing ? (
                            <input
                              value={editEnvKey}
                              onChange={(e) => setEditEnvKey(e.target.value.toUpperCase())}
                              className="w-full min-w-[130px] px-2 py-1 text-xs font-mono bg-canvas border border-line rounded-[4px] text-ink outline-none focus:border-secondary"
                            />
                          ) : (
                            env.keyName
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-ink-muted">
                          {isEditing ? (
                            <input
                              value={editEnvVal}
                              onChange={(e) => setEditEnvVal(e.target.value)}
                              className="w-full min-w-[160px] px-2 py-1 text-xs font-mono bg-canvas border border-line rounded-[4px] text-ink outline-none focus:border-secondary"
                            />
                          ) : reveal ? (
                            env.secretValue
                          ) : (
                            env.valueMasked
                          )}
                        </td>
                        <td className="py-3 px-4 text-ink-muted">
                          {isEditing ? (
                            <select
                              value={editEnvScope}
                              onChange={(e) => setEditEnvScope(e.target.value as 'Runtime' | 'Build + Runtime')}
                              className="px-2 py-1 text-xs bg-canvas border border-line rounded-[4px] text-ink"
                            >
                              <option value="Runtime">Runtime</option>
                              <option value="Build + Runtime">Build + Runtime</option>
                            </select>
                          ) : (
                            env.scope
                          )}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap space-x-1">
                          {isEditing ? (
                            <>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  if (!editEnvKey.trim()) return;
                                  onUpdateEnvVar(env.id, {
                                    keyName: editEnvKey.trim().toUpperCase(),
                                    secretValue: editEnvVal,
                                    scope: editEnvScope,
                                  });
                                  setEditingEnvId(null);
                                }}
                              >
                                <Check className="w-3.5 h-3.5" />
                                Save
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setEditingEnvId(null)}>
                                <X className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <span className="font-mono text-ink-subtle mr-1">{env.updatedLabel}</span>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${env.keyName}`}
                                onClick={() => {
                                  setEditingEnvId(env.id);
                                  setEditEnvKey(env.keyName);
                                  setEditEnvVal(env.secretValue);
                                  setEditEnvScope(env.scope);
                                }}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Copy ${env.keyName}`}
                                onClick={() => copyText(env.secretValue, env.keyName)}
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${env.keyName}`}
                                onClick={() => onDeleteEnvVar(env.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-ink">Inherited from project vault</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-secondary">
                {inheritedEnvs.length > 0 ? (
                  inheritedEnvs.map((e) => <span key={e.id}>{e.keyName}</span>)
                ) : (
                  <span className="text-ink-subtle font-sans">No inherited project variables</span>
                )}
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onRedeploy()}>
              <Rocket className="w-3.5 h-3.5" />
              Apply &amp; redeploy
            </Button>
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
              <div className="px-5 py-3.5 border-b border-line bg-surface-low/50 grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
                <InputField
                  label="Hostname"
                  placeholder={`app-${service.name}.scace.dev`}
                  value={newHostname}
                  onChange={(e) => setNewHostname(e.target.value)}
                  className="md:col-span-2"
                />
                <InputField
                  label="301 redirect target (optional)"
                  placeholder="https://example.com"
                  value={newRedirect}
                  onChange={(e) => setNewRedirect(e.target.value)}
                  className="md:col-span-2"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!newHostname.trim()) return;
                    onAddDomain(newHostname.trim(), service.name, service.nodeName, newRedirect.trim() || undefined);
                    setNewHostname('');
                    setNewRedirect('');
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
                  <th className="py-2.5 px-5 text-right">Status &amp; actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {serviceDomains.length === 0 ? (
                  <tr>
                    <td className="py-3 px-5 font-mono text-secondary">{service.domain}</td>
                    <td className="py-3 px-4 text-ink-muted">TLS 1.3 Valid</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">→ :{service.containerPort}</td>
                    <td className="py-3 px-5 text-right">
                      <StatusText status="200 OK" />
                    </td>
                  </tr>
                ) : (
                  serviceDomains.map((dom) => (
                    <tr key={dom.id}>
                      <td className="py-3 px-5 font-mono text-secondary">{dom.hostname}</td>
                      <td className="py-3 px-4 text-ink-muted">{dom.tlsStatus}</td>
                      <td className="py-3 px-4 font-mono text-ink-muted">
                        {dom.redirectTarget ? `301 → ${dom.redirectTarget}` : `→ :${service.containerPort}`}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                        <StatusText status={dom.status} />
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${dom.hostname}`}
                          onClick={() => onDeleteDomain(dom.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-ink">Traefik middlewares</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {AVAILABLE_MIDDLEWARES.map((mw) => {
                const enabled = middlewares.includes(mw.id);
                return (
                  <label
                    key={mw.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[5px] border text-xs cursor-pointer ${
                      enabled ? 'border-secondary bg-secondary-soft/60 text-ink' : 'border-line bg-canvas text-ink-muted'
                    }`}
                  >
                    <span>{mw.label}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleMiddleware(mw.id)}
                      className="accent-accent"
                    />
                  </label>
                );
              })}
            </div>
          </Card>

          <div className="rounded-[6px] overflow-hidden border border-line bg-terminal">
            <div className="px-4 py-2.5 bg-terminal-header border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-mono text-terminal-muted">Generated Traefik router labels</span>
              <button
                onClick={() => copyText(traefikLabels, 'Traefik labels')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[4px] border border-slate-700 text-terminal-ink hover:bg-slate-800 cursor-pointer"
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
              <h3 className="text-base font-semibold text-ink">Build pipeline &amp; Docker paths</h3>
              <span className="text-xs font-mono text-ink-subtle">{buildPack}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SelectField label="Build pack / strategy" value={buildPack} onChange={(e) => setBuildPack(e.target.value)}>
                <option value="Nixpacks (Go 1.23)">Nixpacks (Auto-detect)</option>
                <option value="Nixpacks">Nixpacks</option>
                <option value="Dockerfile">Dockerfile</option>
                <option value="Docker Compose">Docker Compose</option>
                <option value="Docker Image">Docker Image</option>
                <option value="Static / Vite / Astro">Static / Vite / Astro</option>
              </SelectField>
              <InputField
                label="Root directory / build context"
                value={rootDir}
                onChange={(e) => setRootDir(e.target.value)}
                placeholder="/"
                className="font-mono"
              />
              <InputField
                label="Dockerfile path"
                value={dockerfilePath}
                onChange={(e) => setDockerfilePath(e.target.value)}
                placeholder="./Dockerfile"
                helper="Used when building from a Dockerfile"
                className="font-mono"
              />
              <InputField
                label="Docker Compose file path"
                value={composePath}
                onChange={(e) => setComposePath(e.target.value)}
                placeholder="./docker-compose.yml"
                helper="Used when deploying a Compose stack"
                className="font-mono"
              />
              <InputField
                label="Docker image path / tag"
                value={imageTag}
                onChange={(e) => setImageTag(e.target.value)}
                placeholder="ghcr.io/org/service:latest"
                className="font-mono"
              />
              <InputField
                label="Container registry host"
                value={registryUrl}
                onChange={(e) => setRegistryUrl(e.target.value)}
                placeholder="ghcr.io / docker.io"
                className="font-mono"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <InputField
                label="Install command"
                value={installCmd}
                onChange={(e) => setInstallCmd(e.target.value)}
                placeholder="pnpm install --frozen-lockfile"
                className="font-mono"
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField
                label="Watch paths (comma-separated)"
                value={watchPaths}
                onChange={(e) => setWatchPaths(e.target.value)}
                placeholder="apps/api/**, packages/shared/**"
                className="font-mono"
              />
              <InputField
                label="Exposed container port"
                type="number"
                value={containerPort}
                onChange={(e) => setContainerPort(e.target.value)}
              />
            </div>

            {buildPack === 'Docker Compose' && (
              <label className="block space-y-1.5 pt-2">
                <span className="block text-xs font-medium text-ink">Inline Docker Compose YAML</span>
                <textarea
                  rows={8}
                  value={composeYaml}
                  onChange={(e) => setComposeYaml(e.target.value)}
                  placeholder={'services:\n  app:\n    image: nginx:alpine\n    ports:\n      - "80:80"'}
                  spellCheck={false}
                  className="w-full p-3 rounded-[5px] bg-terminal text-terminal-ink font-mono text-xs border border-line outline-none"
                />
              </label>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-6 space-y-4">
              <h3 className="text-base font-semibold text-ink">Compute limits &amp; placement</h3>
              <div className="grid grid-cols-2 gap-4">
                <InputField label="Replicas" type="number" min={1} max={32} value={replicas} onChange={(e) => setReplicas(e.target.value)} />
                <SelectField label="Target node" value={nodeName} onChange={(e) => setNodeName(e.target.value)}>
                  {state.nodes.map((n) => (
                    <option key={n.id} value={n.name}>
                      {n.name}
                    </option>
                  ))}
                </SelectField>
                <InputField label="CPU limit (vCPU)" type="number" step="0.5" value={cpuLimit} onChange={(e) => setCpuLimit(e.target.value)} />
                <InputField label="Memory limit (MB)" type="number" step="128" value={memLimit} onChange={(e) => setMemLimit(e.target.value)} />
                <InputField label="Memory reservation (MB)" type="number" step="128" value={memRes} onChange={(e) => setMemRes(e.target.value)} />
                <SelectField
                  label="Restart policy"
                  value={restartPolicy}
                  onChange={(e) => setRestartPolicy(e.target.value as 'unless-stopped' | 'always' | 'on-failure' | 'no')}
                >
                  <option value="unless-stopped">unless-stopped</option>
                  <option value="always">always</option>
                  <option value="on-failure">on-failure</option>
                  <option value="no">no</option>
                </SelectField>
              </div>
            </Card>

            <Card className="p-6 space-y-4">
              <h3 className="text-base font-semibold text-ink">Healthcheck &amp; rolling deploy</h3>
              <InputField label="HTTP / TCP readiness path" value={healthPath} onChange={(e) => setHealthPath(e.target.value)} />
              <div className="grid grid-cols-3 gap-3">
                <InputField label="Interval / Timeout" value={healthInterval} onChange={(e) => setHealthInterval(e.target.value)} />
                <InputField label="Retries" type="number" value={healthRetries} onChange={(e) => setHealthRetries(e.target.value)} />
                <InputField label="Grace period (s)" type="number" value={gracePeriod} onChange={(e) => setGracePeriod(e.target.value)} />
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
                setDockerfilePath(service.dockerfilePath || './Dockerfile');
                setComposePath(service.composePath || './docker-compose.yml');
                setComposeYaml(service.composeYaml || '');
                setImageTag(service.imageTag);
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
                  dockerfilePath: dockerfilePath.trim() || undefined,
                  composePath: composePath.trim() || undefined,
                  composeYaml: buildPack === 'Docker Compose' ? composeYaml : service.composeYaml,
                  imageTag: imageTag.trim() || service.imageTag,
                  registryUrl: registryUrl.trim() || undefined,
                  installCommand: installCmd.trim() || undefined,
                  buildCommand: buildCmd,
                  startCommand: startCmd,
                  watchPaths: watchPaths.trim() || undefined,
                  containerPort: Number(containerPort) || service.containerPort,
                  replicas: Number(replicas) || 1,
                  nodeName,
                  cpuLimit: Number(cpuLimit) || 1,
                  memLimitMb: Number(memLimit) || 1024,
                  memReservationMb: Number(memRes) || 512,
                  restartPolicy,
                  healthPath,
                  healthInterval,
                  healthRetries: Number(healthRetries) || 3,
                  gracePeriodSec: Number(gracePeriod) || 30,
                })
              }
            >
              Save &amp; apply build config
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
              <SelectField label="Project" value={projectKey} onChange={(e) => setProjectKey(e.target.value)}>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.slug}
                  </option>
                ))}
              </SelectField>
              <InputField label="Source repository / image" value={svcRepo} onChange={(e) => setSvcRepo(e.target.value)} className="font-mono" />
              <InputField label="Production Git branch / tag" value={branch} onChange={(e) => setBranch(e.target.value)} className="font-mono" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[5px] border border-line bg-surface-low/50 text-xs cursor-pointer">
                <span className="font-medium text-ink">Auto-deploy on push</span>
                <input type="checkbox" checked={autoDeploy} onChange={(e) => setAutoDeploy(e.target.checked)} className="accent-accent" />
              </label>
              <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[5px] border border-line bg-surface-low/50 text-xs cursor-pointer">
                <span className="font-medium text-ink">PR preview environments</span>
                <input type="checkbox" checked={prPreviews} onChange={(e) => setPrPreviews(e.target.checked)} className="accent-accent" />
              </label>
              <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[5px] border border-line bg-surface-low/50 text-xs cursor-pointer">
                <span className="font-medium text-ink">Zero-downtime rolling</span>
                <input type="checkbox" checked={rollingDeploy} onChange={(e) => setRollingDeploy(e.target.checked)} className="accent-accent" />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink">Deploy webhook URL</span>
              <div className="flex flex-wrap gap-2">
                <input
                  readOnly
                  value={`https://console.scace.dev${service.webhookPath}`}
                  className="flex-1 min-w-[220px] px-3 py-2 text-xs font-mono bg-surface-low border border-line rounded-[5px] text-ink-muted"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => copyText(`https://console.scace.dev${service.webhookPath}`, 'Webhook URL')}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onToast(`Webhook triggered for ${service.name}`);
                    onRedeploy();
                  }}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Test webhook
                </Button>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  onUpdateService({
                    name: svcName.trim() || service.name,
                    projectKey,
                    repo: svcRepo.trim() || service.repo,
                    branch: branch.trim() || service.branch,
                    autoDeploy,
                    prPreviews,
                    rollingDeploy,
                  })
                }
              >
                Save settings
              </Button>
            </div>
          </Card>

          <Card className="p-6 border-rose-300 dark:border-rose-900/80 space-y-3">
            <h3 className="text-base font-semibold text-rose-700 dark:text-rose-400">Danger zone</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={onPurgeCache}>
                Purge build cache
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
