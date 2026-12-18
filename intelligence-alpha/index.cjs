'use strict';
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldPath, FieldValue } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret, defineString } = require('firebase-functions/params');
const { requestSample, ProviderError } = require('./openai-provider.cjs');
const { authorizedPrompt, reserveQuota, GuardError, verifiedAccountMatches } = require('./alpha-guard.cjs');
const { authorizedConversation, requestConversation } = require('./conversation-provider.cjs');
const {authorizeGeneralChat,requestGeneralChat}=require('./general-chat-provider.cjs');
const {authorizeHandoff,requestHandoff}=require('./handoff-provider.cjs');
const {authorizeContinue,requestContinue,authorizeRefine,requestRefine}=require('./continuity-provider.cjs');
const { makeHandler } = require('./request-handler.cjs');
const {authorizeWithPreferences,categoriesForScopes}=require('./preferences-provider.cjs');
const {authorizeDatedChat}=require('./chat-date.cjs');
const { SCOPES, authorizePreview, authorizeQuestion, buildContext, digest, verifyReview, requestPersonal } = require('./awareness-provider.cjs');
const { authorizedReview, authorizedContextChat, fieldsForScopes, buildReviewedContexts, verifyContextGroup, requestContextual } = require('./contextual-provider.cjs');

const { ACTION_LIMITS, authorizePreview: authorizeActionPreview, authorizeConfirm: authorizeActionConfirm, fieldsFor: actionFieldsFor, sessionKey, createReview, checkReview, confirmPlan } = require('./action-provider.cjs');
const {authorizeEstimate,requestMealEstimate}=require('./meal-estimate-provider.cjs');
const {menuNutrition,needsMenuDetails}=require('./menu-nutrition.cjs');
const {authorizeIntent,requestIntent}=require('./intent-provider.cjs');
const {authorizeMealPlan,requestMealPlan}=require('./meal-plan-provider.cjs');
const {authorizeMealContextPreview,fieldsFor:mealContextFields,buildMealContext,digest:mealContextDigest,verifyMealContext}=require('./meal-plan-context.cjs');
const {authorizeWorkoutPlan,requestWorkoutPlan}=require('./workout-plan-provider.cjs');
const {authorizePlanContextPreview,fieldsFor:workoutContextFields,buildPlanContext,digest:workoutContextDigest,verifyPlanContext}=require('./workout-plan-context.cjs');

const {MEMBERS,inviteList,isOriginalOwner,openBeta}=require('./beta-membership.cjs');
const {settings:automationSettings,dispatch:dispatchAutomations}=require('./automation-provider.cjs');

initializeApp();
const apiKey = defineSecret('OPENAI_API_KEY');
const testerEmail = defineString('BASECAMP_ALPHA_TESTER_EMAIL', {
  description: 'Exact verified email used by the original Basecamp beta owner.'
});

