import Redis from 'ioredis';

export interface RedisHealth {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'unavailable' | 'not_configured';
}

declare global {
  var _scaceRedisClient: Redis | null | undefined;
}

function createRedisClient(): Redis | null {
  const url = process.env['REDIS_URL']?.trim();
  if (!url) return null;

  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    connectTimeout: 4000,
    enableReadyCheck: true,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 200, 2000);
    },
  });

  client.on('error', (err) => {
    // Log softly so transient Redis unavailability never crashes the API server
    if (process.env['NODE_ENV'] !== 'test') {
      console.warn('Redis client warning:', err.message);
    }
  });

  return client;
}

export function getRedisClient(): Redis | null {
  if (global._scaceRedisClient === undefined) {
    global._scaceRedisClient = createRedisClient();
  }
  return global._scaceRedisClient;
}

async function ensureConnected(client: Redis): Promise<boolean> {
  if (client.status === 'ready') return true;
  if (client.status === 'end') return false;
  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const nextStatus: string = client.status;
    return nextStatus === 'ready';
  } catch {
    return false;
  }
}

export async function getJsonCache<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const ok = await ensureConnected(client);
    if (!ok) return null;
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setJsonCache<T>(key: string, value: T, ttlSeconds: number): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;
  try {
    const ok = await ensureConnected(client);
    if (!ok) return false;
    await client.set(key, JSON.stringify(value), 'EX', Math.max(1, Math.floor(ttlSeconds)));
    return true;
  } catch {
    return false;
  }
}

export async function delCache(key: string): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;
  try {
    const ok = await ensureConnected(client);
    if (!ok) return false;
    await client.del(key);
    return true;
  } catch {
    return false;
  }
}

export async function pingRedis(): Promise<RedisHealth> {
  const client = getRedisClient();
  if (!client) {
    return { configured: false, connected: false, status: 'not_configured' };
  }
  try {
    const ok = await ensureConnected(client);
    if (!ok) return { configured: true, connected: false, status: 'unavailable' };
    const pong = await client.ping();
    const connected = pong === 'PONG';
    return {
      configured: true,
      connected,
      status: connected ? 'connected' : 'unavailable',
    };
  } catch {
    return { configured: true, connected: false, status: 'unavailable' };
  }
}

export async function closeRedis(): Promise<void> {
  const client = global._scaceRedisClient;
  global._scaceRedisClient = undefined;
  if (!client) return;
  try {
    if (client.status !== 'end') {
      await client.quit();
    }
  } catch {
    client.disconnect();
  }
}
