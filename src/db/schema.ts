import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Maya Chen'),
  role: text('role').notNull().default('Platform Lead'),
  timezone: text('timezone').notNull().default('UTC'),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workspaces = pgTable('workspaces', {
  id: serial('id').primaryKey(),
  ownerUid: text('owner_uid').notNull().unique(),
  slug: text('slug').notNull(),
  label: text('label').notNull(),
  regionSummary: text('region_summary').notNull(),
  acmeEmail: text('acme_email').notNull(),
  s3Bucket: text('s3_bucket').notNull(),
  s3Region: text('s3_region').notNull(),
  s3RetentionDays: integer('s3_retention_days').notNull().default(30),
  slackWebhook: text('slack_webhook').notNull().default(''),
  discordWebhook: text('discord_webhook').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nodes = pgTable('nodes', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  nodeKey: text('node_key').notNull(),
  name: text('name').notNull(),
  region: text('region').notNull(),
  role: text('role').notNull(),
  host: text('host').notNull(),
  sshPort: integer('ssh_port').notNull().default(22),
  sshUser: text('ssh_user').notNull().default('root'),
  os: text('os').notNull().default('Ubuntu 24.04'),
  status: text('status').notNull().default('Online'),
  cpuPct: doublePrecision('cpu_pct').notNull().default(32),
  ramUsedGb: doublePrecision('ram_used_gb').notNull().default(11.4),
  ramTotalGb: doublePrecision('ram_total_gb').notNull().default(32),
  diskUsedGb: doublePrecision('disk_used_gb').notNull().default(98),
  diskTotalGb: doublePrecision('disk_total_gb').notNull().default(320),
  containersCount: integer('containers_count').notNull().default(0),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  projectKey: text('project_key').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull(),
  defaultNode: text('default_node').notNull(),
  networkName: text('network_name').notNull(),
  networkSubnet: text('network_subnet').notNull().default('10.42.0.0/24'),
  isolatedNetwork: boolean('isolated_network').notNull().default(true),
  environments: jsonb('environments').$type<string[]>().notNull(),
  gitProvider: text('git_provider').notNull().default('github'),
  gitOrg: text('git_org').notNull().default('acme-commerce'),
  previewsEnabled: boolean('previews_enabled').notNull().default(true),
  paused: boolean('paused').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  serviceKey: text('service_key').notNull(),
  projectKey: text('project_key').notNull(),
  name: text('name').notNull(),
  sourceType: text('source_type').notNull().default('git'),
  gitProvider: text('git_provider').notNull().default('github'),
  repo: text('repo').notNull(),
  branch: text('branch').notNull().default('main'),
  commitSha: text('commit_sha').notNull(),
  commitMsg: text('commit_msg').notNull(),
  buildPack: text('build_pack').notNull().default('Nixpacks'),
  rootDir: text('root_dir').notNull().default('/'),
  buildCommand: text('build_command').notNull().default(''),
  startCommand: text('start_command').notNull().default(''),
  containerPort: integer('container_port').notNull().default(3000),
  nodeName: text('node_name').notNull(),
  domain: text('domain').notNull(),
  internalIp: text('internal_ip').notNull().default('10.42.0.12'),
  status: text('status').notNull().default('Ready'),
  replicas: integer('replicas').notNull().default(1),
  cpuLimit: doublePrecision('cpu_limit').notNull().default(2.0),
  cpuUsed: doublePrecision('cpu_used').notNull().default(0.4),
  memLimitMb: integer('mem_limit_mb').notNull().default(2048),
  memUsedMb: integer('mem_used_mb').notNull().default(512),
  healthPath: text('health_path').notNull().default('/healthz'),
  healthInterval: text('health_interval').notNull().default('10s / 3s'),
  healthRetries: integer('health_retries').notNull().default(3),
  autoDeploy: boolean('auto_deploy').notNull().default(true),
  prPreviews: boolean('pr_previews').notNull().default(true),
  uptime: text('uptime').notNull().default('14d 6h'),
  updatedAge: text('updated_age').notNull().default('2m ago'),
  webhookPath: text('webhook_path').notNull(),
  imageTag: text('image_tag').notNull(),
});

export const deployments = pgTable('deployments', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  deployKey: text('deploy_key').notNull(),
  releaseTag: text('release_tag').notNull(),
  serviceName: text('service_name').notNull(),
  projectKey: text('project_key').notNull(),
  environment: text('environment').notNull().default('Production'),
  branch: text('branch').notNull(),
  commitSha: text('commit_sha').notNull(),
  commitMsg: text('commit_msg').notNull(),
  nodeName: text('node_name').notNull(),
  status: text('status').notNull().default('Ready'),
  stage: integer('stage').notNull().default(4),
  duration: text('duration').notNull().default('42s'),
  previewLabel: text('preview_label').notNull().default(''),
  url: text('url').notNull(),
  imageTag: text('image_tag').notNull(),
  portMapping: text('port_mapping').notNull(),
  logs: jsonb('logs').$type<string[]>().notNull(),
  createdAtLabel: text('created_at_label').notNull().default('Just now'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const envVars = pgTable('env_vars', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  envKeyId: text('env_key_id').notNull(),
  keyName: text('key_name').notNull(),
  valueMasked: text('value_masked').notNull(),
  secretValue: text('secret_value').notNull(),
  scope: text('scope').notNull().default('Runtime'),
  level: text('level').notNull().default('cluster'),
  projectKey: text('project_key').notNull().default(''),
  serviceName: text('service_name').notNull().default(''),
  inheritedBy: text('inherited_by').notNull().default('All services'),
  updatedLabel: text('updated_label').notNull().default('Today'),
});

export const domains = pgTable('domains', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  domainKey: text('domain_key').notNull(),
  hostname: text('hostname').notNull(),
  targetService: text('target_service').notNull(),
  entrypoint: text('entrypoint').notNull().default('websecure (443)'),
  tlsStatus: text('tls_status').notNull().default('TLS 1.3 Valid'),
  nodeName: text('node_name').notNull(),
  routeType: text('route_type').notNull().default('Production'),
  status: text('status').notNull().default('200 OK'),
  redirectTarget: text('redirect_target').notNull().default(''),
  renewalLabel: text('renewal_label').notNull().default('64 days'),
});

export const volumes = pgTable('volumes', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  volumeKey: text('volume_key').notNull(),
  projectKey: text('project_key').notNull(),
  name: text('name').notNull(),
  mountPath: text('mount_path').notNull(),
  serviceName: text('service_name').notNull(),
  sizeGb: integer('size_gb').notNull(),
  usedGb: doublePrecision('used_gb').notNull(),
  nodeName: text('node_name').notNull(),
  lastSnapshot: text('last_snapshot').notNull(),
});

