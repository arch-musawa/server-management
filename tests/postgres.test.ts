import test from 'node:test';
import assert from 'node:assert/strict';
import { closePostgres, isPostgresConfigured, pingPostgres } from '../src/db/index.ts';

test(
  'PostgreSQL integration connects and reports server version',
  { skip: !isPostgresConfigured() },
  async () => {
    try {
      const health = await pingPostgres();
      assert.equal(health.connected, true);
      assert.equal(health.status, 'connected');
      assert.ok(health.version && health.version.length > 0, 'expected server_version');

      if (process.env['EXPECT_POSTGRES_MAJOR']) {
        const expectedMajor = process.env['EXPECT_POSTGRES_MAJOR'];
        assert.ok(
          health.version.startsWith(`${expectedMajor}.`) || health.version === expectedMajor,
          `Expected PostgreSQL ${expectedMajor}.x, got ${health.version}`,
        );
      }
    } finally {
      await closePostgres();
    }
  },
);
