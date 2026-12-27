import React, { useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, Card, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export function ManageSshKeysSheet({
  open,
  state,
  onClose,
  onAddKey,
  onRevokeKey,
}: {
  open: boolean;
  state: ScaceState;
  onClose: () => void;
  onAddKey: (label: string, scope: string, publicKey: string) => void;
  onRevokeKey: (id: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [scope, setScope] = useState('All cluster nodes');
  const [pubKey, setPubKey] = useState('');

  return (
    <SlideOverSheet
      open={open}
      eyebrow="Operator security"
      title="Manage SSH keys"
      description="Authorize Ed25519 or RSA 4096 public keys for cluster node enrollment and shell access."
      onClose={onClose}
    >
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-ink">
          Registered keys ({state.sshKeys.length})
        </h3>
        {state.sshKeys.map((k) => (
          <Card key={k.id} className="p-3.5 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-ink font-mono truncate">
                {k.label} {k.isPrimary ? '· Primary' : ''}
              </p>
              <p className="text-[11px] font-mono text-ink-subtle truncate">{k.fingerprint}</p>
              <p className="text-[11px] text-ink-muted">
                {k.scope} · Added {k.addedLabel}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onRevokeKey(k.id)}>
              <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              Revoke
            </Button>
          </Card>
        ))}
      </div>

      <div className="pt-4 border-t border-line space-y-3">
        <h3 className="text-xs font-semibold text-ink">Add new SSH public key</h3>
        <InputField
          label="Key label"
          placeholder="laptop-workstation-ed25519"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <SelectField label="Access scope" value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="All cluster nodes">All cluster nodes</option>
          <option value="fra-hetzner-01 only">fra-hetzner-01 only</option>
          <option value="nyc-do-02 only">nyc-do-02 only</option>
          <option value="sgp-vultr-01 only">sgp-vultr-01 only</option>
        </SelectField>
        <label className="block space-y-1.5">
          <span className="block text-xs font-medium text-ink">Public key (Ed25519 / RSA 4096)</span>
          <textarea
            rows={4}
            value={pubKey}
            onChange={(e) => setPubKey(e.target.value)}
            placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI..."
            className="w-full p-3 rounded-[5px] bg-canvas border border-line font-mono text-xs text-ink outline-none focus:border-secondary"
          />
        </label>
        <Button
          variant="primary"
          disabled={!label.trim() || pubKey.trim().length < 16}
          onClick={() => {
            onAddKey(label.trim(), scope, pubKey.trim());
            setLabel('');
            setPubKey('');
          }}
          className="w-full"
        >
          <Plus className="w-3.5 h-3.5" />
          Authorize SSH key
        </Button>
      </div>
    </SlideOverSheet>
  );
}
