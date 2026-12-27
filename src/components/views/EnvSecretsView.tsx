import React, { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Plus,
  Download,
  RotateCw,
  ShieldCheck,
  Trash2,
  Pencil,
  Check,
  X,
  Copy,
} from 'lucide-react';
import type { EnvVarItem, ScaceState } from '../../types/scace.ts';
import { Button, Card, InputField, SelectField } from '../ui/Primitives.tsx';

export function EnvSecretsView({
  state,
  onAddEnvVar,
  onUpdateEnvVar,
  onRotateSecret,
  onDeleteEnvVar,
  onOpenProject,
  onToast,
}: {
  state: ScaceState;
  onAddEnvVar: (key: string, value: string, scope: 'Runtime' | 'Build + Runtime') => void;
  onUpdateEnvVar: (
    id: string,
    patch: Partial<Pick<EnvVarItem, 'keyName' | 'secretValue' | 'scope'>>,
  ) => void;
  onRotateSecret: (id: string) => void;
  onDeleteEnvVar: (id: string) => void;
  onOpenProject: (projectKey: string) => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'all' | 'cluster' | 'project'>('all');
  const [reveal, setReveal] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [value, setValue] = useState('');
  const [scope, setScope] = useState<'Runtime' | 'Build + Runtime'>('Runtime');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKey, setEditKey] = useState('');
  const [editVal, setEditVal] = useState('');
  const [editScope, setEditScope] = useState<'Runtime' | 'Build + Runtime'>('Runtime');

  const visible = useMemo(() => {
    return state.envVars.filter((e) => {
      if (tab === 'cluster') return e.level === 'cluster';
      if (tab === 'project') return e.level === 'project' || e.level === 'service';
      return true;
    });
  }, [state.envVars, tab]);

  const startEdit = (env: EnvVarItem) => {
    setEditingId(env.id);
    setEditKey(env.keyName);
    setEditVal(env.secretValue);
    setEditScope(env.scope);
  };

  const commitEdit = (id: string) => {
    if (!editKey.trim()) return;
    onUpdateEnvVar(id, {
      keyName: editKey.trim().toUpperCase(),
      secretValue: editVal,
      scope: editScope,
    });
    setEditingId(null);
  };

  const copySecret = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      onToast(`Copied ${key}`);
    } catch {
      onToast(`Ready to copy ${key}`);
    }
  };

  const exportVault = () => {
    const content = visible.map((e) => `${e.keyName}=${e.valueMasked}`).join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scace-vault-redacted.env';
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported redacted .env vault manifest');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">Environment &amp; secrets vault</h1>
          <p className="text-sm text-ink-muted">
            Cluster-global and project-scoped keys encrypted with AES-256-GCM before container injection. Edit, rotate, or delete secrets in place.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="secondary" size="sm" onClick={() => setReveal((v) => !v)}>
            {reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {reveal ? 'Hide values' : 'Reveal values'}
          </Button>
          <Button variant="secondary" size="sm" onClick={exportVault}>
            <Download className="w-3.5 h-3.5" />
            Export vault
          </Button>
          <Button variant="primary" size="sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="w-3.5 h-3.5" />
            Add cluster secret
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Total keys</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">{state.envVars.length}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Cluster global</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {state.envVars.filter((e) => e.level === 'cluster').length}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Cipher</p>
          <p className="text-lg font-semibold font-mono text-ink">AES-256-GCM</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Last rotation</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {state.envVars.some((e) => e.updatedLabel.toLowerCase().includes('just now')) ? 'Just now' : '4d ago'}
          </p>
        </Card>
      </div>

      {showAdd && (
        <Card className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <InputField
            label="Secret key"
            placeholder="CLOUDFLARE_API_TOKEN"
            value={keyName}
            onChange={(e) => setKeyName(e.target.value.toUpperCase())}
          />
          <InputField
            label="Secret value"
            placeholder="Enter value..."
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <SelectField
            label="Injection scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'Runtime' | 'Build + Runtime')}
          >
            <option value="Runtime">Runtime</option>
            <option value="Build + Runtime">Build + Runtime</option>
          </SelectField>
          <Button
            variant="primary"
            onClick={() => {
              if (!keyName.trim()) return;
              onAddEnvVar(keyName.trim(), value, scope);
              setKeyName('');
              setValue('');
              setShowAdd(false);
            }}
          >
            Save secret
          </Button>
        </Card>
      )}

      <div className="flex items-center gap-1 p-1 rounded-[5px] bg-surface-low border border-line w-fit">
        {([
          ['all', 'All keys'],
          ['cluster', 'Cluster global'],
          ['project', 'Project scoped'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-[4px] cursor-pointer whitespace-nowrap ${
              tab === key ? 'bg-surface text-ink border border-line/70 shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                <th className="py-2.5 px-5">Key</th>
                <th className="py-2.5 px-4">Value</th>
                <th className="py-2.5 px-4">Scope</th>
                <th className="py-2.5 px-4">Inherited by</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {visible.map((env) => {
                const isEditing = editingId === env.id;
                return (
                  <tr key={env.id} className="hover:bg-surface-low/40">
                    <td className="py-3 px-5 font-mono font-semibold text-ink">
                      {isEditing ? (
                        <input
                          value={editKey}
                          onChange={(e) => setEditKey(e.target.value.toUpperCase())}
                          className="w-full min-w-[140px] px-2 py-1 text-xs font-mono bg-canvas border border-line rounded-[4px] text-ink outline-none focus:border-secondary"
                        />
                      ) : (
                        env.keyName
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-ink-muted max-w-[280px]">
                      {isEditing ? (
                        <input
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          placeholder="New secret value"
                          className="w-full min-w-[180px] px-2 py-1 text-xs font-mono bg-canvas border border-line rounded-[4px] text-ink outline-none focus:border-secondary"
                        />
                      ) : (
                        <span className="block truncate">{reveal ? env.secretValue : env.valueMasked}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-ink-muted">
                      {isEditing ? (
                        <select
                          value={editScope}
                          onChange={(e) => setEditScope(e.target.value as 'Runtime' | 'Build + Runtime')}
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
                          <Button variant="primary" size="sm" onClick={() => commitEdit(env.id)}>
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="ghost" size="sm" aria-label={`Edit ${env.keyName}`} onClick={() => startEdit(env)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" aria-label={`Copy ${env.keyName}`} onClick={() => copySecret(env.secretValue, env.keyName)}>
                            <Copy className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => onRotateSecret(env.id)}>
                            <RotateCw className="w-3.5 h-3.5" />
                            Rotate
                          </Button>
                          {env.projectKey && (
                            <Button variant="ghost" size="sm" onClick={() => onOpenProject(env.projectKey)}>
                              Project
                            </Button>
                          )}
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

      <Card className="p-4 flex items-center gap-3 bg-surface-low/60">
        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <p className="text-xs text-ink-muted">
          KMS master envelope key is healthy and synced across all {state.nodes.length} cluster node{state.nodes.length === 1 ? '' : 's'}. Values remain redacted in exports and build logs.
        </p>
      </Card>
    </div>
  );
}
