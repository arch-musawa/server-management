import crypto from 'node:crypto';

export type OAuthProvider = 'github' | 'gitlab';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

interface PendingStateEntry {
  provider: OAuthProvider;
  nonceHash: string;
  baseUrl?: string;
  expiresAt: number;
}

export interface ProviderSessionEntry {
  accessToken: string;
  baseUrl?: string;
  login: string;
  avatarUrl?: string;
  expiresAt: number;
}

interface CombinedSession {
  github?: ProviderSessionEntry;
  gitlab?: ProviderSessionEntry;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __scaceOAuthStates?: Map<string, PendingStateEntry>;
  __scaceOAuthSessions?: Map<string, CombinedSession>;
};

const pendingStates = (globalStore.__scaceOAuthStates ??= new Map());
const sessions = (globalStore.__scaceOAuthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    return originHeader === getExpectedOrigin();
  } catch {
    return false;
  }
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function sanitizeGitLabBaseUrl(raw?: string): string {
  const fallback = (process.env['GITLAB_BASE_URL'] || 'https://gitlab.com').replace(/\/+$/, '');
  if (!raw || !raw.trim()) return fallback;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return fallback;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(
  provider: OAuthProvider,
  baseUrl?: string,
): { state: string; nonce: string } {
  const now = Date.now();
  for (const [k, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    provider,
    baseUrl,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): PendingStateEntry | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;

  const expected = Buffer.from(entry.nonceHash, 'utf8');
  const actual = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return null;
  }
  return entry;
}

export function saveProviderSession(
  existingSid: string | undefined,
  provider: OAuthProvider,
  data: Omit<ProviderSessionEntry, 'expiresAt'>,
): string {
  const now = Date.now();
  for (const [k, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(k);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (!oldest) break;
    sessions.delete(oldest);
  }
  const sid = existingSid && sessions.has(existingSid)
    ? existingSid
    : crypto.randomBytes(32).toString('hex');
  const current = sessions.get(sid) ?? { expiresAt: now + SESSION_TTL_MS };
  current[provider] = { ...data, expiresAt: now + SESSION_TTL_MS };
  current.expiresAt = now + SESSION_TTL_MS;
  sessions.set(sid, current);
  return sid;
}

export function getProviderSession(
  sid: string | undefined,
  provider: OAuthProvider,
): ProviderSessionEntry | null {
  if (!sid) return null;
  const entry = sessions.get(sid);
  if (!entry || entry.expiresAt <= Date.now()) {
    if (entry) sessions.delete(sid);
    return null;
  }
  const sub = entry[provider];
  if (!sub || sub.expiresAt <= Date.now()) {
    delete entry[provider];
    return null;
  }
  return sub;
}

export function deleteProviderSession(
  sid: string | undefined,
  provider: OAuthProvider,
): void {
  if (!sid) return;
  const entry = sessions.get(sid);
  if (!entry) return;
  delete entry[provider];
  if (!entry.github && !entry.gitlab) {
    sessions.delete(sid);
  }
}

export function renderOAuthCallbackHtml(
  success: boolean,
  provider?: OAuthProvider,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : { type: 'OAUTH_AUTH_ERROR', provider, error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. This window will close automatically.'
    : 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Scace OAuth</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0a0a0a;color:#ededed;padding:24px;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
