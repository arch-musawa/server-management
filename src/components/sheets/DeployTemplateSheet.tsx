import React, { useEffect, useState } from 'react';
import {
  Rocket,
  RefreshCw,
  Copy,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Loader2,
  Globe,
  HardDrive,
  Boxes,
  FileCode2,
  Settings2,
  FolderCog,
  AlertCircle,
} from 'lucide-react';
import type {
  DokployTemplateBlueprint,
  DokployTemplateSummary,
  ScaceState,
} from '../../types/scace.ts';
import { TEMPLATE_CATALOG } from '../../data/initialState.ts';
import { resolveBlueprintConfig } from '../../lib/templateVars.ts';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export interface TemplateProvisionPayload {
  projectKey: string;
  name: string;
  templateId: string;
  image: string;
  nodeName: string;
  port: number;
  cpuLimit: number;
  memLimitMb: number;
  domains: { serviceName: string; port: number; host: string }[];
  envVars: { key: string; value: string }[];
  volumes: string[];
  composeYaml: string;
  isCompose: boolean;
  mountPath: string;
}

function slugifyName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'app-stack';
}

export function DeployTemplateSheet({
  open,
  templateId,
  templates,
  defaultNodeName,
  initialTab = 'configure',
  state,
  onClose,
  onProvision,
  onToast,
}: {
  open: boolean;
  templateId: string;
  templates: DokployTemplateSummary[];
  defaultNodeName?: string;
  initialTab?: 'configure' | 'compose' | 'mounts';
  state: ScaceState;
  onClose: () => void;
  onProvision: (payload: TemplateProvisionPayload) => void;
  onToast?: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [activeTab, setActiveTab] = useState<'configure' | 'compose' | 'mounts'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [blueprint, setBlueprint] = useState<DokployTemplateBlueprint | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const [projectKey, setProjectKey] = useState(state.projects[0]?.id || 'proj_9f2a4c');
  const [name, setName] = useState('app-stack');
  const [nodeName, setNodeName] = useState(defaultNodeName || state.nodes[0]?.name || 'fra-hetzner-01');
  const [cpu, setCpu] = useState('1.0');
  const [memMb, setMemMb] = useState('1024');
  const [exposeHttps, setExposeHttps] = useState(true);
  const [revealSecrets, setRevealSecrets] = useState(false);

  const [domains, setDomains] = useState<{ serviceName: string; port: number; host: string }[]>([]);
  const [envRows, setEnvRows] = useState<{ key: string; value: string }[]>([]);
  const [composeYaml, setComposeYaml] = useState('');

  const summary = templates.find((t) => t.id === templateId);
  const legacyPreset = TEMPLATE_CATALOG.find((t) => t.id === templateId);

  const displayName = summary?.name || legacyPreset?.name || templateId;
  const displayDesc =
    summary?.description ||
    legacyPreset?.description ||
    'Configure domains, environment variables, and deploy this Docker Compose blueprint.';

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setLogoFailed(false);
    setLoadError(null);
    setBlueprint(null);
    setNodeName(defaultNodeName || state.nodes[0]?.name || 'fra-hetzner-01');
    setProjectKey((prev) => (state.projects.some((p) => p.id === prev) ? prev : state.projects[0]?.id || 'proj_9f2a4c'));

    const initialSlug = slugifyName(legacyPreset?.defaultName || summary?.id || templateId);
    const defaultHost = `${initialSlug}.scace.dev`;
    setName(initialSlug);

    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const res = await fetch(`/api/templates/${encodeURIComponent(templateId)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bp: DokployTemplateBlueprint = await res.json();
        if (cancelled) return;

        setBlueprint(bp);
        setComposeYaml(bp.composeYaml);

        const resolved = resolveBlueprintConfig(bp, defaultHost, state.workspace.acmeEmail);
        setDomains(
          resolved.domains.map((d, idx) => ({
            serviceName: d.serviceName,
            port: d.port,
            host: idx === 0 && !d.host ? defaultHost : d.host,
          })),
        );
        setEnvRows(resolved.envEntries);
        setExposeHttps(bp.domains.length > 0 || bp.primaryPort !== 5432);
        setCpu(bp.services.length > 2 ? '2.0' : '1.0');
        setMemMb(bp.services.length > 2 ? '2048' : '1024');
      } catch (err) {
        if (cancelled) return;
        console.warn('Blueprint fetch failed, using preset fallback:', err);
        if (legacyPreset) {
          setDomains([
            {
              serviceName: legacyPreset.defaultName,
              port: legacyPreset.defaultPort,
              host: `${legacyPreset.defaultName}.scace.dev`,
            },
          ]);
          const parsedEnv = legacyPreset.envTemplate
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line.includes('='))
            .map((line) => {
              const i = line.indexOf('=');
              return { key: line.slice(0, i), value: line.slice(i + 1) };
            });
          setEnvRows(parsedEnv);
          setCpu(String(legacyPreset.defaultCpu));
          setMemMb(String(legacyPreset.defaultMemMb));
          setComposeYaml(
            `services:\n  ${legacyPreset.defaultName}:\n    image: ${legacyPreset.defaultImage}\n    restart: unless-stopped\n    expose:\n      - "${legacyPreset.defaultPort}"\n    volumes:\n      - ${legacyPreset.defaultName}_data:${legacyPreset.mountPath}\nvolumes:\n  ${legacyPreset.defaultName}_data:\n`,
          );
          setExposeHttps(legacyPreset.category !== 'Databases');
        } else {
          setLoadError('Could not load the live Docker Compose blueprint for this template.');
          setDomains([{ serviceName: initialSlug, port: 80, host: defaultHost }]);
          setEnvRows([]);
          setComposeYaml('');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, templateId, initialTab, defaultNodeName, summary?.id, legacyPreset, state.workspace.acmeEmail, state.nodes, state.projects]);

  const handleRegenerateSecrets = () => {
    const primaryHost = domains[0]?.host || `${slugifyName(name)}.scace.dev`;
    if (blueprint) {
      const resolved = resolveBlueprintConfig(blueprint, primaryHost, state.workspace.acmeEmail);
      setEnvRows(resolved.envEntries);
      onToast?.('Regenerated template secrets with cryptographic randomness');
      return;
    }
    setEnvRows((prev) =>
      prev.map((row) => {
        if (/PASSWORD|SECRET|KEY|TOKEN/i.test(row.key)) {
          const bytes = new Uint8Array(18);
          crypto.getRandomValues(bytes);
          return {
            ...row,
            value: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
          };
        }
        return row;
      }),
    );
    onToast?.('Regenerated secret environment variables');
  };

  const handleNameChange = (nextRaw: string) => {
    setName(nextRaw);
    const slug = slugifyName(nextRaw);
    setDomains((prev) =>
      prev.map((d, idx) => {
        if (idx === 0 && d.host.endsWith('.scace.dev')) {
          return { ...d, host: `${slug}.scace.dev` };
        }
        return d;
      }),
    );
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.(`${label} copied to clipboard`);
    } catch {
      onToast?.(`Ready to copy ${label}`);
    }
  };

  const primaryImage = blueprint?.primaryImage || legacyPreset?.defaultImage || `${templateId}:latest`;
  const primaryPort = domains[0]?.port || blueprint?.primaryPort || legacyPreset?.defaultPort || 80;
  const serviceCount = blueprint?.services.length || 1;
  const mountCount = (blueprint?.mounts.length || 0) + (blueprint?.volumes.length || 0);

  return (
    <SlideOverSheet
      open={open}
      eyebrow={`Dokploy blueprint${summary?.version ? ` · v${summary.version}` : ''}`}
      title={`Deploy ${displayName}`}
      description={displayDesc}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={loading}
            onClick={() => {
              const stackName = slugifyName(name);
              const activeDomains = exposeHttps
                ? domains.filter((d) => d.host.trim()).map((d) => ({ ...d, host: d.host.trim() }))
                : [];
              onProvision({
                projectKey,
                name: stackName,
                templateId,
                image: primaryImage,
                nodeName,
                port: primaryPort,
                cpuLimit: Number(cpu) || 1,
                memLimitMb: Number(memMb) || 1024,
                domains: activeDomains,
                envVars: envRows.filter((r) => r.key.trim()),
                volumes: blueprint?.volumes || [],
                composeYaml,
                isCompose: Boolean(blueprint?.composeYaml || serviceCount > 1),
                mountPath: blueprint?.mounts[0]?.filePath || legacyPreset?.mountPath || '/data',
              });
              onClose();
            }}
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy template
          </Button>
        </>
      }
    >
      {/* Blueprint identity header */}
      <div className="flex items-center gap-3 p-3 rounded-[6px] border border-line bg-surface-low/60">
        {summary?.logoUrl && !logoFailed ? (
          <div className="w-10 h-10 rounded-[5px] border border-line bg-white dark:bg-[#161616] p-1.5 flex items-center justify-center shrink-0">
            <img
              src={summary.logoUrl}
              alt={`${displayName} logo`}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div className="w-10 h-10 rounded-[5px] border border-line bg-surface flex items-center justify-center text-xs font-mono font-bold text-ink-muted shrink-0">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-mono font-semibold text-ink truncate">{primaryImage}</p>
          <p className="text-[11px] text-ink-muted truncate">
            {loading
              ? 'Loading docker-compose.yml & template.toml…'
              : `${serviceCount} service${serviceCount > 1 ? 's' : ''} · ${mountCount} mount${mountCount !== 1 ? 's' : ''}/volume${mountCount !== 1 ? 's' : ''} · port ${primaryPort}`}
          </p>
        </div>
        {blueprint && (
          <span className="px-2 py-0.5 text-[10px] font-mono rounded-[4px] border border-line bg-surface text-ink-muted shrink-0">
            {blueprint.source === 'dokploy' ? 'Dokploy CDN' : 'GitHub raw'}
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-[5px] bg-surface-low border border-line">
        {([
          ['configure', 'Configure', Settings2],
          ['compose', 'Compose YAML', FileCode2],
          ['mounts', `Mounts & TOML${blueprint?.mounts.length ? ` (${blueprint.mounts.length})` : ''}`, FolderCog],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[4px] cursor-pointer whitespace-nowrap ${
              activeTab === key
                ? 'bg-surface text-ink border border-line/70 shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {loadError && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-[5px] border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3 text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-secondary" />
          <p className="text-xs">Fetching Dokploy blueprint files…</p>
        </div>
      ) : activeTab === 'configure' ? (
        <div className="space-y-5">
          {/* Core placement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField label="Target project" value={projectKey} onChange={(e) => setProjectKey(e.target.value)}>
              {state.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.slug}
                </option>
              ))}
            </SelectField>
            <InputField
              label="Stack / service name"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="my-app-stack"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField label="Target node" value={nodeName} onChange={(e) => setNodeName(e.target.value)}>
              {state.nodes.map((n) => (
                <option key={n.id} value={n.name}>
                  {n.name}
                </option>
              ))}
            </SelectField>
            <InputField label="CPU (vCPU)" type="number" step="0.5" value={cpu} onChange={(e) => setCpu(e.target.value)} />
            <InputField label="Memory (MB)" type="number" step="256" value={memMb} onChange={(e) => setMemMb(e.target.value)} />
          </div>

          {/* Domains section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Globe className="w-3.5 h-3.5 text-secondary" />
                Domains &amp; Traefik routes ({domains.length})
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={exposeHttps}
                  onChange={(e) => setExposeHttps(e.target.checked)}
                  className="accent-accent"
                />
                Auto HTTPS
              </label>
            </div>

            {exposeHttps ? (
              <div className="space-y-2">
                {domains.map((dom, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      value={dom.host}
                      onChange={(e) =>
                        setDomains((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, host: e.target.value } : row)),
                        )
                      }
                      placeholder="app.scace.dev"
                      className="col-span-7 px-2.5 py-1.5 text-xs font-mono bg-canvas border border-line rounded-[5px] text-ink outline-none focus:border-secondary"
                    />
                    <span className="col-span-3 text-[11px] font-mono text-ink-muted truncate" title={dom.serviceName}>
                      {dom.serviceName}:{dom.port}
                    </span>
                    <div className="col-span-2 flex justify-end">
                      <button
                        type="button"
                        aria-label="Remove domain"
                        onClick={() => setDomains((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-ink-subtle hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDomains((prev) => [
                      ...prev,
                      {
                        serviceName: blueprint?.services[0]?.name || slugifyName(name),
                        port: primaryPort,
                        host: `alt-${slugifyName(name)}.scace.dev`,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs text-secondary hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add domain route
                </button>
              </div>
            ) : (
              <p className="text-xs text-ink-subtle font-mono border border-line rounded-[5px] px-3 py-2 bg-surface-low/40">
                Internal only: {slugifyName(name)}.internal:{primaryPort}
              </p>
            )}
          </div>

          {/* Env vars section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-semibold text-ink">
                Environment variables ({envRows.length})
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRevealSecrets((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink cursor-pointer"
                >
                  {revealSecrets ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {revealSecrets ? 'Hide' : 'Reveal'}
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateSecrets}
                  className="inline-flex items-center gap-1 text-xs text-secondary hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Regenerate secrets
                </button>
              </div>
            </div>

            {envRows.length === 0 ? (
              <p className="text-xs text-ink-subtle border border-line rounded-[5px] px-3 py-2.5 bg-surface-low/40">
                No required environment variables declared in template.toml. You can still add custom overrides below.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                {envRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      value={row.key}
                      onChange={(e) =>
                        setEnvRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)),
                        )
                      }
                      placeholder="KEY"
                      className="col-span-5 px-2.5 py-1.5 text-[11px] font-mono bg-canvas border border-line rounded-[5px] text-ink outline-none focus:border-secondary"
                    />
                    <input
                      type={revealSecrets || !/PASSWORD|SECRET|TOKEN|KEY/i.test(row.key) ? 'text' : 'password'}
                      value={row.value}
                      onChange={(e) =>
                        setEnvRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                        )
                      }
                      placeholder="value"
                      className="col-span-6 px-2.5 py-1.5 text-[11px] font-mono bg-canvas border border-line rounded-[5px] text-ink outline-none focus:border-secondary"
                    />
                    <button
                      type="button"
                      aria-label="Remove env var"
                      onClick={() => setEnvRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center p-1 text-ink-subtle hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setEnvRows((prev) => [...prev, { key: '', value: '' }])}
              className="inline-flex items-center gap-1 text-xs text-secondary hover:underline cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add environment variable
            </button>
          </div>

          {/* Services & volumes summary */}
          {(blueprint?.services.length || blueprint?.volumes.length) ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {blueprint.services.length > 0 && (
                <div className="p-3 rounded-[5px] border border-line bg-surface-low/40 space-y-1.5">
                  <p className="text-[11px] font-semibold text-ink inline-flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-ink-muted" />
                    Compose services ({blueprint.services.length})
                  </p>
                  <ul className="space-y-1 text-[11px] font-mono text-ink-muted">
                    {blueprint.services.slice(0, 6).map((s) => (
                      <li key={s.name} className="truncate">
                        {s.name} {s.ports.length > 0 ? `:${s.ports.join(',')}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {blueprint.volumes.length > 0 && (
                <div className="p-3 rounded-[5px] border border-line bg-surface-low/40 space-y-1.5">
                  <p className="text-[11px] font-semibold text-ink inline-flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-ink-muted" />
                    Named volumes ({blueprint.volumes.length})
                  </p>
                  <ul className="space-y-1 text-[11px] font-mono text-ink-muted">
                    {blueprint.volumes.slice(0, 6).map((v) => (
                      <li key={v} className="truncate">
                        {v}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : activeTab === 'compose' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">
              Review or customize the live <span className="font-mono text-ink">docker-compose.yml</span> before deploying.
            </p>
            <Button variant="secondary" size="sm" onClick={() => copyText(composeYaml, 'docker-compose.yml')}>
              <Copy className="w-3.5 h-3.5" />
              Copy YAML
            </Button>
          </div>
          <textarea
            rows={18}
            value={composeYaml}
            onChange={(e) => setComposeYaml(e.target.value)}
            spellCheck={false}
            className="w-full p-3.5 rounded-[6px] bg-terminal text-terminal-ink font-mono text-[11px] leading-relaxed border border-line outline-none"
          />
        </div>
      ) : (
        <div className="space-y-4">
          {blueprint?.mounts && blueprint.mounts.length > 0 ? (
            blueprint.mounts.map((mount, idx) => (
              <div key={idx} className="rounded-[6px] overflow-hidden border border-line bg-terminal">
                <div className="px-3.5 py-2 bg-terminal-header border-b border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-terminal-ink truncate">{mount.filePath}</span>
                  <button
                    type="button"
                    onClick={() => copyText(mount.content, mount.filePath)}
                    className="inline-flex items-center gap-1 text-[11px] text-terminal-muted hover:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                </div>
                <pre className="p-3.5 text-[11px] font-mono text-terminal-ink overflow-x-auto max-h-[240px] leading-relaxed">
                  {mount.content}
                </pre>
              </div>
            ))
          ) : (
            <p className="text-xs text-ink-muted border border-line rounded-[5px] px-3 py-2.5 bg-surface-low/40">
              No inline config file mounts defined for this template.
            </p>
          )}

          <div className="rounded-[6px] overflow-hidden border border-line bg-terminal">
            <div className="px-3.5 py-2 bg-terminal-header border-b border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-terminal-ink">template.toml</span>
              {blueprint?.templateToml && (
                <button
                  type="button"
                  onClick={() => copyText(blueprint.templateToml, 'template.toml')}
                  className="inline-flex items-center gap-1 text-[11px] text-terminal-muted hover:text-white cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              )}
            </div>
            <pre className="p-3.5 text-[11px] font-mono text-terminal-ink overflow-x-auto max-h-[240px] leading-relaxed">
              {blueprint?.templateToml || '# No template.toml found for this blueprint.'}
            </pre>
          </div>
        </div>
      )}
    </SlideOverSheet>
  );
}
