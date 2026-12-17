'use strict';
const { PROMPTS } = require('./openai-provider.cjs');
const LIMITS = Object.freeze({ minute: 10, day: 100, month: 1000 });
class GuardError extends Error {
  constructor(code, message) { super(message); this.name = 'GuardError'; this.code = code; }
}
function guard(code, message) { throw new GuardError(code, message); }
const isSupportedProvider = provider => provider === 'google.com' || provider === 'password';
function verifiedAccountMatches(record, auth) {
  return !!record && record.uid === auth?.uid && record.disabled !== true && record.emailVerified === true &&
    typeof record.email === 'string' && typeof auth?.token?.email === 'string' &&
    record.email.trim().toLowerCase() === auth.token.email.trim().toLowerCase() &&
    Array.isArray(record.providerData) && record.providerData.some(p => isSupportedProvider(p?.providerId));
}
function authorizedTester(auth, testerEmail) {
  if (!auth?.uid) guard('unauthenticated', 'Sign in to your Basecamp account to use Intelligence.');
  const expected = typeof testerEmail === 'string' ? testerEmail.split(',').map(e=>e.trim().toLowerCase()).filter(Boolean) : [];
  if (!expected.length || expected.length>20 || expected.some(e=>!/^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/.test(e))) guard('failed-precondition', 'Beta access is not configured yet.');
  const token = auth.token || {};
  const actual = typeof token.email === 'string' ? token.email.trim().toLowerCase() : '';
  if (!actual || !expected.includes(actual) || token.email_verified !== true || !isSupportedProvider(token.firebase?.sign_in_provider)) {
    guard('permission-denied', 'Use a verified account on the private beta invitation list.');
  }
}
function authorizedPrompt(auth, data, testerEmail) {
  authorizedTester(auth, testerEmail);
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).length !== 1 || !Object.hasOwn(data, 'promptId') ||
      typeof data.promptId !== 'string' || !Object.hasOwn(PROMPTS, data.promptId)) {
    guard('invalid-argument', 'Select one of the four sample questions.');
  }
  return data.promptId;
}
function reserveQuota(previous, now = Date.now(), limits = LIMITS) {
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) guard('internal', 'Usage limits are unavailable.');
  const iso = date.toISOString();
  const buckets = { minute: iso.slice(0, 16), day: iso.slice(0, 10), month: iso.slice(0, 7) };
  const next = { schema: 1 };
  if (previous !== null && (!previous || previous.schema !== 1)) guard('internal', 'Usage limits are unavailable.');
  for (const period of Object.keys(limits)) {
    const old = previous?.[period];
    if (previous !== null && (!old || typeof old.bucket !== 'string' ||
        old.bucket > buckets[period] || !Number.isSafeInteger(old.count) || old.count < 0)) {
      guard('internal', 'Usage limits are unavailable.');
    }
    const count = old?.bucket === buckets[period] ? old.count : 0;
    if (count >= limits[period]) guard('resource-exhausted', 'The live Alpha usage limit has been reached. Try again later.');
    next[period] = { bucket: buckets[period], count: count + 1 };
  }
  return next;
}
module.exports = { LIMITS, GuardError, authorizedTester, authorizedPrompt, reserveQuota, isSupportedProvider, verifiedAccountMatches };

