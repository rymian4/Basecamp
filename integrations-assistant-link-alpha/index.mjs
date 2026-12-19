import {onRequest} from 'firebase-functions/v2/https';
import {defineSecret,defineString} from 'firebase-functions/params';
import {initializeApp,getApps} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {Storage} from '@google-cloud/storage';
import {createOAuth} from './oauth.mjs';
import {firebaseIdentity} from './identity.mjs';
import {cloudStore,BUCKET} from './storage.mjs';
import {createHandler} from './http.mjs';
const key=defineSecret('BASECAMP_ASSISTANT_LINK_KEY');
const PROJECT='basecamp-app-beta';
// 12.4.1 is owner-only. No Firebase Admin Firestore initialization or role.
const owner=defineString('BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL');
let handler;
export const basecampAssistantLink=onRequest({
 region:'us-central1',invoker:'public',ingressSettings:'ALLOW_ALL',cors:false,
 serviceAccount:'basecamp-assistant-link@basecamp-app-beta.iam.gserviceaccount.com',
 secrets:[key],memory:'256MiB',cpu:1,minInstances:0,maxInstances:1,concurrency:8,timeoutSeconds:30
},async(req,res)=>{
 try{
  if(!handler){const app=getApps()[0]||initializeApp({projectId:PROJECT}),identity=firebaseIdentity(getAuth(app),owner.value().trim().toLowerCase());
   const store=cloudStore(new Storage({projectId:PROJECT}).bucket(BUCKET));
   handler=createHandler({oauth:createOAuth({key:key.value(),store,identity}),identity})
  }
  await handler(req,res)
 }catch{console.warn('Assistant link initialization unavailable');if(!res.headersSent)res.status(503).json({error:'temporarily_unavailable'})}
});
