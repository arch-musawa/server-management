import React, { useState } from 'react';
import { Rocket } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export interface AddServicePayload {
  projectKey: string;
  name: string;
  sourceType: 'git' | 'docker' | 'database';
  gitProvider: 'github' | 'gitlab' | 'url';
  repo: string;
  branch: string;
  buildPack: string;
  rootDir: string;
  dockerfilePath?: string;
  composePath?: string;
  composeYaml?: string;
  registryUrl?: string;
  containerPort: number;
  nodeName: string;
  domain: string;
  autoDeploy: boolean;
  prPreviews: boolean;
  envText: string;
}

type SourceMode = 'git' | 'dockerfile' | 'compose' | 'image' | 'database';

const SAMPLE_COMPOSE = `services:
  app:
    build: .
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
`;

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
  onSubmit: (payload: AddServicePayload) => void;
}) {
  const project = state.projects.find((p) => p.id === projectKey);
  const [sourceMode, setSourceMode] = useState<SourceMode>('git');
  const [gitProvider, setGitProvider] = useState<'github' | 'gitlab' | 'url'>(prefill?.provider || 'github');
  const [repo, setRepo] = useState(prefill?.repo || 'github.com/acme-commerce/checkout-api');
  const [name, setName] = useState(prefill?.name || 'checkout-api');
  const [branch, setBranch] = useState(prefill?.branch || 'main');
  const [buildPack, setBuildPack] = useState('Nixpacks');
  const [rootDir, setRootDir] = useState('/');
  const [dockerfilePath, setDockerfilePath] = useState('./Dockerfile');
  const [composePath, setComposePath] = useState('./docker-compose.yml');
  const [composeYaml, setComposeYaml] = useState(SAMPLE_COMPOSE);
  const [registryUrl, setRegistryUrl] = useState('ghcr.io');
  const [port, setPort] = useState('3000');
  const [domain, setDomain] = useState(prefill?.name ? `${prefill.name}.scace.dev` : 'checkout.scace.dev');
  const [nodeName, setNodeName] = useState(project?.defaultNode || state.nodes[0]?.name || 'fra-hetzner-01');
  const [autoDeploy, setAutoDeploy] = useState(true);
  const [prPreviews, setPrPreviews] = useState(true);
  const [envText, setEnvText] = useState('NODE_ENV=production\nPORT=3000');

  React.useEffect(() => {
    if (open && prefill) {
      setSourceMode('git');
      setGitProvider(prefill.provider);
      setRepo(prefill.repo);
      setName(prefill.name);
      setBranch(prefill.branch);
      setDomain(`${prefill.name}.scace.dev`);
    }
  }, [open, prefill]);

  const handleModeChange = (mode: SourceMode) => {
    setSourceMode(mode);
    if (mode === 'dockerfile') {
      setBuildPack('Dockerfile');
      if (!dockerfilePath) setDockerfilePath('./Dockerfile');
    } else if (mode === 'compose') {
      setBuildPack('Docker Compose');
      if (!composePath) setComposePath('./docker-compose.yml');
    } else if (mode === 'image') {
      setBuildPack('Docker Image');
      setRepo('ghcr.io/org/service:latest');
      setBranch('latest');
    } else if (mode === 'database') {
      setBuildPack('Docker Image');
      setRepo('pgvector/pgvector:pg16');
      setPort('5432');
      setBranch('pg16');
    } else {
      setBuildPack('Nixpacks');
    }
  };

  return (
    <SlideOverSheet
      open={open}
      eyebrow={`Add to ${project?.slug || 'project'}`}
      title="Deploy a new service"
      description="Deploy from a Git repository, Dockerfile path, Docker Compose file, container image, or managed database."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (!name.trim()) return;
              const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
              const resolvedSourceType: 'git' | 'docker' | 'database' =
                sourceMode === 'database'
                  ? 'database'
                  : sourceMode === 'image' || sourceMode === 'compose'
                    ? 'docker'
                    : 'git';
              const resolvedBuildPack =
                sourceMode === 'dockerfile'
                  ? 'Dockerfile'
                  : sourceMode === 'compose'
                    ? 'Docker Compose'
                    : sourceMode === 'image' || sourceMode === 'database'
                      ? 'Docker Image'
                      : buildPack;

              onSubmit({
                projectKey,
                name: cleanName,
                sourceType: resolvedSourceType,
                gitProvider: sourceMode === 'image' || sourceMode === 'database' ? 'url' : gitProvider,
                repo: repo.trim(),
                branch: branch.trim() || 'main',
                buildPack: resolvedBuildPack,
                rootDir: rootDir.trim() || '/',
                dockerfilePath:
                  sourceMode === 'dockerfile' || resolvedBuildPack === 'Dockerfile'
                    ? dockerfilePath.trim() || './Dockerfile'
                    : undefined,
                composePath:
                  sourceMode === 'compose' || resolvedBuildPack === 'Docker Compose'
                    ? composePath.trim() || './docker-compose.yml'
                    : undefined,
                composeYaml: sourceMode === 'compose' ? composeYaml : undefined,
                registryUrl: sourceMode === 'image' ? registryUrl.trim() : undefined,
                containerPort: Number(port) || 3000,
                nodeName,
                domain: domain.trim() || `${cleanName}.scace.dev`,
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
      {/* 5-mode source selector */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 p-1 rounded-[5px] bg-surface-low border border-line">
        {([
          ['git', 'Git'],
          ['dockerfile', 'Dockerfile'],
          ['compose', 'Compose'],
          ['image', 'Image'],
          ['database', 'Database'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => handleModeChange(key)}
            className={`py-1.5 text-[11px] font-medium rounded-[4px] cursor-pointer whitespace-nowrap ${
              sourceMode === key
                ? 'bg-surface text-ink border border-line/70 shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(sourceMode === 'git' || sourceMode === 'dockerfile' || sourceMode === 'compose') && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {([
              ['github', 'GitHub'],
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
                className={`py-1.5 text-xs font-medium rounded-[5px] border cursor-pointer ${
                  gitProvider === key
                    ? 'border-secondary bg-secondary-soft text-ink'
                    : 'border-line bg-canvas text-ink-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <InputField label="Repository URL" value={repo} onChange={(e) => setRepo(e.target.value)} />
        </div>
      )}

      {sourceMode === 'dockerfile' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <InputField
            label="Dockerfile path"
            value={dockerfilePath}
            onChange={(e) => setDockerfilePath(e.target.value)}
            placeholder="./Dockerfile"
            helper="Relative to repository root"
          />
          <InputField
            label="Build context / root directory"
            value={rootDir}
            onChange={(e) => setRootDir(e.target.value)}
            placeholder="/"
          />
        </div>
      )}

      {sourceMode === 'compose' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Docker Compose file path"
              value={composePath}
              onChange={(e) => setComposePath(e.target.value)}
              placeholder="./docker-compose.yml"
              helper="e.g. ./deploy/docker-compose.prod.yml"
            />
            <InputField
              label="Root directory"
              value={rootDir}
              onChange={(e) => setRootDir(e.target.value)}
              placeholder="/"
            />
          </div>
          <label className="block space-y-1.5">
            <span className="block text-xs font-medium text-ink">Inline Docker Compose YAML (optional override)</span>
            <textarea
              rows={5}
              value={composeYaml}
              onChange={(e) => setComposeYaml(e.target.value)}
              spellCheck={false}
              className="w-full p-3 rounded-[5px] bg-terminal text-terminal-ink font-mono text-[11px] border border-line outline-none"
            />
          </label>
        </div>
      )}

      {sourceMode === 'image' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <InputField
            label="Docker image path"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="ghcr.io/org/image:latest"
            className="sm:col-span-2"
          />
          <InputField
            label="Registry host"
            value={registryUrl}
            onChange={(e) => setRegistryUrl(e.target.value)}
            placeholder="ghcr.io"
          />
        </div>
      )}

      {sourceMode === 'database' && (
        <SelectField label="Engine preset" value={repo} onChange={(e) => setRepo(e.target.value)}>
          <option value="pgvector/pgvector:pg16">PostgreSQL 16 + pgvector</option>
          <option value="redis:7.2-alpine">Redis 7.2 Alpine</option>
          <option value="clickhouse/clickhouse-server:24">ClickHouse 24</option>
          <option value="mysql:8.4">MySQL 8.4</option>
          <option value="mongo:7">MongoDB 7</option>
        </SelectField>
      )}

      <div className="grid grid-cols-2 gap-3">
        <InputField label="Service name" value={name} onChange={(e) => setName(e.target.value)} />
        <InputField
          label={sourceMode === 'image' || sourceMode === 'database' ? 'Image tag' : 'Git branch / tag'}
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
        />

        {sourceMode === 'git' && (
          <>
            <SelectField label="Build pack" value={buildPack} onChange={(e) => setBuildPack(e.target.value)}>
              <option value="Nixpacks">Nixpacks</option>
              <option value="Dockerfile">Dockerfile</option>
              <option value="Docker Compose">Docker Compose</option>
              <option value="Static / Vite / Astro">Static / Vite / Astro</option>
            </SelectField>
            <InputField label="Root directory" value={rootDir} onChange={(e) => setRootDir(e.target.value)} placeholder="/" />
            {buildPack === 'Dockerfile' && (
              <InputField
                label="Dockerfile path"
                value={dockerfilePath}
                onChange={(e) => setDockerfilePath(e.target.value)}
                placeholder="./Dockerfile"
                className="col-span-2"
              />
            )}
            {buildPack === 'Docker Compose' && (
              <InputField
                label="Compose file path"
                value={composePath}
                onChange={(e) => setComposePath(e.target.value)}
                placeholder="./docker-compose.yml"
                className="col-span-2"
              />
            )}
          </>
        )}

        <InputField label="Container port" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
        <InputField label="Traefik domain (auto-SSL)" value={domain} onChange={(e) => setDomain(e.target.value)} />
      </div>

      <SelectField label="Target node" value={nodeName} onChange={(e) => setNodeName(e.target.value)}>
        {state.nodes.map((n) => (
          <option key={n.id} value={n.name}>
            {n.name} ({n.region})
          </option>
        ))}
      </SelectField>

      {sourceMode !== 'database' && (
        <div className="flex flex-wrap gap-4 text-xs text-ink">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoDeploy}
              onChange={(e) => setAutoDeploy(e.target.checked)}
              className="accent-accent"
            />
            Auto-deploy on push
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prPreviews}
              onChange={(e) => setPrPreviews(e.target.checked)}
              className="accent-accent"
            />
            PR/MR preview deployments
          </label>
        </div>
      )}

      <label className="block space-y-1.5">
        <span className="block text-xs font-medium text-ink">Quick .env overrides</span>
        <textarea
          rows={3}
          value={envText}
          onChange={(e) => setEnvText(e.target.value)}
          className="w-full p-3 rounded-[5px] bg-terminal text-terminal-ink font-mono text-xs border border-line outline-none"
        />
      </label>
    </SlideOverSheet>
  );
}