export const cronJobs = pgTable('cron_jobs', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  jobKey: text('job_key').notNull(),
  name: text('name').notNull(),
  schedule: text('schedule').notNull(),
  command: text('command').notNull(),
  serviceName: text('service_name').notNull(),
  nodeName: text('node_name').notNull(),
  lastStatus: text('last_status').notNull().default('Succeeded'),
  lastRunLabel: text('last_run_label').notNull().default('12m ago'),
  nextRunLabel: text('next_run_label').notNull().default('in 48m'),
  lastOutput: text('last_output').notNull(),
  enabled: boolean('enabled').notNull().default(true),
});

export const backups = pgTable('backups', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  backupKey: text('backup_key').notNull(),
  sourceName: text('source_name').notNull(),
  sizeLabel: text('size_label').notNull(),
  targetBucket: text('target_bucket').notNull(),
  status: text('status').notNull().default('Verified'),
  type: text('type').notNull().default('Scheduled'),
  createdLabel: text('created_label').notNull(),
});

export const apiTokens = pgTable('api_tokens', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  tokenKey: text('token_key').notNull(),
  name: text('name').notNull(),
  prefix: text('prefix').notNull(),
  tokenHash: text('token_hash').notNull(),
  scopes: jsonb('scopes').$type<string[]>().notNull(),
  expiresLabel: text('expires_label').notNull(),
  lastUsedLabel: text('last_used_label').notNull().default('Never'),
  createdLabel: text('created_label').notNull(),
});

export const sshKeys = pgTable('ssh_keys', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  sshKeyId: text('ssh_key_id').notNull(),
  label: text('label').notNull(),
  scope: text('scope').notNull().default('All cluster nodes'),
  fingerprint: text('fingerprint').notNull(),
  isPrimary: boolean('is_primary').notNull().default(false),
  addedLabel: text('added_label').notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  eventKey: text('event_key').notNull(),
  actor: text('actor').notNull(),
  category: text('category').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  ip: text('ip').notNull().default('10.24.8.14'),
  timestampLabel: text('timestamp_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
