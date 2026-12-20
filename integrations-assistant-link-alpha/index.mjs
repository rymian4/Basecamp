import {onRequest} from 'firebase-functions/v2/https';
import {defineSecret,defineString} from 'firebase-functions/params';
import {initializeApp,getApps,applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {Storage} from '@google-cloud/storage';
import {createOAuth} from './oauth.mjs';
import {firebaseIdentity} from './identity.mjs';
import {cloudStore,BUCKET} from './storage.mjs';
import {createLiveReader} from './planner-read.mjs';
import {createActionService} from './planner-actions.mjs';
import {createHandler} from './http.mjs';
const key=defineSecret('BASECAMP_ASSISTANT_LINK_KEY');
const PROJECT='basecamp-app-beta';
// Owner-only, narrow read and confirmed Life leaf updates; no list or document creation.
const owner=defineString('BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL');
const uid=defineString('BASECAMP_ASSISTANT_ALPHA_OWNER_UID');
let handler;
export const basecampAssistantLink=onRequest({
 region:'us-central1',invoker:'public',ingressSettings:'ALLOW_ALL',cors:false,
 serviceAccount:'basecamp-assistant-link@basecamp-app-beta.iam.gserviceaccount.com',
 secrets:[key],memory:'256MiB',cpu:1,minInstances:0,maxInstances:1,concurrency:8,timeoutSeconds:30
},async(req,res)=>{
 try{
  if(!handler){const app=getApps()[0]||initializeApp({projectId:PROJECT}),identity=firebaseIdentity(getAuth(app),owner.value().trim().toLowerCase(),uid.value());
   const store=cloudStore(new Storage({projectId:PROJECT}).bucket(BUCKET));
   const credential=applicationDefault(),reader=createLiveReader({ownerUid:uid.value(),getToken:async()=>(await credential.getAccessToken()).access_token});
   const actions=createActionService({ownerUid:uid.value(),store,getToken:async()=>(await credential.getAccessToken()).access_token});
   handler=createHandler({oauth:createOAuth({key:key.value(),store,identity}),identity,reader,actions})
  }
  await handler(req,res)
 }catch{console.warn('Assistant link initialization unavailable');if(!res.headersSent)res.status(503).json({error:'temporarily_unavailable'})}
});
