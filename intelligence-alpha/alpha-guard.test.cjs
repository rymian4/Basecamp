'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { authorizedPrompt, reserveQuota, LIMITS } = require('./alpha-guard.cjs');
const tester = 'tester@example.invalid';
const auth = { uid: 'fictional-user', token: { email: tester, email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
const good = { promptId: 'steps' };
const time = Date.parse('2026-01-15T13:40:10Z');
test('verified allowlisted Google sign-in selects prompt only', () => {
  assert.equal(authorizedPrompt(auth, good, ' TESTER@example.invalid '), 'steps');
});
test('rejects signed-out, missing config, different email, unverified and non-Google identities', () => {
  assert.throws(() => authorizedPrompt(null, good, tester), { code: 'unauthenticated' });
  assert.throws(() => authorizedPrompt(auth, good, ''), { code: 'failed-precondition' });
  assert.throws(() => authorizedPrompt(auth, good, 'other@example.invalid'), { code: 'permission-denied' });
  assert.throws(() => authorizedPrompt({ ...auth, token: { ...auth.token, email_verified: false } }, good, tester), { code: 'permission-denied' });
  assert.throws(() => authorizedPrompt({ ...auth, token: { ...auth.token, firebase: { sign_in_provider: 'password' } } }, good, tester), { code: 'permission-denied' });
});
test('rejects arbitrary question, extra fields, inherited keys, arrays', () => {
  for (const data of [null, ['steps'], {}, { promptId: 'my private information' }, { promptId: 'steps', text: 'private data' }, { promptId: 'constructor' }, Object.create(good)]) {
    assert.throws(() => authorizedPrompt(auth, data, tester), { code: 'invalid-argument' });
  }
});
test('quota caps and resets minute buckets only', () => {
  let state = null;
  for (let i = 0; i < LIMITS.minute; i++) state = reserveQuota(state, time);
  assert.throws(() => reserveQuota(state, time), { code: 'resource-exhausted' });
  const next = reserveQuota(state, time + 60000);
  assert.equal(next.minute.count, 1);
  assert.equal(next.day.count, LIMITS.minute + 1);
  assert.equal(next.month.count, LIMITS.minute + 1);
});
test('global day/month limits persist across minutes and days', () => {
  let state = reserveQuota(null, time);
  state.day.count = LIMITS.day;
  assert.throws(() => reserveQuota(state, time + 60000), { code: 'resource-exhausted' });
  state = reserveQuota(state, time + 86400000);
  assert.equal(state.day.count, 1);
  state.month.count = LIMITS.month;
  assert.throws(() => reserveQuota(state, time + 2 * 86400000), { code: 'resource-exhausted' });
  assert.equal(reserveQuota(state, Date.parse('2026-02-01T00:00:00Z')).month.count, 1);
});
test('malformed stored usage or clock rollback fails closed', () => {
  for (const state of [{}, { schema: 1 }, { ...reserveQuota(null, time), day: { bucket: '2026-01-15', count: -1 } }]) {
    assert.throws(() => reserveQuota(state, time), { code: 'internal' });
  }
  assert.throws(() => reserveQuota(reserveQuota(null, time + 60000), time), { code: 'internal' });
});
