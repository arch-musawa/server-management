import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidTemplateId,
  parseDockerComposeSummary,
  parseDokployToml,
} from '../src/server/dokployTemplates.ts';

test('isValidTemplateId accepts valid IDs and rejects traversal or invalid syntax', () => {
  assert.equal(isValidTemplateId('plausible'), true);
  assert.equal(isValidTemplateId('postgres-16.2_alpine'), true);
  assert.equal(isValidTemplateId('../etc/passwd'), false);
  assert.equal(isValidTemplateId('foo..bar'), false);
  assert.equal(isValidTemplateId('foo/bar'), false);
  assert.equal(isValidTemplateId(''), false);
  assert.equal(isValidTemplateId('-leading-dash'), false);
});

test('parseDokployToml parses variables, domains, env, and mounts', () => {
  const sample = `
[variables]
main_domain = "\${domain}"
app_secret = "\${base64:32}"

[config.env]
APP_URL = "https://\${main_domain}"
SECRET = "\${app_secret}"
EMPTY = ""

[[config.domains]]
serviceName = "web"
port = 3000
host = "\${main_domain}"
path = "/"

[[config.mounts]]
filePath = "./config/app.json"
content = '{"mode":"prod"}'
`;

  const parsed = parseDokployToml(sample);
  assert.equal(parsed.variables['main_domain'], '${domain}');
  assert.equal(parsed.variables['app_secret'], '${base64:32}');
  assert.equal(parsed.env['APP_URL'], 'https://${main_domain}');
  assert.equal(parsed.env['SECRET'], '${app_secret}');
  assert.equal(parsed.domains.length, 1);
  assert.deepEqual(parsed.domains[0], {
    serviceName: 'web',
    port: 3000,
    host: '${main_domain}',
    path: '/',
  });
  assert.equal(parsed.mounts.length, 1);
  assert.equal(parsed.mounts[0]?.filePath, './config/app.json');
});

test('parseDockerComposeSummary extracts services, ports, and ignores nested volume driver keys', () => {
  const yaml = `
version: "3.8"

services:
  plausible_db:
    image: postgres:18-alpine
    restart: unless-stopped
  plausible:
    image: ghcr.io/plausible/community-edition:v2
    ports:
      - "8000:8000"
    depends_on:
      - plausible_db

volumes:
  db-data:
    driver: local
  plausible-data:
    driver: local
  event-data:
  event-logs:
`;

  const summary = parseDockerComposeSummary(yaml);
  assert.equal(summary.services.length, 2);
  assert.equal(summary.services[0]?.name, 'plausible_db');
  assert.equal(summary.services[0]?.image, 'postgres:18-alpine');
  assert.equal(summary.services[1]?.name, 'plausible');
  assert.deepEqual(summary.services[1]?.ports, [8000]);
  assert.deepEqual(summary.volumes, ['db-data', 'plausible-data', 'event-data', 'event-logs']);
});
