import type {
  DokployComposeService,
  DokployDomainConfig,
  DokployMountConfig,
  DokployTemplateBlueprint,
  DokployTemplateSummary,
} from '../types/scace.ts';
import { getJsonCache, setJsonCache } from './redis.ts';

const DOKPLOY_CDN = 'https://templates.dokploy.com';
const DOKPLOY_GITHUB_RAW = 'https://raw.githubusercontent.com/Dokploy/templates/main';

const CATALOG_TTL_MS = 10 * 60 * 1000;
const BLUEPRINT_TTL_MS = 30 * 60 * 1000;
const REDIS_CATALOG_KEY = 'scace:dokploy:catalog:v1';
const REDIS_BLUEPRINT_PREFIX = 'scace:dokploy:blueprint:v1:';
const MAX_BLUEPRINT_CACHE = 250;
const SAFE_TEMPLATE_ID = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

export interface CachedCatalog {
  source: 'dokploy' | 'github';
  updatedAt: string;
  total: number;
  tags: { tag: string; count: number }[];
  templates: DokployTemplateSummary[];
}

interface CatalogCacheEntry {
  data: CachedCatalog;
  expiresAt: number;
}

interface BlueprintCacheEntry {
  data: DokployTemplateBlueprint;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __scaceDokployCatalogCache?: CatalogCacheEntry;
  __scaceDokployBlueprintCache?: Map<string, BlueprintCacheEntry>;
};

const blueprintCache =
  g.__scaceDokployBlueprintCache ?? (g.__scaceDokployBlueprintCache = new Map<string, BlueprintCacheEntry>());

export function isValidTemplateId(id: string): boolean {
  return SAFE_TEMPLATE_ID.test(id) && !id.includes('..');
}

function buildLogoUrl(id: string, logo: string): string {
  const cleanLogo = String(logo || '').trim();
  if (!cleanLogo) return '';
  if (cleanLogo.startsWith('https://') || cleanLogo.startsWith('http://')) {
    return cleanLogo;
  }
  const safeFile = cleanLogo.replace(/^\/+/, '');
  return `${DOKPLOY_CDN}/blueprints/${encodeURIComponent(id)}/${safeFile
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')}`;
}

function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase();
}

export async function fetchDokployCatalog(forceRefresh = false): Promise<CachedCatalog> {
  const cached = g.__scaceDokployCatalogCache;
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  if (!forceRefresh) {
    const redisCatalog = await getJsonCache<CachedCatalog>(REDIS_CATALOG_KEY);
    if (redisCatalog) {
      g.__scaceDokployCatalogCache = {
        data: redisCatalog,
        expiresAt: Date.now() + CATALOG_TTL_MS,
      };
      return redisCatalog;
    }
  }

  let rawList: unknown = null;
  let source: 'dokploy' | 'github' = 'dokploy';

  try {
    const res = await fetch(`${DOKPLOY_CDN}/meta.json`, {
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`CDN returned ${res.status}`);
    rawList = await res.json();
  } catch (cdnErr) {
    console.warn('Dokploy CDN meta.json unavailable, falling back to GitHub raw:', cdnErr);
    source = 'github';
    const res = await fetch(`${DOKPLOY_GITHUB_RAW}/meta.json`, {
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      if (cached) return cached.data;
      throw new Error(`Unable to fetch Dokploy templates (${res.status})`);
    }
    rawList = await res.json();
  }

  if (!Array.isArray(rawList)) {
    throw new Error('Unexpected Dokploy meta.json format');
  }

  const tagCounts = new Map<string, number>();
  const templates: DokployTemplateSummary[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = String(rec['id'] ?? '').trim();
    const name = String(rec['name'] ?? '').trim();
    if (!id || !name || !isValidTemplateId(id)) continue;

    const tags = Array.isArray(rec['tags'])
      ? rec['tags']
          .map((t) => normalizeTag(String(t ?? '')))
          .filter(Boolean)
          .slice(0, 8)
      : [];

    for (const tag of tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }

    const linksRec = rec['links'] && typeof rec['links'] === 'object' ? (rec['links'] as Record<string, unknown>) : {};
    const safeLink = (v: unknown): string | undefined => {
      const s = String(v ?? '').trim();
      return s.startsWith('https://') || s.startsWith('http://') ? s : undefined;
    };

    const logo = String(rec['logo'] ?? '').trim();
    templates.push({
      id,
      name,
      version: String(rec['version'] ?? 'latest').trim(),
      description: String(rec['description'] ?? '').trim(),
      logo,
      logoUrl: buildLogoUrl(id, logo),
      links: {
        github: safeLink(linksRec['github']),
        website: safeLink(linksRec['website']),
        docs: safeLink(linksRec['docs']),
      },
      tags,
    });
  }

  templates.sort((a, b) => a.name.localeCompare(b.name));

  const tags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));

  const catalog: CachedCatalog = {
    source,
    updatedAt: new Date().toISOString(),
    total: templates.length,
    tags,
    templates,
  };

  g.__scaceDokployCatalogCache = {
    data: catalog,
    expiresAt: Date.now() + CATALOG_TTL_MS,
  };
  void setJsonCache(REDIS_CATALOG_KEY, catalog, Math.floor(CATALOG_TTL_MS / 1000));

  return catalog;
}

