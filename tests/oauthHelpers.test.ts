import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createOAuthState,
  deleteProviderSession,
  getProviderSession,
  renderOAuthCallbackHtml,
  sanitizeGitLabBaseUrl,
  saveProviderSession,
} from '../src/server/oauthHelpers.ts';

test('sanitizeGitLabBaseUrl enforces https and blocks internal/private hosts', () => {
  assert.equal(sanitizeGitLabBaseUrl('https://gitlab.example.org/group'), 'https://gitlab.example.org');
  assert.equal(sanitizeGitLabBaseUrl('http://gitlab.example.org'), 'https://gitlab.com');
  assert.equal(sanitizeGitLabBaseUrl('https://localhost:8443'), 'https://gitlab.com');
  assert.equal(sanitizeGitLabBaseUrl('https://127.0.0.1'), 'https://gitlab.com');
  assert.equal(sanitizeGitLabBaseUrl('https://10.0.0.1'), 'https://gitlab.com');
  assert.equal(sanitizeGitLabBaseUrl('https://192.168.1.5'), 'https://gitlab.com');
  assert.equal(sanitizeGitLabBaseUrl('https://172.16.5.4'), 'https://gitlab.com');
  assert.equal(sanitizeGitLabBaseUrl('not-a-url'), 'https://gitlab.com');
});

test('OAuth state validation rejects wrong nonce and prevents replay', () => {
  const { state, nonce } = createOAuthState('github');
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), null);
  // First failed consume removes the state entry to prevent brute forcing
  assert.equal(consumeOAuthState(state, nonce), null);

  const valid = createOAuthState('gitlab', 'https://gitlab.com');
  const consumed = consumeOAuthState(valid.state, valid.nonce);
  assert.ok(consumed);
  assert.equal(consumed.provider, 'gitlab');
  assert.equal(consumeOAuthState(valid.state, valid.nonce), null);
});

test('Provider sessions can be saved, read, and deleted cleanly', () => {
  const sid = saveProviderSession(undefined, 'github', {
    accessToken: 'gh_test_token',
    login: 'octocat',
  });
  const loaded = getProviderSession(sid, 'github');
  assert.equal(loaded?.login, 'octocat');
  assert.equal(getProviderSession(sid, 'gitlab'), null);

  deleteProviderSession(sid, 'github');
  assert.equal(getProviderSession(sid, 'github'), null);
});

test('renderOAuthCallbackHtml escapes script-breaking characters', () => {
  const html = renderOAuthCallbackHtml(false, 'github', '</script><script>alert(1)</script>');
  assert.ok(!html.includes('</script><script>alert(1)'));
  assert.ok(html.includes('\\u003c/script>'));
});
