'use strict';
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { requestSample, ProviderError } = require('./openai-provider.cjs');
const { authorizedPrompt, reserveQuota, GuardError } = require('./alpha-guard.cjs');
const { authorizedConversation, requestConversation } = require('./conversation-provider.cjs');
const { makeHandler } = require('./request-handler.cjs');
const { SCOPES, authorizePreview, authorizeQuestion, buildContext, digest, verifyReview, requestPersonal } = require('./awareness-provider.cjs');
const { authorizedReview, authorizedContextChat, fieldsForScopes, buildReviewedContexts, verifyContextGroup, requestContextual } = require('./contextual-provider.cjs');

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

async function reserveCounter(name, limits) {
    const db = getFirestore();
    const ref = db.collection('basecampIntelligenceAlphaUsage').doc(name);
    await db.runTransaction(async transaction => {
      const existing = await transaction.get(ref);
      const next = reserveQuota(existing.exists ? existing.data() : null, Date.now(), limits);
      transaction.set(ref, next);
    });
}
const reserveGlobalQuota = () => reserveCounter('global');
const reserveReviewQuota = () => reserveCounter('awareness-review', {minute:10,day:80,month:500});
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

async function loadReviewedContext(uid,scope,date){
  const db=getFirestore();
  // UID comes exclusively from the verified Firebase token, never request data.
  const ref=db.collection('users').doc(uid).collection('planner').doc('main');
  const [snapshot]=await db.getAll(ref,{fieldMask:SCOPES[scope].fields});
  if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
  return buildContext(snapshot.data()?.data||{},scope,date);
}
exports.basecampIntelligenceContextPreview=onCall({...options,secrets:[]},async request=>{
 try{
  const selection=authorizePreview(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota();
  const context=await loadReviewedContext(request.auth.uid,selection.scope,selection.date);
  return {context,digest:digest(context),mode:'review-only'};
 }catch(error){throw safeError(error);}
});
exports.basecampIntelligenceAwareness=onCall(options,async request=>{
 try{
  const approved=authorizeQuestion(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota();
  const context=verifyReview(await loadReviewedContext(request.auth.uid,approved.scope,approved.date),approved.digest);
  await reserveGlobalQuota();
  return await requestPersonal(context,approved.question,{apiKey:apiKey.value()});
 }catch(error){throw safeError(error);}
});

async function loadContextGroup(uid,scopes,date){
 const db=getFirestore();
 const ref=db.collection('users').doc(uid).collection('planner').doc('main');
 const [snapshot]=await db.getAll(ref,{fieldMask:fieldsForScopes(scopes)});
 if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
 return buildReviewedContexts(snapshot.data()?.data||{},scopes,date);
}
exports.basecampIntelligenceContextGroup=onCall({...options,secrets:[]},async request=>{
 try{
  const selection=authorizedReview(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota();
  const contexts=await loadContextGroup(request.auth.uid,selection.scopes,selection.date);
  return {contexts,date:selection.date,mode:'context-review-only'};
 }catch(error){throw safeError(error);}
});
exports.basecampIntelligenceContextual=onCall(options,async request=>{
 try{
  const approved=authorizedContextChat(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota();
  const contexts=verifyContextGroup(await loadContextGroup(request.auth.uid,approved.scopes,approved.date),approved.digests);
  await reserveGlobalQuota();
  return await requestContextual(contexts,approved.messages,{apiKey:apiKey.value()});
 }catch(error){throw safeError(error);}
});
