import crypto from 'node:crypto';
import { eq, and, desc } from 'drizzle-orm';
import { db } from './index.ts';
import {
  users,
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
  auditLogs,
} from './schema.ts';
import { createInitialScaceState } from '../data/initialState.ts';
import type { ScaceState } from '../types/scace.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Operator',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function ensureWorkspaceId(ownerUid: string): Promise<number> {
  try {
    const existing = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.ownerUid, ownerUid))
      .limit(1);

    if (existing.length > 0) {
      return existing[0].id;
    }

    const seed = createInitialScaceState();
    const inserted = await db
      .insert(workspaces)
      .values({
        ownerUid,
        slug: seed.workspace.slug,
        label: seed.workspace.label,
        regionSummary: seed.workspace.regionSummary,
        acmeEmail: seed.workspace.acmeEmail,
        s3Bucket: seed.workspace.s3Bucket,
        s3Region: seed.workspace.s3Region,
        s3RetentionDays: seed.workspace.s3RetentionDays,
        slackWebhook: seed.workspace.slackWebhook,
        discordWebhook: seed.workspace.discordWebhook,
      })
      .onConflictDoNothing({ target: workspaces.ownerUid })
      .returning({ id: workspaces.id });

    if (inserted.length === 0) {
      const refetch = await db
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.ownerUid, ownerUid))
        .limit(1);
      return refetch[0].id;
    }

    const wsId = inserted[0].id;

    await Promise.all([
      db.insert(nodes).values(
        seed.nodes.map((n) => ({
          workspaceId: wsId,
          nodeKey: n.id,
          name: n.name,
          region: n.region,
          role: n.role,
          host: n.host,
          sshPort: n.sshPort,
          sshUser: n.sshUser,
          os: n.os,
          status: n.status,
          cpuPct: n.cpuPct,
          ramUsedGb: n.ramUsedGb,
          ramTotalGb: n.ramTotalGb,
          diskUsedGb: n.diskUsedGb,
          diskTotalGb: n.diskTotalGb,
          containersCount: n.containersCount,
        })),
      ),
      db.insert(projects).values(
        seed.projects.map((p) => ({
          workspaceId: wsId,
          projectKey: p.id,
          slug: p.slug,
          description: p.description,
          defaultNode: p.defaultNode,
          networkName: p.networkName,
          networkSubnet: p.networkSubnet,
          isolatedNetwork: p.isolatedNetwork,
          environments: p.environments,
          gitProvider: p.gitProvider,
          gitOrg: p.gitOrg,
          previewsEnabled: p.previewsEnabled,
          paused: p.paused,
        })),
      ),
      db.insert(services).values(
        seed.services.map((s) => ({
          workspaceId: wsId,
          serviceKey: s.id,
          projectKey: s.projectKey,
          name: s.name,
          sourceType: s.sourceType,
          gitProvider: s.gitProvider,
          repo: s.repo,
          branch: s.branch,
          commitSha: s.commitSha,
          commitMsg: s.commitMsg,
          buildPack: s.buildPack,
          rootDir: s.rootDir,
          buildCommand: s.buildCommand,
          startCommand: s.startCommand,
          containerPort: s.containerPort,
          nodeName: s.nodeName,
          domain: s.domain,
          internalIp: s.internalIp,
          status: s.status,
          replicas: s.replicas,
          cpuLimit: s.cpuLimit,
          cpuUsed: s.cpuUsed,
          memLimitMb: s.memLimitMb,
          memUsedMb: s.memUsedMb,
          healthPath: s.healthPath,
          healthInterval: s.healthInterval,
          healthRetries: s.healthRetries,
          autoDeploy: s.autoDeploy,
          prPreviews: s.prPreviews,
          uptime: s.uptime,
          updatedAge: s.updatedAge,
          webhookPath: s.webhookPath,
          imageTag: s.imageTag,
        })),
      ),
      db.insert(deployments).values(
        seed.deployments.map((d) => ({
          workspaceId: wsId,
          deployKey: d.id,
          releaseTag: d.releaseTag,
          serviceName: d.serviceName,
          projectKey: d.projectKey,
          environment: d.environment,
          branch: d.branch,
          commitSha: d.commitSha,
          commitMsg: d.commitMsg,
          nodeName: d.nodeName,
          status: d.status,
          stage: d.stage,
          duration: d.duration,
          previewLabel: d.previewLabel,
          url: d.url,
          imageTag: d.imageTag,
          portMapping: d.portMapping,
          logs: d.logs,
          createdAtLabel: d.createdAtLabel,
        })),
      ),
      db.insert(envVars).values(
        seed.envVars.map((e) => ({
          workspaceId: wsId,
          envKeyId: e.id,
          keyName: e.keyName,
          valueMasked: e.valueMasked,
          secretValue: e.secretValue,
          scope: e.scope,
          level: e.level,
          projectKey: e.projectKey,
          serviceName: e.serviceName,
          inheritedBy: e.inheritedBy,
          updatedLabel: e.updatedLabel,
        })),
      ),
      db.insert(domains).values(
        seed.domains.map((d) => ({
          workspaceId: wsId,
          domainKey: d.id,
          hostname: d.hostname,
          targetService: d.targetService,
          entrypoint: d.entrypoint,
          tlsStatus: d.tlsStatus,
          nodeName: d.nodeName,
          routeType: d.routeType,
          status: d.status,
          redirectTarget: d.redirectTarget,
          renewalLabel: d.renewalLabel,
        })),
      ),
      db.insert(volumes).values(
        seed.volumes.map((v) => ({
          workspaceId: wsId,
          volumeKey: v.id,
          projectKey: v.projectKey,
          name: v.name,
          mountPath: v.mountPath,
          serviceName: v.serviceName,
          sizeGb: v.sizeGb,
          usedGb: v.usedGb,
          nodeName: v.nodeName,
          lastSnapshot: v.lastSnapshot,
        })),
      ),
      db.insert(cronJobs).values(
        seed.cronJobs.map((c) => ({
          workspaceId: wsId,
          jobKey: c.id,
          name: c.name,
          schedule: c.schedule,
          command: c.command,
          serviceName: c.serviceName,
          nodeName: c.nodeName,
          lastStatus: c.lastStatus,
          lastRunLabel: c.lastRunLabel,
          nextRunLabel: c.nextRunLabel,
          lastOutput: c.lastOutput,
          enabled: c.enabled,
        })),
      ),
      db.insert(backups).values(
        seed.backups.map((b) => ({
          workspaceId: wsId,
          backupKey: b.id,
          sourceName: b.sourceName,
          sizeLabel: b.sizeLabel,
          targetBucket: b.targetBucket,
          status: b.status,
          type: b.type,
          createdLabel: b.createdLabel,
        })),
      ),
      db.insert(apiTokens).values(
        seed.apiTokens.map((t) => ({
          workspaceId: wsId,
          tokenKey: t.id,
          name: t.name,
          prefix: t.prefix,
          tokenHash: hashToken(`seed-${t.id}-${wsId}`),
          scopes: t.scopes,
          expiresLabel: t.expiresLabel,
          lastUsedLabel: t.lastUsedLabel,
          createdLabel: t.createdLabel,
        })),
      ),
      db.insert(sshKeys).values(
        seed.sshKeys.map((k) => ({
          workspaceId: wsId,
          sshKeyId: k.id,
          label: k.label,
          scope: k.scope,
          fingerprint: k.fingerprint,
          isPrimary: k.isPrimary,
          addedLabel: k.addedLabel,
        })),
      ),
      db.insert(auditLogs).values(
        seed.auditLogs.map((a) => ({
          workspaceId: wsId,
          eventKey: a.id,
          actor: a.actor,
          category: a.category,
          action: a.action,
          target: a.target,
          ip: a.ip,
          timestampLabel: a.timestampLabel,
        })),
      ),
    ]);

    return wsId;
  } catch (error) {
    wrapDbError('ensureWorkspaceId', error);
  }
}

