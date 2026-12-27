import React, { useState } from 'react';
import { Copy, KeyRound, ShieldAlert } from 'lucide-react';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

const SCOPE_OPTIONS = [
  { id: 'deploy:write', desc: 'Trigger deployments and rollbacks' },
  { id: 'deploy:read', desc: 'Read build status and deployment logs' },
  { id: 'nodes:read', desc: 'Inspect server nodes and telemetry' },
  { id: 'env:write', desc: 'Manage encrypted environment secrets' },
  { id: 'admin:workspace', desc: 'Full workspace and member administration' },
];

export function CreateTokenSheet({
  open,
  onClose,
  onCreate,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, expiresLabel: string, scopes: string[]) => Promise<string>;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState('CI Release Pipeline');
  const [expires, setExpires] = useState('90 days');
  const [scopes, setScopes] = useState<string[]>(['deploy:write', 'deploy:read']);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleScope = (id: string) => {
    setScopes((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  };

  const handleClose = () => {
    setCreatedToken(null);
    onClose();
  };

  return (
    <SlideOverSheet
      open={open}
      eyebrow="API access"
      title="Create API token"
      description="Generate a scoped bearer token for CI pipelines, CLI commands, and automated rollbacks."
      onClose={handleClose}
      footer={
        createdToken ? (
          <Button variant="primary" onClick={handleClose} className="ml-auto">
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={handleClose}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim() || scopes.length === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  const raw = await onCreate(name.trim(), expires, scopes);
                  setCreatedToken(raw);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {busy ? 'Generating...' : 'Generate token'}
            </Button>
          </>
        )
      }
    >
      {createdToken ? (
        <div className="space-y-4">
          <div className="p-4 rounded-[6px] bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <p>Copy this token now. Only a SHA-256 hash is stored—it will not be shown again.</p>
          </div>
          <div className="flex gap-2">
            <input
              readOnly
              value={createdToken}
              className="flex-1 px-3 py-2 text-xs font-mono bg-terminal text-terminal-ink rounded-[5px] border border-line"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(createdToken);
                  onToast('API token copied to clipboard');
                } catch {
                  onToast('Token ready to copy');
                }
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </Button>
          </div>
        </div>
      ) : (
        <>
          <InputField label="Token name" value={name} onChange={(e) => setName(e.target.value)} />
          <SelectField label="Expiration" value={expires} onChange={(e) => setExpires(e.target.value)}>
            <option value="30 days">30 days</option>
            <option value="90 days">90 days</option>
            <option value="1 year">1 year</option>
            <option value="Never">Never</option>
          </SelectField>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink">Permission scopes</span>
            <div className="space-y-2">
              {SCOPE_OPTIONS.map((sc) => (
                <label
                  key={sc.id}
                  className="flex items-start gap-3 p-3 rounded-[5px] border border-line bg-canvas cursor-pointer hover:bg-surface-low/60"
                >
                  <input
                    type="checkbox"
                    checked={scopes.includes(sc.id)}
                    onChange={() => toggleScope(sc.id)}
                    className="mt-0.5 accent-accent"
                  />
                  <div>
                    <p className="text-xs font-mono font-semibold text-ink">{sc.id}</p>
                    <p className="text-[11px] text-ink-muted">{sc.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-ink-subtle">
            Tokens are prefixed with <span className="font-mono">sc_pat_</span> and hashed with SHA-256 before storage.
          </p>
        </>
      )}
    </SlideOverSheet>
  );
}
