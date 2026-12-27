import type { DokployTemplateBlueprint } from '../types/scace.ts';

function randomAlphanumeric(length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(Math.max(8, Math.min(128, length)));
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function randomBase64(length: number): string {
  const bytes = new Uint8Array(Math.max(12, Math.min(96, length)));
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, Math.max(16, length));
}

function randomHex(length: number): string {
  const byteLen = Math.ceil(Math.max(8, Math.min(128, length)) / 2);
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}

function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${randomHex(8)}-${randomHex(4)}-4${randomHex(3)}-a${randomHex(3)}-${randomHex(12)}`;
}

export function resolveTemplateExpression(
  expr: string,
  domain: string,
  email: string,
  vars: Record<string, string>,
): string {
  return expr.replace(/\$\{([^}]+)\}/g, (_match, rawToken: string) => {
    const token = rawToken.trim();
    if (token === 'domain') return domain;
    if (token === 'email') return email;
    if (token === 'uuid') return randomUuid();
    if (token === 'hash') return randomHex(32);

    if (token.startsWith('password:')) {
      const len = Number(token.split(':')[1]) || 24;
      return randomAlphanumeric(len);
    }
    if (token === 'password') return randomAlphanumeric(24);

    if (token.startsWith('base64:')) {
      const len = Number(token.split(':')[1]) || 32;
      return randomBase64(len);
    }
    if (token === 'base64') return randomBase64(32);

    if (token.startsWith('hash:')) {
      const len = Number(token.split(':')[1]) || 32;
      return randomHex(len);
    }

    if (token in vars) return vars[token]!;
    return `\${${token}}`;
  });
}

export interface ResolvedTemplateConfig {
  envEntries: { key: string; value: string }[];
  domains: { serviceName: string; port: number; host: string; path?: string }[];
  variables: Record<string, string>;
}

export function resolveBlueprintConfig(
  blueprint: DokployTemplateBlueprint,
  primaryDomain: string,
  acmeEmail: string,
): ResolvedTemplateConfig {
  const resolvedVars: Record<string, string> = {};

  for (const [key, val] of Object.entries(blueprint.variables)) {
    resolvedVars[key] = resolveTemplateExpression(val, primaryDomain, acmeEmail, resolvedVars);
  }

  const domains =
    blueprint.domains.length > 0
      ? blueprint.domains.map((d, idx) => {
          const fallbackHost = idx === 0 ? primaryDomain : `${d.serviceName || idx}.${primaryDomain}`;
          const host = d.host
            ? resolveTemplateExpression(d.host, primaryDomain, acmeEmail, resolvedVars)
            : fallbackHost;
          return {
            serviceName: d.serviceName || blueprint.services[0]?.name || blueprint.id,
            port: d.port || blueprint.primaryPort || 80,
            host: host.includes('${') ? fallbackHost : host,
            path: d.path,
          };
        })
      : [
          {
            serviceName: blueprint.services[0]?.name || blueprint.id,
            port: blueprint.primaryPort || 80,
            host: primaryDomain,
          },
        ];

  const envEntries = Object.entries(blueprint.env).map(([key, rawVal]) => ({
    key,
    value: resolveTemplateExpression(rawVal, primaryDomain, acmeEmail, resolvedVars),
  }));

  return {
    envEntries,
    domains,
    variables: resolvedVars,
  };
}
