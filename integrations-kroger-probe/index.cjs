'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineString,defineSecret}=require('firebase-functions/params');
const {makeHandler,GateError}=require('./guard.cjs');
const {createCatalog,CatalogError}=require('./catalog.cjs');
const {makeHttpsTransport}=require('./https-transport.cjs');
initializeApp();
const tester=defineString('BASECAMP_KROGER_TESTER_UID',{description:'Exact Firebase Auth UID of the original Basecamp owner.'});
const clientId=defineSecret('BASECAMP_KROGER_CLIENT_ID'),clientSecret=defineSecret('BASECAMP_KROGER_CLIENT_SECRET');
let adapter;
const runner=makeHandler({ownerUid:()=>tester.value(),lookup:uid=>getAuth().getUser(uid),catalog:()=>adapter??=createCatalog({clientId:clientId.value(),clientSecret:clientSecret.value(),fetchImpl:makeHttpsTransport(),observe:({stage,status,format,edge,reference})=>console.info('Kroger upstream '+stage+' HTTP '+(status??'none')+' ('+format+')'+(edge?' edge='+edge:'')+(reference?' reference='+reference:''))})});
// Separate runtime has auth viewer and access to these two secrets only. No datastore,
// planner, GitHub, AI, checkout, customer token, or scheduler access.
exports.basecampKrogerCatalog=onCall({
 region:'us-central1',cors:['https://rymian4.github.io'],timeoutSeconds:40,memory:'256MiB',minInstances:0,maxInstances:1,concurrency:1,
 serviceAccount:'basecamp-kroger-catalog@basecamp-app-beta.iam.gserviceaccount.com',secrets:[clientId,clientSecret]
},async request=>{
 try{return await runner(request)}
 catch(error){
  if(error instanceof GateError)throw new HttpsError(error.code,error.message);
  if(error instanceof CatalogError)throw new HttpsError('unavailable',error.message);
  throw new HttpsError('unavailable','Kroger catalog test is temporarily unavailable.');
 }
});
