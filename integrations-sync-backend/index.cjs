'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineString}=require('firebase-functions/params');
const {SecretManagerServiceClient}=require('@google-cloud/secret-manager');
const {createAppleAdapter,ProbeError}=require('./dav.cjs');
const {GateError}=require('./guard.cjs');
const {createStore}=require('./store.cjs');
const {makeSync}=require('./sync.cjs');
initializeApp();
const owner=defineString('BASECAMP_CALENDAR_SYNC_OWNER_UID',{description:'Verified Firebase Auth UID of the Basecamp owner. One account only.'});
const client=new SecretManagerServiceClient();
const store=createStore({client,parent:'projects/basecamp-app-beta/secrets/basecamp-apple-owner-connection-v12'});
const runner=makeSync({ownerUid:()=>owner.value(),lookup:uid=>getAuth().getUser(uid),store,adapter:createAppleAdapter()});
exports.basecampAppleCalendarSync=onCall({
 region:'us-central1',cors:['https://rymian4.github.io'],timeoutSeconds:120,memory:'256MiB',minInstances:0,maxInstances:1,concurrency:1,
 serviceAccount:'basecamp-calendar-sync@basecamp-app-beta.iam.gserviceaccount.com'
},async request=>{
 try{return await runner(request)}
 catch(error){
  // Never log or return credentials, provider URLs, secret resource names, or raw errors.
  if(error instanceof GateError||error instanceof ProbeError)throw new HttpsError(error.code,error.message,error instanceof ProbeError?error.details:undefined);
  throw new HttpsError('unavailable','Private calendar sync is temporarily unavailable. Check connection status before retrying.');
 }
});
