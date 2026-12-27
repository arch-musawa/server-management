import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  fetchDokployBlueprint,
  fetchDokployCatalog,
  isValidTemplateId,
} from './src/server/dokployTemplates.ts';
import { closeRedis, pingRedis } from './src/server/redis.ts';
import { closePostgres, db, pingPostgres } from './src/db/index.ts';
import {
  workspaces,
  nodes,
  projects,
  services,
  deployments,
  envVars,
  domains,
  volumes,
  cronJobs,
  backups,
  apiTokens,
  sshKeys,
} from './src/db/schema.ts';
import {
  getOrCreateUser,
  ensureWorkspaceId,
  loadWorkspaceState,
  recordAudit,
  hashToken,
  deleteByKey,
} from './src/db/workspaceRepo.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteProviderSession,
  getProviderSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  sanitizeGitLabBaseUrl,
  saveProviderSession,
} from './src/server/oauthHelpers.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

app.get('/api/health', async (_req, res) => {
  const [postgres, redis] = await Promise.all([pingPostgres(), pingRedis()]);
  const requireDeps = process.env['REQUIRE_HEALTHY_DEPS'] === 'true';
  const depsOk = (!requireDeps || (postgres.connected && redis.connected));
  res.status(depsOk ? 200 : 503).json({
    ok: depsOk,
    services: {
      postgres,
      redis,
    },
  });
});

/* -------------------------------------------------------------------------- */
/* Third-Party OAuth Integrations (GitHub & GitLab)                           */
/* -------------------------------------------------------------------------- */

app.get('/api/integrations/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const gh = getProviderSession(sid, 'github');
  const gl = getProviderSession(sid, 'gitlab');
  res.json({
    github: {
      configured: Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']),
      connected: Boolean(gh),
      login: gh?.login ?? null,
      avatarUrl: gh?.avatarUrl ?? null,
    },
    gitlab: {
      configured: Boolean(process.env['GITLAB_CLIENT_ID'] && process.env['GITLAB_CLIENT_SECRET']),
      connected: Boolean(gl),
      login: gl?.login ?? null,
      avatarUrl: gl?.avatarUrl ?? null,
      baseUrl: gl?.baseUrl ?? (process.env['GITLAB_BASE_URL'] || 'https://gitlab.com'),
    },
  });
});

app.get('/api/auth/github/url', (_req, res) => {
  const clientId = process.env['GITHUB_CLIENT_ID'];
  if (!clientId || !process.env['GITHUB_CLIENT_SECRET']) {
    res.status(400).json({
      error: 'Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets to connect GitHub.',
    });
    return;
  }
  const { state, nonce } = createOAuthState('github');
  res.cookie(STATE_COOKIE_NAME, nonce, { ...STATE_COOKIE_BASE, maxAge: 10 * 60 * 1000 });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    scope: 'read:user repo read:org',
    state,
  });
  res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
});

