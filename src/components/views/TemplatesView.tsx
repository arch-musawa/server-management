import React, { useMemo, useState } from 'react';
import {
  Database,
  Search,
  RefreshCw,
  ExternalLink,
  BookOpen,
  Code2,
  Rocket,
  FileCode2,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import type { DokployTemplateSummary, ScaceState } from '../../types/scace.ts';
import { RUNNING_TEMPLATE_INSTANCES } from '../../data/initialState.ts';
import { Button, Card, StatusText } from '../ui/Primitives.tsx';

function TemplateLogo({ template }: { template: DokployTemplateSummary }) {
  const [failed, setFailed] = useState(false);

  if (!template.logoUrl || failed) {
    return (
      <div className="w-9 h-9 rounded-[5px] border border-line bg-surface-low flex items-center justify-center shrink-0 text-xs font-mono font-bold text-ink-muted">
        {template.name.slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <div className="w-9 h-9 rounded-[5px] border border-line bg-white dark:bg-[#161616] p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
      <img
        src={template.logoUrl}
        alt={`${template.name} logo`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
}

const PAGE_SIZE = 24;

export function TemplatesView({
  state,
  templates,
  tags,
  loading,
  error,
  source,
  updatedAt,
  onRefresh,
  onDeployTemplate,
  onOpenService,
}: {
  state: ScaceState;
  templates: DokployTemplateSummary[];
  tags: { tag: string; count: number }[];
  loading: boolean;
  error: string | null;
  source: 'dokploy' | 'github' | 'fallback';
  updatedAt: string | null;
  onRefresh: () => void;
  onDeployTemplate: (templateId: string, nodeName: string, initialTab?: 'configure' | 'compose' | 'mounts') => void;
  onOpenService?: (serviceId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('all');
  const [targetNode, setTargetNode] = useState(state.nodes[0]?.name || 'fra-hetzner-01');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Merge seeded template instances with any newly deployed database/compose services
  const runningInstances = useMemo(() => {
    const deployedStacks = state.services
      .filter((s) => s.sourceType === 'database' || s.sourceType === 'docker' || s.buildPack.includes('Compose'))
      .map((s) => ({
        id: s.id,
        name: s.name,
        node: s.nodeName,
        detail: `${s.buildPack} · :${s.containerPort}`,
        status: s.status === 'Ready' ? 'Healthy' : s.status,
        serviceId: s.id,
      }));

    const seenNames = new Set(deployedStacks.map((d) => d.name));
    const staticFallback = RUNNING_TEMPLATE_INSTANCES.filter((r) => !seenNames.has(r.name)).map((r) => ({
      id: r.id,
      name: r.name,
      node: r.node,
      detail: r.detail,
      status: r.status,
      serviceId: state.services.find((s) => s.name === r.name)?.id,
    }));

    return [...deployedStacks, ...staticFallback];
  }, [state.services]);

  const topTags = useMemo(() => tags.slice(0, 12), [tags]);
  const extraTags = useMemo(() => tags.slice(12, 60), [tags]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (selectedTag !== 'all' && !tpl.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.id.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.includes(q))
      );
    });
  }, [templates, selectedTag, query]);

  const visibleTemplates = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleTemplates.length;

  const handleTagSelect = (tag: string) => {
    setSelectedTag(tag);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Templates &amp; one-click stacks
            </h1>
            {templates.length > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-[4px] border border-line bg-surface-low text-ink-muted">
                {templates.length} blueprints
              </span>
            )}
          </div>
          <p className="text-sm text-ink-muted max-w-2xl">
            Live blueprints synced from the official Dokploy templates registry. Inspect Docker Compose files, customize domains and secrets, and deploy to any cluster node.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <span className="hidden sm:inline">Target node:</span>
            <select
              value={targetNode}
              onChange={(e) => setTargetNode(e.target.value)}
              aria-label="Target cluster node"
              className="px-3 py-2 rounded-[5px] bg-surface border border-line font-mono text-xs text-ink"
            >
              {state.nodes.map((n) => (
                <option key={n.id} value={n.name}>
                  {n.name} ({((n.ramUsedGb / n.ramTotalGb) * 100).toFixed(0)}% RAM)
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" size="sm" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync catalog
          </Button>
        </div>
      </div>

      {/* Running instances strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-ink-muted">
            Running on cluster ({runningInstances.length})
          </h2>
          <span className="text-[11px] font-mono text-ink-subtle">
            Source: {source === 'dokploy' ? 'templates.dokploy.com' : source === 'github' ? 'GitHub raw' : 'Local cache'}
            {updatedAt ? ` · synced ${new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {runningInstances.slice(0, 6).map((inst) => (
            <button
              key={inst.id}
              type="button"
              onClick={() => inst.serviceId && onOpenService?.(inst.serviceId)}
              className={`text-left ${inst.serviceId ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <Card className="p-3.5 space-y-1.5 hover:border-line-strong transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink font-mono truncate">{inst.name}</p>
                  <StatusText status={inst.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-ink-muted font-mono gap-2">
                  <span className="truncate">{inst.node}</span>
                  <span className="font-sans text-ink-subtle truncate">{inst.detail}</span>
                </div>
              </Card>
            </button>
          ))}
        </div>
      </div>

      {/* Search & Tag Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex items-center flex-1 min-w-[240px] max-w-lg">
            <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search 800+ templates (e.g. supabase, n8n, ghost, postgres, plausible)..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-surface border border-line rounded-[5px] text-ink placeholder:text-ink-subtle outline-none focus:border-secondary"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2.5 text-ink-subtle hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </label>

          {extraTags.length > 0 && (
            <select
              value={extraTags.some((t) => t.tag === selectedTag) ? selectedTag : ''}
              onChange={(e) => handleTagSelect(e.target.value || 'all')}
              aria-label="More categories"
              className="px-3 py-2 text-xs bg-surface border border-line rounded-[5px] text-ink font-medium"
            >
              <option value="">More tags…</option>
              {extraTags.map((t) => (
                <option key={t.tag} value={t.tag}>
                  {t.tag} ({t.count})
                </option>
              ))}
            </select>
          )}

          <span className="text-xs font-mono tabular-nums text-ink-subtle ml-auto">
            {filtered.length} matching
          </span>
        </div>

        {/* Tag tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => handleTagSelect('all')}
            className={`px-3 py-1.5 rounded-[5px] text-xs font-medium whitespace-nowrap border cursor-pointer ${
              selectedTag === 'all'
                ? 'bg-accent text-accent-ink border-accent'
                : 'bg-surface text-ink-muted border-line hover:text-ink hover:border-line-strong'
            }`}
          >
            All ({templates.length})
          </button>
          {topTags.map((t) => (
            <button
              key={t.tag}
              type="button"
              onClick={() => handleTagSelect(t.tag)}
              className={`px-3 py-1.5 rounded-[5px] text-xs font-medium whitespace-nowrap border capitalize cursor-pointer ${
                selectedTag === t.tag
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-surface text-ink-muted border-line hover:text-ink hover:border-line-strong'
              }`}
            >
              {t.tag} <span className="font-mono text-[10px] opacity-75 ml-0.5">{t.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[6px] border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onRefresh}>
            Retry
          </Button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && templates.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, idx) => (
            <Card key={idx} className="p-5 space-y-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[5px] bg-surface-mid" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 w-32 bg-surface-mid rounded-[4px]" />
                  <div className="h-3 w-16 bg-surface-low rounded-[4px]" />
                </div>
              </div>
              <div className="h-8 w-full bg-surface-low rounded-[4px]" />
              <div className="h-7 w-full bg-surface-low rounded-[4px]" />
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <Database className="w-8 h-8 text-ink-subtle mx-auto" />
          <p className="text-sm font-medium text-ink">No templates match &ldquo;{query || selectedTag}&rdquo;</p>
          <p className="text-xs text-ink-muted">Try clearing your search or choosing another category tag.</p>
          <div className="flex justify-center gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setSelectedTag('all');
              }}
            >
              Reset filters
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleTemplates.map((tpl) => (
              <Card
                key={tpl.id}
                className="p-5 flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <TemplateLogo template={tpl} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-ink truncate">{tpl.name}</h3>
                        <span className="text-[11px] font-mono text-ink-subtle shrink-0">
                          {tpl.version.startsWith('v') ? tpl.version : `v${tpl.version}`}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-ink-subtle truncate">{tpl.id}</p>
                    </div>
                  </div>

                  <p className="text-xs text-ink-muted leading-relaxed line-clamp-2 min-h-[2.5rem]">
                    {tpl.description || 'One-click Docker Compose stack ready to deploy on your cluster.'}
                  </p>

                  {tpl.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {tpl.tags.slice(0, 3).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleTagSelect(tag)}
                          className="px-2 py-0.5 text-[10px] font-medium rounded-[4px] border border-line bg-surface-low text-ink-muted hover:text-ink hover:border-line-strong capitalize cursor-pointer"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-line/70 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {tpl.links.github && (
                      <a
                        href={tpl.links.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="GitHub repository"
                        aria-label={`${tpl.name} GitHub`}
                        className="p-1.5 rounded-[4px] text-ink-subtle hover:text-ink hover:bg-surface-low"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {tpl.links.docs && (
                      <a
                        href={tpl.links.docs}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Documentation"
                        aria-label={`${tpl.name} docs`}
                        className="p-1.5 rounded-[4px] text-ink-subtle hover:text-ink hover:bg-surface-low"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {tpl.links.website && (
                      <a
                        href={tpl.links.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Website"
                        aria-label={`${tpl.name} website`}
                        className="p-1.5 rounded-[4px] text-ink-subtle hover:text-ink hover:bg-surface-low"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onDeployTemplate(tpl.id, targetNode, 'compose')}
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      Compose
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onDeployTemplate(tpl.id, targetNode, 'configure')}
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      Deploy
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {remaining > 0 && (
            <div className="flex items-center justify-center pt-2">
              <Button
                variant="secondary"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Load more ({remaining} remaining)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
