import assert from 'node:assert/strict';

const apiBase = (process.env['SMOKE_API_URL'] || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const webBase = process.env['SMOKE_WEB_URL']?.replace(/\/+$/, '');
const requireDeps = process.env['REQUIRE_HEALTHY_DEPS'] === 'true';
const expectPgMajor = process.env['EXPECT_POSTGRES_MAJOR'];

async function fetchWithRetry(url: string, attempts = 20, delayMs = 1500): Promise<Response> {
  let lastError: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok || i === attempts) return res;
      lastError = new Error(`HTTP ${res.status} from ${url}`);
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${url}`);
}

async function run() {
  console.log(`Running smoke tests against API=${apiBase}${webBase ? ` WEB=${webBase}` : ''}`);

  // 1. API healthcheck
  const healthRes = await fetchWithRetry(`${apiBase}/api/health`);
  assert.equal(healthRes.status, 200, `Expected 200 from /api/health, got ${healthRes.status}`);
  const health = (await healthRes.json()) as {
    ok: boolean;
    services: {
      postgres: { configured: boolean; connected: boolean; status: string; version?: string };
      redis: { configured: boolean; connected: boolean; status: string };
    };
  };
  assert.equal(health.ok, true, 'Expected health.ok to be true');

  if (requireDeps) {
    assert.equal(health.services.postgres.connected, true, 'Expected PostgreSQL to be connected');
    assert.equal(health.services.redis.connected, true, 'Expected Redis to be connected');
  }

  if (expectPgMajor && health.services.postgres.connected) {
    const version = health.services.postgres.version || '';
    assert.ok(
      version.startsWith(`${expectPgMajor}.`) || version === expectPgMajor,
      `Expected PostgreSQL ${expectPgMajor}.x, got "${version}"`,
    );
  }
  console.log('✓ API /api/health passed:', JSON.stringify(health.services));

  // 2. OAuth integration status endpoint
  const intRes = await fetch(`${apiBase}/api/integrations/status`, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(intRes.status, 200, `Expected 200 from /api/integrations/status, got ${intRes.status}`);
  const intBody = (await intRes.json()) as { github?: unknown; gitlab?: unknown };
  assert.ok(intBody.github && intBody.gitlab, 'Expected github and gitlab status objects');
  console.log('✓ API /api/integrations/status passed');

  // 3. Invalid template ID guard (path traversal protection)
  const badTplRes = await fetch(`${apiBase}/api/templates/invalid..id`, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(badTplRes.status, 400, `Expected 400 for invalid template ID, got ${badTplRes.status}`);
  console.log('✓ API /api/templates validation guard passed');

  // 4. Web SPA + Nginx proxy checks (when running against docker compose web container)
  if (webBase) {
    const webHealth = await fetchWithRetry(`${webBase}/healthz`);
    assert.equal(webHealth.status, 200, `Expected 200 from ${webBase}/healthz`);

    const htmlRes = await fetch(`${webBase}/`, { signal: AbortSignal.timeout(5000) });
    assert.equal(htmlRes.status, 200, `Expected 200 from ${webBase}/`);
    const html = await htmlRes.text();
    assert.ok(html.includes('<div id="root"></div>'), 'Expected SPA root mount element');
    assert.ok(html.toLowerCase().includes('scace'), 'Expected Scace title/meta in HTML');

    const proxyHealthRes = await fetch(`${webBase}/api/health`, {
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(proxyHealthRes.status, 200, 'Expected web Nginx /api/health proxy to return 200');
    const proxyHealth = (await proxyHealthRes.json()) as { ok: boolean };
    assert.equal(proxyHealth.ok, true, 'Expected proxied /api/health ok=true');

    console.log('✓ Web container (/healthz, SPA HTML, /api proxy) passed');
  } else {
    const htmlRes = await fetch(`${apiBase}/`, { signal: AbortSignal.timeout(5000) });
    assert.equal(htmlRes.status, 200, `Expected 200 from ${apiBase}/`);
    const html = await htmlRes.text();
    assert.ok(html.includes('<div id="root"></div>'), 'Expected SPA root mount element');
    console.log('✓ SPA root HTML passed');
  }

  console.log('All smoke tests passed.');
}

run().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