export async function loadWorkspaceState(ownerUid: string): Promise<ScaceState> {
  try {
    const wsId = await ensureWorkspaceId(ownerUid);
    const [
      wsRows,
      nodeRows,
      projRows,
      svcRows,
      depRows,
      envRows,
      domRows,
      volRows,
      cronRows,
      bkpRows,
      tokRows,
      sshRows,
      audRows,
    ] = await Promise.all([
      db.select().from(workspaces).where(eq(workspaces.id, wsId)).limit(1),
      db.select().from(nodes).where(eq(nodes.workspaceId, wsId)),
      db.select().from(projects).where(eq(projects.workspaceId, wsId)),
      db.select().from(services).where(eq(services.workspaceId, wsId)),
      db.select().from(deployments).where(eq(deployments.workspaceId, wsId)).orderBy(desc(deployments.id)),
      db.select().from(envVars).where(eq(envVars.workspaceId, wsId)),
      db.select().from(domains).where(eq(domains.workspaceId, wsId)),
      db.select().from(volumes).where(eq(volumes.workspaceId, wsId)),
      db.select().from(cronJobs).where(eq(cronJobs.workspaceId, wsId)),
      db.select().from(backups).where(eq(backups.workspaceId, wsId)).orderBy(desc(backups.id)),
      db.select().from(apiTokens).where(eq(apiTokens.workspaceId, wsId)),
      db.select().from(sshKeys).where(eq(sshKeys.workspaceId, wsId)),
      db.select().from(auditLogs).where(eq(auditLogs.workspaceId, wsId)).orderBy(desc(auditLogs.id)),
    ]);

    const ws = wsRows[0];
    return {
      workspace: {
        slug: ws.slug,
        label: ws.label,
        regionSummary: ws.regionSummary,
        acmeEmail: ws.acmeEmail,
        s3Bucket: ws.s3Bucket,
        s3Region: ws.s3Region,
        s3RetentionDays: ws.s3RetentionDays,
        slackWebhook: ws.slackWebhook,
        discordWebhook: ws.discordWebhook,
      },
      nodes: nodeRows.map((n) => ({
        id: n.nodeKey,
        name: n.name,
        region: n.region,
        role: n.role === 'Manager' ? 'Manager' : 'Worker',
        host: n.host,
        sshPort: n.sshPort,
        sshUser: n.sshUser,
        os: n.os,
        status: (n.status as 'Online' | 'Degraded' | 'Provisioning') || 'Online',
        cpuPct: n.cpuPct,
        ramUsedGb: n.ramUsedGb,
        ramTotalGb: n.ramTotalGb,
        diskUsedGb: n.diskUsedGb,
        diskTotalGb: n.diskTotalGb,
        containersCount: n.containersCount,
        loadAvg: '1.18, 1.12, 1.04',
        netMbps: 210,
        diskIoMb: 64,
      })),
      projects: projRows.map((p) => ({
        id: p.projectKey,
        slug: p.slug,
        description: p.description,
        defaultNode: p.defaultNode,
        networkName: p.networkName,
        networkSubnet: p.networkSubnet,
        isolatedNetwork: p.isolatedNetwork,
        environments: p.environments,
        gitProvider: (p.gitProvider as 'github' | 'gitlab' | 'none') || 'github',
        gitOrg: p.gitOrg,
        previewsEnabled: p.previewsEnabled,
        paused: p.paused,
      })),
      services: svcRows.map((s) => ({
        id: s.serviceKey,
        projectKey: s.projectKey,
        name: s.name,
        sourceType: (s.sourceType as 'git' | 'docker' | 'database') || 'git',
        gitProvider: (s.gitProvider as 'github' | 'gitlab' | 'url') || 'github',
        repo: s.repo,
        branch: s.branch,
        commitSha: s.commitSha,
        commitMsg: s.commitMsg,
        buildPack: s.buildPack,
        rootDir: s.rootDir,
        buildCommand: s.buildCommand,
        startCommand: s.startCommand,
        containerPort: s.containerPort,
        nodeName: s.nodeName,
        domain: s.domain,
        internalIp: s.internalIp,
        status: (s.status as 'Ready' | 'Building' | 'Failed' | 'Paused') || 'Ready',
        replicas: s.replicas,
        cpuLimit: s.cpuLimit,
        cpuUsed: s.cpuUsed,
        memLimitMb: s.memLimitMb,
        memUsedMb: s.memUsedMb,
        healthPath: s.healthPath,
        healthInterval: s.healthInterval,
        healthRetries: s.healthRetries,
        autoDeploy: s.autoDeploy,
        prPreviews: s.prPreviews,
        uptime: s.uptime,
        updatedAge: s.updatedAge,
        webhookPath: s.webhookPath,
        imageTag: s.imageTag,
      })),
      deployments: depRows.map((d) => ({
        id: d.deployKey,
        releaseTag: d.releaseTag,
        serviceName: d.serviceName,
        projectKey: d.projectKey,
        environment: (d.environment as 'Production' | 'Staging' | 'Preview') || 'Production',
        branch: d.branch,
        commitSha: d.commitSha,
        commitMsg: d.commitMsg,
        nodeName: d.nodeName,
        status: (d.status as 'Ready' | 'Building' | 'Failed' | 'Archived') || 'Ready',
        stage: d.stage,
        duration: d.duration,
        previewLabel: d.previewLabel,
        url: d.url,
        imageTag: d.imageTag,
        portMapping: d.portMapping,
        logs: d.logs,
        createdAtLabel: d.createdAtLabel,
      })),
      envVars: envRows.map((e) => ({
        id: e.envKeyId,
        keyName: e.keyName,
        valueMasked: e.valueMasked,
        secretValue: e.secretValue,
        scope: (e.scope as 'Runtime' | 'Build + Runtime') || 'Runtime',
        level: (e.level as 'cluster' | 'project' | 'service') || 'cluster',
        projectKey: e.projectKey,
        serviceName: e.serviceName,
        inheritedBy: e.inheritedBy,
        updatedLabel: e.updatedLabel,
      })),
      domains: domRows.map((d) => ({
        id: d.domainKey,
        hostname: d.hostname,
        targetService: d.targetService,
        entrypoint: d.entrypoint,
        tlsStatus: d.tlsStatus,
        nodeName: d.nodeName,
        routeType: (d.routeType as 'Production' | 'Wildcard & Preview' | 'Redirect') || 'Production',
        status: d.status,
        redirectTarget: d.redirectTarget,
        renewalLabel: d.renewalLabel,
      })),
      volumes: volRows.map((v) => ({
        id: v.volumeKey,
        projectKey: v.projectKey,
        name: v.name,
        mountPath: v.mountPath,
        serviceName: v.serviceName,
        sizeGb: v.sizeGb,
        usedGb: v.usedGb,
        nodeName: v.nodeName,
        lastSnapshot: v.lastSnapshot,
      })),
      cronJobs: cronRows.map((c) => ({
        id: c.jobKey,
        name: c.name,
        schedule: c.schedule,
        command: c.command,
        serviceName: c.serviceName,
        nodeName: c.nodeName,
        lastStatus: (c.lastStatus as 'Succeeded' | 'Running' | 'Failed') || 'Succeeded',
        lastRunLabel: c.lastRunLabel,
        nextRunLabel: c.nextRunLabel,
        lastOutput: c.lastOutput,
        enabled: c.enabled,
      })),
      backups: bkpRows.map((b) => ({
        id: b.backupKey,
        sourceName: b.sourceName,
        sizeLabel: b.sizeLabel,
        targetBucket: b.targetBucket,
        status: (b.status as 'Verified' | 'Uploading' | 'Restoring') || 'Verified',
        type: (b.type as 'Scheduled' | 'Manual') || 'Scheduled',
        createdLabel: b.createdLabel,
      })),
      apiTokens: tokRows.map((t) => ({
        id: t.tokenKey,
        name: t.name,
        prefix: t.prefix,
        scopes: t.scopes,
        expiresLabel: t.expiresLabel,
        lastUsedLabel: t.lastUsedLabel,
        createdLabel: t.createdLabel,
      })),
      sshKeys: sshRows.map((k) => ({
        id: k.sshKeyId,
        label: k.label,
        scope: k.scope,
        fingerprint: k.fingerprint,
        isPrimary: k.isPrimary,
        addedLabel: k.addedLabel,
      })),
      auditLogs: audRows.map((a) => ({
        id: a.eventKey,
        actor: a.actor,
        category: (a.category as 'Deploy' | 'Security' | 'Config' | 'Node' | 'Backup') || 'Config',
        action: a.action,
        target: a.target,
        ip: a.ip,
        timestampLabel: a.timestampLabel,
      })),
    };
  } catch (error) {
    wrapDbError('loadWorkspaceState', error);
  }
}

export async function recordAudit(
  wsId: number,
  actor: string,
  category: string,
  action: string,
  target: string,
) {
  try {
    const now = new Date();
    const ts = `${now.toISOString().slice(11, 19)} UTC`;
    await db.insert(auditLogs).values({
      workspaceId: wsId,
      eventKey: `aud_${crypto.randomBytes(4).toString('hex')}`,
      actor,
      category,
      action,
      target,
      ip: 'Cloud Session',
      timestampLabel: ts,
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function deleteByKey(
  table:
    | typeof projects
    | typeof services
    | typeof envVars
    | typeof domains
    | typeof sshKeys
    | typeof apiTokens,
  wsId: number,
  keyCol:
    | typeof projects.projectKey
    | typeof services.serviceKey
    | typeof envVars.envKeyId
    | typeof domains.domainKey
    | typeof sshKeys.sshKeyId
    | typeof apiTokens.tokenKey,
  keyVal: string,
) {
  try {
    await db.delete(table).where(and(eq(table.workspaceId, wsId), eq(keyCol, keyVal)));
  } catch (error) {
    wrapDbError('deleteByKey', error);
  }
}