const betaEmails = defineString('BASECAMP_BETA_TESTER_EMAILS', {
  default: '', description:'Comma-separated additional private beta email addresses; no wildcard entries.'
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

async function reserveCounter(name, limits, auth) {
 const db = getFirestore();
 const ref = db.collection('basecampIntelligenceAlphaUsage').doc(name);
 await db.runTransaction(async transaction => {
  const invited = !isOriginalOwner(auth,testerEmail.value());
  let personal;
  if(invited){
   const member=await transaction.get(db.collection(MEMBERS).doc(auth.uid));
   if(!member.exists||member.data()?.active!==true)throw new GuardError('permission-denied','Complete beta onboarding or contact your inviter.');
   personal=db.collection('basecampIntelligenceAlphaUsage').doc('beta-'+name+'-'+auth.uid);
  }
  const existing=await transaction.get(ref);
  const individual=personal?await transaction.get(personal):null;
  const now=Date.now();
  const next=reserveQuota(existing.exists?existing.data():null,now,limits);
  if(personal){
   const cap=name==='global'?{minute:3,day:30,month:200}:{minute:10,day:75,month:500};
   transaction.set(personal,reserveQuota(individual.exists?individual.data():null,now,cap));
  }
  transaction.set(ref,next);
 });
}
const reserveGlobalQuota=auth=>reserveCounter('global',undefined,auth);
const reserveReviewQuota=auth=>reserveCounter('awareness-review',{minute:25,day:250,month:2500},auth);
const options = {
  region: 'us-central1',
  // Beta runtime is deliberately separate from the private GitHub sync jobs.
  serviceAccount: 'basecamp-ai-runtime@basecamp-app-beta.iam.gserviceaccount.com',
  secrets: [apiKey],
  cors: ['https://rymian4.github.io'],
  minInstances: 0,
  maxInstances: 1,
  concurrency: 1,
  timeoutSeconds: 30,
  memory: '256MiB'
};
const authorizeEmail = () => inviteList(testerEmail.value(),betaEmails.value());
// Settings and generated drafts are server-only; all client operations are
// authenticated and scoped to the verified account. No Firestore rules change.
exports.basecampIntelligenceAutomations=onCall({...options,secrets:[]},async request=>{
 try{
  const allow=authorizeEmail();
  // Check verified membership before reserving the existing review quota.
  require('./alpha-guard.cjs').authorizedTester(request.auth,allow);
  await reserveReviewQuota(request.auth);
  return await automationSettings({db:getFirestore(),auth:request.auth,data:request.data,allow,owner:testerEmail.value()});
 }catch(error){throw safeError(error);}
});
// One common clock; each opted-in account has its own local date, hour,
// preferences, scopes and idempotent claims. Never touches the legacy sync jobs.
exports.basecampIntelligenceAutomationTick=onSchedule({
 region:'us-central1',serviceAccount:options.serviceAccount,secrets:[apiKey],
 schedule:'*/15 * * * *',timeZone:'UTC',retryCount:0,maxInstances:1,concurrency:1,timeoutSeconds:540,memory:'512MiB'
},async()=>{
 const summary=await dispatchAutomations({db:getFirestore(),allow:authorizeEmail(),owner:testerEmail.value(),dependencies:{
  reserve:reserveGlobalQuota,workout:(payload,extra)=>requestWorkoutPlan(payload,{apiKey:apiKey.value(),...extra}),
  meal:(payload,extra)=>requestMealPlan(payload,{apiKey:apiKey.value(),...extra}),workoutContext:loadWorkoutPlanContext,mealContext:loadMealPlanContext,
  // Revalidate the current Auth record; a disabled/deleted account or changed
  // verified account identity cannot run merely because prior consent exists.
  accountCurrent:async auth=>{
   let record;
   try{record=await getAuth().getUser(auth.uid);}catch(error){if(error?.code==='auth/user-not-found')return false;throw error;}
   return verifiedAccountMatches(record,auth);
  }
 }});
 console.info('Basecamp automation tick',summary); // Aggregate counts only; no user IDs, prompts, or records.
});
exports.basecampBetaOpen=onCall({...options,secrets:[]},async request=>{
 try{return await openBeta({db:getFirestore(),auth:request.auth,data:request.data,
  owner:testerEmail.value(),additional:betaEmails.value(),timestamp:()=>FieldValue.serverTimestamp()});}
 catch(error){throw safeError(error);}
});
exports.basecampIntelligenceSample = onCall(options, makeHandler({
  validate: authorizedPrompt, authorizeEmail, reserve: reserveGlobalQuota, mapError: safeError,
  callProvider: promptId => requestSample(promptId, { apiKey: apiKey.value() })
}));
exports.basecampIntelligenceHandoff = onCall({...options,timeoutSeconds:45},makeHandler({
 validate:authorizeHandoff,authorizeEmail,reserve:reserveGlobalQuota,mapError:safeError,
 callProvider:payload=>requestHandoff(payload,{apiKey:apiKey.value()})
}));
exports.basecampIntelligenceContinueChat=onCall({...options,timeoutSeconds:60},makeHandler({
 validate:(auth,data,email)=>authorizeDatedChat(auth,data,email,authorizeContinue),authorizeEmail,reserve:reserveGlobalQuota,mapError:safeError,
 callProvider:({payload,preferences,localToday})=>requestContinue(payload,{apiKey:apiKey.value(),preferences,localToday})
}));
exports.basecampIntelligenceRefinePlan=onCall({...options,timeoutSeconds:120},makeHandler({
 validate:(auth,data,email)=>authorizeWithPreferences(auth,data,email,authorizeRefine,p=>[p.workout?'fitness':'nutrition']),authorizeEmail,reserve:reserveGlobalQuota,mapError:safeError,
 callProvider:({payload,preferences})=>requestRefine(payload,{apiKey:apiKey.value(),preferences})
}));
exports.basecampIntelligenceChat = onCall({...options,timeoutSeconds:60},makeHandler({
 validate:(auth,data,email)=>authorizeDatedChat(auth,data,email,authorizeGeneralChat),authorizeEmail,reserve:reserveGlobalQuota,mapError:safeError,
 callProvider:({payload,preferences,localToday})=>requestGeneralChat(payload,{apiKey:apiKey.value(),preferences,localToday})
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
  await reserveReviewQuota(request.auth);
  const context=await loadReviewedContext(request.auth.uid,selection.scope,selection.date);
  return {context,digest:digest(context),mode:'review-only'};
 }catch(error){throw safeError(error);}
});
exports.basecampIntelligenceAwareness=onCall(options,async request=>{
 try{
  const approved=authorizeQuestion(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota(request.auth);
  const context=verifyReview(await loadReviewedContext(request.auth.uid,approved.scope,approved.date),approved.digest);
  await reserveGlobalQuota(request.auth);
  return await requestPersonal(context,approved.question,{apiKey:apiKey.value()});
 }catch(error){throw safeError(error);}
});

async function loadContextGroup(uid,scopes,date,endDate,lookup){
 const db=getFirestore();
 const ref=db.collection('users').doc(uid).collection('planner').doc('main');
 const [snapshot]=await db.getAll(ref,{fieldMask:fieldsForScopes(scopes)});
 if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
 return buildReviewedContexts(snapshot.data()?.data||{},scopes,date,endDate,lookup);
}
exports.basecampIntelligenceContextGroup=onCall({...options,secrets:[]},async request=>{
 try{
  const selection=authorizedReview(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota(request.auth);
  const contexts=await loadContextGroup(request.auth.uid,selection.scopes,selection.date,selection.endDate,selection.lookup);
  return {contexts,date:selection.date,...(selection.endDate!==undefined?{endDate:selection.endDate}:{}),mode:'context-review-only'};
 }catch(error){throw safeError(error);}
});
exports.basecampIntelligenceContextual=onCall({...options,timeoutSeconds:60},async request=>{
 try{
  const {payload:approved,preferences,localToday}=authorizeDatedChat(request.auth,request.data,authorizeEmail(),authorizedContextChat,p=>categoriesForScopes(p.scopes));
  await reserveReviewQuota(request.auth);
  const contexts=verifyContextGroup(await loadContextGroup(request.auth.uid,approved.scopes,approved.date,approved.endDate,approved.lookup),approved.digests);
  await reserveGlobalQuota(request.auth);
  return await requestContextual(contexts,approved.messages,{apiKey:apiKey.value(),preferences,localToday});
 }catch(error){throw safeError(error);}
});


// Separate opt-in food-only provider request. Estimate output is numeric data,
// never a write; it shares the existing global model quota.
exports.basecampIntelligenceMealEstimate=onCall(options,async request=>{
 try{
  const description=authorizeEstimate(request.auth,request.data,authorizeEmail());
  const known=menuNutrition(description);
  if(known){await reserveReviewQuota(request.auth);return {mode:'meal-estimate',...known};}
  if(needsMenuDetails(description)&&request.data.consent!=='meal-estimate-v2')throw new GuardError('failed-precondition','Add the restaurant order size and ingredients before estimating nutrition.');
  await reserveGlobalQuota(request.auth);
  return await requestMealEstimate(description,{apiKey:apiKey.value(),allowApproximate:request.data.consent==='meal-estimate-v2'});
 }catch(error){throw safeError(error);}
});

// Only a consented typed message and date enter the interpretation provider.
exports.basecampIntelligenceInterpretIntent=onCall(options,makeHandler({
 validate:authorizeIntent,authorizeEmail,reserve:reserveGlobalQuota,mapError:safeError,
 callProvider:payload=>requestIntent(payload,{apiKey:apiKey.value()})
}));

// Meal context preview reads only selected owner fields and has no provider secret.
async function loadMealPlanContext(uid,selection){
 const db=getFirestore(),ref=db.collection('users').doc(uid).collection('planner').doc('main');
 const [snapshot]=await db.getAll(ref,{fieldMask:mealContextFields(selection.scopes)});
 if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
 return buildMealContext(snapshot.data()?.data,selection);
}
exports.basecampIntelligenceMealPlanContext=onCall({...options,secrets:[]},async request=>{
 try{
  const selection=authorizeMealContextPreview(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota(request.auth);
  const context=await loadMealPlanContext(request.auth.uid,selection);
  return {mode:'meal-context-review',context,digest:mealContextDigest(context)};
 }catch(error){throw safeError(error);}
});
// Request-only generation still reads no planner data; reviewed context must match the fresh digest.
exports.basecampIntelligenceMealPlan=onCall({...options,timeoutSeconds:120},async request=>{
 try{
  const {payload,preferences}=authorizeWithPreferences(request.auth,request.data,authorizeEmail(),authorizeMealPlan,['nutrition']);
  let context=null;
  if(payload.scopes){
   await reserveReviewQuota(request.auth);
   context=verifyMealContext(await loadMealPlanContext(request.auth.uid,payload),payload.digest);
  }
  await reserveGlobalQuota(request.auth);
  return await requestMealPlan(payload,{apiKey:apiKey.value(),context,preferences});
 }catch(error){throw safeError(error);}
});

// Preview is read-only, has no provider secret, and uses the verified owner's UID.
async function loadWorkoutPlanContext(uid,selection){
 const db=getFirestore(),ref=db.collection('users').doc(uid).collection('planner').doc('main');
 const [snapshot]=await db.getAll(ref,{fieldMask:workoutContextFields(selection.scopes)});
 if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
 return buildPlanContext(snapshot.data()?.data,selection);
}
exports.basecampIntelligenceWorkoutPlanContext=onCall({...options,secrets:[]},async request=>{
 try{
  const selection=authorizePlanContextPreview(request.auth,request.data,authorizeEmail());
  await reserveReviewQuota(request.auth);
  const context=await loadWorkoutPlanContext(request.auth.uid,selection);
  return {mode:'workout-context-review',context,digest:workoutContextDigest(context)};
 }catch(error){throw safeError(error);}
});
// A new digest must be reviewed if the reduced records or selected date/mode changed.
exports.basecampIntelligenceWorkoutPlan=onCall({...options,timeoutSeconds:60},async request=>{
 try{
  const {payload,preferences}=authorizeWithPreferences(request.auth,request.data,authorizeEmail(),authorizeWorkoutPlan,['fitness']);
  let context=null;
  if(payload.scopes){
   await reserveReviewQuota(request.auth);
   context=verifyPlanContext(await loadWorkoutPlanContext(request.auth.uid,payload),payload.digest);
  }
  await reserveGlobalQuota(request.auth);
  return await requestWorkoutPlan(payload,{apiKey:apiKey.value(),context,preferences});
 }catch(error){throw safeError(error);}
});

// Owner-only Alpha. Preview stores only hashes and an expiring review identifier,
// not a copy of personal records. Confirm updates only the reviewed native planner fields and the
// review receipt atomically; no model output or arbitrary document path is accepted.
const reserveActionQuota = auth => reserveCounter('action-usage', ACTION_LIMITS,auth);
function actionRefs(uid){
 const db=getFirestore();
 return {db,planner:db.collection('users').doc(uid).collection('planner').doc('main'),
  review:db.collection('basecampIntelligenceAlphaUsage').doc(sessionKey(uid))};
}
exports.basecampIntelligenceActionPreview=onCall({...options,secrets:[]},async request=>{
 try{
  const command=authorizeActionPreview(request.auth,request.data,authorizeEmail());
  await reserveActionQuota(request.auth);
  const {db,planner,review}=actionRefs(request.auth.uid);
  const [snapshot]=await db.getAll(planner,{fieldMask:actionFieldsFor(command)});
  if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
  const prepared=createReview(command,snapshot.data()?.data||{});
  await review.set(prepared.record);
  let summary=prepared.summary;
  const catalog=summary.mealResolution?.reference?.reference?.catalog;
  // Installed 6.0.11 clients only recognize the original two reference sources.
  if(catalog&&!['chick-fil-a','chipotle'].includes(catalog)&&request.data.menuReferenceVersion!==2){const {reference,...rest}=summary.mealResolution;summary={...summary,mealResolution:rest};}
  return {mode:'action-review-only',reviewId:prepared.record.reviewId,summary,expiresAt:prepared.record.expiresAt};
 }catch(error){throw safeError(error);}
});
exports.basecampIntelligenceActionConfirm=onCall({...options,secrets:[]},async request=>{
 try{
  const {reviewId,command}=authorizeActionConfirm(request.auth,request.data,authorizeEmail());
  await reserveActionQuota(request.auth);
  const {db,planner,review}=actionRefs(request.auth.uid);
  const result=await db.runTransaction(async tx=>{
   const reviewSnapshot=await tx.get(review);
   const record=reviewSnapshot.exists?reviewSnapshot.data():null;
   if(checkReview(record,reviewId,command)==='committed')return {mode:'action-committed',replayed:true};
   const snapshot=await tx.get(planner);
   if(!snapshot.exists)throw new GuardError('failed-precondition','No synchronized Basecamp planner was found for this account.');
   const current=snapshot.data()?.data;
   if(!current||typeof current!=='object'||Array.isArray(current)||!Array.isArray(current.groceries)||!current.menu||typeof current.menu!=='object'||Array.isArray(current.menu))throw new GuardError('failed-precondition','The saved planner format is not supported. No change was made.');
   const update=confirmPlan(record,reviewId,command,current);
   tx.update(planner,...update.writes.flatMap(w=>[new FieldPath(...w.path),w.remove===true?FieldValue.delete():w.value]),'updatedAt',FieldValue.serverTimestamp());
   tx.set(review,update.record);
   return {mode:'action-committed',replayed:false};
  });
  return result;
 }catch(error){throw safeError(error);}
});