function unquoteTomlString(raw: string): string {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    const inner = s.slice(1, -1);
    if (s.startsWith('"')) {
      return inner
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    return inner;
  }
  return s;
}

function parseTomlNumber(raw: string, fallback = 80): number {
  const cleaned = raw.trim().replace(/_/g, '').replace(/['"]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 && n <= 65535 ? Math.round(n) : fallback;
}

export function parseDokployToml(toml: string): {
  variables: Record<string, string>;
  domains: DokployDomainConfig[];
  env: Record<string, string>;
  mounts: DokployMountConfig[];
} {
  const variables: Record<string, string> = {};
  const domains: DokployDomainConfig[] = [];
  const env: Record<string, string> = {};
  const mounts: DokployMountConfig[] = [];

  if (!toml.trim()) {
    return { variables, domains, env, mounts };
  }

  let section = '';
  let currentDomain: DokployDomainConfig | null = null;
  let currentMount: DokployMountConfig | null = null;
  let multilineKey: string | null = null;
  let multilineQuote = '';
  let multilineBuffer: string[] = [];

  const flushPending = () => {
    if (currentDomain && (currentDomain.serviceName || currentDomain.host)) {
      domains.push(currentDomain);
    }
    currentDomain = null;
    if (currentMount && currentMount.filePath) {
      mounts.push(currentMount);
    }
    currentMount = null;
  };

  const assignKv = (key: string, value: string, isNumeric = false) => {
    if (section === 'variables') {
      variables[key] = value;
    } else if (section === 'config.env') {
      env[key] = value;
    } else if (section === 'config.domains' && currentDomain) {
      if (key === 'serviceName') currentDomain.serviceName = value;
      else if (key === 'port') currentDomain.port = isNumeric ? parseTomlNumber(value, 80) : parseTomlNumber(value, 80);
      else if (key === 'host') currentDomain.host = value;
      else if (key === 'path') currentDomain.path = value;
    } else if (section === 'config.mounts' && currentMount) {
      if (key === 'filePath') currentMount.filePath = value;
      else if (key === 'content') currentMount.content = value;
    }
  };

  const lines = toml.split(/\r?\n/);

  for (const rawLine of lines) {
    if (multilineKey !== null) {
      const endIdx = rawLine.indexOf(multilineQuote);
      if (endIdx !== -1) {
        multilineBuffer.push(rawLine.slice(0, endIdx));
        assignKv(multilineKey, multilineBuffer.join('\n'));
        multilineKey = null;
        multilineQuote = '';
        multilineBuffer = [];
      } else {
        multilineBuffer.push(rawLine);
      }
      continue;
    }

    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('[[') && line.endsWith(']]')) {
      flushPending();
      section = line.slice(2, -2).trim();
      if (section === 'config.domains') {
        currentDomain = { serviceName: '', port: 80, host: '' };
      } else if (section === 'config.mounts') {
        currentMount = { filePath: '', content: '' };
      }
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']')) {
      flushPending();
      section = line.slice(1, -1).trim();
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = unquoteTomlString(line.slice(0, eqIdx).trim());
    let valRaw = line.slice(eqIdx + 1).trim();

    if (valRaw.startsWith('"""') || valRaw.startsWith("'''")) {
      const quote = valRaw.slice(0, 3);
      const rest = valRaw.slice(3);
      const closeIdx = rest.indexOf(quote);
      if (closeIdx !== -1) {
        assignKv(key, rest.slice(0, closeIdx));
      } else {
        multilineKey = key;
        multilineQuote = quote;
        multilineBuffer = rest.length > 0 ? [rest] : [];
      }
      continue;
    }

    // Strip trailing comment if outside quotes
    if (!valRaw.startsWith('"') && !valRaw.startsWith("'")) {
      const hashIdx = valRaw.indexOf('#');
      if (hashIdx !== -1) valRaw = valRaw.slice(0, hashIdx).trim();
      assignKv(key, valRaw, /^[0-9_]+$/.test(valRaw));
    } else {
      assignKv(key, unquoteTomlString(valRaw));
    }
  }

  flushPending();
  return { variables, domains, env, mounts };
}

export function parseDockerComposeSummary(yaml: string): {
  services: DokployComposeService[];
  volumes: string[];
  primaryImage: string;
  primaryPort: number;
} {
  const services: DokployComposeService[] = [];
  const volumes: string[] = [];

  if (!yaml.trim()) {
    return { services, volumes, primaryImage: 'docker/compose:latest', primaryPort: 80 };
  }

  const lines = yaml.split(/\r?\n/);
  let topSection = '';
  let servicesIndent = -1;
  let volumesIndent = -1;
  let currentService: DokployComposeService | null = null;
  let inPortsOrExpose = false;

  const flushService = () => {
    if (currentService) services.push(currentService);
    currentService = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = rawLine.length - rawLine.trimStart().length;

    if (indent === 0) {
      flushService();
      inPortsOrExpose = false;
      const m = trimmed.match(/^([a-zA-Z0-9_-]+):\s*$/);
      if (m) {
        topSection = m[1]!;
        servicesIndent = -1;
        volumesIndent = -1;
      } else {
        topSection = '';
      }
      continue;
    }

    if (topSection === 'volumes') {
      if (volumesIndent === -1) volumesIndent = indent;
      if (indent === volumesIndent) {
        const m = trimmed.match(/^([a-zA-Z0-9_.-]+):/);
        if (m && !volumes.includes(m[1]!)) {
          volumes.push(m[1]!);
        }
      }
      continue;
    }

    if (topSection === 'services') {
      if (servicesIndent === -1) servicesIndent = indent;
      if (indent === servicesIndent) {
        const m = trimmed.match(/^([a-zA-Z0-9_.-]+):\s*$/);
        if (m) {
          flushService();
          currentService = { name: m[1]!, image: '', ports: [] };
          inPortsOrExpose = false;
        }
        continue;
      }

      if (currentService && indent > servicesIndent) {
        const imgMatch = trimmed.match(/^image:\s*(.+)$/);
        if (imgMatch) {
          currentService.image = unquoteTomlString(imgMatch[1]!.replace(/\s+#.*$/, ''));
          inPortsOrExpose = false;
          continue;
        }
        if (/^(ports|expose):\s*$/.test(trimmed)) {
          inPortsOrExpose = true;
          continue;
        }
        if (inPortsOrExpose && trimmed.startsWith('-')) {
          const item = trimmed.slice(1).trim().replace(/['"]/g, '');
          const portMatch = item.match(/(?:^|:)(\d{2,5})(?:\/tcp|\/udp)?$/);
          if (portMatch) {
            const p = Number(portMatch[1]);
            if (p > 0 && p <= 65535 && !currentService.ports.includes(p)) {
              currentService.ports.push(p);
            }
          }
          continue;
        }
        if (!trimmed.startsWith('-')) {
          inPortsOrExpose = false;
        }
      }
    }
  }

  flushService();

  const firstWithImg = services.find((s) => s.image) ?? services[0];
  const firstPort = services.find((s) => s.ports.length > 0)?.ports[0] ?? 80;

  return {
    services,
    volumes,
    primaryImage: firstWithImg?.image || 'docker/compose:latest',
    primaryPort: firstPort,
  };
}

async function fetchBlueprintFile(id: string, filename: string): Promise<{ text: string; source: 'dokploy' | 'github' } | null> {
  const encodedId = encodeURIComponent(id);
  const paths =
    filename === 'template.toml'
      ? ['template.toml', 'template.yml', 'template.yaml']
      : [filename];

  for (const candidate of paths) {
    try {
      const res = await fetch(`${DOKPLOY_CDN}/blueprints/${encodedId}/${candidate}`, {
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) return { text: await res.text(), source: 'dokploy' };
    } catch {
      // try fallback
    }
  }

  for (const candidate of paths) {
    try {
      const res = await fetch(`${DOKPLOY_GITHUB_RAW}/blueprints/${encodedId}/${candidate}`, {
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) return { text: await res.text(), source: 'github' };
    } catch {
      // ignore
    }
  }

  return null;
}

export async function fetchDokployBlueprint(id: string): Promise<DokployTemplateBlueprint> {
  if (!isValidTemplateId(id)) {
    throw new Error('Invalid template ID.');
  }

  const cached = blueprintCache.get(id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const redisKey = `${REDIS_BLUEPRINT_PREFIX}${id}`;
  const redisBlueprint = await getJsonCache<DokployTemplateBlueprint>(redisKey);
  if (redisBlueprint) {
    blueprintCache.set(id, {
      data: redisBlueprint,
      expiresAt: Date.now() + BLUEPRINT_TTL_MS,
    });
    return redisBlueprint;
  }

  const [composeRes, tomlRes] = await Promise.all([
    fetchBlueprintFile(id, 'docker-compose.yml'),
    fetchBlueprintFile(id, 'template.toml'),
  ]);

  if (!composeRes && !tomlRes) {
    throw new Error(`Template blueprint "${id}" not found.`);
  }

  const composeYaml = composeRes?.text ?? '';
  const templateToml = tomlRes?.text ?? '';
  const source: 'dokploy' | 'github' = composeRes?.source ?? tomlRes?.source ?? 'dokploy';

  const parsedToml = parseDokployToml(templateToml);
  const parsedCompose = parseDockerComposeSummary(composeYaml);

  const primaryPort = parsedToml.domains[0]?.port || parsedCompose.primaryPort || 80;
  const primaryImage = parsedCompose.primaryImage || `${id}:latest`;

  const blueprint: DokployTemplateBlueprint = {
    id,
    source,
    composeYaml,
    templateToml,
    variables: parsedToml.variables,
    domains: parsedToml.domains,
    env: parsedToml.env,
    mounts: parsedToml.mounts,
    services: parsedCompose.services,
    volumes: parsedCompose.volumes,
    primaryImage,
    primaryPort,
  };

  if (blueprintCache.size >= MAX_BLUEPRINT_CACHE) {
    const oldest = blueprintCache.keys().next().value;
    if (oldest) blueprintCache.delete(oldest);
  }
  blueprintCache.set(id, {
    data: blueprint,
    expiresAt: Date.now() + BLUEPRINT_TTL_MS,
  });
  void setJsonCache(`${REDIS_BLUEPRINT_PREFIX}${id}`, blueprint, Math.floor(BLUEPRINT_TTL_MS / 1000));

  return blueprint;
}
