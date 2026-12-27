import React, { useState } from 'react';
import {
  Boxes,
  TerminalSquare,
  Database,
  Server,
  Activity,
  ShieldCheck,
  KeyRound,
  Clock3,
  HardDriveDownload,
  Settings,
  Search,
  Sun,
  Moon,
  Plus,
  Menu,
  X,
  LogIn,
  LogOut,
  ChevronsUpDown,
  Check,
  Building2,
} from 'lucide-react';
import type { ViewId } from '../../types/scace.ts';

const AVATAR_URL = '/src/assets/images/avatar_maya_chen_1798378798557.jpg';

const NAV_ITEMS: { id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'projects', label: 'Projects & Deploys', icon: Boxes },
  { id: 'build-logs', label: 'Build Logs', icon: TerminalSquare },
  { id: 'templates', label: 'Templates & DBs', icon: Database },
  { id: 'nodes', label: 'Server Nodes', icon: Server },
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'domains', label: 'Domains & SSL', icon: ShieldCheck },
  { id: 'env', label: 'Env & Secrets', icon: KeyRound },
  { id: 'cron', label: 'Cron & Jobs', icon: Clock3 },
  { id: 'backups', label: 'Backups', icon: HardDriveDownload },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activeView,
  breadcrumb,
  workspaceSlug,
  regionSummary,
  onlineNodes,
  totalNodes,
  theme,
  onToggleTheme,
  onNavigate,
  onOpenCommand,
  onPrimaryAction,
  primaryActionLabel = 'New project',
  headerExtras,
  user,
  onSignIn,
  onSignOut,
  organizations = [],
  activeOrgId,
  onSwitchOrg,
  onCreateOrg,
  children,
}: {
  activeView: ViewId;
  breadcrumb: React.ReactNode;
  workspaceSlug: string;
  regionSummary: string;
  onlineNodes: number;
  totalNodes: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (view: ViewId) => void;
  onOpenCommand: () => void;
  onPrimaryAction: () => void;
  primaryActionLabel?: string;
  headerExtras?: React.ReactNode;
  user: { displayName: string | null; email: string | null } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  organizations?: { id: string; slug: string; label: string; regionSummary: string }[];
  activeOrgId?: string;
  onSwitchOrg?: (orgId: string) => void;
  onCreateOrg?: () => void;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);

  const navMatches = (id: ViewId) => {
    if (id === 'projects') {
      return activeView === 'projects' || activeView === 'project-detail' || activeView === 'service-detail';
    }
    return activeView === id;
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-surface border-r border-line">
      <div className="px-4 py-4 flex items-center justify-between gap-2 border-b border-line/70">
        <button
          onClick={() => {
            onNavigate('projects');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
        >
          <span className="w-7 h-7 rounded-[5px] bg-accent text-accent-ink flex items-center justify-center shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 2.5L20 7v10l-8 4.5L4 17V7l8-4.5z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path d="M12 12l8-5M12 12v9.5M12 12L4 7" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.85" />
            </svg>
          </span>
          <span className="font-display text-base font-bold tracking-tight text-ink">
            Scace
          </span>
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-ink-muted hover:text-ink"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pt-3 pb-2 relative">
        <button
          onClick={() => setOrgMenuOpen((v) => !v)}
          aria-expanded={orgMenuOpen}
          aria-haspopup="listbox"
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[5px] bg-surface-low border border-line hover:border-line-strong text-left cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink truncate">{workspaceSlug}</p>
            <p className="text-[11px] text-ink-muted truncate">{regionSummary}</p>
          </div>
          <ChevronsUpDown className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
        </button>

        {orgMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setOrgMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              role="listbox"
              aria-label="Switch organization"
              className="absolute left-3 right-3 top-full mt-1 z-40 rounded-[6px] border border-line bg-surface shadow-xl overflow-hidden py-1"
            >
              <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                Organizations
              </p>
              {organizations.map((org) => {
                const isActive = org.id === activeOrgId;
                return (
                  <button
                    key={org.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      onSwitchOrg?.(org.id);
                      setOrgMenuOpen(false);
                      setMobileOpen(false);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-surface-low ${
                      isActive ? 'bg-surface-low/70' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink truncate">{org.label}</p>
                      <p className="text-[10px] font-mono text-ink-subtle truncate">
                        {org.slug} · {org.regionSummary}
                      </p>
                    </div>
                    {isActive && <Check className="w-3.5 h-3.5 text-ink shrink-0" />}
                  </button>
                );
              })}
              <div className="mt-1 pt-1 border-t border-line/70 px-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOrgMenuOpen(false);
                    setMobileOpen(false);
                    onCreateOrg?.();
                  }}
                  className="w-full px-2 py-1.5 rounded-[4px] flex items-center gap-2 text-xs font-medium text-ink hover:bg-surface-low cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  Create organization
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = navMatches(item.id);
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[5px] text-xs font-medium whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-secondary-soft text-accent dark:bg-surface-mid dark:text-ink'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-low'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-line p-3 space-y-3">
        <div className="flex items-center justify-between text-[11px] text-ink-muted px-1">
          <span className="font-medium text-ink tabular-nums">
            {onlineNodes}/{totalNodes} nodes online
          </span>
          <span className="font-mono text-ink-subtle">Traefik v3</span>
        </div>

        <div className="flex items-center gap-2.5 px-1">
          <div className="w-8 h-8 rounded-full overflow-hidden bg-surface-mid border border-line shrink-0 flex items-center justify-center text-[11px] font-semibold text-ink">
            <img
              src={AVATAR_URL}
              alt="Operator avatar"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink truncate">
              {user?.displayName || 'Maya Chen'}
            </p>
            <p className="text-[11px] text-ink-subtle truncate">
              {user ? 'Cloud synced' : 'Platform Lead'}
            </p>
          </div>
          {user ? (
            <button
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface-low cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={onSignIn}
              title="Sign in with Google to sync to PostgreSQL"
              aria-label="Sign in with Google"
              className="p-1.5 rounded-md text-secondary hover:bg-surface-low cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      {/* Desktop persistent left rail */}
      <aside className="hidden lg:block w-[236px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[256px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-surface/95 backdrop-blur-sm border-b border-line px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-[5px] border border-line text-ink-muted hover:text-ink cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              {breadcrumb}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenCommand}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-[5px] border border-line bg-canvas text-ink-subtle hover:text-ink hover:border-line-strong text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search services, commits, nodes</span>
              <kbd className="ml-2 px-1.5 py-0.5 text-[10px] font-mono rounded-[3px] border border-line bg-surface text-ink-muted">
                ⌘K
              </kbd>
            </button>

            <button
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-[5px] border border-line bg-canvas text-ink-muted hover:text-ink hover:bg-surface-low cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {headerExtras}

            <button
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-[5px] bg-accent hover:bg-accent-hover text-accent-ink text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{primaryActionLabel}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
