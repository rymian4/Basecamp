'use strict';
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { requestSample, ProviderError } = require('./openai-provider.cjs');
const { authorizedPrompt, reserveQuota, GuardError } = require('./alpha-guard.cjs');
const { authorizedConversation, requestConversation } = require('./conversation-provider.cjs');
const { makeHandler } = require('./request-handler.cjs');

initializeApp();
const apiKey = defineSecret('OPENAI_API_KEY');
const testerEmail = defineString('BASECAMP_ALPHA_TESTER_EMAIL', {
  description: 'Exact Google email used to sign in to Basecamp for this private live Alpha test.'
});

function safeError(error) {
  if (error instanceof GuardError) return new HttpsError(error.code, error.message);
  if (error instanceof ProviderError) {
    const code = error.code === 'rate-limited' ? 'resource-exhausted'
      : error.code === 'timeout' ? 'deadline-exceeded'
      : ['not-configured', 'provider-auth'].includes(error.code) ? 'failed-precondition'
      : 'unavailable';
    return new HttpsError(code, error.message);
  }
  return new HttpsError('unavailable', 'Intelligence is temporarily unavailable.');
}

async function reserveGlobalQuota() {
    const db = getFirestore();
    const ref = db.collection('basecampIntelligenceAlphaUsage').doc('global');
    await db.runTransaction(async transaction => {
      const existing = await transaction.get(ref);
      const next = reserveQuota(existing.exists ? existing.data() : null);
      transaction.set(ref, next);
    });
}
const options = {
  region: 'us-central1',
  secrets: [apiKey],
  cors: ['https://rymian4.github.io'],
  minInstances: 0,
  maxInstances: 1,
  concurrency: 1,
  timeoutSeconds: 30,
  memory: '256MiB'
};
const authorizeEmail = () => testerEmail.value();
exports.basecampIntelligenceSample = onCall(options, makeHandler({
  validate: authorizedPrompt, authorizeEmail, reserve: reserveGlobalQuota, mapError: safeError,
  callProvider: promptId => requestSample(promptId, { apiKey: apiKey.value() })
}));
exports.basecampIntelligenceConversation = onCall(options, makeHandler({
  validate: authorizedConversation, authorizeEmail, reserve: reserveGlobalQuota, mapError: safeError,
  callProvider: messages => requestConversation(messages, { apiKey: apiKey.value() })
}));
