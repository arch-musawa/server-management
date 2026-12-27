import test from 'node:test';
import assert from 'node:assert/strict';
import {
  closeRedis,
  delCache,
  getJsonCache,
  pingRedis,
  setJsonCache,
} from '../src/server/redis.ts';

test('Redis helpers fall back gracefully when REDIS_URL is not configured', async () => {
  const originalUrl = process.env['REDIS_URL'];
  await closeRedis();
  delete process.env['REDIS_URL'];

  try {
    const health = await pingRedis();
    assert.deepEqual(health, {
      configured: false,
      connected: false,
      status: 'not_configured',
    });
    assert.equal(await setJsonCache('scace:test:noop', { ok: true }, 10), false);
    assert.equal(await getJsonCache('scace:test:noop'), null);
    assert.equal(await delCache('scace:test:noop'), false);
  } finally {
    await closeRedis();
    if (originalUrl !== undefined) {
      process.env['REDIS_URL'] = originalUrl;
    }
  }
});

test(
  'Redis integration round-trips JSON cache when REDIS_URL is configured',
  { skip: !process.env['REDIS_URL'] },
  async () => {
    const key = `scace:ci:test:${Date.now()}`;
    try {
      const health = await pingRedis();
      assert.equal(health.connected, true);
      assert.equal(health.status, 'connected');

      const stored = await setJsonCache(key, { hello: 'redis', count: 42 }, 30);
      assert.equal(stored, true);

      const loaded = await getJsonCache<{ hello: string; count: number }>(key);
      assert.deepEqual(loaded, { hello: 'redis', count: 42 });

      const removed = await delCache(key);
      assert.equal(removed, true);
      assert.equal(await getJsonCache(key), null);
    } finally {
      await delCache(key).catch(() => undefined);
      await closeRedis();
    }
  },
);