app.get('/api/auth/gitlab/url', (req, res) => {
  const clientId = process.env['GITLAB_CLIENT_ID'];
  if (!clientId || !process.env['GITLAB_CLIENT_SECRET']) {
    res.status(400).json({
      error: 'Set GITLAB_CLIENT_ID and GITLAB_CLIENT_SECRET in Settings > Secrets to connect GitLab.',
    });
    return;
  }
  const rawBase = typeof req.query['baseUrl'] === 'string' ? req.query['baseUrl'] : undefined;
  const baseUrl = sanitizeGitLabBaseUrl(rawBase);
  const { state, nonce } = createOAuthState('gitlab', baseUrl);
  res.cookie(STATE_COOKIE_NAME, nonce, { ...STATE_COOKIE_BASE, maxAge: 10 * 60 * 1000 });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: 'read_user read_api read_repository',
    state,
  });
  res.json({ url: `${baseUrl}/oauth/authorize?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const pending = consumeOAuthState(state, stateNonce);
  if (error || !code || !pending) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, pending?.provider, error || 'Invalid OAuth state'));
    return;
  }

  try {
    const existingSid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (pending.provider === 'github') {
      const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env['GITHUB_CLIENT_ID'] || '',
          client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });
      const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'GitHub token exchange failed');
      }
      const userResp = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: 'application/vnd.github+json' },
      });
      const ghUser = (await userResp.json()) as { login?: string; avatar_url?: string };
      const sid = saveProviderSession(existingSid, 'github', {
        accessToken: tokenData.access_token,
        login: ghUser.login || 'github-user',
        avatarUrl: ghUser.avatar_url,
      });
      res.cookie(SESSION_COOKIE_NAME, sid, { ...BASE_COOKIE_OPTIONS, maxAge: 7 * 24 * 60 * 60 * 1000 });
      res.type('html').send(renderOAuthCallbackHtml(true, 'github'));
      return;
    }

    const glBase = sanitizeGitLabBaseUrl(pending.baseUrl);
    const tokenResp = await fetch(`${glBase}/oauth/token`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GITLAB_CLIENT_ID'] || '',
        client_secret: process.env['GITLAB_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });
    const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || 'GitLab token exchange failed');
    }
    const userResp = await fetch(`${glBase}/api/v4/user`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const glUser = (await userResp.json()) as { username?: string; avatar_url?: string };
    const sid = saveProviderSession(existingSid, 'gitlab', {
      accessToken: tokenData.access_token,
      baseUrl: glBase,
      login: glUser.username || 'gitlab-user',
      avatarUrl: glUser.avatar_url,
    });
    res.cookie(SESSION_COOKIE_NAME, sid, { ...BASE_COOKIE_OPTIONS, maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.type('html').send(renderOAuthCallbackHtml(true, 'gitlab'));
  } catch (err) {
    console.error('OAuth callback error:', err);
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, pending.provider, 'Token exchange failed'));
  }
});

app.get('/api/integrations/github/repos', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const gh = getProviderSession(sid, 'github');
  if (!gh) {
    res.status(401).json({ error: 'GitHub is not connected.' });
    return;
  }
  try {
    const resp = await fetch('https://api.github.com/user/repos?sort=updated&per_page=30', {
      headers: { Authorization: `Bearer ${gh.accessToken}`, Accept: 'application/vnd.github+json' },
    });
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Unable to fetch GitHub repositories.' });
      return;
    }
    const data = (await resp.json()) as {
      id: number;
      full_name: string;
      default_branch: string;
      private: boolean;
      html_url: string;
      updated_at: string;
    }[];
    res.json({
      repos: data.map((r) => ({
        id: String(r.id),
        name: r.full_name,
        url: r.html_url,
        branch: r.default_branch || 'main',
        visibility: r.private ? 'Private' : 'Public',
        updatedAt: r.updated_at?.slice(0, 10) || 'Recently',
      })),
    });
  } catch (err) {
    console.error('GitHub repos fetch error:', err);
    res.status(500).json({ error: 'Failed to load GitHub repositories.' });
  }
});

app.get('/api/integrations/gitlab/projects', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const gl = getProviderSession(sid, 'gitlab');
  if (!gl) {
    res.status(401).json({ error: 'GitLab is not connected.' });
    return;
  }
  try {
    const glBase = sanitizeGitLabBaseUrl(gl.baseUrl);
    const resp = await fetch(`${glBase}/api/v4/projects?membership=true&order_by=last_activity_at&per_page=30`, {
      headers: { Authorization: `Bearer ${gl.accessToken}` },
    });
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Unable to fetch GitLab projects.' });
      return;
    }
    const data = (await resp.json()) as {
      id: number;
      path_with_namespace: string;
      default_branch: string | null;
      visibility: string;
      web_url: string;
      last_activity_at: string;
    }[];
    res.json({
      projects: data.map((p) => ({
        id: String(p.id),
        name: p.path_with_namespace,
        url: p.web_url,
        branch: p.default_branch || 'main',
        visibility: p.visibility,
        updatedAt: p.last_activity_at?.slice(0, 10) || 'Recently',
      })),
    });
  } catch (err) {
    console.error('GitLab projects fetch error:', err);
    res.status(500).json({ error: 'Failed to load GitLab projects.' });
  }
});

app.post('/api/integrations/:provider/disconnect', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const provider = req.params.provider === 'gitlab' ? 'gitlab' : req.params.provider === 'github' ? 'github' : null;
  if (!provider) {
    res.status(400).json({ error: 'Unknown provider' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteProviderSession(sid, provider);
  res.json({ ok: true });
});

/* -------------------------------------------------------------------------- */
/* Workspace API (Firebase Auth + Cloud SQL PostgreSQL via Drizzle)           */
/* -------------------------------------------------------------------------- */

app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? 'operator@scace.dev';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    await getOrCreateUser(uid, email, name);
    const state = await loadWorkspaceState(uid);
    res.json(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load workspace';
    res.status(500).json({ error: message });
  }
});

const createProjectSchema = z.object({
  id: z.string().min(2).max(64),
  slug: z.string().min(2).max(64),
  description: z.string().max(400).default(''),
  defaultNode: z.string().min(1).max(80),
  networkName: z.string().min(1).max(80),
  isolatedNetwork: z.boolean().default(true),
  environments: z.array(z.string()).min(1),
  gitProvider: z.enum(['github', 'gitlab', 'none']).default('github'),
});

app.post('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid project payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(projects).values({
      workspaceId: wsId,
      projectKey: parsed.data.id,
      slug: parsed.data.slug,
      description: parsed.data.description,
      defaultNode: parsed.data.defaultNode,
      networkName: parsed.data.networkName,
      isolatedNetwork: parsed.data.isolatedNetwork,
      environments: parsed.data.environments,
      gitProvider: parsed.data.gitProvider,
      gitOrg: 'acme-commerce',
      previewsEnabled: true,
      paused: false,
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Created project', parsed.data.slug);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to create project:', error);
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

app.patch('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    slug: z.string().min(2).max(64).optional(),
    description: z.string().max(400).optional(),
    defaultNode: z.string().max(80).optional(),
    paused: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid project update payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await db.update(projects).set(parsed.data).where(and(eq(projects.workspaceId, wsId), eq(projects.projectKey, id)));
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Updated project', id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update project:', error);
    res.status(500).json({ error: 'Failed to update project.' });
  }
});

app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await deleteByKey(projects, wsId, projects.projectKey, id);
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Deleted project', id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete project:', error);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

const createServiceSchema = z.object({
  id: z.string().min(2).max(64),
  projectKey: z.string().min(2).max(64),
  name: z.string().min(2).max(80),
  sourceType: z.enum(['git', 'docker', 'database']).default('git'),
  gitProvider: z.enum(['github', 'gitlab', 'url']).default('github'),
  repo: z.string().max(240),
  branch: z.string().max(80).default('main'),
  buildPack: z.string().max(80).default('Nixpacks'),
  containerPort: z.number().int().min(1).max(65535).default(3000),
  nodeName: z.string().max(80),
  domain: z.string().max(160),
  autoDeploy: z.boolean().default(true),
  prPreviews: z.boolean().default(true),
  cpuLimit: z.number().positive().max(64).default(1),
  memLimitMb: z.number().int().min(128).max(131072).default(1024),
});

app.post('/api/services', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid service payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const sha = crypto.randomBytes(3).toString('hex') + 'a';
    await db.insert(services).values({
      workspaceId: wsId,
      serviceKey: parsed.data.id,
      projectKey: parsed.data.projectKey,
      name: parsed.data.name,
      sourceType: parsed.data.sourceType,
      gitProvider: parsed.data.gitProvider,
      repo: parsed.data.repo,
      branch: parsed.data.branch,
      commitSha: sha,
      commitMsg: 'Initial service deployment',
      buildPack: parsed.data.buildPack,
      containerPort: parsed.data.containerPort,
      nodeName: parsed.data.nodeName,
      domain: parsed.data.domain,
      status: 'Building',
      cpuLimit: parsed.data.cpuLimit,
      memLimitMb: parsed.data.memLimitMb,
      autoDeploy: parsed.data.autoDeploy,
      prPreviews: parsed.data.prPreviews,
      webhookPath: `/api/hooks/${parsed.data.id}`,
      imageTag: `${parsed.data.name}:${sha}`,
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Deploy', 'Provisioned service', parsed.data.name);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to create service:', error);
    res.status(500).json({ error: 'Failed to create service.' });
  }
});

app.delete('/api/services/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await deleteByKey(services, wsId, services.serviceKey, id);
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Deleted service', id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete service:', error);
    res.status(500).json({ error: 'Failed to delete service.' });
  }
});

const patchServiceSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  projectKey: z.string().min(2).max(64).optional(),
  repo: z.string().max(240).optional(),
  branch: z.string().max(80).optional(),
  buildPack: z.string().max(80).optional(),
  rootDir: z.string().max(120).optional(),
  buildCommand: z.string().max(240).optional(),
  startCommand: z.string().max(240).optional(),
  containerPort: z.number().int().min(1).max(65535).optional(),
  domain: z.string().max(160).optional(),
  replicas: z.number().int().min(1).max(32).optional(),
  nodeName: z.string().max(80).optional(),
  cpuLimit: z.number().positive().max(64).optional(),
  memLimitMb: z.number().int().min(128).max(131072).optional(),
  healthPath: z.string().max(120).optional(),
  healthInterval: z.string().max(40).optional(),
  healthRetries: z.number().int().min(1).max(20).optional(),
  autoDeploy: z.boolean().optional(),
  prPreviews: z.boolean().optional(),
  status: z.enum(['Ready', 'Building', 'Failed', 'Paused']).optional(),
});

app.patch('/api/services/:id', requireAuth, async (req: AuthRequest, res) => {
  const parsed = patchServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid service update payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await db
      .update(services)
      .set(parsed.data)
      .where(and(eq(services.workspaceId, wsId), eq(services.serviceKey, id)));
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Updated service config', id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update service:', error);
    res.status(500).json({ error: 'Failed to update service.' });
  }
});

app.post('/api/env-vars', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    keyName: z.string().min(1).max(120),
    secretValue: z.string().max(2000),
    scope: z.enum(['Runtime', 'Build + Runtime']).default('Runtime'),
    level: z.enum(['cluster', 'project', 'service']).default('cluster'),
    projectKey: z.string().max(80).default(''),
    serviceName: z.string().max(80).default(''),
    inheritedBy: z.string().max(80).default('All projects'),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid environment variable payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const masked = parsed.data.secretValue.length > 8 ? `${parsed.data.secretValue.slice(0, 4)}••••••••` : '••••••••';
    await db.insert(envVars).values({
      workspaceId: wsId,
      envKeyId: parsed.data.id,
      keyName: parsed.data.keyName,
      valueMasked: masked,
      secretValue: parsed.data.secretValue,
      scope: parsed.data.scope,
      level: parsed.data.level,
      projectKey: parsed.data.projectKey,
      serviceName: parsed.data.serviceName,
      inheritedBy: parsed.data.inheritedBy,
      updatedLabel: 'Just now',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Added env variable', parsed.data.keyName);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to add env var:', error);
    res.status(500).json({ error: 'Failed to save environment variable.' });
  }
});

app.patch('/api/env-vars/:id', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    keyName: z.string().min(1).max(120).optional(),
    secretValue: z.string().max(4000).optional(),
    scope: z.enum(['Runtime', 'Build + Runtime']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid environment variable update payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    const updateData: Partial<typeof envVars.$inferInsert> = {
      updatedLabel: 'Updated just now',
    };
    if (parsed.data.keyName !== undefined) updateData.keyName = parsed.data.keyName;
    if (parsed.data.scope !== undefined) updateData.scope = parsed.data.scope;
    if (parsed.data.secretValue !== undefined) {
      updateData.secretValue = parsed.data.secretValue;
      updateData.valueMasked =
        parsed.data.secretValue.length > 8
          ? `${parsed.data.secretValue.slice(0, 4)}••••••••`
          : '••••••••';
    }
    await db
      .update(envVars)
      .set(updateData)
      .where(and(eq(envVars.workspaceId, wsId), eq(envVars.envKeyId, id)));
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Updated env variable', parsed.data.keyName ?? id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update env var:', error);
    res.status(500).json({ error: 'Failed to update environment variable.' });
  }
});

app.delete('/api/env-vars/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await deleteByKey(envVars, wsId, envVars.envKeyId, id);
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Deleted env variable', id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete env var:', error);
    res.status(500).json({ error: 'Failed to delete env variable.' });
  }
});

app.post('/api/domains', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    hostname: z.string().min(3).max(160),
    targetService: z.string().min(1).max(80),
    nodeName: z.string().min(1).max(80),
    routeType: z.enum(['Production', 'Wildcard & Preview', 'Redirect']).default('Production'),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid domain payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(domains).values({
      workspaceId: wsId,
      domainKey: parsed.data.id,
      hostname: parsed.data.hostname,
      targetService: parsed.data.targetService,
      entrypoint: 'websecure (443)',
      tlsStatus: 'TLS 1.3 Valid',
      nodeName: parsed.data.nodeName,
      routeType: parsed.data.routeType,
      status: '200 OK',
      redirectTarget: '',
      renewalLabel: '90 days',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Added custom domain', parsed.data.hostname);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to add domain:', error);
    res.status(500).json({ error: 'Failed to add domain.' });
  }
});

app.delete('/api/domains/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await deleteByKey(domains, wsId, domains.domainKey, id);
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Removed domain', id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete domain:', error);
    res.status(500).json({ error: 'Failed to delete domain.' });
  }
});

app.post('/api/volumes', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    projectKey: z.string().min(2).max(64),
    name: z.string().min(2).max(80),
    mountPath: z.string().min(1).max(160),
    serviceName: z.string().min(1).max(80),
    sizeGb: z.number().int().min(1).max(2000),
    nodeName: z.string().min(1).max(80),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid volume payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(volumes).values({
      workspaceId: wsId,
      volumeKey: parsed.data.id,
      projectKey: parsed.data.projectKey,
      name: parsed.data.name,
      mountPath: parsed.data.mountPath,
      serviceName: parsed.data.serviceName,
      sizeGb: parsed.data.sizeGb,
      usedGb: 0.4,
      nodeName: parsed.data.nodeName,
      lastSnapshot: 'Pending',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Created volume', parsed.data.name);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to create volume:', error);
    res.status(500).json({ error: 'Failed to create volume.' });
  }
});

app.patch('/api/volumes/:id', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ sizeGb: z.number().int().min(1).max(4000) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid size.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const id = String(req.params.id);
    await db.update(volumes).set({ sizeGb: parsed.data.sizeGb }).where(and(eq(volumes.workspaceId, wsId), eq(volumes.volumeKey, id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to resize volume:', error);
    res.status(500).json({ error: 'Failed to resize volume.' });
  }
});

app.post('/api/nodes', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    name: z.string().min(2).max(80),
    region: z.string().min(2).max(80),
    host: z.string().min(3).max(120),
    sshPort: z.number().int().min(1).max(65535).default(22),
    sshUser: z.string().min(1).max(64).default('root'),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid node payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(nodes).values({
      workspaceId: wsId,
      nodeKey: parsed.data.id,
      name: parsed.data.name,
      region: parsed.data.region,
      role: 'Worker',
      host: parsed.data.host,
      sshPort: parsed.data.sshPort,
      sshUser: parsed.data.sshUser,
      os: 'Ubuntu 24.04',
      status: 'Online',
      cpuPct: 14.2,
      ramUsedGb: 2.1,
      ramTotalGb: 16,
      diskUsedGb: 22,
      diskTotalGb: 160,
      containersCount: 2,
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Node', 'Enrolled server node', parsed.data.name);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to enroll node:', error);
    res.status(500).json({ error: 'Failed to enroll server node.' });
  }
});

app.post('/api/cron-jobs', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    name: z.string().min(2).max(80),
    schedule: z.string().min(5).max(80),
    command: z.string().min(2).max(300),
    serviceName: z.string().min(1).max(80),
    nodeName: z.string().min(1).max(80),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cron job payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(cronJobs).values({
      workspaceId: wsId,
      jobKey: parsed.data.id,
      name: parsed.data.name,
      schedule: parsed.data.schedule,
      command: parsed.data.command,
      serviceName: parsed.data.serviceName,
      nodeName: parsed.data.nodeName,
      lastStatus: 'Succeeded',
      lastRunLabel: 'Pending first run',
      nextRunLabel: 'Scheduled',
      lastOutput: 'Job registered. Trigger "Run now" to verify output.',
      enabled: true,
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Created cron job', parsed.data.name);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to create cron job:', error);
    res.status(500).json({ error: 'Failed to create cron job.' });
  }
});

app.patch('/api/cron-jobs/:id', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cron job update payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db
      .update(cronJobs)
      .set({ enabled: parsed.data.enabled })
      .where(and(eq(cronJobs.workspaceId, wsId), eq(cronJobs.jobKey, String(req.params.id))));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update cron job:', error);
    res.status(500).json({ error: 'Failed to update cron job.' });
  }
});

app.delete('/api/cron-jobs/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.delete(cronJobs).where(and(eq(cronJobs.workspaceId, wsId), eq(cronJobs.jobKey, String(req.params.id))));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete cron job:', error);
    res.status(500).json({ error: 'Failed to delete cron job.' });
  }
});

app.post('/api/backups', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    sourceName: z.string().min(1).max(80),
    sizeLabel: z.string().max(40).default('3.86 GB'),
    targetBucket: z.string().max(160),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid backup payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(backups).values({
      workspaceId: wsId,
      backupKey: parsed.data.id,
      sourceName: parsed.data.sourceName,
      sizeLabel: parsed.data.sizeLabel,
      targetBucket: parsed.data.targetBucket,
      status: 'Verified',
      type: 'Manual',
      createdLabel: 'Just now',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Backup', 'Created manual snapshot', parsed.data.sourceName);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to create backup:', error);
    res.status(500).json({ error: 'Failed to create backup.' });
  }
});

app.delete('/api/backups/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.delete(backups).where(and(eq(backups.workspaceId, wsId), eq(backups.backupKey, String(req.params.id))));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete backup:', error);
    res.status(500).json({ error: 'Failed to delete backup.' });
  }
});

app.post('/api/tokens', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    name: z.string().min(2).max(120),
    scopes: z.array(z.string()).min(1),
    expiresLabel: z.string().max(40),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid API token payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const rawSecret = `sc_pat_${crypto.randomBytes(18).toString('hex')}`;
    const prefix = `${rawSecret.slice(0, 11)}••••`;
    await db.insert(apiTokens).values({
      workspaceId: wsId,
      tokenKey: parsed.data.id,
      name: parsed.data.name,
      prefix,
      tokenHash: hashToken(rawSecret),
      scopes: parsed.data.scopes,
      expiresLabel: parsed.data.expiresLabel,
      lastUsedLabel: 'Never',
      createdLabel: 'Just now',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Generated API token', parsed.data.name);
    res.status(201).json({ ok: true, token: rawSecret, prefix });
  } catch (error) {
    console.error('Failed to create token:', error);
    res.status(500).json({ error: 'Failed to generate API token.' });
  }
});

app.delete('/api/tokens/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await deleteByKey(apiTokens, wsId, apiTokens.tokenKey, String(req.params.id));
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Revoked API token', String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to revoke token:', error);
    res.status(500).json({ error: 'Failed to revoke API token.' });
  }
});

app.post('/api/ssh-keys', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    label: z.string().min(2).max(120),
    scope: z.string().max(80).default('All cluster nodes'),
    publicKey: z.string().min(16).max(4096),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid SSH public key payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    const fp = `SHA256:${crypto.createHash('sha256').update(parsed.data.publicKey).digest('base64').slice(0, 38)}`;
    await db.insert(sshKeys).values({
      workspaceId: wsId,
      sshKeyId: parsed.data.id,
      label: parsed.data.label,
      scope: parsed.data.scope,
      fingerprint: fp,
      isPrimary: false,
      addedLabel: 'Just now',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Added SSH key', parsed.data.label);
    res.status(201).json({ ok: true, fingerprint: fp });
  } catch (error) {
    console.error('Failed to add SSH key:', error);
    res.status(500).json({ error: 'Failed to add SSH key.' });
  }
});

app.delete('/api/ssh-keys/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await deleteByKey(sshKeys, wsId, sshKeys.sshKeyId, String(req.params.id));
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Security', 'Revoked SSH key', String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to revoke SSH key:', error);
    res.status(500).json({ error: 'Failed to revoke SSH key.' });
  }
});

app.patch('/api/workspace/settings', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    acmeEmail: z.string().email().max(120).optional(),
    s3Bucket: z.string().max(120).optional(),
    s3Region: z.string().max(60).optional(),
    s3RetentionDays: z.number().int().min(1).max(365).optional(),
    slackWebhook: z.string().max(300).optional(),
    discordWebhook: z.string().max(300).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid workspace settings payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.update(workspaces).set(parsed.data).where(eq(workspaces.id, wsId));
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Config', 'Updated cluster settings', 'acme-prod');
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update settings:', error);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

app.post('/api/deployments', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({
    id: z.string().min(2).max(64),
    releaseTag: z.string().max(40),
    serviceName: z.string().max(80),
    projectKey: z.string().max(64),
    environment: z.enum(['Production', 'Staging', 'Preview']).default('Production'),
    branch: z.string().max(80),
    commitSha: z.string().max(40),
    commitMsg: z.string().max(200),
    nodeName: z.string().max(80),
    url: z.string().max(160),
    imageTag: z.string().max(160),
    portMapping: z.string().max(80),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid deployment payload.' });
    return;
  }
  try {
    const wsId = await ensureWorkspaceId(req.user!.uid);
    await db.insert(deployments).values({
      workspaceId: wsId,
      deployKey: parsed.data.id,
      releaseTag: parsed.data.releaseTag,
      serviceName: parsed.data.serviceName,
      projectKey: parsed.data.projectKey,
      environment: parsed.data.environment,
      branch: parsed.data.branch,
      commitSha: parsed.data.commitSha,
      commitMsg: parsed.data.commitMsg,
      nodeName: parsed.data.nodeName,
      status: 'Ready',
      stage: 4,
      duration: '38s',
      previewLabel: parsed.data.environment === 'Preview' ? `Preview ${parsed.data.releaseTag}` : '',
      url: parsed.data.url,
      imageTag: parsed.data.imageTag,
      portMapping: parsed.data.portMapping,
      logs: [`Deployment ${parsed.data.releaseTag} completed for ${parsed.data.serviceName}.`],
      createdAtLabel: 'Just now',
    });
    await recordAudit(wsId, req.user!.email ?? 'Operator', 'Deploy', 'Recorded deployment', `${parsed.data.serviceName} (${parsed.data.releaseTag})`);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Failed to record deployment:', error);
    res.status(500).json({ error: 'Failed to record deployment.' });
  }
});

// ---------------------------------------------------------------------------
// Live Dokploy Templates Proxy (cached, GitHub raw fallback)
// ---------------------------------------------------------------------------

app.get('/api/templates', async (req, res) => {
  try {
    const forceRefresh = req.query['refresh'] === '1';
    const catalog = await fetchDokployCatalog(forceRefresh);
    res.json(catalog);
  } catch (error) {
    console.error('Failed to load Dokploy template catalog:', error);
    res.status(502).json({ error: 'Could not reach the Dokploy template catalog.' });
  }
});

app.get('/api/templates/:id', async (req, res) => {
  const id = String(req.params.id ?? '').trim();
  if (!isValidTemplateId(id)) {
    res.status(400).json({ error: 'Invalid template identifier.' });
    return;
  }
  try {
    const blueprint = await fetchDokployBlueprint(id);
    res.json(blueprint);
  } catch (error) {
    console.error(`Failed to load Dokploy blueprint ${id}:`, error);
    res.status(404).json({ error: `Template blueprint "${id}" could not be loaded.` });
  }
});

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Scace server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Scace server...`);
    server.close(() => {
      void Promise.all([closeRedis(), closePostgres()]).finally(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start Scace server:', err);
  process.exit(1);
});
