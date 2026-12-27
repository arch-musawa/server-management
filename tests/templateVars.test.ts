import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBlueprintConfig, resolveTemplateExpression } from '../src/lib/templateVars.ts';
import type { DokployTemplateBlueprint } from '../src/types/scace.ts';

test('resolveTemplateExpression substitutes domain, email, uuid, hash, password, base64, and vars', () => {
  const vars = { custom_host: 'app.scace.dev' };
  assert.equal(
    resolveTemplateExpression('https://${domain}/hook?email=${email}&h=${custom_host}', 'demo.scace.dev', 'ops@scace.dev', vars),
    'https://demo.scace.dev/hook?email=ops@scace.dev&h=app.scace.dev',
  );

  const uuid = resolveTemplateExpression('${uuid}', 'demo.scace.dev', 'ops@scace.dev', {});
  assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

  const hash = resolveTemplateExpression('${hash:16}', 'demo.scace.dev', 'ops@scace.dev', {});
  assert.match(hash, /^[0-9a-f]{16}$/);

  const password = resolveTemplateExpression('${password:20}', 'demo.scace.dev', 'ops@scace.dev', {});
  assert.equal(password.length, 20);

  const b64 = resolveTemplateExpression('${base64:24}', 'demo.scace.dev', 'ops@scace.dev', {});
  assert.equal(b64.length, 24);
  assert.match(b64, /^[A-Za-z0-9_-]+$/);

  assert.equal(
    resolveTemplateExpression('${unknown_var}', 'demo.scace.dev', 'ops@scace.dev', {}),
    '${unknown_var}',
  );
});

test('resolveBlueprintConfig produces consistent env values and fallback domain when empty', () => {
  const blueprint: DokployTemplateBlueprint = {
    id: 'demo-app',
    source: 'dokploy',
    composeYaml: 'services:\n  app:\n    image: demo:latest\n',
    templateToml: '',
    variables: {
      app_secret: '${hash:24}',
      site_url: 'https://${domain}',
    },
    domains: [],
    env: {
      SITE_URL: '${site_url}',
      APP_SECRET: '${app_secret}',
      ADMIN_EMAIL: '${email}',
    },
    mounts: [],
    services: [{ name: 'app', image: 'demo:latest', ports: [3000] }],
    volumes: ['data'],
    primaryImage: 'demo:latest',
    primaryPort: 3000,
  };

  const resolved = resolveBlueprintConfig(blueprint, 'demo.scace.dev', 'ops@scace.dev');
  assert.equal(resolved.domains.length, 1);
  assert.equal(resolved.domains[0]?.host, 'demo.scace.dev');
  assert.equal(resolved.domains[0]?.port, 3000);

  const envMap = Object.fromEntries(resolved.envEntries.map((e) => [e.key, e.value]));
  assert.equal(envMap['SITE_URL'], 'https://demo.scace.dev');
  assert.equal(envMap['ADMIN_EMAIL'], 'ops@scace.dev');
  assert.equal(envMap['APP_SECRET'], resolved.variables['app_secret']);
  assert.match(envMap['APP_SECRET'] ?? '', /^[0-9a-f]{24}$/);
});
