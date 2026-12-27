import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export function CreateProjectSheet({
  open,
  state,
  onClose,
  onSubmit,
}: {
  open: boolean;
  state: ScaceState;
  onClose: () => void;
  onSubmit: (payload: {
    slug: string;
    description: string;
    defaultNode: string;
    isolatedNetwork: boolean;
    environments: string[];
    gitProvider: 'github' | 'gitlab' | 'none';
  }) => void;
}) {
  const [slug, setSlug] = useState('payments-stack');
  const [desc, setDesc] = useState('Services, shared environment variables, and isolated container network.');
  const [envs, setEnvs] = useState<string[]>(['Production', 'Staging', 'PR Previews']);
  const [defaultNode, setDefaultNode] = useState(state.nodes[0]?.name || 'fra-hetzner-01');
  const [isolatedNetwork, setIsolatedNetwork] = useState(true);

  const toggleEnv = (env: string) => {
    setEnvs((prev) =>
      prev.includes(env) ? prev.filter((e) => e !== env) : [...prev, env],
    );
  };

  const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'new-project';

  return (
    <SlideOverSheet
      open={open}
      eyebrow={`${state.workspace.slug} organization`}
      title="Create new project"
      description="Create a project to group services, shared environment variables, and private Docker networks. You can attach Git, Dockerfile, Docker Compose, or image sources when adding services."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onSubmit({
                slug: cleanSlug,
                description: desc.trim(),
                defaultNode,
                isolatedNetwork,
                environments: envs.length ? envs : ['Production'],
                gitProvider: 'none',
              });
              onClose();
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Create project
          </Button>
        </>
      }
    >
      <InputField
        label="Project name"
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        helper={`Used for internal DNS: *.${cleanSlug}.internal`}
      />

      <label className="block space-y-1.5">
        <span className="block text-xs font-medium text-ink">Description</span>
        <textarea
          rows={3}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-[5px] text-ink outline-none focus:border-secondary"
        />
      </label>

      <div className="space-y-2">
        <span className="block text-xs font-medium text-ink">Initial environments</span>
        <div className="grid grid-cols-3 gap-2">
          {['Production', 'Staging', 'PR Previews'].map((env) => {
            const active = envs.includes(env);
            return (
              <button
                key={env}
                type="button"
                onClick={() => toggleEnv(env)}
                className={`px-3 py-2 rounded-[5px] border text-xs font-medium cursor-pointer ${
                  active
                    ? 'border-secondary bg-secondary-soft text-ink'
                    : 'border-line bg-canvas text-ink-muted'
                }`}
              >
                {env}
              </button>
            );
          })}
        </div>
      </div>

      <SelectField
        label="Default target server node"
        value={defaultNode}
        onChange={(e) => setDefaultNode(e.target.value)}
      >
        {state.nodes.map((n) => (
          <option key={n.id} value={n.name}>
            {n.name} ({n.region} · {n.cpuPct.toFixed(0)}% CPU)
          </option>
        ))}
      </SelectField>

      <label className="flex items-start justify-between gap-3 p-4 rounded-[6px] border border-line bg-surface-low/60 cursor-pointer">
        <div>
          <p className="text-xs font-semibold text-ink">Isolated Docker bridge network</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Automatically creates {cleanSlug}-net with internal DNS discovery.
          </p>
        </div>
        <input
          type="checkbox"
          checked={isolatedNetwork}
          onChange={(e) => setIsolatedNetwork(e.target.checked)}
          className="mt-1 accent-accent w-4 h-4"
        />
      </label>
    </SlideOverSheet>
  );
}
