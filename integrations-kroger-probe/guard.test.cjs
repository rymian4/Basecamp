'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {makeHandler,requestData,createLimiter}=require('./guard.cjs');
const now=Date.parse('2026-12-18T19:00Z'),uid='original-owner',email='owner@example.invalid';
const owner={uid,token:{email,email_verified:true,auth_time:now/1000,firebase:{sign_in_provider:'google.com'}}};
const user={uid,email,emailVerified:true,providerData:[{providerId:'google.com'}],tokensValidAfterTime:new Date(now-10000).toISOString()};
function fixture(overrides={}){let calls=[];const handler=makeHandler({ownerUid:()=>uid,lookup:async()=>user,clock:()=>now,catalog:()=>({locations:async zip=>{calls.push(['locations',zip]);return []},products:async (id,term)=>{calls.push(['products',id,term]);return []}}),...overrides});return {handler,calls}}
test('owner availability never contacts catalog; explicit consent and exact operation authorize read only',async()=>{
 const {handler,calls}=fixture();
 assert.deepEqual(await handler({auth:owner,data:{op:'availability'}}),{available:true,mode:'owner-only-read',version:'12.3.1'});
 assert.equal(calls.length,0);
 await handler({auth:owner,data:{op:'locations',consent:true,zip:'80004'}});
 const result=await handler({auth:owner,data:{op:'products',consent:true,locationId:'0001',term:' milk '}});
 assert.deepEqual(calls,[['locations','80004'],['products','0001','milk']]);assert.equal(result.locationId,'0001');
});
test('unauthenticated, invited beta, stale, revoked, unverified and disabled identities blocked before provider',async()=>{
 for(const auth of [undefined,{...owner,uid:'beta'}, {...owner,token:{...owner.token,email_verified:false}}, {...owner,token:{...owner.token,auth_time:now/1000-1900}}]){
  const {handler,calls}=fixture();await assert.rejects(handler({auth,data:{op:'locations',consent:true,zip:'80004'}}));assert.equal(calls.length,0);
 }
 for(const invalidUser of [{...user,disabled:true},{...user,tokensValidAfterTime:new Date(now+1000).toISOString()},{...user,email:'different@example.invalid'}]){
  const {handler,calls}=fixture({lookup:async()=>invalidUser});await assert.rejects(handler({auth:owner,data:{op:'availability'}}));assert.equal(calls.length,0);
 }
});
test('invalid consent, credentials, unknown properties, URLs, unbounded searches and cart writes rejected',()=>{
 for(const data of [{op:'locations',zip:'80004'},{op:'locations',consent:false,zip:'80004'},{op:'locations',consent:true,zip:'80004',secret:'x'},{op:'products',consent:true,locationId:'https://example.invalid',term:'milk'},{op:'products',consent:true,locationId:'1',term:'x'.repeat(81)},{op:'cart',consent:true,productId:'1'}])assert.throws(()=>requestData(data));
});
test('per-instance quota limits only explicit provider requests',()=>{
 let time=0;const limit=createLimiter(()=>time);for(let i=0;i<12;i++)limit();assert.throws(limit,/limit reached/);time+=60000;limit();
});
