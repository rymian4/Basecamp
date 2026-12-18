'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineString}=require('firebase-functions/params');
const {createAppleAdapter,ProbeError}=require('./dav.cjs');
const {makeHandler,GateError}=require('./guard.cjs');
initializeApp();
const tester=defineString('BASECAMP_CALENDAR_TESTER_UID',{description:'Exact Firebase Authentication UID of Ryan (the original Basecamp beta owner). No wildcard or shared beta access.'});
const runner=makeHandler({ownerUid:()=>tester.value(),lookup:uid=>getAuth().getUser(uid),adapter:createAppleAdapter()});
// Separate runtime identity with only Firebase Auth Viewer; no planner, Firestore,
// storage, scheduler, AI, or Secret Manager permissions. No credential persistence.
exports.basecampAppleCalendarProbe=onCall({
 region:'us-central1',cors:['https://rymian4.github.io'],timeoutSeconds:60,memory:'256MiB',minInstances:0,maxInstances:1,concurrency:1,
 serviceAccount:'basecamp-calendar-probe@basecamp-app-beta.iam.gserviceaccount.com'
},async request=>{
 try{return await runner(request)}
 catch(error){
  // Never log the request, credentials, URLs, raw provider error or response.
  if(error instanceof GateError||error instanceof ProbeError)throw new HttpsError(error.code,error.message,error instanceof ProbeError?error.details:undefined);
  throw new HttpsError('unavailable','The private Apple calendar test is temporarily unavailable.');
 }
});
