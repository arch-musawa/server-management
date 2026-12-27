export type ViewId =
  | 'projects'
  | 'project-detail'
  | 'service-detail'
  | 'build-logs'
  | 'templates'
  | 'nodes'
  | 'monitoring'
  | 'domains'
  | 'env'
  | 'cron'
  | 'backups'
  | 'settings';

export type SettingsTab = 'general' | 'github' | 'gitlab' | 'account' | 'audit';

export type SheetType =
  | null
  | { kind: 'create-project' }
  | { kind: 'add-service'; projectKey: string }
  | { kind: 'deploy-template'; templateId: string; nodeName?: string; initialTab?: 'configure' | 'compose' | 'mounts' }
  | { kind: 'add-node' }
  | { kind: 'create-token' }
  | { kind: 'manage-ssh-keys' }
  | { kind: 'create-org' };

export interface WorkspaceInfo {
  slug: string;
  label: string;
  regionSummary: string;
  acmeEmail: string;
  s3Bucket: string;
  s3Region: string;
  s3RetentionDays: number;
  slackWebhook: string;
  discordWebhook: string;
}

export interface ServerNode {
  id: string;
  name: string;
  region: string;
  role: 'Manager' | 'Worker';
  host: string;
  sshPort: number;
  sshUser: string;
  os: string;
  status: 'Online' | 'Degraded' | 'Provisioning';
  cpuPct: number;
  ramUsedGb: number;
  ramTotalGb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  containersCount: number;
  loadAvg: string;
  netMbps: number;
  diskIoMb: number;
}

export interface ProjectItem {
  id: string;
  slug: string;
  description: string;
  defaultNode: string;
  networkName: string;
  networkSubnet: string;
  isolatedNetwork: boolean;
  environments: string[];
  gitProvider: 'github' | 'gitlab' | 'none';
  gitOrg: string;
  previewsEnabled: boolean;
  paused: boolean;
}

export interface ServiceItem {
  id: string;
  projectKey: string;
  name: string;
  sourceType: 'git' | 'docker' | 'database';
  gitProvider: 'github' | 'gitlab' | 'url';
  repo: string;
  branch: string;
  commitSha: string;
  commitMsg: string;
  buildPack: string;
  rootDir: string;
  buildCommand: string;
  startCommand: string;
  containerPort: number;
  nodeName: string;
  domain: string;
  internalIp: string;
  status: 'Ready' | 'Building' | 'Failed' | 'Paused';
  replicas: number;
  cpuLimit: number;
  cpuUsed: number;
  memLimitMb: number;
  memUsedMb: number;
  healthPath: string;
  healthInterval: string;
  healthRetries: number;
  autoDeploy: boolean;
  prPreviews: boolean;
  uptime: string;
  updatedAge: string;
  webhookPath: string;
  imageTag: string;
  dockerfilePath?: string;
  composePath?: string;
  composeYaml?: string;
  installCommand?: string;
  watchPaths?: string;
  registryUrl?: string;
  restartPolicy?: 'unless-stopped' | 'always' | 'on-failure' | 'no';
  memReservationMb?: number;
  gracePeriodSec?: number;
  rollingDeploy?: boolean;
  traefikMiddlewares?: string[];
}

export interface DeploymentItem {
  id: string;
  releaseTag: string;
  serviceName: string;
  projectKey: string;
  environment: 'Production' | 'Staging' | 'Preview';
  branch: string;
  commitSha: string;
  commitMsg: string;
  nodeName: string;
  status: 'Ready' | 'Building' | 'Failed' | 'Archived';
  stage: number;
  duration: string;
  previewLabel: string;
  url: string;
  imageTag: string;
  portMapping: string;
  logs: string[];
  createdAtLabel: string;
}

export interface EnvVarItem {
  id: string;
  keyName: string;
  valueMasked: string;
  secretValue: string;
  scope: 'Runtime' | 'Build + Runtime';
  level: 'cluster' | 'project' | 'service';
  projectKey: string;
  serviceName: string;
  inheritedBy: string;
  updatedLabel: string;
}

export interface DomainItem {
  id: string;
  hostname: string;
  targetService: string;
  entrypoint: string;
  tlsStatus: string;
  nodeName: string;
  routeType: 'Production' | 'Wildcard & Preview' | 'Redirect';
  status: string;
  redirectTarget: string;
  renewalLabel: string;
}

export interface VolumeItem {
  id: string;
  projectKey: string;
  name: string;
  mountPath: string;
  serviceName: string;
  sizeGb: number;
  usedGb: number;
  nodeName: string;
  lastSnapshot: string;
}

export interface CronJobItem {
  id: string;
  name: string;
  schedule: string;
  command: string;
  serviceName: string;
  nodeName: string;
  lastStatus: 'Succeeded' | 'Running' | 'Failed';
  lastRunLabel: string;
  nextRunLabel: string;
  lastOutput: string;
  enabled: boolean;
}

export interface BackupItem {
  id: string;
  sourceName: string;
  sizeLabel: string;
  targetBucket: string;
  status: 'Verified' | 'Uploading' | 'Restoring';
  type: 'Scheduled' | 'Manual';
  createdLabel: string;
}

export interface ApiTokenItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  expiresLabel: string;
  lastUsedLabel: string;
  createdLabel: string;
}

export interface SshKeyItem {
  id: string;
  label: string;
  scope: string;
  fingerprint: string;
  isPrimary: boolean;
  addedLabel: string;
}

export interface AuditEventItem {
  id: string;
  actor: string;
  category: 'Deploy' | 'Security' | 'Config' | 'Node' | 'Backup';
  action: string;
  target: string;
  ip: string;
  timestampLabel: string;
}

export interface TemplatePreset {
  id: string;
  name: string;
  category: 'Databases' | 'Caches & Queues' | 'Observability' | 'Self-hosted Apps';
  description: string;
  defaultImage: string;
  versions: string[];
  minRam: string;
  defaultPort: number;
  mountPath: string;
  defaultName: string;
  defaultCpu: number;
  defaultMemMb: number;
  defaultDiskGb: number;
  envTemplate: string;
  highlights: string[];
}

export interface DokployTemplateLinks {
  github?: string;
  website?: string;
  docs?: string;
}

export interface DokployTemplateSummary {
  id: string;
  name: string;
  version: string;
  description: string;
  logo: string;
  logoUrl: string;
  links: DokployTemplateLinks;
  tags: string[];
}

export interface DokployDomainConfig {
  serviceName: string;
  port: number;
  host: string;
  path?: string;
}

export interface DokployMountConfig {
  filePath: string;
  content: string;
}

export interface DokployComposeService {
  name: string;
  image: string;
  ports: number[];
}

export interface DokployTemplateBlueprint {
  id: string;
  source: 'dokploy' | 'github';
  composeYaml: string;
  templateToml: string;
  variables: Record<string, string>;
  domains: DokployDomainConfig[];
  env: Record<string, string>;
  mounts: DokployMountConfig[];
  services: DokployComposeService[];
  volumes: string[];
  primaryImage: string;
  primaryPort: number;
}

export interface ScaceState {
  workspace: WorkspaceInfo;
  nodes: ServerNode[];
  projects: ProjectItem[];
  services: ServiceItem[];
  deployments: DeploymentItem[];
  envVars: EnvVarItem[];
  domains: DomainItem[];
  volumes: VolumeItem[];
  cronJobs: CronJobItem[];
  backups: BackupItem[];
  apiTokens: ApiTokenItem[];
  sshKeys: SshKeyItem[];
  auditLogs: AuditEventItem[];
}
