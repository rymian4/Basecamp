'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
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

// Separate private service; the external-assistant runtime never receives the
// Apple credential or Secret Manager permission.
const {OAuth2Client}=require('google-auth-library');
const {makeBridge}=require('./assistant-bridge.cjs');
const BRIDGE_AUDIENCE='https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAppleCalendarActions';
const ASSISTANT_SA='basecamp-assistant-link@basecamp-app-beta.iam.gserviceaccount.com';
const verifier=new OAuth2Client();
const bridge=makeBridge({ownerUid:()=>owner.value().trim(),lookup:uid=>getAuth().getUser(uid),store,adapter:createAppleAdapter()});
exports.basecampAppleCalendarActions=onRequest({
 region:'us-central1',cors:false,invoker:'private',timeoutSeconds:75,memory:'256MiB',minInstances:0,maxInstances:1,concurrency:1,
 serviceAccount:'basecamp-calendar-sync@basecamp-app-beta.iam.gserviceaccount.com'
},async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(req.method!=='POST'||req.path!=='/'||req.headers.origin||!Buffer.isBuffer(req.rawBody)||req.rawBody.length>16384||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return res.status(400).json({error:'invalid_request'});
 try{
  const token=req.get('X-Basecamp-Service-Identity');
  if(!token||token.length>4096)return res.status(403).json({error:'permission-denied'});
  const ticket=await verifier.verifyIdToken({idToken:token,audience:BRIDGE_AUDIENCE});
  const x=ticket.getPayload();
  if(x?.email!==ASSISTANT_SA||x.email_verified!==true)return res.status(403).json({error:'permission-denied'});
 }catch{return res.status(403).json({error:'permission-denied'})}
 try{return res.json(await bridge(req.body))}
 catch(error){
  const code=error instanceof GateError||error instanceof ProbeError?error.code:'unavailable';
  const status=code==='permission-denied'?403:code==='invalid-argument'?400:code==='aborted'||code==='failed-precondition'?409:503;
  return res.status(status).json({error:code});
 }
});
