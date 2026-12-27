import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw, Search, ShieldCheck, Globe, Trash2 } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, Card, InputField, SelectField, StatusText } from '../ui/Primitives.tsx';

export function DomainsView({
  state,
  onAddDomain,
  onDeleteDomain,
  onToast,
}: {
  state: ScaceState;
  onAddDomain: (hostname: string, targetService: string, nodeName: string, routeType: 'Production' | 'Wildcard & Preview' | 'Redirect') => void;
  onDeleteDomain: (id: string) => void;
  onToast: (msg: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'Production' | 'Wildcard & Preview'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [hostname, setHostname] = useState('');
  const [target, setTarget] = useState(state.services[0]?.name || 'api-gateway');
  const [node, setNode] = useState(state.nodes[0]?.name || 'fra-hetzner-01');
  const [routeType, setRouteType] = useState<'Production' | 'Wildcard & Preview' | 'Redirect'>('Production');

  const filtered = useMemo(() => {
    return state.domains.filter((d) => {
      if (tab !== 'all' && d.routeType !== tab) return false;
      if (query.trim() && !d.hostname.toLowerCase().includes(query.toLowerCase()) && !d.targetService.toLowerCase().includes(query.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [state.domains, tab, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">Domains &amp; SSL</h1>
          <p className="text-sm text-ink-muted">
            Manage custom hostnames, wildcard preview certificates, and Traefik HTTP/3 edge routing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onToast('DNS verification succeeded for all active records')}>
            <RefreshCw className="w-3.5 h-3.5" />
            Verify all DNS
          </Button>
          <Button variant="primary" size="sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="w-3.5 h-3.5" />
            Add domain
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Active routes</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">{state.domains.length}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">TLS 1.3 valid</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {state.domains.filter((d) => d.tlsStatus.includes('Valid') || d.tlsStatus.includes('Wildcard')).length}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Wildcard previews</p>
          <p className="text-sm font-mono font-semibold text-secondary pt-1">*.preview.scace.dev</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Next auto-renewal</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">49 days</p>
        </Card>
      </div>

      {showAdd && (
        <Card className="p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <InputField
            label="Hostname"
            placeholder="admin.scace.dev"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            className="md:col-span-2"
          />
          <SelectField label="Target service" value={target} onChange={(e) => setTarget(e.target.value)}>
            {state.services.map((s) => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </SelectField>
          <SelectField label="Route type" value={routeType} onChange={(e) => setRouteType(e.target.value as 'Production' | 'Wildcard & Preview' | 'Redirect')}>
            <option value="Production">Production</option>
            <option value="Wildcard & Preview">Wildcard &amp; Preview</option>
            <option value="Redirect">Redirect</option>
          </SelectField>
          <Button
            variant="primary"
            onClick={() => {
              if (!hostname.trim()) return;
              onAddDomain(hostname.trim(), target, node, routeType);
              setHostname('');
              setShowAdd(false);
            }}
          >
            Add route
          </Button>
          <div className="md:col-span-5">
            <SelectField label="Edge node" value={node} onChange={(e) => setNode(e.target.value)} className="max-w-xs">
              {state.nodes.map((n) => (
                <option key={n.id} value={n.name}>{n.name}</option>
              ))}
            </SelectField>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-[5px] bg-surface-low border border-line">
          {([
            ['all', 'All routes'],
            ['Production', 'Production'],
            ['Wildcard & Preview', 'Wildcard & previews'],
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

        <label className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter hostname or service..."
            className="pl-8 pr-3 py-1.5 text-xs bg-surface border border-line rounded-[5px] text-ink outline-none focus:border-secondary"
          />
        </label>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                <th className="py-2.5 px-5">Hostname</th>
                <th className="py-2.5 px-4">Target service</th>
                <th className="py-2.5 px-4">TLS certificate</th>
                <th className="py-2.5 px-4">Node</th>
                <th className="py-2.5 px-4">Renewal</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-surface-low/40">
                  <td className="py-3 px-5 font-mono text-secondary">{d.hostname}</td>
                  <td className="py-3 px-4 font-mono text-ink">{d.targetService}</td>
                  <td className="py-3 px-4 text-ink-muted">{d.tlsStatus}</td>
                  <td className="py-3 px-4 font-mono text-ink-muted">{d.nodeName}</td>
                  <td className="py-3 px-4 font-mono text-ink-subtle">{d.renewalLabel}</td>
                  <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                    <StatusText status={d.status} />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${d.hostname}`}
                      onClick={() => onDeleteDomain(d.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-ink">ACME &amp; Cloudflare DNS-01</h3>
            <p className="text-xs text-ink-muted">
              Automated Let&apos;s Encrypt issuance for {state.workspace.acmeEmail}. Wildcard preview certs renew 30 days before expiry.
            </p>
          </div>
        </Card>
        <Card className="p-5 flex items-start gap-3">
          <Globe className="w-5 h-5 text-tertiary shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-ink">Traefik HTTP/3 &amp; QUIC</h3>
            <p className="text-xs text-ink-muted">
              UDP/443 advertised on all cluster nodes with automatic TLS 1.3 redirect and Brotli/Gzip compression.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
