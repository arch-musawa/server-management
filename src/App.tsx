import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowLeft } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { createInitialScaceState } from './data/initialState.ts';
import type {
  DeploymentItem,
  DokployTemplateSummary,
  EnvVarItem,
  ScaceState,
  SettingsTab,
  SheetType,
  ViewId,
} from './types/scace.ts';
import { TEMPLATE_CATALOG } from './data/initialState.ts';
import type { TelemetryPoint } from './components/charts/TelemetryChart.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ToastStack } from './components/ui/Primitives.tsx';
import { ProjectsOverview } from './components/views/ProjectsOverview.tsx';
import { ProjectDetailView } from './components/views/ProjectDetailView.tsx';
import { ServiceDetailView } from './components/views/ServiceDetailView.tsx';
import { BuildLogsView } from './components/views/BuildLogsView.tsx';
import { TemplatesView } from './components/views/TemplatesView.tsx';
import { ServerNodesView } from './components/views/ServerNodesView.tsx';
import { MonitoringView } from './components/views/MonitoringView.tsx';
import { DomainsView } from './components/views/DomainsView.tsx';
import { EnvSecretsView } from './components/views/EnvSecretsView.tsx';
import { CronJobsView } from './components/views/CronJobsView.tsx';
import { BackupsView } from './components/views/BackupsView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { CreateProjectSheet } from './components/sheets/CreateProjectSheet.tsx';
import { AddServiceSheet, type AddServicePayload } from './components/sheets/AddServiceSheet.tsx';
import { DeployTemplateSheet, type TemplateProvisionPayload } from './components/sheets/DeployTemplateSheet.tsx';
import { AddNodeSheet } from './components/sheets/AddNodeSheet.tsx';
import { CreateTokenSheet } from './components/sheets/CreateTokenSheet.tsx';
import { ManageSshKeysSheet } from './components/sheets/ManageSshKeysSheet.tsx';
import { CreateOrgSheet } from './components/sheets/CreateOrgSheet.tsx';

function makeSeedTelemetry(): TelemetryPoint[] {
  const pts: TelemetryPoint[] = [];
  const baseCpu = [34, 38, 41, 39, 44, 48, 52, 46, 43, 47, 51, 45, 42, 46, 44, 41];
  const baseMem = [58, 59, 60, 60, 61, 63, 64, 63, 62, 62, 63, 62, 61, 62, 62, 63];
  for (let i = 0; i < baseCpu.length; i++) {
    const minsAgo = (baseCpu.length - 1 - i) * 3;
    const label = minsAgo === 0 ? 'Now' : `-${minsAgo}m`;
    pts.push({ label, cpu: baseCpu[i], mem: baseMem[i] });
  }
  return pts;
}

function nowUtcLabel(): string {
  return `${new Date().toISOString().slice(11, 19)} UTC`;
}

function shortId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

interface OrgEntry {
  id: string;
  state: ScaceState;
}

const ORGS_STORAGE_KEY = 'scace-orgs-v1';

