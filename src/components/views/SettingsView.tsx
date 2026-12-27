import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Download,
  KeyRound,
  ShieldCheck,
  GitBranch,
  Trash2,
  Send,
  Search,
  Copy,
  Rocket,
  Unlink,
  ExternalLink,
} from 'lucide-react';
import type { ScaceState, SettingsTab } from '../../types/scace.ts';
import { isTrustedOAuthOrigin } from '../../lib/oauthOrigin.ts';
import { Button, Card, InputField, SelectField, StatusText } from '../ui/Primitives.tsx';

export interface GitRepoSummary {
  id: string;
  name: string;
  url: string;
  branch: string;
  visibility: string;
  updatedAt: string;
}

export interface IntegrationsStatus {
  github: {
    configured: boolean;
    connected: boolean;
    login: string | null;
    avatarUrl: string | null;
  };
  gitlab: {
    configured: boolean;
    connected: boolean;
    login: string | null;
    avatarUrl: string | null;
    baseUrl: string;
  };
}

interface TeamMember {
  name: string;
  email: string;
  role: 'Owner' | 'Platform Engineer' | 'Developer' | 'Viewer';
  twoFa: string;
}

export function SettingsView({
  state,
  initialTab = 'general',
  onUpdateWorkspace,
  onOpenCreateToken,
  onOpenManageSsh,
  onRevokeToken,
  onDeployRepo,
  onToast,
}: {
  state: ScaceState;
  initialTab?: SettingsTab;
  onUpdateWorkspace: (patch: Partial<ScaceState['workspace']>) => void;
  onOpenCreateToken: () => void;
  onOpenManageSsh: () => void;
  onRevokeToken: (tokenId: string) => void;
  onDeployRepo: (provider: 'github' | 'gitlab', repoUrl: string, name: string, branch: string) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [acmeEmail, setAcmeEmail] = useState(state.workspace.acmeEmail);
  const [s3Bucket, setS3Bucket] = useState(state.workspace.s3Bucket);
  const [s3Region, setS3Region] = useState(state.workspace.s3Region);
  const [retention, setRetention] = useState(String(state.workspace.s3RetentionDays));
  const [slackWebhook, setSlackWebhook] = useState(state.workspace.slackWebhook);
  const [discordWebhook, setDiscordWebhook] = useState(state.workspace.discordWebhook);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditCat, setAuditCat] = useState('All');

  // Team state
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([
    { name: 'Maya Chen', email: 'maya@acme-commerce.dev', role: 'Owner', twoFa: 'Active' },
    { name: 'David Park', email: 'david@acme-commerce.dev', role: 'Platform Engineer', twoFa: 'Active' },
    { name: 'Sofia Rossi', email: 'sofia@acme-commerce.dev', role: 'Developer', twoFa: 'Active' },
  ]);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMember['role']>('Developer');

  // Active sessions state
  const [sessions, setSessions] = useState([
    { id: 'sess_1', device: 'macOS · Chrome 131', ip: '84.112.42.19', lastSeen: 'Current session' },
    { id: 'sess_2', device: 'Linux · Scace CLI v2.8', ip: '138.201.48.92', lastSeen: '42m ago' },
  ]);

  // Real GitHub & GitLab OAuth state
  const [intStatus, setIntStatus] = useState<IntegrationsStatus>({
    github: { configured: false, connected: false, login: null, avatarUrl: null },
    gitlab: { configured: false, connected: false, login: null, avatarUrl: null, baseUrl: 'https://gitlab.com' },
  });
  const [ghRepos, setGhRepos] = useState<GitRepoSummary[]>([]);
  const [glProjects, setGlProjects] = useState<GitRepoSummary[]>([]);
  const [gitlabBaseUrl, setGitlabBaseUrl] = useState('https://gitlab.com');
  const [connectingProvider, setConnectingProvider] = useState<'github' | 'gitlab' | null>(null);
  const [syncing, setSyncing] = useState<'github' | 'gitlab' | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const callbackUrl = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const fetchIntegrationStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/integrations/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as IntegrationsStatus;
      setIntStatus(data);
      if (data.gitlab.baseUrl) setGitlabBaseUrl(data.gitlab.baseUrl);
    } catch {
      // ignore offline
    }
  }, []);

  const syncGitHubRepos = useCallback(async () => {
    setSyncing('github');
    try {
      const res = await fetch('/api/integrations/github/repos', { credentials: 'include' });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Connect GitHub to sync live repositories.');
      }
      const data = (await res.json()) as { repos: GitRepoSummary[] };
      setGhRepos(data.repos);
      onToast(`Synced ${data.repos.length} GitHub repositories`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to sync GitHub repos', 'error');
    } finally {
      setSyncing(null);
    }
  }, [onToast]);

  const syncGitLabProjects = useCallback(async () => {
    setSyncing('gitlab');
    try {
      const res = await fetch('/api/integrations/gitlab/projects', { credentials: 'include' });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Connect GitLab to sync live projects.');
      }
      const data = (await res.json()) as { projects: GitRepoSummary[] };
      setGlProjects(data.projects);
      onToast(`Synced ${data.projects.length} GitLab projects`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to sync GitLab projects', 'error');
    } finally {
      setSyncing(null);
    }
  }, [onToast]);

  useEffect(() => {
    void fetchIntegrationStatus();
  }, [fetchIntegrationStatus]);

  useEffect(() => {
    if (intStatus.github.connected && ghRepos.length === 0) void syncGitHubRepos();
    if (intStatus.gitlab.connected && glProjects.length === 0) void syncGitLabProjects();
  }, [intStatus.github.connected, intStatus.gitlab.connected, ghRepos.length, glProjects.length, syncGitHubRepos, syncGitLabProjects]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        setOauthError(null);
        void fetchIntegrationStatus();
        if (event.data.provider === 'github') {
          onToast('GitHub account connected');
          void syncGitHubRepos();
        } else if (event.data.provider === 'gitlab') {
          onToast('GitLab account connected');
          void syncGitLabProjects();
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        setOauthError(event.data.error || 'OAuth authentication failed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [fetchIntegrationStatus, syncGitHubRepos, syncGitLabProjects, onToast]);

  const handleConnect = async (provider: 'github' | 'gitlab') => {
    setOauthError(null);
    setConnectingProvider(provider);
    try {
      const qs =
        provider === 'gitlab' && gitlabBaseUrl.trim()
          ? `?baseUrl=${encodeURIComponent(gitlabBaseUrl.trim())}`
          : '';
      const res = await fetch(`/api/auth/${provider}/url${qs}`, { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || `Failed to start ${provider} OAuth.`);
      }
      const popup = window.open(data.url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        setConnectingProvider(null);
        setOauthError('Please allow popups for this site to connect your account.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        void fetchIntegrationStatus();
      }, 500);
    } catch (err) {
      setConnectingProvider(null);
      setOauthError(err instanceof Error ? err.message : 'OAuth error');
    }
  };

  const handleDisconnect = async (provider: 'github' | 'gitlab') => {
    try {
      const res = await fetch(`/api/integrations/${provider}/disconnect`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Disconnect failed.');
      if (provider === 'github') setGhRepos([]);
      if (provider === 'gitlab') setGlProjects([]);
      await fetchIntegrationStatus();
      onToast(`Disconnected ${provider === 'github' ? 'GitHub' : 'GitLab'}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not disconnect', 'error');
    }
  };

  const copyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      onToast('Callback URL copied');
    } catch {
      onToast('Callback URL ready to copy');
    }
  };

  const filteredAudit = useMemo(() => {
    return state.auditLogs.filter((e) => {
      if (auditCat !== 'All' && e.category !== auditCat) return false;
      if (auditQuery.trim()) {
        const q = auditQuery.toLowerCase();
        return (
          e.action.toLowerCase().includes(q) ||
          e.target.toLowerCase().includes(q) ||
          e.actor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.auditLogs, auditCat, auditQuery]);

  const exportAuditJsonl = () => {
    const body = filteredAudit.map((e) => JSON.stringify(e)).join('\n');
    const blob = new Blob([body], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scace-audit-log.jsonl';
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Exported ${filteredAudit.length} audit events as JSONL`);
  };

  const defaultGhRepos: GitRepoSummary[] = [
    { id: 'd1', name: 'acme-commerce/api-gateway', url: 'https://github.com/acme-commerce/api-gateway', branch: 'main', visibility: 'Private', updatedAt: 'Sample' },
    { id: 'd2', name: 'acme-commerce/web-storefront', url: 'https://github.com/acme-commerce/web-storefront', branch: 'main', visibility: 'Private', updatedAt: 'Sample' },
    { id: 'd3', name: 'acme-commerce/worker-billing', url: 'https://github.com/acme-commerce/worker-billing', branch: 'main', visibility: 'Private', updatedAt: 'Sample' },
  ];
  const defaultGlProjects: GitRepoSummary[] = [
    { id: 'g1', name: 'acme-infra/docs-portal', url: 'https://gitlab.acme-infra.dev/acme-infra/docs-portal', branch: 'main', visibility: 'private', updatedAt: 'Sample' },
    { id: 'g2', name: 'acme-infra/auth-proxy', url: 'https://gitlab.acme-infra.dev/acme-infra/auth-proxy', branch: 'main', visibility: 'private', updatedAt: 'Sample' },
  ];

  const displayedGhRepos = intStatus.github.connected ? ghRepos : defaultGhRepos;
  const displayedGlProjects = intStatus.gitlab.connected ? glProjects : defaultGlProjects;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Workspace settings</h1>
        <p className="text-sm text-muted-foreground">
          Cluster configuration, real GitHub &amp; GitLab OAuth integrations, access controls, security, and audit logs.
        </p>
      </div>

      {/* 5 sub-tabs */}
      <div className="flex items-center gap-6 border-b border-border overflow-x-auto">
        {([
          ['general', 'General, Team & Backups'],
          ['github', 'GitHub'],
          ['gitlab', 'GitLab'],
          ['account', 'Account & Security'],
          ['audit', 'Audit Log'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => {
              setTab(key);
              setOauthError(null);
            }}
            className={`pb-3 text-xs sm:text-sm font-medium whitespace-nowrap border-b-2 -mb-px cursor-pointer ${
              tab === key
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-foreground">Cluster identity &amp; ACME</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField label="Workspace slug" value={state.workspace.slug} readOnly />
              <InputField
                label="Let's Encrypt ACME email"
                type="email"
                value={acmeEmail}
                onChange={(e) => setAcmeEmail(e.target.value)}
              />
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-foreground">S3 backups &amp; alert webhooks</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <InputField label="S3 bucket" value={s3Bucket} onChange={(e) => setS3Bucket(e.target.value)} />
              <InputField label="Region" value={s3Region} onChange={(e) => setS3Region(e.target.value)} />
              <InputField
                label="Retention (days)"
                type="number"
                value={retention}
                onChange={(e) => setRetention(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField
                label="Slack alert webhook"
                value={slackWebhook}
                onChange={(e) => setSlackWebhook(e.target.value)}
              />
              <InputField
                label="Discord alert webhook"
                placeholder="https://discord.com/api/webhooks/..."
                value={discordWebhook}
                onChange={(e) => setDiscordWebhook(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onToast('Test alert delivered to configured webhook')}
              >
                <Send className="w-3.5 h-3.5" />
                Send test alert
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  onUpdateWorkspace({
                    acmeEmail,
                    s3Bucket,
                    s3Region,
                    s3RetentionDays: Number(retention) || 30,
                    slackWebhook,
                    discordWebhook,
                  })
                }
              >
                Save workspace settings
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Team &amp; access control</h2>
              <Button variant="secondary" size="sm" onClick={() => setShowInvite((v) => !v)}>
                <Plus className="w-3.5 h-3.5" />
                Invite member
              </Button>
            </div>
            {showInvite && (
              <div className="p-4 border-b border-border bg-surface-low/50 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <InputField label="Full name" placeholder="Alex Kim" value={inviteName} onChange={(e) => setInviteName(e.target.value)} />
                <InputField label="Email" type="email" placeholder="alex@acme.dev" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
                <SelectField label="Role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as TeamMember['role'])}>
                  <option value="Platform Engineer">Platform Engineer</option>
                  <option value="Developer">Developer</option>
                  <option value="Viewer">Viewer</option>
                </SelectField>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!inviteName.trim() || !inviteEmail.trim()) return;
                    setTeamMembers((prev) => [
                      ...prev,
                      { name: inviteName.trim(), email: inviteEmail.trim(), role: inviteRole, twoFa: 'Pending' },
                    ]);
                    setInviteName('');
                    setInviteEmail('');
                    setShowInvite(false);
                    onToast(`Invited ${inviteName.trim()} (${inviteRole})`);
                  }}
                >
                  Send invite
                </Button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-low/50 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2.5 px-5">Member</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">2FA</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {teamMembers.map((m) => (
                    <tr key={m.email}>
                      <td className="py-2.5 px-5">
                        <p className="font-semibold text-foreground">{m.name}</p>
                        <p className="text-[11px] font-mono text-ink-subtle">{m.email}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={m.role}
                          onChange={(e) => {
                            const nextRole = e.target.value as TeamMember['role'];
                            setTeamMembers((prev) => prev.map((x) => (x.email === m.email ? { ...x, role: nextRole } : x)));
                            onToast(`Updated ${m.name} role to ${nextRole}`);
                          }}
                          className="h-7 px-2 rounded-[4px] border border-border bg-background text-xs text-foreground"
                        >
                          <option value="Owner">Owner</option>
                          <option value="Platform Engineer">Platform Engineer</option>
                          <option value="Developer">Developer</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusText status={m.twoFa} />
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        {m.role !== 'Owner' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setTeamMembers((prev) => prev.filter((x) => x.email !== m.email));
                              onToast(`Removed ${m.name} from workspace`);
                            }}
                          >
                            Remove
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'github' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <GitBranch className="w-4 h-4 text-secondary" />
                  <h2 className="text-sm font-semibold text-foreground">GitHub App &amp; OAuth Integration</h2>
                  <StatusText status={intStatus.github.connected ? `Connected (${intStatus.github.login})` : 'Not connected'} />
                </div>
                <p className="text-xs text-muted-foreground">
                  Authorize GitHub to browse live repositories, attach webhooks, and launch one-click PR previews on{' '}
                  <span className="font-mono text-secondary">*.preview.scace.dev</span>.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {intStatus.github.connected ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => void syncGitHubRepos()} disabled={syncing === 'github'}>
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing === 'github' ? 'animate-spin' : ''}`} />
                      Sync repos
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => void handleDisconnect('github')}>
                      <Unlink className="w-3.5 h-3.5" />
                      Disconnect
                    </Button>
                  </>
                ) : (
                  <Button variant="primary" size="sm" onClick={() => void handleConnect('github')} disabled={connectingProvider === 'github'}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    {connectingProvider === 'github' ? 'Connecting...' : 'Connect GitHub'}
                  </Button>
                )}
              </div>
            </div>

            {oauthError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 rounded-[5px] px-3 py-2">
                {oauthError}
              </p>
            )}

            <div className="pt-3 border-t border-border grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <span className="font-medium text-foreground">OAuth Callback URL</span>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={callbackUrl}
                    className="flex-1 h-8 px-2.5 font-mono text-[11px] bg-surface-low border border-border rounded-[4px] text-muted-foreground"
                  />
                  <Button variant="secondary" size="sm" onClick={copyCallback}>
                    <Copy className="w-3 h-3" />
                    Copy
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <span className="font-medium text-foreground">Required Secrets</span>
                <p className="font-mono text-[11px] text-muted-foreground pt-1">
                  GITHUB_CLIENT_ID · GITHUB_CLIENT_SECRET ({intStatus.github.configured ? 'Configured' : 'Set in Settings > Secrets'})
                </p>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                {intStatus.github.connected ? `Synced repositories (${displayedGhRepos.length})` : 'Sample authorized repositories'}
              </span>
              <span className="text-[11px] font-mono text-ink-subtle">Scopes: read:user repo read:org</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-low/50 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2.5 px-5">Repository</th>
                    <th className="py-2.5 px-4">Branch</th>
                    <th className="py-2.5 px-4">Visibility</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {displayedGhRepos.map((repo) => (
                    <tr key={repo.id}>
                      <td className="py-2.5 px-5 font-mono text-foreground">{repo.name}</td>
                      <td className="py-2.5 px-4 font-mono text-muted-foreground">{repo.branch}</td>
                      <td className="py-2.5 px-4 text-muted-foreground">{repo.visibility}</td>
                      <td className="py-2.5 px-5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onDeployRepo('github', repo.url, repo.name.split('/').pop() || 'app', repo.branch)}
                        >
                          <Rocket className="w-3 h-3" />
                          Deploy
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'gitlab' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <GitBranch className="w-4 h-4 text-secondary" />
                  <h2 className="text-sm font-semibold text-foreground">GitLab SaaS &amp; Self-Hosted Integration</h2>
                  <StatusText status={intStatus.gitlab.connected ? `Connected (${intStatus.gitlab.login})` : 'Not connected'} />
                </div>
                <p className="text-xs text-muted-foreground">
                  Connect gitlab.com or a self-hosted HTTPS instance to import projects and deploy merge request previews.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {intStatus.gitlab.connected ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => void syncGitLabProjects()} disabled={syncing === 'gitlab'}>
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing === 'gitlab' ? 'animate-spin' : ''}`} />
                      Sync projects
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => void handleDisconnect('gitlab')}>
                      <Unlink className="w-3.5 h-3.5" />
                      Disconnect
                    </Button>
                  </>
                ) : (
                  <Button variant="primary" size="sm" onClick={() => void handleConnect('gitlab')} disabled={connectingProvider === 'gitlab'}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    {connectingProvider === 'gitlab' ? 'Connecting...' : 'Connect GitLab'}
                  </Button>
                )}
              </div>
            </div>

            {oauthError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 rounded-[5px] px-3 py-2">
                {oauthError}
              </p>
            )}

            <div className="pt-3 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <InputField
                label="GitLab instance URL"
                value={gitlabBaseUrl}
                onChange={(e) => setGitlabBaseUrl(e.target.value)}
                placeholder="https://gitlab.com"
              />
              <div className="space-y-1">
                <span className="font-medium text-foreground block">OAuth Callback URL</span>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={callbackUrl}
                    className="flex-1 h-9 px-2.5 font-mono text-[11px] bg-surface-low border border-border rounded-[5px] text-muted-foreground"
                  />
                  <Button variant="secondary" size="sm" onClick={copyCallback}>
                    <Copy className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <span className="font-medium text-foreground block">Required Secrets</span>
                <p className="font-mono text-[11px] text-muted-foreground pt-2">
                  GITLAB_CLIENT_ID · GITLAB_CLIENT_SECRET ({intStatus.gitlab.configured ? 'Configured' : 'Set in Secrets'})
                </p>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                {intStatus.gitlab.connected ? `Synced GitLab projects (${displayedGlProjects.length})` : 'Sample authorized projects'}
              </span>
              <span className="text-[11px] font-mono text-ink-subtle">Scopes: read_user read_api read_repository</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-low/50 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2.5 px-5">Project path</th>
                    <th className="py-2.5 px-4">Branch</th>
                    <th className="py-2.5 px-4">Visibility</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {displayedGlProjects.map((proj) => (
                    <tr key={proj.id}>
                      <td className="py-2.5 px-5 font-mono text-foreground">{proj.name}</td>
                      <td className="py-2.5 px-4 font-mono text-muted-foreground">{proj.branch}</td>
                      <td className="py-2.5 px-4 text-muted-foreground">{proj.visibility}</td>
                      <td className="py-2.5 px-5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onDeployRepo('gitlab', proj.url, proj.name.split('/').pop() || 'app', proj.branch)}
                        >
                          <Rocket className="w-3 h-3" />
                          Deploy
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'account' && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-foreground">Operator profile</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <InputField label="Display name" defaultValue="Maya Chen" />
              <InputField label="Email" defaultValue="maya@acme-commerce.dev" />
              <SelectField label="Audit log timezone" defaultValue="UTC">
                <option value="UTC">UTC</option>
                <option value="Europe/Berlin">Europe/Berlin</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Asia/Singapore">Asia/Singapore</option>
              </SelectField>
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Password &amp; 2FA (TOTP)
                </h3>
                <StatusText status="Active" />
              </div>
              <p className="text-xs text-muted-foreground">
                Authenticator app verified. 6 recovery codes stored offline.
              </p>
            </Card>
            <Card className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-secondary" />
                  Cluster SSH keys ({state.sshKeys.length})
                </h3>
                <Button variant="secondary" size="sm" onClick={onOpenManageSsh}>
                  Manage SSH keys
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Ed25519 keys authorized for direct node bootstrap and shell access.
              </p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Personal API tokens</h2>
                <p className="text-xs text-muted-foreground">Stored as SHA-256 hashes; raw values shown once at creation.</p>
              </div>
              <Button variant="primary" size="sm" onClick={onOpenCreateToken}>
                <Plus className="w-3.5 h-3.5" />
                Create token
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-low/50 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2.5 px-5">Token name</th>
                    <th className="py-2.5 px-4">Prefix</th>
                    <th className="py-2.5 px-4">Scopes</th>
                    <th className="py-2.5 px-4">Expires</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {state.apiTokens.map((tok) => (
                    <tr key={tok.id}>
                      <td className="py-2.5 px-5 font-semibold text-foreground">{tok.name}</td>
                      <td className="py-2.5 px-4 font-mono text-muted-foreground">{tok.prefix}</td>
                      <td className="py-2.5 px-4 font-mono text-ink-subtle">{tok.scopes.join(', ')}</td>
                      <td className="py-2.5 px-4 font-mono text-ink-subtle">{tok.expiresLabel}</td>
                      <td className="py-2.5 px-5 text-right">
                        <Button variant="ghost" size="sm" onClick={() => onRevokeToken(tok.id)}>
                          <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          Revoke
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Active sessions</h2>
              {sessions.length > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSessions((prev) => prev.slice(0, 1));
                    onToast('Revoked all other active sessions');
                  }}
                >
                  Revoke others
                </Button>
              )}
            </div>
            <div className="divide-y divide-border/80 text-xs">
              {sessions.map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-foreground">{s.device}</p>
                    <p className="text-[11px] font-mono text-ink-subtle">{s.ip} · {s.lastSeen}</p>
                  </div>
                  {s.lastSeen !== 'Current session' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSessions((prev) => prev.filter((x) => x.id !== s.id));
                        onToast(`Revoked session ${s.device}`);
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3" />
                <input
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Search actor, action, target..."
                  className="h-8 pl-8 pr-3 text-xs bg-card border border-border rounded-[5px] text-foreground outline-none focus:border-secondary"
                />
              </label>
              <select
                value={auditCat}
                onChange={(e) => setAuditCat(e.target.value)}
                className="h-8 px-3 text-xs bg-card border border-border rounded-[5px] text-foreground"
              >
                <option value="All">All categories</option>
                <option value="Deploy">Deploy</option>
                <option value="Security">Security</option>
                <option value="Config">Config</option>
                <option value="Node">Node</option>
                <option value="Backup">Backup</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-ink-subtle">90d retention · S3 SIEM active</span>
              <Button variant="secondary" size="sm" onClick={exportAuditJsonl}>
                <Download className="w-3.5 h-3.5" />
                Export JSONL
              </Button>
            </div>
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-low/50 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2.5 px-5">Timestamp</th>
                    <th className="py-2.5 px-4">Actor</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-5">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {filteredAudit.map((e) => (
                    <tr key={e.id} className="hover:bg-surface-low/40">
                      <td className="py-2.5 px-5 font-mono text-ink-subtle whitespace-nowrap">{e.timestampLabel}</td>
                      <td className="py-2.5 px-4 font-medium text-foreground">{e.actor}</td>
                      <td className="py-2.5 px-4 font-mono text-secondary">{e.category}</td>
                      <td className="py-2.5 px-4 text-foreground">{e.action}</td>
                      <td className="py-2.5 px-5 font-mono text-muted-foreground">{e.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
