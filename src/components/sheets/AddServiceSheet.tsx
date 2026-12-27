import React, { useState } from 'react';
import { Rocket } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export function AddServiceSheet({
  open,
  projectKey,
  state,
  prefill,
  onClose,
  onSubmit,
}: {
  open: boolean;
  projectKey: string;
  state: ScaceState;
  prefill?: { provider: 'github' | 'gitlab'; repo: string; name: string; branch: string } | null;
  onClose: () => void;
  onSubmit: (payload: {
    projectKey: string;
    name: string;
    sourceType: 'git' | 'docker' | 'database';
    gitProvider: 'github' | 'gitlab' | 'url';
    repo: string;
    branch: string;
    buildPack: string;
    containerPort: number;
    nodeName: string;
    domain: string;
    autoDeploy: boolean;
    prPreviews: boolean;
    envText: string;
  }) => void;
}) {
  const project = state.projects.find((p) => p.id === projectKey);
  const [sourceType, setSourceType] = useState<'git' | 'docker' | 'database'>('git');
  const [gitProvider, setGitProvider] = useState<'github' | 'gitlab' | 'url'>(prefill?.provider || 'github');
  const [repo, setRepo] = useState(prefill?.repo || 'github.com/acme-commerce/checkout-api');
  const [name, setName] = useState(prefill?.name || 'checkout-api');
  const [branch, setBranch] = useState(prefill?.branch || 'main');
  const [buildPack, setBuildPack] = useState('Nixpacks');
  const [port, setPort] = useState('3000');
  const [domain, setDomain] = useState(prefill?.name ? `${prefill.name}.scace.dev` : 'checkout.scace.dev');
  const [nodeName, setNodeName] = useState(project?.defaultNode || state.nodes[0]?.name || 'fra-hetzner-01');
  const [autoDeploy, setAutoDeploy] = useState(true);
  const [prPreviews, setPrPreviews] = useState(true);
  const [envText, setEnvText] = useState('NODE_ENV=production\nPORT=3000');

  React.useEffect(() => {
    if (open && prefill) {
      setSourceType('git');
      setGitProvider(prefill.provider);
      setRepo(prefill.repo);
      setName(prefill.name);
      setBranch(prefill.branch);
      setDomain(`${prefill.name}.scace.dev`);
    }
  }, [open, prefill]);

  return (
    <SlideOverSheet
      open={open}
      eyebrow={`Add to ${project?.slug || 'project'}`}
      title="Deploy a new service"
      description="Connect a Git repository, pull a Docker image, or attach a managed database with automatic Traefik TLS."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              if (!name.trim()) return;
              onSubmit({
                projectKey,
                name: name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                sourceType,
                gitProvider,
                repo: repo.trim(),
                branch: branch.trim() || 'main',
                buildPack,
                containerPort: Number(port) || 3000,
                nodeName,
                domain: domain.trim() || `${name.trim()}.scace.dev`,
                autoDeploy,
                prPreviews,
                envText,
              });
              onClose();
            }}
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy service
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-1 p-1 rounded-[5px] bg-surface-low border border-line">
        {([
          ['git', 'Git repository'],
          ['docker', 'Docker image'],
          ['database', 'Managed DB'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSourceType(key)}
            className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              sourceType === key ? 'bg-surface text-ink border border-line/70 shadow-xs' : 'text-ink-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {sourceType === 'git' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {([
              ['github', 'GitHub App'],
              ['gitlab', 'GitLab'],
              ['url', 'Git URL'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setGitProvider(key);
                  if (key === 'github') setRepo('github.com/acme-commerce/checkout-api');
                  if (key === 'gitlab') setRepo('gitlab.acme-infra.dev/platform/service');
                  if (key === 'url') setRepo('https://github.com/org/repo.git');
                }}
                className={`py-2 text-xs font-medium rounded-[5px] border cursor-pointer ${
                  gitProvider === key ? 'border-secondary bg-secondary-soft text-ink' : 'border-line bg-canvas text-ink-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <InputField label="Repository" value={repo} onChange={(e) => setRepo(e.target.value)} />
        </div>
      )}

      {sourceType === 'docker' && (
        <InputField
          label="Docker image reference"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="ghcr.io/org/image:latest"
        />
      )}

      {sourceType === 'database' && (
        <SelectField label="Engine preset" value={repo} onChange={(e) => setRepo(e.target.value)}>
          <option value="pgvector/pgvector:pg16">PostgreSQL 16 + pgvector</option>
          <option value="redis:7.2-alpine">Redis 7.2 Alpine</option>
          <option value="clickhouse/clickhouse-server:24">ClickHouse 24</option>
        </SelectField>
      )}

      <div className="grid grid-cols-2 gap-3">
        <InputField label="Service name" value={name} onChange={(e) => setName(e.target.value)} />
        <InputField label="Git branch / tag" value={branch} onChange={(e) => setBranch(e.target.value)} />
        <SelectField label="Build pack" value={buildPack} onChange={(e) => setBuildPack(e.target.value)}>
          <option value="Nixpacks">Nixpacks</option>
          <option value="Dockerfile">Dockerfile</option>
          <option value="Docker Compose">Docker Compose</option>
          <option value="Static / Vite / Astro">Static / Vite / Astro</option>
        </SelectField>
        <InputField label="Container port" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <InputField label="Traefik domain (auto-SSL)" value={domain} onChange={(e) => setDomain(e.target.value)} />
        <SelectField label="Target node" value={nodeName} onChange={(e) => setNodeName(e.target.value)}>
          {state.nodes.map((n) => (
            <option key={n.id} value={n.name}>{n.name}</option>
          ))}
        </SelectField>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-ink">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={autoDeploy} onChange={(e) => setAutoDeploy(e.target.checked)} className="accent-accent" />
          Auto-deploy on push
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={prPreviews} onChange={(e) => setPrPreviews(e.target.checked)} className="accent-accent" />
          PR/MR preview deployments
        </label>
      </div>

      <label className="block space-y-1.5">
        <span className="block text-xs font-medium text-ink">Quick .env overrides</span>
        <textarea
          rows={4}
          value={envText}
          onChange={(e) => setEnvText(e.target.value)}
          className="w-full p-3 rounded-[5px] bg-terminal text-terminal-ink font-mono text-xs border border-line outline-none"
        />
      </label>
    </SlideOverSheet>
  );
}
