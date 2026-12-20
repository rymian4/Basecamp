import {onRequest} from 'firebase-functions/v2/https';
import {defineSecret,defineString} from 'firebase-functions/params';
import {initializeApp,getApps,applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {Storage} from '@google-cloud/storage';
import {createOAuth} from './oauth.mjs';
import {firebaseIdentity} from './identity.mjs';
import {cloudStore,BUCKET} from './storage.mjs';
import {createScopedReader,createScopedActions} from './scope-routing.mjs';
import {createCalendarActions,createCalendarClient} from './calendar-actions.mjs';
import {createHandler} from './http.mjs';
const key=defineSecret('BASECAMP_ASSISTANT_LINK_KEY');
const PROJECT='basecamp-app-beta';
// Invite-gated per-account reads; confirmed actions require invited eligibility and consent. No query/create/delete.
const owner=defineString('BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL');
const bridgeUrl=defineString('BASECAMP_CALENDAR_BRIDGE_URL');
const uid=defineString('BASECAMP_ASSISTANT_ALPHA_OWNER_UID');
let handler;
export const basecampAssistantLink=onRequest({
 region:'us-central1',invoker:'public',ingressSettings:'ALLOW_ALL',cors:false,
 serviceAccount:'basecamp-assistant-link@basecamp-app-beta.iam.gserviceaccount.com',
 secrets:[key],memory:'256MiB',cpu:1,minInstances:0,maxInstances:1,concurrency:8,timeoutSeconds:75
},async(req,res)=>{
 try{
  if(!handler){const app=getApps()[0]||initializeApp({projectId:PROJECT});
   const store=cloudStore(new Storage({projectId:PROJECT}).bucket(BUCKET)),identity=firebaseIdentity(getAuth(app),owner.value().trim().toLowerCase(),uid.value(),Date.now,{readInvite:k=>store.read(k)});
   const credential=applicationDefault(),reader=createScopedReader({getToken:async()=>(await credential.getAccessToken()).access_token});
   const actions=createScopedActions({store,getToken:async()=>(await credential.getAccessToken()).access_token});
   const calendar=createCalendarActions({store,call:async data=>createCalendarClient({url:bridgeUrl.value()})(data)});
   handler=createHandler({calendar,oauth:createOAuth({key:key.value(),store,identity}),identity,reader,actions})
  }
  await handler(req,res)
 }catch{console.warn('Assistant link initialization unavailable');if(!res.headersSent)res.status(503).json({error:'temporarily_unavailable'})}
});
