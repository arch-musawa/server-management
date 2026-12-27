import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Boxes,
  Server,
  TerminalSquare,
  Database,
  Plus,
  Moon,
  Sun,
  HardDriveDownload,
  CornerDownLeft,
} from 'lucide-react';
import type { DokployTemplateSummary, ScaceState, ViewId } from '../types/scace.ts';
import { TEMPLATE_CATALOG } from '../data/initialState.ts';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  state,
  templates = [],
  theme,
  onClose,
  onNavigate,
  onOpenProject,
  onOpenService,
  onOpenBuildLog,
  onDeployTemplate,
  onCreateProject,
  onToggleTheme,
  onRunSnapshot,
}: {
  open: boolean;
  state: ScaceState;
  templates?: DokployTemplateSummary[];
  theme: 'light' | 'dark';
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
  onOpenProject: (projectKey: string) => void;
  onOpenService: (serviceId: string) => void;
  onOpenBuildLog: (deployId: string) => void;
  onDeployTemplate: (templateId: string) => void;
  onCreateProject: () => void;
  onToggleTheme: () => void;
  onRunSnapshot: () => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: 'act-new-proj',
        group: 'Quick actions',
        label: 'Create new project',
        subtitle: 'Group services, env vaults, and isolated bridge network',
        icon: Plus,
        onSelect: onCreateProject,
      },
      {
        id: 'act-theme',
        group: 'Quick actions',
        label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        subtitle: 'Toggle console appearance',
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: onToggleTheme,
      },
      {
        id: 'act-snap',
        group: 'Quick actions',
        label: 'Run database snapshot now',
        subtitle: 'Create an S3 backup of pg-primary',
        icon: HardDriveDownload,
        onSelect: onRunSnapshot,
      },
      ...state.projects.map((p) => ({
        id: `proj-${p.id}`,
        group: 'Projects',
        label: p.slug,
        subtitle: `${p.networkName} · ${p.defaultNode}`,
        icon: Boxes,
        onSelect: () => onOpenProject(p.id),
      })),
      ...state.services.map((s) => ({
        id: `svc-${s.id}`,
        group: 'Services',
        label: s.name,
        subtitle: `${s.domain} · ${s.nodeName} · ${s.status}`,
        icon: Boxes,
        onSelect: () => onOpenService(s.id),
      })),
      ...state.nodes.map((n) => ({
        id: `node-${n.id}`,
        group: 'Server nodes',
        label: n.name,
        subtitle: `${n.region} · ${n.role} · ${n.cpuPct.toFixed(0)}% CPU`,
        icon: Server,
        onSelect: () => onNavigate('nodes'),
      })),
      ...state.deployments.slice(0, 4).map((d) => ({
        id: `dep-${d.id}`,
        group: 'Build logs',
        label: `${d.serviceName} (${d.releaseTag})`,
        subtitle: `${d.branch} @ ${d.commitSha} · ${d.status}`,
        icon: TerminalSquare,
        onSelect: () => onOpenBuildLog(d.id),
      })),
      ...(templates.length > 0
        ? templates.map((t) => ({
            id: `tpl-${t.id}`,
            group: 'Dokploy templates',
            label: `Deploy ${t.name}`,
            subtitle: t.description || t.id,
            icon: Database,
            onSelect: () => onDeployTemplate(t.id),
          }))
        : TEMPLATE_CATALOG.map((t) => ({
            id: `tpl-${t.id}`,
            group: 'Templates',
            label: `Deploy ${t.name}`,
            subtitle: t.defaultImage,
            icon: Database,
            onSelect: () => onDeployTemplate(t.id),
          }))),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 40);
    return list
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.subtitle.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q),
      )
      .slice(0, 50);
  }, [
    query,
    state,
    templates,
    theme,
    onCreateProject,
    onToggleTheme,
    onRunSnapshot,
    onOpenProject,
    onOpenService,
    onNavigate,
    onOpenBuildLog,
    onDeployTemplate,
  ]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative z-10 w-full max-w-xl bg-surface border border-line rounded-[6px] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-line">
          <Search className="w-4 h-4 text-ink-subtle shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a project, service, node, log, or action..."
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-subtle outline-none"
          />
          <button
            onClick={onClose}
            className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-line text-ink-muted hover:text-ink cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <p className="text-xs text-ink-muted text-center py-10">
              No matching resources or actions found.
            </p>
          ) : (
            items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[5px] hover:bg-surface-low text-left cursor-pointer group"
                >
                  <Icon className="w-4 h-4 text-ink-subtle group-hover:text-accent shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-ink truncate">{item.label}</p>
                    <p className="text-[11px] text-ink-subtle truncate">
                      {item.group} · {item.subtitle}
                    </p>
                  </div>
                  <CornerDownLeft className="w-3.5 h-3.5 text-ink-subtle opacity-0 group-hover:opacity-100 shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
