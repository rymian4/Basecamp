'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { authorizedPrompt, reserveQuota, LIMITS, verifiedAccountMatches } = require('./alpha-guard.cjs');
const tester = 'tester@example.invalid';
const auth = { uid: 'fictional-user', token: { email: tester, email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
const good = { promptId: 'steps' };
const time = Date.parse('2026-01-15T13:40:10Z');
test('verified allowlisted Google and password sign-in select prompt only', () => {
  assert.equal(authorizedPrompt(auth, good, ' TESTER@example.invalid '), 'steps');
  assert.equal(authorizedPrompt({...auth,token:{...auth.token,firebase:{sign_in_provider:'password'}}},good,tester),'steps');
});
test('rejects signed-out, missing config, different email, unverified and unsupported identities', () => {
  assert.throws(() => authorizedPrompt(null, good, tester), { code: 'unauthenticated' });
  assert.throws(() => authorizedPrompt(auth, good, ''), { code: 'failed-precondition' });
  assert.throws(() => authorizedPrompt(auth, good, 'other@example.invalid'), { code: 'permission-denied' });
  assert.throws(() => authorizedPrompt({ ...auth, token: { ...auth.token, email_verified: false } }, good, tester), { code: 'permission-denied' });
  assert.throws(() => authorizedPrompt({ ...auth, token: { ...auth.token, firebase: { sign_in_provider: 'anonymous' } } }, good, tester), { code: 'permission-denied' });
  assert.throws(() => authorizedPrompt({...auth,token:{...auth.token,email_verified:false,firebase:{sign_in_provider:'password'}}},good,tester), {code:'permission-denied'});
});
test('scheduled identity accepts verified password and Google records only, matching UID and current email',()=>{
 const record={uid:auth.uid,email:tester,emailVerified:true,disabled:false,providerData:[{providerId:'password'}]};
 assert.equal(verifiedAccountMatches(record,auth),true);
 assert.equal(verifiedAccountMatches({...record,providerData:[{providerId:'google.com'}]},auth),true);
 for(const changes of [{uid:'other'},{email:'other@example.invalid'},{disabled:true},{emailVerified:false},{providerData:[{providerId:'phone'}]},{providerData:null}])assert.equal(verifiedAccountMatches({...record,...changes},auth),false);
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
