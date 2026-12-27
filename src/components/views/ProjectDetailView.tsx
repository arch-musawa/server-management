import React, { useState } from 'react';
import {
  Rocket,
  Plus,
  Eye,
  EyeOff,
  RefreshCw,
  HardDrive,
  Network,
  Trash2,
  PauseCircle,
  PlayCircle,
  Upload,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import type { EnvVarItem, ProjectItem, ScaceState } from '../../types/scace.ts';
import { Button, Card, StatusText, InputField, SelectField, ProgressBar, ConfirmDialog } from '../ui/Primitives.tsx';

export function ProjectDetailView({
  project,
  state,
  onOpenService,
  onAddService,
  onDeployAll,
  onAddEnvVar,
  onUpdateEnvVar,
  onDeleteEnvVar,
  onBulkImportEnv,
  onRollingRestart,
  onUpdateProject,
  onCreateVolume,
  onSnapshotVolume,
  onResizeVolume,
  onTogglePauseProject,
  onDeleteProject,
  onToast,
}: {
  project: ProjectItem;
  state: ScaceState;
  onOpenService: (serviceId: string) => void;
  onAddService: () => void;
  onDeployAll: () => void;
  onAddEnvVar: (keyName: string, secretValue: string, scope: 'Runtime' | 'Build + Runtime') => void;
  onUpdateEnvVar: (
    envId: string,
    patch: Partial<Pick<EnvVarItem, 'keyName' | 'secretValue' | 'scope'>>,
  ) => void;
  onDeleteEnvVar: (envId: string) => void;
  onBulkImportEnv: (raw: string) => void;
  onRollingRestart: () => void;
  onUpdateProject: (patch: Partial<ProjectItem>) => void;
  onCreateVolume: (name: string, mountPath: string, serviceName: string, sizeGb: number) => void;
  onSnapshotVolume: (volumeName: string) => void;
  onResizeVolume: (volumeId: string, sizeGb: number) => void;
  onTogglePauseProject: () => void;
  onDeleteProject: () => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'services' | 'env' | 'network' | 'settings'>('services');
  const [envFilter, setEnvFilter] = useState('Production');
  const [revealSecrets, setRevealSecrets] = useState(false);
  const [showAddEnv, setShowAddEnv] = useState(false);
  const [showBulkEnv, setShowBulkEnv] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [newScope, setNewScope] = useState<'Runtime' | 'Build + Runtime'>('Runtime');
  const [bulkText, setBulkText] = useState('');
  const [slugInput, setSlugInput] = useState(project.slug);
  const [descInput, setDescInput] = useState(project.description);
  const [nodeInput, setNodeInput] = useState(project.defaultNode);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showCreateVol, setShowCreateVol] = useState(false);
  const [volName, setVolName] = useState('');
  const [volMount, setVolMount] = useState('/data');
  const [volService, setVolService] = useState('');
  const [volSize, setVolSize] = useState('20');
  const [resizingVolId, setResizingVolId] = useState<string | null>(null);
  const [resizeValue, setResizeValue] = useState('');
  const [editingEnvId, setEditingEnvId] = useState<string | null>(null);
  const [editEnvKey, setEditEnvKey] = useState('');
  const [editEnvVal, setEditEnvVal] = useState('');
  const [editEnvScope, setEditEnvScope] = useState<'Runtime' | 'Build + Runtime'>('Runtime');

  React.useEffect(() => {
    setSlugInput(project.slug);
    setDescInput(project.description);
    setNodeInput(project.defaultNode);
  }, [project.id, project.slug, project.description, project.defaultNode]);

  const projectServices = state.services.filter((s) => s.projectKey === project.id);
  const projectEnvs = state.envVars.filter(
    (e) => e.level === 'cluster' || (e.level === 'project' && e.projectKey === project.id),
  );
  const projectVolumes = state.volumes.filter((v) => v.projectKey === project.id);
  const usedVolGb = projectVolumes.reduce((a, v) => a + v.usedGb, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-ink">{project.slug}</h1>
            <span className="text-xs font-mono text-ink-subtle">{project.id}</span>
            {project.paused && <StatusText status="Paused" />}
          </div>
          <p className="text-sm text-ink-muted">
            {project.description} Running on{' '}
            <span className="font-mono text-ink">{project.networkName}</span>.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={envFilter}
            onChange={(e) => {
              setEnvFilter(e.target.value);
              onToast(`Switched view to ${e.target.value} environment`);
            }}
            className="px-3 py-2 text-xs font-medium bg-surface border border-line rounded-[5px] text-ink"
            aria-label="Select environment"
          >
            {project.environments.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={onDeployAll}>
            <Rocket className="w-3.5 h-3.5" />
            Deploy all
          </Button>
          <Button variant="primary" size="sm" onClick={onAddService}>
            <Plus className="w-3.5 h-3.5" />
            Add service
          </Button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Services</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-ink">
            {projectServices.length} active
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Shared env vars</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-ink">
            {projectEnvs.length} keys
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Private network</p>
          <p className="text-sm font-semibold font-mono text-secondary pt-1 truncate">
            {project.networkName}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Persistent volumes</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-ink">
            {usedVolGb.toFixed(1)} GB used
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-line overflow-x-auto">
        {([
          ['services', `Services (${projectServices.length})`],
          ['env', 'Shared env vars'],
          ['network', 'Network & volumes'],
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

      {/* Services tab */}
      {tab === 'services' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-low/50 text-xs font-medium text-ink-muted">
                  <th className="py-2.5 px-5">Service</th>
                  <th className="py-2.5 px-4">Endpoint</th>
                  <th className="py-2.5 px-4">Node</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70 text-xs">
                {projectServices.map((svc) => (
                  <tr key={svc.id} className="hover:bg-surface-low/40">
                    <td className="py-3 px-5">
                      <p className="font-semibold text-ink">{svc.name}</p>
                      <p className="text-[11px] font-mono text-ink-subtle">
                        {svc.buildPack} · :{svc.containerPort}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-secondary">{svc.domain}</td>
                    <td className="py-3 px-4 font-mono text-ink-muted">{svc.nodeName}</td>
                    <td className="py-3 px-4">
                      <StatusText status={svc.status} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <Button variant="secondary" size="sm" onClick={() => onOpenService(svc.id)}>
                        Open service
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Shared env vars tab */}
      {tab === 'env' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-muted">
              Values are encrypted at rest with AES-256-GCM and inherited automatically by project services.
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="secondary" size="sm" onClick={() => setRevealSecrets((v) => !v)}>
                {revealSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealSecrets ? 'Hide values' : 'Reveal values'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowBulkEnv((v) => !v)}>
                <Upload className="w-3.5 h-3.5" />
                Bulk .env import
              </Button>
              <Button variant="primary" size="sm" onClick={() => setShowAddEnv((v) => !v)}>
                <Plus className="w-3.5 h-3.5" />
                Add variable
              </Button>
            </div>
          </div>

          {showAddEnv && (
            <Card className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <InputField
                label="Key name"
                placeholder="SENTRY_DSN"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase())}
              />
              <InputField
                label="Value"
                placeholder="https://..."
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
                Save key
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
                placeholder={'LOG_LEVEL=info\nENABLE_CACHE=true'}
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
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-low/50 text-xs font-medium text-ink-muted">
                    <th className="py-2.5 px-5">Key</th>
                    <th className="py-2.5 px-4">Value</th>
                    <th className="py-2.5 px-4">Scope</th>
                    <th className="py-2.5 px-4">Inherited by</th>
                    <th className="py-2.5 px-5 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 text-xs">
                  {projectEnvs.map((env) => {
                    const isEditing = editingEnvId === env.id;
                    return (
                      <tr key={env.id} className="hover:bg-surface-low/40">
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
                        <td className="py-3 px-4 font-mono text-ink-muted max-w-[300px]">
                          {isEditing ? (
                            <input
                              value={editEnvVal}
                              onChange={(e) => setEditEnvVal(e.target.value)}
                              className="w-full min-w-[160px] px-2 py-1 text-xs font-mono bg-canvas border border-line rounded-[4px] text-ink outline-none focus:border-secondary"
                            />
                          ) : (
                            <span className="block truncate">{revealSecrets ? env.secretValue : env.valueMasked}</span>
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
                        <td className="py-3 px-4 text-ink-muted">{env.inheritedBy}</td>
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

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[6px] bg-surface-low border border-line">
            <p className="text-xs text-ink-muted">
              Changes to shared variables require a rolling restart to propagate to active containers.
            </p>
            <Button variant="secondary" size="sm" onClick={onRollingRestart}>
              <RefreshCw className="w-3.5 h-3.5" />
              Rolling restart services
            </Button>
          </div>
        </div>
      )}

      {/* Network & volumes tab */}
      {tab === 'network' && (
        <div className="space-y-4">
          <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Network className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-ink font-mono">{project.networkName}</h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Docker overlay mesh · Subnet {project.networkSubnet} · IPsec encrypted · Internal DNS *.{project.slug}.internal
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onToast(`Mesh ${project.networkName} healthy (${projectServices.length} peers connected)`)}
            >
              Inspect mesh
            </Button>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {projectServices.map((svc) => (
              <Card key={svc.id} className="p-4 space-y-1">
                <p className="text-xs font-semibold text-ink">{svc.name}</p>
                <p className="text-xs font-mono text-secondary tabular-nums">{svc.internalIp}</p>
                <p className="text-[11px] font-mono text-ink-subtle truncate">
                  {svc.name}.{project.slug}.internal:{svc.containerPort}
                </p>
              </Card>
            ))}
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-ink-subtle" />
                <h3 className="text-sm font-semibold text-ink">Persistent storage volumes</h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setVolService(projectServices[0]?.name || 'api-gateway');
                  setShowCreateVol((v) => !v);
                }}
              >
                Create volume
              </Button>
            </div>
            {showCreateVol && (
              <div className="px-5 py-4 border-b border-line bg-surface-low/50 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                <InputField
                  label="Volume name"
                  placeholder={`${project.slug}-uploads`}
                  value={volName}
                  onChange={(e) => setVolName(e.target.value)}
                />
                <InputField
                  label="Mount path"
                  placeholder="/data"
                  value={volMount}
                  onChange={(e) => setVolMount(e.target.value)}
                />
                <SelectField
                  label="Service"
                  value={volService || projectServices[0]?.name || ''}
                  onChange={(e) => setVolService(e.target.value)}
                >
                  {projectServices.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </SelectField>
                <InputField
                  label="Size (GB)"
                  type="number"
                  min={1}
                  value={volSize}
                  onChange={(e) => setVolSize(e.target.value)}
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!volName.trim()) return;
                    onCreateVolume(
                      volName.trim(),
                      volMount.trim() || '/data',
                      volService || projectServices[0]?.name || 'api-gateway',
                      Math.max(1, Number(volSize) || 10),
                    );
                    setVolName('');
                    setShowCreateVol(false);
                  }}
                >
                  Provision
                </Button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                    <th className="py-2.5 px-5">Volume</th>
                    <th className="py-2.5 px-4">Mount path</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Usage</th>
                    <th className="py-2.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {projectVolumes.map((vol) => {
                    const pct = vol.sizeGb > 0 ? (vol.usedGb / vol.sizeGb) * 100 : 0;
                    const isResizing = resizingVolId === vol.id;
                    return (
                      <tr key={vol.id}>
                        <td className="py-3 px-5 font-mono font-semibold text-ink">{vol.name}</td>
                        <td className="py-3 px-4 font-mono text-ink-muted">{vol.mountPath}</td>
                        <td className="py-3 px-4 text-ink">{vol.serviceName}</td>
                        <td className="py-3 px-4 min-w-[160px]">
                          <div className="space-y-1">
                            <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                              {vol.usedGb} / {vol.sizeGb} GB ({pct.toFixed(0)}%)
                            </span>
                            <ProgressBar pct={pct} />
                          </div>
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap space-x-1">
                          {isResizing ? (
                            <span className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={Math.max(1, Math.ceil(vol.usedGb))}
                                value={resizeValue}
                                onChange={(e) => setResizeValue(e.target.value)}
                                className="w-16 px-2 py-1 text-xs font-mono bg-canvas border border-line rounded-[4px] text-ink"
                              />
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  const nextGb = Math.max(Math.ceil(vol.usedGb), Number(resizeValue) || vol.sizeGb);
                                  onResizeVolume(vol.id, nextGb);
                                  setResizingVolId(null);
                                }}
                              >
                                Save
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setResizingVolId(null)}>
                                Cancel
                              </Button>
                            </span>
                          ) : (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => onSnapshotVolume(vol.name)}
                              >
                                Snapshot
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setResizingVolId(vol.id);
                                  setResizeValue(String(vol.sizeGb));
                                }}
                              >
                                Resize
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
        </div>
      )}

      {/* Settings & danger tab */}
      {tab === 'settings' && (
        <div className="space-y-5">
          <Card className="p-6 space-y-4">
            <h3 className="text-base font-semibold text-ink">General project settings</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField
                label="Project slug"
                value={slugInput}
                onChange={(e) => setSlugInput(e.target.value)}
              />
              <SelectField
                label="Default placement node"
                value={nodeInput}
                onChange={(e) => setNodeInput(e.target.value)}
              >
                {state.nodes.map((n) => (
                  <option key={n.id} value={n.name}>
                    {n.name} ({n.region})
                  </option>
                ))}
              </SelectField>
            </div>
            <InputField
              label="Description"
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
            />
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  onUpdateProject({
                    slug: slugInput.trim() || project.slug,
                    description: descInput.trim(),
                    defaultNode: nodeInput,
                  })
                }
              >
                Save changes
              </Button>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h3 className="text-base font-semibold text-ink">Preview deployments &amp; source defaults</h3>
            <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-line/60">
              <div>
                <p className="text-sm font-medium text-ink">
                  {project.gitProvider === 'gitlab'
                    ? 'GitLab integration'
                    : project.gitProvider === 'github'
                      ? 'GitHub App installation'
                      : 'Per-service source origin'}
                </p>
                <p className="text-xs font-mono text-ink-subtle">
                  {project.gitProvider === 'none'
                    ? 'Configure Git, Dockerfile, Compose, or Image per service'
                    : `${project.gitOrg} (Webhook active · TLS verified)`}
                </p>
              </div>
              <StatusText status={project.gitProvider === 'none' ? 'Ready' : 'Connected'} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="text-sm font-medium text-ink">Ephemeral PR preview environments</p>
                <p className="text-xs font-mono text-ink-subtle">
                  Wildcard route: *.preview.scace.dev (auto-cleanup after merge)
                </p>
              </div>
              <StatusText status={project.previewsEnabled ? 'Active' : 'Paused'} />
            </div>
          </Card>

          <Card className="p-6 border-rose-300 dark:border-rose-900/80 space-y-4">
            <h3 className="text-base font-semibold text-rose-700 dark:text-rose-400">Danger zone</h3>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line/60">
              <div>
                <p className="text-sm font-medium text-ink">
                  {project.paused ? 'Resume all project services' : 'Pause all project services'}
                </p>
                <p className="text-xs text-ink-muted">
                  Stops {projectServices.length} containers and withdraws Traefik routes without deleting volumes.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={onTogglePauseProject}>
                {project.paused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
                {project.paused ? 'Resume project' : 'Pause project'}
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Delete project</p>
                <p className="text-xs text-ink-muted">
                  Permanently removes all {projectServices.length} services, Traefik routes, and unmounted volumes.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="w-3.5 h-3.5" />
                Delete {project.slug}
              </Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${project.slug}?`}
        message={`This permanently removes ${projectServices.length} services and associated Traefik routes from ${state.workspace.slug}.`}
        confirmLabel="Delete project"
        onConfirm={onDeleteProject}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
