import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captureHandoffTokenHash,
  CENTRAL_LOGIN_SUCCESS_REDIRECT,
  getSupabaseProjectStatus,
  isExpectedSupabaseProjectUrl,
  isHandoffCallbackPath,
  verifyMagicLinkToken,
} from '../src/lib/auth-handoff.ts';

const EXPECTED_URL = 'https://jogisbfsyjeqxduaebhy.supabase.co';

function capture(fragment, calls = []) {
  const location = { hash: fragment, pathname: '/auth/handoff' };
  const history = {
    replaceState(_state, _title, nextUrl) {
      calls.push({ type: 'replace', nextUrl });
      location.hash = '';
    },
  };
  return { result: captureHandoffTokenHash(location, history), location };
}

test('accepts one token_hash and strips the fragment synchronously', () => {
  const calls = [];
  const { result, location } = capture('#token_hash=one-time-hash', calls);
  assert.deepEqual(result, { status: 'token', tokenHash: 'one-time-hash' });
  assert.equal(location.hash, '');
  assert.deepEqual(calls, [{ type: 'replace', nextUrl: '/auth/handoff' }]);
});

test('rejects token, access_token, refresh_token, duplicates, and extra fragment parameters', () => {
  for (const fragment of [
    '#access_token=secret',
    '#refresh_token=secret',
    '#token=secret',
    '#token_hash=ok&access_token=secret',
    '#token_hash=first&token_hash=second',
    '#type=magiclink&token_hash=ok',
  ]) {
    assert.equal(capture(fragment).result.status, 'invalid', fragment);
  }
});

test('a callback without a handoff fragment reports missing and does not verify', async () => {
  assert.equal(capture('').result.status, 'missing');
  let calls = 0;
  const client = { auth: { verifyOtp: async () => { calls += 1; return { data: { session: {} } }; } } };
  assert.equal(
    await verifyMagicLinkToken(client, true, ''),
    'invalid',
  );
  assert.equal(calls, 0);
});

test('only the expected Supabase project URL passes the project-ref gate', () => {
  assert.equal(isExpectedSupabaseProjectUrl(EXPECTED_URL), true);
  assert.equal(getSupabaseProjectStatus(EXPECTED_URL), 'match');
  for (const url of [
    'https://another-project.supabase.co',
    'https://jogisbfsyjeqxduaebhy.attacker.example',
    'http://jogisbfsyjeqxduaebhy.supabase.co',
    'https://jogisbfsyjeqxduaebhy.supabase.co/other',
    undefined,
  ]) {
    assert.equal(isExpectedSupabaseProjectUrl(url), false, String(url));
    assert.equal(getSupabaseProjectStatus(url), url ? 'mismatch' : 'unavailable');
  }
  assert.equal(isHandoffCallbackPath('/auth/handoff', '/'), true);
  assert.equal(isHandoffCallbackPath('/room/auth/handoff', '/room/'), true);
  assert.equal(isHandoffCallbackPath('/', '/'), false);
});

test('a project mismatch never calls verifyOtp', async () => {
  let calls = 0;
  const client = { auth: { verifyOtp: async () => { calls += 1; return { data: { session: {} } }; } } };
  assert.equal(
    await verifyMagicLinkToken(client, false, 'token-hash'),
    'project_mismatch',
  );
  assert.equal(calls, 0);
});

test('valid token_hash uses magiclink verifyOtp and requires a session', async () => {
  const inputs = [];
  const client = {
    auth: {
      verifyOtp: async (input) => {
        inputs.push(input);
        return { data: { session: { user: { id: 'test-user' } } }, error: null };
      },
    },
  };
  assert.equal(await verifyMagicLinkToken(client, true, 'token-hash'), 'success');
  assert.deepEqual(inputs, [{ token_hash: 'token-hash', type: 'magiclink' }]);
});

test('expired or invalid token response is rejected without a session', async () => {
  const client = {
    auth: {
      verifyOtp: async () => ({ data: { session: null }, error: { message: 'expired' } }),
    },
  };
  assert.equal(await verifyMagicLinkToken(client, true, 'expired-hash'), 'invalid');
});

import { validateStoredSession } from '../src/lib/session-validation.ts';

function storedSession() {
  return { access_token: 'test-access-token', user: { id: 'user-1' } };
}

test('persisted session is restored only when Supabase validates the same user', async () => {
  let signOutCalls = 0;
  const client = {
    auth: {
      getUser: async (token) => {
        assert.equal(token, 'test-access-token');
        return { data: { user: { id: 'user-1' } }, error: null };
      },
      signOut: async () => { signOutCalls += 1; return { error: null }; },
    },
  };
  assert.equal(await validateStoredSession(client, storedSession()), true);
  assert.equal(signOutCalls, 0);
});

test('revoked or expired persisted session is cleared locally', async () => {
  const calls = [];
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { message: 'Invalid JWT', code: 'invalid_jwt' },
      }),
      signOut: async (options) => {
        calls.push(options);
        return { error: null };
      },
    },
  };
  assert.equal(await validateStoredSession(client, storedSession()), false);
  assert.deepEqual(calls, [{ scope: 'local' }]);
});

test('persisted session with a different authenticated user is rejected', async () => {
  let signOutCalls = 0;
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'other-user' } }, error: null }),
      signOut: async () => { signOutCalls += 1; return { error: null }; },
    },
  };
  assert.equal(await validateStoredSession(client, storedSession()), false);
  assert.equal(signOutCalls, 1);
});

test('successful central login lands on MY RECORD COLLECTION', () => {
  assert.equal(
    CENTRAL_LOGIN_SUCCESS_REDIRECT,
    'https://vinyldigstore-sketch.github.io/my-dj-room/',
  );
});