function loadInitialOrgs(): { orgs: OrgEntry[]; activeOrgId: string } {
  try {
    const raw = window.localStorage.getItem(ORGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { orgs?: OrgEntry[]; activeOrgId?: string };
      if (Array.isArray(parsed.orgs) && parsed.orgs.length > 0 && parsed.orgs[0]?.state?.workspace) {
        const activeId = parsed.orgs.some((o) => o.id === parsed.activeOrgId)
          ? (parsed.activeOrgId as string)
          : parsed.orgs[0].id;
        return { orgs: parsed.orgs, activeOrgId: activeId };
      }
    }
  } catch {
    // ignore storage read error
  }
  return {
    orgs: [{ id: 'org_acme', state: createInitialScaceState() }],
    activeOrgId: 'org_acme',
  };
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('scace-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage failure
    }
    return 'light';
  });

  const initialOrgsData = useMemo(() => loadInitialOrgs(), []);
  const [orgs, setOrgs] = useState<OrgEntry[]>(initialOrgsData.orgs);
  const [activeOrgId, setActiveOrgId] = useState<string>(initialOrgsData.activeOrgId);
  const [state, setState] = useState<ScaceState>(() => {
    const found = initialOrgsData.orgs.find((o) => o.id === initialOrgsData.activeOrgId);
    return found ? found.state : createInitialScaceState();
  });
  const [user, setUser] = useState<User | null>(null);
  const [activeView, setActiveView] = useState<ViewId>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => state.projects[0]?.id || 'proj_9f2a4c');
  const [selectedServiceId, setSelectedServiceId] = useState<string>(() => state.services[0]?.id || 'svc_a84f91');
  const [selectedDeployId, setSelectedDeployId] = useState<string>(() => state.deployments[0]?.id || 'dep_482');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [sheet, setSheet] = useState<SheetType>(null);
  const [servicePrefill, setServicePrefill] = useState<{
    provider: 'github' | 'gitlab';
    repo: string;
    name: string;
    branch: string;
  } | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>(() => makeSeedTelemetry());
  const [toasts, setToasts] = useState<{ id: string; message: string; tone?: 'default' | 'success' | 'error' }[]>([]);
  const [dokployTemplates, setDokployTemplates] = useState<DokployTemplateSummary[]>([]);
  const [dokployTags, setDokployTags] = useState<{ tag: string; count: number }[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState<boolean>(true);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [templatesSource, setTemplatesSource] = useState<'dokploy' | 'github' | 'fallback'>('dokploy');
  const [templatesUpdatedAt, setTemplatesUpdatedAt] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const toast = useCallback((message: string, tone: 'default' | 'success' | 'error' = 'success') => {
    const id = shortId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    const t = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
    timersRef.current.push(t);
  }, []);

  // Sync theme to documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('scace-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist structural workspace changes for the active organization in localStorage
  useEffect(() => {
    setOrgs((prev) => {
      const next = prev.map((org) => (org.id === activeOrgId ? { ...org, state } : org));
      try {
        window.localStorage.setItem(ORGS_STORAGE_KEY, JSON.stringify({ orgs: next, activeOrgId }));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, [
    activeOrgId,
    state.workspace,
    state.projects,
    state.services,
    state.deployments,
    state.envVars,
    state.domains,
    state.volumes,
    state.cronJobs,
    state.backups,
    state.apiTokens,
    state.sshKeys,
    state.auditLogs,
  ]);

  // Cleanup scheduled timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // ⌘K / Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Auth listener & PostgreSQL workspace hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const res = await authFetch('/api/workspace');
          if (!res.ok) throw new Error('Unable to sync workspace from database.');
          const remote: ScaceState = await res.json();
          setState(remote);
          if (remote.projects[0]) setSelectedProjectId(remote.projects[0].id);
          if (remote.services[0]) setSelectedServiceId(remote.services[0].id);
          if (remote.deployments[0]) setSelectedDeployId(remote.deployments[0].id);
          toast('Synced workspace with PostgreSQL');
        } catch (err) {
          console.error('Workspace sync error:', err);
          toast('Running in live preview mode (DB sync unavailable)', 'error');
        }
      }
    });
    return () => unsub();
  }, [toast]);

  // Load live Dokploy templates catalog from backend proxy
  const loadTemplatesCatalog = useCallback(async (forceRefresh = false) => {
    setTemplatesLoading(true);
    setTemplatesError(null);
    try {
      const url = forceRefresh ? '/api/templates?refresh=1' : '/api/templates';
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Catalog returned HTTP ${res.status}`);
      const data: {
        source: 'dokploy' | 'github';
        updatedAt: string;
        tags: { tag: string; count: number }[];
        templates: DokployTemplateSummary[];
      } = await res.json();
      setDokployTemplates(data.templates);
      setDokployTags(data.tags);
      setTemplatesSource(data.source);
      setTemplatesUpdatedAt(data.updatedAt);
      if (forceRefresh) toast(`Synced ${data.templates.length} Dokploy templates`);
    } catch (err) {
      console.warn('Could not reach live Dokploy catalog, falling back to local presets:', err);
      const fallbackList: DokployTemplateSummary[] = TEMPLATE_CATALOG.map((t) => ({
        id: t.id,
        name: t.name,
        version: t.versions[0] || 'latest',
        description: t.description,
        logo: '',
        logoUrl: '',
        links: {},
        tags: [t.category.toLowerCase()],
      }));
      const tagMap = new Map<string, number>();
      fallbackList.forEach((tpl) =>
        tpl.tags.forEach((tg) => tagMap.set(tg, (tagMap.get(tg) || 0) + 1)),
      );
      setDokployTemplates((prev) => (prev.length > 0 ? prev : fallbackList));
      setDokployTags((prev) =>
        prev.length > 0 ? prev : Array.from(tagMap.entries()).map(([tag, count]) => ({ tag, count })),
      );
      setTemplatesSource('fallback');
      setTemplatesError('Could not reach the live Dokploy catalog. Showing bundled presets.');
    } finally {
      setTemplatesLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadTemplatesCatalog(false);
  }, [loadTemplatesCatalog]);

  // Live telemetry ticker (updates CPU, memory, and SVG chart continuously)
  useEffect(() => {
    const id = window.setInterval(() => {
      setState((prev) => {
        const nextNodes = prev.nodes.map((n) => {
          const deltaCpu = (Math.random() - 0.48) * 3.4;
          const nextCpu = Math.max(12, Math.min(89, n.cpuPct + deltaCpu));
          const deltaRam = (Math.random() - 0.5) * 0.25;
          const nextRam = Math.max(2, Math.min(n.ramTotalGb - 1, n.ramUsedGb + deltaRam));
          const nextNet = Math.max(60, Math.round(n.netMbps + (Math.random() - 0.5) * 18));
          const nextIo = Math.max(18, Math.round(n.diskIoMb + (Math.random() - 0.5) * 10));
          return { ...n, cpuPct: nextCpu, ramUsedGb: nextRam, netMbps: nextNet, diskIoMb: nextIo };
        });
        return { ...prev, nodes: nextNodes };
      });

      setTelemetryHistory((prev) => {
        const last = prev[prev.length - 1] || { cpu: 44, mem: 62 };
        const cpu = Math.max(18, Math.min(86, last.cpu + (Math.random() - 0.48) * 4.5));
        const mem = Math.max(48, Math.min(84, last.mem + (Math.random() - 0.5) * 1.4));
        const timeStr = new Date().toISOString().slice(14, 19);
        return [...prev.slice(-15), { label: timeStr, cpu, mem }];
      });
    }, 2500);
    return () => window.clearInterval(id);
  }, []);

  const persistIfSignedIn = useCallback(
    async (url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => {
      if (!auth.currentUser) return null;
      try {
        const res = await authFetch(url, {
          method,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
          console.error(`API ${method} ${url} failed with status ${res.status}`);
          toast('Could not save change to database', 'error');
          return null;
        }
        return await res.json();
      } catch (err) {
        console.error('API request failed:', err);
        return null;
      }
    },
    [toast],
  );

  const appendAudit = useCallback((category: 'Deploy' | 'Security' | 'Config' | 'Node' | 'Backup', action: string, target: string) => {
    setState((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: shortId('aud'),
          actor: user?.displayName || 'Maya Chen',
          category,
          action,
          target,
          ip: 'Console Session',
          timestampLabel: nowUtcLabel(),
        },
        ...prev.auditLogs,
      ],
    }));
  }, [user]);

  // Live 4-stage streaming deployment simulator
  const startLiveDeployment = useCallback(
    (serviceName: string, opts?: { branch?: string; commitMsg?: string; environment?: 'Production' | 'Preview'; openLogs?: boolean }) => {
      const svc = state.services.find((s) => s.name === serviceName);
      if (!svc) return;
      const depId = shortId('dep');
      const relNum = 483 + Math.floor(Math.random() * 50);
      const releaseTag = `rel_${relNum}`;
      const sha = Math.random().toString(16).slice(2, 9);
      const branch = opts?.branch || svc.branch;
      const commitMsg = opts?.commitMsg || 'Triggered live rebuild from Scace console';
      const environment = opts?.environment || 'Production';

      const noCache = Boolean(opts?.commitMsg?.toLowerCase().includes('no cache'));
      const buildSpecLine = svc.dockerfilePath
        ? `Using Dockerfile at ${svc.dockerfilePath} (context ${svc.rootDir || '/'})`
        : svc.composePath
          ? `Using Docker Compose file at ${svc.composePath}`
          : `Detected ${svc.buildPack} build plan`;

      const newDep: DeploymentItem = {
        id: depId,
        releaseTag,
        serviceName: svc.name,
        projectKey: svc.projectKey,
        environment,
        branch,
        commitSha: sha,
        commitMsg,
        nodeName: svc.nodeName,
        status: 'Building',
        stage: 1,
        duration: '2s',
        previewLabel: environment === 'Preview' ? `Preview #${relNum}` : '',
        url: environment === 'Preview' ? `pr-${relNum}.${svc.domain}` : svc.domain,
        imageTag: `${svc.name}:${sha}`,
        portMapping: `${svc.containerPort} -> 443 (TLS 1.3)`,
        createdAtLabel: 'Just now',
        logs: [
          `${new Date().toISOString().slice(11, 23)} Cloning ${svc.repo} (${branch} @ ${sha})`,
          `${new Date().toISOString().slice(11, 23)} ${buildSpecLine}`,
        ],
      };

      setState((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.name === svc.name ? { ...s, status: 'Building', commitSha: sha, updatedAge: 'Just now' } : s,
        ),
        deployments: [newDep, ...prev.deployments],
      }));
      appendAudit('Deploy', `Started ${releaseTag}`, `${svc.name} (${branch})`);
      if (opts?.openLogs !== false) {
        setSelectedDeployId(depId);
        setActiveView('build-logs');
      }

      const steps: { delay: number; stage: number; duration: string; lines: string[]; done?: boolean }[] = [
        {
          delay: 1400,
          stage: 2,
          duration: '12s',
          lines: [
            noCache
              ? `[NO CACHE] Skipping BuildKit layer cache on ${svc.nodeName}`
              : `[CACHE HIT] Restored layer cache from ${svc.nodeName} registry`,
            `#5 [builder] Running BuildKit export for ${svc.name}:${sha}...`,
          ],
        },
        {
          delay: 3000,
          stage: 3,
          duration: '26s',
          lines: [
            `BuildKit image pushed (${svc.name}:${sha})`,
            `Starting container probe GET ${svc.healthPath} on port ${svc.containerPort}...`,
          ],
        },
        {
          delay: 4600,
          stage: 4,
          duration: '38s',
          done: true,
          lines: [
            `Healthcheck succeeded (200 OK · ${svc.replicas}/${svc.replicas} replicas ready)`,
            `Traefik router cutover completed for ${newDep.url} (zero dropped requests)`,
          ],
        },
      ];

      steps.forEach((step) => {
        const t = window.setTimeout(() => {
          const ts = new Date().toISOString().slice(11, 23);
          setState((prev) => ({
            ...prev,
            deployments: prev.deployments.map((d) =>
              d.id === depId
                ? {
                    ...d,
                    stage: step.stage,
                    duration: step.duration,
                    status: step.done ? 'Ready' : 'Building',
                    logs: [...d.logs, ...step.lines.map((l) => `${ts} ${l}`)],
                  }
                : d,
            ),
            services: step.done
              ? prev.services.map((s) =>
                  s.name === svc.name ? { ...s, status: 'Ready', imageTag: `${svc.name}:${sha}`, uptime: 'Just deployed' } : s,
                )
              : prev.services,
          }));
          if (step.done) {
            toast(`${svc.name} (${releaseTag}) is live on ${svc.nodeName}`);
            void persistIfSignedIn('/api/deployments', 'POST', {
              id: depId,
              releaseTag,
              serviceName: svc.name,
              projectKey: svc.projectKey,
              environment,
              branch,
              commitSha: sha,
              commitMsg,
              nodeName: svc.nodeName,
              url: newDep.url,
              imageTag: newDep.imageTag,
              portMapping: newDep.portMapping,
            });
          }
        }, step.delay);
        timersRef.current.push(t);
      });
    },
    [state.services, appendAudit, toast, persistIfSignedIn],
  );

  const activeProject =
    state.projects.find((p) => p.id === selectedProjectId) || state.projects[0];
  const activeService =
    state.services.find((s) => s.id === selectedServiceId) || state.services[0];
  const activeDeployment =
    state.deployments.find((d) => d.id === selectedDeployId) || state.deployments[0];

  const handleOpenProject = (projectKey: string) => {
    setSelectedProjectId(projectKey);
    setActiveView('project-detail');
  };

  const handleOpenService = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    const svc = state.services.find((s) => s.id === serviceId);
    if (svc) setSelectedProjectId(svc.projectKey);
    setActiveView('service-detail');
  };

  const handleOpenBuildLog = (deployId: string) => {
    setSelectedDeployId(deployId);
    setActiveView('build-logs');
  };

  const handleRollback = (deployId: string) => {
    const dep = state.deployments.find((d) => d.id === deployId);
    if (!dep) return;
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.name === dep.serviceName
          ? { ...s, status: 'Ready', commitSha: dep.commitSha, imageTag: dep.imageTag, updatedAge: 'Rolled back' }
          : s,
      ),
    }));
    appendAudit('Deploy', `Rolled back to ${dep.releaseTag}`, `${dep.serviceName} (${dep.commitSha})`);
    toast(`Rolled back ${dep.serviceName} to ${dep.commitSha}`);
  };

  const handleCreateProject = (payload: {
    slug: string;
    description: string;
    defaultNode: string;
    isolatedNetwork: boolean;
    environments: string[];
    gitProvider: 'github' | 'gitlab' | 'none';
  }) => {
    const id = shortId('proj');
    const networkName = `${payload.slug}-net`;
    setState((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          id,
          slug: payload.slug,
          description: payload.description || 'Managed Scace project stack.',
          defaultNode: payload.defaultNode,
          networkName,
          networkSubnet: `10.${45 + prev.projects.length}.0.0/24`,
          isolatedNetwork: payload.isolatedNetwork,
          environments: payload.environments,
          gitProvider: payload.gitProvider,
          gitOrg: 'acme-commerce',
          previewsEnabled: payload.environments.includes('PR Previews'),
          paused: false,
        },
      ],
    }));
    appendAudit('Config', 'Created project', payload.slug);
    toast(`Project ${payload.slug} created on ${networkName}`);
    setSelectedProjectId(id);
    setActiveView('project-detail');
    void persistIfSignedIn('/api/projects', 'POST', { id, ...payload, networkName });
  };

  const handleSwitchOrg = (orgId: string) => {
    if (orgId === activeOrgId) return;
    const savedOrgs = orgs.map((o) => (o.id === activeOrgId ? { ...o, state } : o));
    const target = savedOrgs.find((o) => o.id === orgId);
    if (!target) return;
    setOrgs(savedOrgs);
    setActiveOrgId(orgId);
    setState(target.state);
    setSelectedProjectId(target.state.projects[0]?.id || '');
    setSelectedServiceId(target.state.services[0]?.id || '');
    setSelectedDeployId(target.state.deployments[0]?.id || '');
    setActiveView('projects');
    try {
      window.localStorage.setItem(ORGS_STORAGE_KEY, JSON.stringify({ orgs: savedOrgs, activeOrgId: orgId }));
    } catch {
      // ignore
    }
    toast(`Switched to ${target.state.workspace.label}`);
  };

  const handleCreateOrg = (payload: {
    name: string;
    slug: string;
    acmeEmail: string;
    s3Bucket: string;
    s3Region: string;
    includeStarterNode: boolean;
  }) => {
    const newOrgId = shortId('org');
    const starterNodeName = `${payload.slug}-mgr-01`;
    const starterProjectId = shortId('proj');
    const newState: ScaceState = {
      workspace: {
        slug: payload.slug,
        label: payload.name,
        regionSummary: payload.includeStarterNode ? `1 node · ${payload.s3Region}` : '0 nodes',
        acmeEmail: payload.acmeEmail,
        s3Bucket: payload.s3Bucket,
        s3Region: payload.s3Region,
        s3RetentionDays: 30,
        slackWebhook: '',
        discordWebhook: '',
      },
      nodes: payload.includeStarterNode
        ? [
            {
              id: shortId('node'),
              name: starterNodeName,
              region: payload.s3Region,
              role: 'Manager',
              host: '10.12.0.10',
              sshPort: 22,
              sshUser: 'root',
              os: 'Ubuntu 24.04',
              status: 'Online',
              cpuPct: 16.4,
              ramUsedGb: 2.4,
              ramTotalGb: 16,
              diskUsedGb: 18,
              diskTotalGb: 160,
              containersCount: 1,
              loadAvg: '0.28, 0.24, 0.19',
              netMbps: 42,
              diskIoMb: 12,
            },
          ]
        : [],
      projects: payload.includeStarterNode
        ? [
            {
              id: starterProjectId,
              slug: 'core-app',
              description: `Default project for ${payload.name}.`,
              defaultNode: starterNodeName,
              networkName: 'core-app-net',
              networkSubnet: '10.48.0.0/24',
              isolatedNetwork: true,
              environments: ['Production', 'Staging'],
              gitProvider: 'none',
              gitOrg: '',
              previewsEnabled: true,
              paused: false,
            },
          ]
        : [],
      services: [],
      deployments: [],
      envVars: [],
      domains: [],
      volumes: [],
      cronJobs: [],
      backups: [],
      apiTokens: [],
      sshKeys: [],
      auditLogs: [
        {
          id: shortId('aud'),
          actor: user?.displayName || 'Maya Chen',
          category: 'Config',
          action: 'Created organization',
          target: payload.slug,
          ip: 'Console Session',
          timestampLabel: nowUtcLabel(),
        },
      ],
    };

    const nextOrgs = [
      ...orgs.map((o) => (o.id === activeOrgId ? { ...o, state } : o)),
      { id: newOrgId, state: newState },
    ];
    setOrgs(nextOrgs);
    setActiveOrgId(newOrgId);
    setState(newState);
    setSelectedProjectId(payload.includeStarterNode ? starterProjectId : '');
    setSelectedServiceId('');
    setSelectedDeployId('');
    setActiveView('projects');
    try {
      window.localStorage.setItem(ORGS_STORAGE_KEY, JSON.stringify({ orgs: nextOrgs, activeOrgId: newOrgId }));
    } catch {
      // ignore
    }
    toast(`Created organization ${payload.name}`);
  };

  const handleAddService = (payload: AddServicePayload) => {
    const id = shortId('svc');
    const sha = Math.random().toString(16).slice(2, 9);
    const resolvedImageTag =
      payload.sourceType === 'docker' || payload.sourceType === 'database'
        ? payload.repo
        : `${payload.name}:${sha}`;
    setState((prev) => ({
      ...prev,
      services: [
        ...prev.services,
        {
          id,
          projectKey: payload.projectKey,
          name: payload.name,
          sourceType: payload.sourceType,
          gitProvider: payload.gitProvider,
          repo: payload.repo,
          branch: payload.branch,
          commitSha: sha,
          commitMsg: payload.composePath
            ? `Deploy Compose (${payload.composePath})`
            : payload.dockerfilePath
              ? `Deploy Dockerfile (${payload.dockerfilePath})`
              : 'Initial service deployment',
          buildPack: payload.buildPack,
          rootDir: payload.rootDir || '/',
          dockerfilePath: payload.dockerfilePath,
          composePath: payload.composePath,
          composeYaml: payload.composeYaml,
          registryUrl: payload.registryUrl,
          installCommand: '',
          buildCommand: '',
          startCommand: '',
          watchPaths: '',
          containerPort: payload.containerPort,
          nodeName: payload.nodeName,
          domain: payload.domain,
          internalIp: `10.42.0.${20 + prev.services.length}`,
          status: 'Building',
          replicas: 1,
          cpuLimit: 1.0,
          cpuUsed: 0.2,
          memLimitMb: 1024,
          memUsedMb: 256,
          memReservationMb: 512,
          restartPolicy: 'unless-stopped',
          healthPath: payload.sourceType === 'database' ? `tcp://${payload.containerPort}` : '/healthz',
          healthInterval: '10s / 3s',
          healthRetries: 3,
          gracePeriodSec: 30,
          autoDeploy: payload.autoDeploy,
          prPreviews: payload.prPreviews,
          rollingDeploy: true,
          traefikMiddlewares: ['security-headers', 'compress-gzip'],
          uptime: 'Starting',
          updatedAge: 'Just now',
          webhookPath: `/api/hooks/${id}`,
          imageTag: resolvedImageTag,
        },
      ],
    }));
    const quickEnvLines = payload.envText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && l.includes('='));
    quickEnvLines.forEach((line) => {
      const idx = line.indexOf('=');
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k) handleAddEnvVar(k, v, 'Runtime', 'service', payload.projectKey, payload.name);
    });
    appendAudit('Deploy', 'Created service', payload.name);
    toast(`Deploying ${payload.name} on ${payload.nodeName}`);
    void persistIfSignedIn('/api/services', 'POST', { id, ...payload });
    window.setTimeout(() => {
      setState((prev) => ({
        ...prev,
        services: prev.services.map((s) => (s.id === id ? { ...s, status: 'Ready', uptime: '1m' } : s)),
      }));
      toast(`${payload.name} is now Ready`);
    }, 2800);
  };

  const handleProvisionTemplate = (payload: TemplateProvisionPayload) => {
    const svcId = shortId('svc');
    const depId = shortId('dep');
    const relNum = 483 + Math.floor(Math.random() * 60);
    const releaseTag = `rel_${relNum}`;
    const sha = Math.random().toString(16).slice(2, 9);
    const primaryDomain = payload.domains[0]?.host || `${payload.name}.internal`;
    const isDb = /postgres|mysql|maria|mongo|redis|clickhouse|sqlite/i.test(
      `${payload.templateId} ${payload.image}`,
    );
    const buildPack = payload.isCompose ? 'Docker Compose' : 'Docker Image';

    setState((prev) => {
      const nextServices = [
        {
          id: svcId,
          projectKey: payload.projectKey,
          name: payload.name,
          sourceType: (isDb ? 'database' : 'docker') as 'database' | 'docker',
          gitProvider: 'url' as const,
          repo: payload.image,
          branch: payload.image.split(':')[1] || 'latest',
          commitSha: sha,
          commitMsg: `Dokploy template: ${payload.templateId}`,
          buildPack,
          rootDir: '/',
          buildCommand: '-',
          startCommand: payload.isCompose ? 'docker compose up -d' : payload.image,
          containerPort: payload.port,
          nodeName: payload.nodeName,
          domain: primaryDomain,
          internalIp: `10.42.0.${24 + prev.services.length}`,
          status: 'Building' as const,
          replicas: 1,
          cpuLimit: payload.cpuLimit,
          cpuUsed: 0.15,
          memLimitMb: payload.memLimitMb,
          memUsedMb: Math.min(256, payload.memLimitMb),
          healthPath: isDb ? `tcp://${payload.port}` : '/',
          healthInterval: '15s / 4s',
          healthRetries: 3,
          autoDeploy: false,
          prPreviews: false,
          uptime: 'Starting',
          updatedAge: 'Just now',
          webhookPath: `/api/hooks/${svcId}`,
          imageTag: payload.image,
        },
        ...prev.services,
      ];

      const nextDomains = [
        ...payload.domains.map((d) => ({
          id: shortId('dom'),
          hostname: d.host,
          targetService: payload.name,
          entrypoint: 'websecure (443)',
          tlsStatus: 'TLS 1.3 Valid',
          nodeName: payload.nodeName,
          routeType: 'Production' as const,
          status: '200 OK',
          redirectTarget: '',
          renewalLabel: '90 days',
        })),
        ...prev.domains,
      ];

      const nextEnvs = [
        ...payload.envVars.map((ev) => ({
          id: shortId('env'),
          keyName: ev.key,
          valueMasked: ev.value.length > 6 ? `${ev.value.slice(0, 4)}••••••••` : '••••••••',
          secretValue: ev.value,
          scope: 'Runtime' as const,
          level: 'service' as const,
          projectKey: payload.projectKey,
          serviceName: payload.name,
          inheritedBy: payload.name,
          updatedLabel: 'Just now',
        })),
        ...prev.envVars,
      ];

      const nextVolumes = [
        ...payload.volumes.map((volName) => ({
          id: shortId('vol'),
          projectKey: payload.projectKey,
          name: `${payload.name}_${volName}`,
          mountPath: payload.mountPath,
          serviceName: payload.name,
          sizeGb: 20,
          usedGb: 0.1,
          nodeName: payload.nodeName,
          lastSnapshot: 'Pending',
        })),
        ...prev.volumes,
      ];

      const ts = new Date().toISOString().slice(11, 23);
      const newDep: DeploymentItem = {
        id: depId,
        releaseTag,
        serviceName: payload.name,
        projectKey: payload.projectKey,
        environment: 'Production',
        branch: payload.templateId,
        commitSha: sha,
        commitMsg: `Deploy Dokploy blueprint ${payload.templateId}`,
        nodeName: payload.nodeName,
        status: 'Building',
        stage: 1,
        duration: '2s',
        previewLabel: '',
        url: primaryDomain,
        imageTag: payload.image,
        portMapping: `${payload.port} -> 443 (TLS 1.3)`,
        createdAtLabel: 'Just now',
        logs: [
          `${ts} Loading Dokploy blueprint "${payload.templateId}" onto ${payload.nodeName}`,
          `${ts} Wrote docker-compose.yml (${payload.composeYaml.split('\n').length} lines) and ${payload.envVars.length} env keys`,
        ],
      };

      return {
        ...prev,
        services: nextServices,
        domains: nextDomains,
        envVars: nextEnvs,
        volumes: nextVolumes,
        deployments: [newDep, ...prev.deployments],
      };
    });

    appendAudit('Deploy', `Deployed template ${payload.templateId}`, `${payload.name} on ${payload.nodeName}`);
    toast(`Deploying ${payload.name} (${payload.templateId}) on ${payload.nodeName}`);
    setSelectedDeployId(depId);
    setActiveView('build-logs');

    void persistIfSignedIn('/api/services', 'POST', {
      id: svcId,
      projectKey: payload.projectKey,
      name: payload.name,
      sourceType: isDb ? 'database' : 'docker',
      gitProvider: 'url',
      repo: payload.image,
      branch: payload.image.split(':')[1] || 'latest',
      buildPack,
      containerPort: payload.port,
      nodeName: payload.nodeName,
      domain: primaryDomain,
      cpuLimit: payload.cpuLimit,
      memLimitMb: payload.memLimitMb,
      autoDeploy: false,
      prPreviews: false,
    });

    payload.domains.forEach((d) => {
      void persistIfSignedIn('/api/domains', 'POST', {
        id: shortId('dom'),
        hostname: d.host,
        targetService: payload.name,
        nodeName: payload.nodeName,
        routeType: 'Production',
      });
    });

    payload.envVars.slice(0, 12).forEach((ev) => {
      void persistIfSignedIn('/api/env-vars', 'POST', {
        id: shortId('env'),
        keyName: ev.key,
        secretValue: ev.value,
        scope: 'Runtime',
        level: 'service',
        projectKey: payload.projectKey,
        serviceName: payload.name,
        inheritedBy: payload.name,
      });
    });

    payload.volumes.slice(0, 6).forEach((volName) => {
      void persistIfSignedIn('/api/volumes', 'POST', {
        id: shortId('vol'),
        projectKey: payload.projectKey,
        name: `${payload.name}_${volName}`,
        mountPath: payload.mountPath,
        serviceName: payload.name,
        sizeGb: 20,
        nodeName: payload.nodeName,
      });
    });

    const stages: { delay: number; stage: number; duration: string; lines: string[]; done?: boolean }[] = [
      {
        delay: 1200,
        stage: 2,
        duration: '11s',
        lines: [
          `Pulling image ${payload.image}...`,
          payload.volumes.length > 0
            ? `Creating named volumes: ${payload.volumes.join(', ')}`
            : `Preparing container filesystem on ${payload.nodeName}`,
        ],
      },
      {
        delay: 2800,
        stage: 3,
        duration: '24s',
        lines: [
          `Starting stack ${payload.name} via Docker Compose`,
          `Health probe checking port ${payload.port}...`,
        ],
      },
      {
        delay: 4200,
        stage: 4,
        duration: '34s',
        done: true,
        lines: [
          `Stack ${payload.name} healthy (all containers running)`,
          payload.domains.length > 0
            ? `Traefik TLS route provisioned for ${payload.domains.map((d) => d.host).join(', ')}`
            : `Bound to internal overlay DNS: ${payload.name}.internal:${payload.port}`,
        ],
      },
    ];

    stages.forEach((step) => {
      const t = window.setTimeout(() => {
        const ts = new Date().toISOString().slice(11, 23);
        setState((prev) => ({
          ...prev,
          deployments: prev.deployments.map((d) =>
            d.id === depId
              ? {
                  ...d,
                  stage: step.stage,
                  duration: step.duration,
                  status: step.done ? 'Ready' : 'Building',
                  logs: [...d.logs, ...step.lines.map((l) => `${ts} ${l}`)],
                }
              : d,
          ),
          services: step.done
            ? prev.services.map((s) =>
                s.id === svcId ? { ...s, status: 'Ready', uptime: 'Just deployed' } : s,
              )
            : prev.services,
        }));
        if (step.done) {
          toast(`${payload.name} (${payload.templateId}) is live on ${payload.nodeName}`);
          void persistIfSignedIn('/api/deployments', 'POST', {
            id: depId,
            releaseTag,
            serviceName: payload.name,
            projectKey: payload.projectKey,
            environment: 'Production',
            branch: payload.templateId,
            commitSha: sha,
            commitMsg: `Deploy Dokploy blueprint ${payload.templateId}`,
            nodeName: payload.nodeName,
            url: primaryDomain,
            imageTag: payload.image,
            portMapping: `${payload.port} -> 443 (TLS 1.3)`,
          });
        }
      }, step.delay);
      timersRef.current.push(t);
    });
  };

  const handleAddEnvVar = (
    keyName: string,
    secretValue: string,
    scope: 'Runtime' | 'Build + Runtime',
    level: 'cluster' | 'project' | 'service',
    projectKey = '',
    serviceName = '',
  ) => {
    const id = shortId('env');
    const masked = secretValue.length > 6 ? `${secretValue.slice(0, 4)}••••••••` : '••••••••';
    const inheritedBy =
      level === 'cluster' ? 'All projects' : level === 'project' ? 'Project services' : serviceName;
    setState((prev) => ({
      ...prev,
      envVars: [
        {
          id,
          keyName,
          valueMasked: masked,
          secretValue,
          scope,
          level,
          projectKey,
          serviceName,
          inheritedBy,
          updatedLabel: 'Just now',
        },
        ...prev.envVars,
      ],
    }));
    appendAudit('Security', 'Added env variable', keyName);
    toast(`Saved ${keyName} to vault`);
    void persistIfSignedIn('/api/env-vars', 'POST', {
      id,
      keyName,
      secretValue,
      scope,
      level,
      projectKey,
      serviceName,
      inheritedBy,
    });
  };

  const handleUpdateEnvVar = (
    envId: string,
    patch: Partial<Pick<EnvVarItem, 'keyName' | 'secretValue' | 'scope'>>,
  ) => {
    const target = state.envVars.find((e) => e.id === envId);
    const nextValue = patch.secretValue !== undefined ? patch.secretValue : target?.secretValue ?? '';
    const nextMasked =
      patch.secretValue !== undefined
        ? nextValue.length > 6
          ? `${nextValue.slice(0, 4)}••••••••`
          : '••••••••'
        : target?.valueMasked ?? '••••••••';

    setState((prev) => ({
      ...prev,
      envVars: prev.envVars.map((e) =>
        e.id === envId
          ? {
              ...e,
              ...(patch.keyName !== undefined ? { keyName: patch.keyName } : {}),
              ...(patch.scope !== undefined ? { scope: patch.scope } : {}),
              ...(patch.secretValue !== undefined ? { secretValue: nextValue, valueMasked: nextMasked } : {}),
              updatedLabel: 'Updated just now',
            }
          : e,
      ),
    }));
    appendAudit('Security', 'Updated env variable', patch.keyName || target?.keyName || envId);
    toast(`Updated ${patch.keyName || target?.keyName || 'secret'}`);
    void persistIfSignedIn(`/api/env-vars/${envId}`, 'PATCH', patch);
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign in failed:', err);
      toast('Sign-in was canceled or blocked', 'error');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    toast('Signed out — local preview active');
  };

  const onlineNodes = useMemo(
    () => state.nodes.filter((n) => n.status === 'Online').length,
    [state.nodes],
  );

  const breadcrumb = useMemo(() => {
    if (activeView === 'project-detail' && activeProject) {
      return (
        <>
          <button
            onClick={() => setActiveView('projects')}
            className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Projects
          </button>
          <span className="text-ink-subtle">/</span>
          <span className="font-semibold text-ink truncate">{activeProject.slug}</span>
        </>
      );
    }
    if (activeView === 'service-detail' && activeService) {
      return (
        <>
          <button
            onClick={() => setActiveView('project-detail')}
            className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {activeProject?.slug || 'project'}
          </button>
          <span className="text-ink-subtle">/</span>
          <span className="font-semibold text-ink truncate">{activeService.name}</span>
        </>
      );
    }
    const labels: Record<ViewId, string> = {
      projects: 'Projects & deployments',
      'project-detail': 'Project detail',
      'service-detail': 'Service detail',
      'build-logs': 'Live build & deployment logs',
      templates: 'One-click templates & databases',
      nodes: 'Server nodes & Docker resources',
      monitoring: 'Resource monitoring & telemetry',
      domains: 'Domains & SSL',
      env: 'Environment & secrets vault',
      cron: 'Scheduled jobs & cron',
      backups: 'Backups & recovery',
      settings: 'Workspace settings',
    };
    return (
      <>
        <span className="text-ink-subtle">{state.workspace.slug}</span>
        <span className="text-ink-subtle">/</span>
        <span className="font-semibold text-ink truncate">{labels[activeView]}</span>
      </>
    );
  }, [activeView, activeProject, activeService, state.workspace.slug]);

  const primaryAction =
    activeView === 'project-detail' && activeProject
      ? {
          label: 'Add service',
          action: () => setSheet({ kind: 'add-service', projectKey: activeProject.id }),
        }
      : activeView === 'nodes'
        ? { label: 'Add node', action: () => setSheet({ kind: 'add-node' }) }
        : { label: 'New project', action: () => setSheet({ kind: 'create-project' }) };

  return (
    <>
      <AppShell
        activeView={activeView}
        breadcrumb={breadcrumb}
        workspaceSlug={state.workspace.slug}
        regionSummary={`${state.nodes.length} nodes · EU/US/AP`}
        onlineNodes={onlineNodes}
        totalNodes={state.nodes.length}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNavigate={(view) => setActiveView(view)}
        onOpenCommand={() => setCommandOpen(true)}
        onPrimaryAction={primaryAction.action}
        primaryActionLabel={primaryAction.label}
        user={user ? { displayName: user.displayName, email: user.email } : null}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        organizations={orgs.map((o) => ({
          id: o.id,
          slug: o.state.workspace.slug,
          label: o.state.workspace.label,
          regionSummary: `${o.state.nodes.length} nodes · ${o.state.projects.length} projects`,
        }))}
        activeOrgId={activeOrgId}
        onSwitchOrg={handleSwitchOrg}
        onCreateOrg={() => setSheet({ kind: 'create-org' })}
      >
        {activeView === 'projects' && (
          <ProjectsOverview
            state={state}
            onOpenProject={handleOpenProject}
            onOpenService={handleOpenService}
            onOpenBuildLog={handleOpenBuildLog}
            onRollback={handleRollback}
            onCreateProject={() => setSheet({ kind: 'create-project' })}
            onAddService={(projectKey) => setSheet({ kind: 'add-service', projectKey })}
          />
        )}

        {activeView === 'project-detail' && activeProject && (
          <ProjectDetailView
            project={activeProject}
            state={state}
            onOpenService={handleOpenService}
            onAddService={() => setSheet({ kind: 'add-service', projectKey: activeProject.id })}
            onDeployAll={() => {
              const first = state.services.find((s) => s.projectKey === activeProject.id);
              if (first) startLiveDeployment(first.name, { commitMsg: 'Rolling Deploy All triggered' });
            }}
            onAddEnvVar={(k, v, sc) => handleAddEnvVar(k, v, sc, 'project', activeProject.id)}
            onUpdateEnvVar={handleUpdateEnvVar}
            onDeleteEnvVar={(envId) => {
              const target = state.envVars.find((e) => e.id === envId);
              setState((prev) => ({ ...prev, envVars: prev.envVars.filter((e) => e.id !== envId) }));
              if (target) appendAudit('Security', 'Deleted env variable', target.keyName);
              toast('Environment variable removed');
              void persistIfSignedIn(`/api/env-vars/${envId}`, 'DELETE');
            }}
            onBulkImportEnv={(raw) => {
              const lines = raw.split('\n').map((l) => l.trim()).filter((l) => l && l.includes('='));
              lines.forEach((line) => {
                const idx = line.indexOf('=');
                handleAddEnvVar(line.slice(0, idx).trim(), line.slice(idx + 1).trim(), 'Runtime', 'project', activeProject.id);
              });
              toast(`Imported ${lines.length} environment key(s)`);
            }}
            onRollingRestart={() => {
              appendAudit('Deploy', 'Rolling restart triggered', activeProject.slug);
              toast(`Rolling restart started across ${activeProject.slug} services`);
            }}
            onUpdateProject={(patch) => {
              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) => (p.id === activeProject.id ? { ...p, ...patch } : p)),
              }));
              appendAudit('Config', 'Updated project settings', patch.slug || activeProject.slug);
              toast(`Saved project settings for ${patch.slug || activeProject.slug}`);
              void persistIfSignedIn(`/api/projects/${activeProject.id}`, 'PATCH', patch);
            }}
            onCreateVolume={(name, mountPath, serviceName, sizeGb) => {
              const id = shortId('vol');
              const nodeName =
                state.services.find((s) => s.name === serviceName)?.nodeName || activeProject.defaultNode;
              setState((prev) => ({
                ...prev,
                volumes: [
                  ...prev.volumes,
                  {
                    id,
                    projectKey: activeProject.id,
                    name,
                    mountPath,
                    serviceName,
                    nodeName,
                    usedGb: 0.1,
                    sizeGb,
                    lastSnapshot: 'Pending',
                  },
                ],
              }));
              appendAudit('Config', 'Provisioned volume', name);
              toast(`Provisioned volume ${name} (${sizeGb} GB)`);
              void persistIfSignedIn('/api/volumes', 'POST', {
                id,
                projectKey: activeProject.id,
                name,
                mountPath,
                serviceName,
                nodeName,
                sizeGb,
                usedGb: 0.1,
              });
            }}
            onSnapshotVolume={(volumeName) => {
              const id = shortId('bkp');
              const targetBucket = `s3://${state.workspace.s3Bucket}`;
              setState((prev) => ({
                ...prev,
                backups: [
                  {
                    id,
                    sourceName: volumeName,
                    sizeLabel: '1.42 GB',
                    targetBucket,
                    status: 'Verified',
                    type: 'Manual',
                    createdLabel: 'Just now',
                  },
                  ...prev.backups,
                ],
              }));
              appendAudit('Backup', 'Snapshotted volume', volumeName);
              toast(`Snapshot verified for ${volumeName}`);
              void persistIfSignedIn('/api/backups', 'POST', {
                id,
                sourceName: volumeName,
                sizeLabel: '1.42 GB',
                targetBucket,
              });
            }}
            onResizeVolume={(volumeId, sizeGb) => {
              setState((prev) => ({
                ...prev,
                volumes: prev.volumes.map((v) => (v.id === volumeId ? { ...v, sizeGb } : v)),
              }));
              appendAudit('Config', 'Resized volume', `${volumeId} → ${sizeGb} GB`);
              toast(`Volume resized to ${sizeGb} GB`);
              void persistIfSignedIn(`/api/volumes/${volumeId}`, 'PATCH', { sizeGb });
            }}
            onTogglePauseProject={() => {
              const nextPaused = !activeProject.paused;
              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id === activeProject.id ? { ...p, paused: nextPaused } : p,
                ),
              }));
              appendAudit('Config', nextPaused ? 'Paused project' : 'Resumed project', activeProject.slug);
              toast(nextPaused ? `Paused ${activeProject.slug}` : `Resumed ${activeProject.slug}`);
              void persistIfSignedIn(`/api/projects/${activeProject.id}`, 'PATCH', { paused: nextPaused });
            }}
            onDeleteProject={() => {
              const id = activeProject.id;
              setState((prev) => ({
                ...prev,
                projects: prev.projects.filter((p) => p.id !== id),
                services: prev.services.filter((s) => s.projectKey !== id),
              }));
              appendAudit('Config', 'Deleted project', activeProject.slug);
              toast(`Deleted project ${activeProject.slug}`);
              setActiveView('projects');
              void persistIfSignedIn(`/api/projects/${id}`, 'DELETE');
            }}
            onToast={toast}
          />
        )}

        {activeView === 'service-detail' && activeService && (
          <ServiceDetailView
            service={activeService}
            state={state}
            onRestart={() => {
              appendAudit('Deploy', 'Restarted containers', activeService.name);
              toast(`Restarting ${activeService.name} replicas on ${activeService.nodeName}`);
            }}
            onRedeploy={(opts) =>
              startLiveDeployment(activeService.name, {
                commitMsg: opts?.noCache ? 'Rebuild triggered (no cache)' : 'Redeploy triggered from console',
              })
            }
            onOpenLogs={(depId) => {
              if (depId) setSelectedDeployId(depId);
              setActiveView('build-logs');
            }}
            onRollback={handleRollback}
            onUpdateService={(patch) => {
              setState((prev) => ({
                ...prev,
                services: prev.services.map((s) =>
                  s.id === activeService.id ? { ...s, ...patch } : s,
                ),
              }));
              appendAudit('Config', 'Updated service config', activeService.name);
              toast(`Updated settings for ${activeService.name}`);
              void persistIfSignedIn(`/api/services/${activeService.id}`, 'PATCH', patch);
            }}
            onAddEnvVar={(k, v, sc) =>
              handleAddEnvVar(k, v, sc, 'service', activeService.projectKey, activeService.name)
            }
            onUpdateEnvVar={handleUpdateEnvVar}
            onDeleteEnvVar={(envId) => {
              const target = state.envVars.find((e) => e.id === envId);
              setState((prev) => ({ ...prev, envVars: prev.envVars.filter((e) => e.id !== envId) }));
              if (target) appendAudit('Security', 'Deleted service secret', target.keyName);
              toast('Removed secret from service');
              void persistIfSignedIn(`/api/env-vars/${envId}`, 'DELETE');
            }}
            onBulkImportEnv={(raw) => {
              const lines = raw.split('\n').map((l) => l.trim()).filter((l) => l && l.includes('='));
              lines.forEach((line) => {
                const idx = line.indexOf('=');
                handleAddEnvVar(
                  line.slice(0, idx).trim(),
                  line.slice(idx + 1).trim(),
                  'Runtime',
                  'service',
                  activeService.projectKey,
                  activeService.name,
                );
              });
              toast(`Imported ${lines.length} secret(s) to ${activeService.name}`);
            }}
            onAddDomain={(hostname, targetService, nodeName, redirectTarget) => {
              const id = shortId('dom');
              const isRedirect = Boolean(redirectTarget && redirectTarget.trim());
              const routeType = isRedirect ? 'Redirect' : 'Production';
              setState((prev) => ({
                ...prev,
                domains: [
                  {
                    id,
                    hostname,
                    targetService,
                    entrypoint: 'websecure (443)',
                    tlsStatus: 'TLS 1.3 Valid',
                    nodeName,
                    routeType,
                    status: isRedirect ? '301 Redirect' : '200 OK',
                    redirectTarget: redirectTarget?.trim() || '',
                    renewalLabel: '90 days',
                  },
                  ...prev.domains,
                ],
              }));
              appendAudit('Config', 'Attached domain', `${hostname} → ${targetService}`);
              toast(`Attached ${hostname} with TLS 1.3`);
              void persistIfSignedIn('/api/domains', 'POST', {
                id,
                hostname,
                targetService,
                nodeName,
                routeType,
              });
            }}
            onDeleteDomain={(domainId) => {
              const target = state.domains.find((d) => d.id === domainId);
              setState((prev) => ({ ...prev, domains: prev.domains.filter((d) => d.id !== domainId) }));
              if (target) appendAudit('Config', 'Deleted domain route', target.hostname);
              toast('Domain route removed');
              void persistIfSignedIn(`/api/domains/${domainId}`, 'DELETE');
            }}
            onRenewTls={() => {
              setState((prev) => ({
                ...prev,
                domains: prev.domains.map((d) =>
                  d.targetService === activeService.name ? { ...d, renewalLabel: '90 days', tlsStatus: 'TLS 1.3 Valid' } : d,
                ),
              }));
              appendAudit('Security', 'Renewed TLS certificates', activeService.name);
              toast(`TLS renewed for ${activeService.name}`);
            }}
            onPurgeCache={() => {
              appendAudit('Deploy', 'Purged build cache', activeService.name);
              toast(`Build cache purged for ${activeService.name}`);
            }}
            onDeleteService={() => {
              const id = activeService.id;
              setState((prev) => ({
                ...prev,
                services: prev.services.filter((s) => s.id !== id),
              }));
              appendAudit('Config', 'Deleted service', activeService.name);
              toast(`Deleted ${activeService.name}`);
              setActiveView('project-detail');
              void persistIfSignedIn(`/api/services/${id}`, 'DELETE');
            }}
            onToast={toast}
          />
        )}

        {activeView === 'build-logs' && activeDeployment && (
          <BuildLogsView
            deployment={activeDeployment}
            state={state}
            onSelectDeployment={(depId) => setSelectedDeployId(depId)}
            onRebuild={(name) => startLiveDeployment(name)}
            onRollback={handleRollback}
            onToast={toast}
          />
        )}

        {activeView === 'templates' && (
          <TemplatesView
            state={state}
            templates={dokployTemplates}
            tags={dokployTags}
            loading={templatesLoading}
            error={templatesError}
            source={templatesSource}
            updatedAt={templatesUpdatedAt}
            onRefresh={() => void loadTemplatesCatalog(true)}
            onDeployTemplate={(templateId, nodeName, initialTab) =>
              setSheet({ kind: 'deploy-template', templateId, nodeName, initialTab })
            }
            onOpenService={handleOpenService}
          />
        )}

        {activeView === 'nodes' && (
          <ServerNodesView
            state={state}
            onAddNode={() => setSheet({ kind: 'add-node' })}
            onOpenServiceLogs={(name) => {
              const dep = state.deployments.find((d) => d.serviceName === name);
              if (dep) {
                setSelectedDeployId(dep.id);
                setActiveView('build-logs');
              } else {
                toast(`No recent build logs for ${name}`);
              }
            }}
            onRestartService={(svcId) => {
              const svc = state.services.find((s) => s.id === svcId);
              if (svc) {
                appendAudit('Deploy', 'Restarted container', svc.name);
                toast(`Restarting ${svc.name} on ${svc.nodeName}`);
              }
            }}
            onToast={toast}
          />
        )}

        {activeView === 'monitoring' && (
          <MonitoringView
            state={state}
            telemetryHistory={telemetryHistory}
            onToast={toast}
          />
        )}

        {activeView === 'domains' && (
          <DomainsView
            state={state}
            onAddDomain={(hostname, targetService, nodeName, routeType) => {
              const id = shortId('dom');
              setState((prev) => ({
                ...prev,
                domains: [
                  {
                    id,
                    hostname,
                    targetService,
                    entrypoint: 'websecure (443)',
                    tlsStatus: 'TLS 1.3 Valid',
                    nodeName,
                    routeType,
                    status: '200 OK',
                    redirectTarget: '',
                    renewalLabel: '90 days',
                  },
                  ...prev.domains,
                ],
              }));
              appendAudit('Config', 'Added custom domain', hostname);
              toast(`Added TLS route for ${hostname}`);
              void persistIfSignedIn('/api/domains', 'POST', { id, hostname, targetService, nodeName, routeType });
            }}
            onDeleteDomain={(domainId) => {
              const target = state.domains.find((d) => d.id === domainId);
              setState((prev) => ({ ...prev, domains: prev.domains.filter((d) => d.id !== domainId) }));
              if (target) appendAudit('Config', 'Deleted domain route', target.hostname);
              toast('Domain route removed');
              void persistIfSignedIn(`/api/domains/${domainId}`, 'DELETE');
            }}
            onToast={toast}
          />
        )}

        {activeView === 'env' && (
          <EnvSecretsView
            state={state}
            onAddEnvVar={(k, v, sc) => handleAddEnvVar(k, v, sc, 'cluster')}
            onUpdateEnvVar={handleUpdateEnvVar}
            onRotateSecret={(envId) => {
              const target = state.envVars.find((e) => e.id === envId);
              if (!target) return;
              const nextSecret = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) =>
                b.toString(16).padStart(2, '0'),
              ).join('');
              const masked = `${nextSecret.slice(0, 4)}••••••••`;
              setState((prev) => ({
                ...prev,
                envVars: prev.envVars.map((e) =>
                  e.id === envId
                    ? { ...e, secretValue: nextSecret, valueMasked: masked, updatedLabel: 'Rotated just now' }
                    : e,
                ),
              }));
              appendAudit('Security', 'Rotated vault secret', target.keyName);
              toast(`Rotated ${target.keyName}`);
              void persistIfSignedIn(`/api/env-vars/${envId}`, 'PATCH', { secretValue: nextSecret });
            }}
            onDeleteEnvVar={(envId) => {
              const target = state.envVars.find((e) => e.id === envId);
              setState((prev) => ({ ...prev, envVars: prev.envVars.filter((e) => e.id !== envId) }));
              if (target) appendAudit('Security', 'Deleted vault secret', target.keyName);
              toast('Deleted secret from vault');
              void persistIfSignedIn(`/api/env-vars/${envId}`, 'DELETE');
            }}
            onOpenProject={handleOpenProject}
            onToast={toast}
          />
        )}

        {activeView === 'cron' && (
          <CronJobsView
            state={state}
            onRunJob={(jobId) => {
              const job = state.cronJobs.find((j) => j.id === jobId);
              if (!job) return;
              const ts = nowUtcLabel();
              setState((prev) => ({
                ...prev,
                cronJobs: prev.cronJobs.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        lastStatus: 'Succeeded',
                        lastRunLabel: 'Just now',
                        lastOutput: `[${ts}] Triggered manual execution of ${j.name}\n[${ts}] Running: ${j.command}\n[${ts}] Exit code 0 (1.1s)`,
                      }
                    : j,
                ),
              }));
              appendAudit('Config', 'Executed cron job', job.name);
              toast(`Job ${job.name} completed (exit 0)`);
            }}
            onToggleJob={(jobId) => {
              const job = state.cronJobs.find((j) => j.id === jobId);
              if (!job) return;
              const nextEnabled = !job.enabled;
              setState((prev) => ({
                ...prev,
                cronJobs: prev.cronJobs.map((j) => (j.id === jobId ? { ...j, enabled: nextEnabled } : j)),
              }));
              appendAudit('Config', job.enabled ? 'Paused cron job' : 'Resumed cron job', job.name);
              toast(job.enabled ? `Paused ${job.name}` : `Resumed ${job.name}`);
              void persistIfSignedIn(`/api/cron-jobs/${jobId}`, 'PATCH', { enabled: nextEnabled });
            }}
            onDeleteJob={(jobId) => {
              const job = state.cronJobs.find((j) => j.id === jobId);
              setState((prev) => ({ ...prev, cronJobs: prev.cronJobs.filter((j) => j.id !== jobId) }));
              if (job) appendAudit('Config', 'Deleted cron job', job.name);
              toast('Deleted cron job');
              void persistIfSignedIn(`/api/cron-jobs/${jobId}`, 'DELETE');
            }}
            onCreateJob={(name, schedule, command, serviceName, nodeName) => {
              const id = shortId('cron');
              setState((prev) => ({
                ...prev,
                cronJobs: [
                  {
                    id,
                    name,
                    schedule,
                    command,
                    serviceName,
                    nodeName,
                    lastStatus: 'Succeeded',
                    lastRunLabel: 'Pending',
                    nextRunLabel: 'Scheduled',
                    lastOutput: 'Registered in scheduler. Click Run now to test.',
                    enabled: true,
                  },
                  ...prev.cronJobs,
                ],
              }));
              appendAudit('Config', 'Created cron job', name);
              toast(`Scheduled cron job ${name}`);
              void persistIfSignedIn('/api/cron-jobs', 'POST', { id, name, schedule, command, serviceName, nodeName });
            }}
          />
        )}

        {activeView === 'backups' && (
          <BackupsView
            state={state}
            onRunSnapshot={(sourceName) => {
              const id = shortId('bkp');
              const targetBucket = `s3://${state.workspace.s3Bucket}`;
              setState((prev) => ({
                ...prev,
                backups: [
                  {
                    id,
                    sourceName,
                    sizeLabel: '3.86 GB',
                    targetBucket,
                    status: 'Verified',
                    type: 'Manual',
                    createdLabel: 'Just now',
                  },
                  ...prev.backups,
                ],
              }));
              appendAudit('Backup', 'Created manual snapshot', sourceName);
              toast(`Snapshot verified for ${sourceName}`);
              void persistIfSignedIn('/api/backups', 'POST', { id, sourceName, sizeLabel: '3.86 GB', targetBucket });
            }}
            onRestoreBackup={(bkpId) => {
              const b = state.backups.find((x) => x.id === bkpId);
              if (b) {
                appendAudit('Backup', 'Queued restore point', `${b.sourceName} (${b.createdLabel})`);
                toast(`Point-in-time restore queued for ${b.sourceName}`);
              }
            }}
            onDeleteBackup={(bkpId) => {
              const b = state.backups.find((x) => x.id === bkpId);
              setState((prev) => ({ ...prev, backups: prev.backups.filter((x) => x.id !== bkpId) }));
              if (b) appendAudit('Backup', 'Deleted snapshot', b.sourceName);
              toast('Snapshot deleted');
              void persistIfSignedIn(`/api/backups/${bkpId}`, 'DELETE');
            }}
            onConfigureS3={() => {
              setSettingsTab('general');
              setActiveView('settings');
            }}
            onToast={toast}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            state={state}
            initialTab={settingsTab}
            onUpdateWorkspace={(patch) => {
              setState((prev) => ({
                ...prev,
                workspace: { ...prev.workspace, ...patch },
              }));
              appendAudit('Config', 'Updated workspace settings', state.workspace.slug);
              toast('Workspace settings saved');
              void persistIfSignedIn('/api/workspace/settings', 'PATCH', patch);
            }}
            onOpenCreateToken={() => setSheet({ kind: 'create-token' })}
            onOpenManageSsh={() => setSheet({ kind: 'manage-ssh-keys' })}
            onRevokeToken={(tokenId) => {
              setState((prev) => ({
                ...prev,
                apiTokens: prev.apiTokens.filter((t) => t.id !== tokenId),
              }));
              appendAudit('Security', 'Revoked API token', tokenId);
              toast('API token revoked');
              void persistIfSignedIn(`/api/tokens/${tokenId}`, 'DELETE');
            }}
            onDeployRepo={(provider, repoUrl, name, branch) => {
              const targetProject = activeProject?.id || state.projects[0]?.id || 'proj_9f2a4c';
              setServicePrefill({ provider, repo: repoUrl, name, branch });
              setSheet({ kind: 'add-service', projectKey: targetProject });
            }}
            onToast={toast}
          />
        )}
      </AppShell>

      {/* Slide-over sheets */}
      <CreateOrgSheet
        open={sheet?.kind === 'create-org'}
        onClose={() => setSheet(null)}
        onSubmit={handleCreateOrg}
      />

      <CreateProjectSheet
        open={sheet?.kind === 'create-project'}
        state={state}
        onClose={() => setSheet(null)}
        onSubmit={handleCreateProject}
      />

      <AddServiceSheet
        open={sheet?.kind === 'add-service'}
        projectKey={sheet?.kind === 'add-service' ? sheet.projectKey : activeProject?.id || 'proj_9f2a4c'}
        state={state}
        prefill={servicePrefill}
        onClose={() => {
          setSheet(null);
          setServicePrefill(null);
        }}
        onSubmit={handleAddService}
      />

      <DeployTemplateSheet
        open={sheet?.kind === 'deploy-template'}
        templateId={sheet?.kind === 'deploy-template' ? sheet.templateId : 'postgres'}
        templates={dokployTemplates}
        defaultNodeName={sheet?.kind === 'deploy-template' ? sheet.nodeName : undefined}
        initialTab={sheet?.kind === 'deploy-template' ? sheet.initialTab : 'configure'}
        state={state}
        onClose={() => setSheet(null)}
        onProvision={handleProvisionTemplate}
        onToast={toast}
      />

      <AddNodeSheet
        open={sheet?.kind === 'add-node'}
        state={state}
        onClose={() => setSheet(null)}
        onSubmit={(payload) => {
          const id = shortId('node');
          setState((prev) => ({
            ...prev,
            nodes: [
              ...prev.nodes,
              {
                id,
                name: payload.name,
                region: payload.region,
                role: 'Worker',
                host: payload.host,
                sshPort: payload.sshPort,
                sshUser: payload.sshUser,
                os: 'Ubuntu 24.04',
                status: 'Online',
                cpuPct: 14.2,
                ramUsedGb: 2.1,
                ramTotalGb: 16,
                diskUsedGb: 22,
                diskTotalGb: 160,
                containersCount: 2,
                loadAvg: '0.42, 0.38, 0.31',
                netMbps: 64,
                diskIoMb: 18,
              },
            ],
          }));
          appendAudit('Node', 'Enrolled server node', payload.name);
          toast(`Verified SSH & joined ${payload.name} to cluster`);
          void persistIfSignedIn('/api/nodes', 'POST', { id, ...payload });
        }}
        onToast={toast}
      />

      <CreateTokenSheet
        open={sheet?.kind === 'create-token'}
        onClose={() => setSheet(null)}
        onCreate={async (name, expiresLabel, scopes) => {
          const id = shortId('tok');
          const res = await persistIfSignedIn('/api/tokens', 'POST', { id, name, scopes, expiresLabel });
          const raw =
            (res && typeof res.token === 'string' && res.token) ||
            `sc_pat_${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
          const prefix = `${raw.slice(0, 11)}••••`;
          setState((prev) => ({
            ...prev,
            apiTokens: [
              { id, name, prefix, scopes, expiresLabel, lastUsedLabel: 'Never', createdLabel: 'Just now' },
              ...prev.apiTokens,
            ],
          }));
          appendAudit('Security', 'Generated API token', name);
          toast(`Created API token ${name}`);
          return raw;
        }}
        onToast={toast}
      />

      <ManageSshKeysSheet
        open={sheet?.kind === 'manage-ssh-keys'}
        state={state}
        onClose={() => setSheet(null)}
        onAddKey={(label, scope, publicKey) => {
          const id = shortId('ssh');
          const fp = `SHA256:${Math.random().toString(36).slice(2, 18)}${Math.random().toString(36).slice(2, 18)}`;
          setState((prev) => ({
            ...prev,
            sshKeys: [
              ...prev.sshKeys,
              { id, label, scope, fingerprint: fp, isPrimary: false, addedLabel: 'Just now' },
            ],
          }));
          appendAudit('Security', 'Authorized SSH key', label);
          toast(`SSH key ${label} authorized`);
          void persistIfSignedIn('/api/ssh-keys', 'POST', { id, label, scope, publicKey });
        }}
        onRevokeKey={(id) => {
          setState((prev) => ({
            ...prev,
            sshKeys: prev.sshKeys.filter((k) => k.id !== id),
          }));
          appendAudit('Security', 'Revoked SSH key', id);
          toast('SSH key revoked');
          void persistIfSignedIn(`/api/ssh-keys/${id}`, 'DELETE');
        }}
      />

      <CommandPalette
        open={commandOpen}
        state={state}
        templates={dokployTemplates}
        theme={theme}
        onClose={() => setCommandOpen(false)}
        onNavigate={(view) => setActiveView(view)}
        onOpenProject={handleOpenProject}
        onOpenService={handleOpenService}
        onOpenBuildLog={handleOpenBuildLog}
        onDeployTemplate={(templateId) => setSheet({ kind: 'deploy-template', templateId })}
        onCreateProject={() => setSheet({ kind: 'create-project' })}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onRunSnapshot={() => {
          const id = shortId('bkp');
          setState((prev) => ({
            ...prev,
            backups: [
              {
                id,
                sourceName: 'pg-primary',
                sizeLabel: '3.86 GB',
                targetBucket: `s3://${prev.workspace.s3Bucket}`,
                status: 'Verified',
                type: 'Manual',
                createdLabel: 'Just now',
              },
              ...prev.backups,
            ],
          }));
          toast('Snapshot verified for pg-primary');
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
