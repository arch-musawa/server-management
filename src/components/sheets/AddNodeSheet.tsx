import React, { useState } from 'react';
import { Copy, Server } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export function AddNodeSheet({
  open,
  state,
  onClose,
  onSubmit,
  onToast,
}: {
  open: boolean;
  state: ScaceState;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    region: string;
    host: string;
    sshPort: number;
    sshUser: string;
  }) => void;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState('lon-hetzner-03');
  const [region, setRegion] = useState('London · EU West');
  const [host, setHost] = useState('185.199.108.42');
  const [sshPort, setSshPort] = useState('22');
  const [sshUser, setSshUser] = useState('root');
  const [sshKey, setSshKey] = useState(state.sshKeys[0]?.label || 'default-ed25519');

  const bootstrapCmd = `curl -sSL https://get.scace.dev/install.sh | sh -s -- --join ${state.workspace.slug} --role worker`;

  const copyBootstrap = async () => {
    try {
      await navigator.clipboard.writeText(bootstrapCmd);
      onToast('Bootstrap command copied');
    } catch {
      onToast('Bootstrap command ready');
    }
  };

  return (
    <SlideOverSheet
      open={open}
      eyebrow="Cluster enrollment"
      title="Add server node"
      description="Connect any Ubuntu 22.04/24.04 VPS over SSH to join the Scace overlay mesh and Traefik ingress pool."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              if (!name.trim() || !host.trim()) return;
              onSubmit({
                name: name.trim(),
                region: region.trim(),
                host: host.trim(),
                sshPort: Number(sshPort) || 22,
                sshUser: sshUser.trim() || 'root',
              });
              onClose();
            }}
          >
            <Server className="w-3.5 h-3.5" />
            Verify SSH &amp; provision node
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <InputField label="Hostname" value={name} onChange={(e) => setName(e.target.value)} />
        <InputField label="Region label" value={region} onChange={(e) => setRegion(e.target.value)} />
      </div>

      <InputField label="Public IPv4 / hostname" value={host} onChange={(e) => setHost(e.target.value)} />

      <div className="grid grid-cols-2 gap-3">
        <InputField label="SSH port" type="number" value={sshPort} onChange={(e) => setSshPort(e.target.value)} />
        <InputField label="SSH user" value={sshUser} onChange={(e) => setSshUser(e.target.value)} />
      </div>

      <SelectField label="SSH authentication key" value={sshKey} onChange={(e) => setSshKey(e.target.value)}>
        {state.sshKeys.map((k) => (
          <option key={k.id} value={k.label}>{k.label}</option>
        ))}
      </SelectField>

      <div className="rounded-[6px] overflow-hidden border border-line bg-terminal">
        <div className="px-4 py-2 bg-terminal-header border-b border-slate-800 flex items-center justify-between">
          <span className="text-[11px] font-mono text-terminal-muted">Manual bootstrap command</span>
          <button
            type="button"
            onClick={copyBootstrap}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-slate-700 text-terminal-ink hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            Copy
          </button>
        </div>
        <pre className="p-3.5 text-xs font-mono text-terminal-ink overflow-x-auto">{bootstrapCmd}</pre>
      </div>
    </SlideOverSheet>
  );
}
