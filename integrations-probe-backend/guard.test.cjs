'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifyOwner,requestData,createLimiter,makeHandler}=require('./guard.cjs');
const now=Date.parse('2026-12-17T22:00:00Z'),uid='owner-id',email='owner@example.test';
const auth={uid,token:{email,email_verified:true,auth_time:now/1000-60,firebase:{sign_in_provider:'google.com'}}};
const owner={uid,email,emailVerified:true,disabled:false,tokensValidAfterTime:new Date(now-120000).toISOString(),providerData:[{providerId:'google.com'}]};
const data={op:'discover',email:'apple@example.test',password:'abcd-efgh-ijkl-mnop',consent:true};
test('owner-only recent verified auth, exact UID, fresh account and revocation checks',async()=>{
 await verifyOwner(auth,uid,async()=>owner,now);
 for(const bad of [undefined,{...auth,uid:'someone'},{uid,token:{...auth.token,email_verified:false}},{uid,token:{...auth.token,auth_time:now/1000-1201}},{uid,token:{...auth.token,firebase:{sign_in_provider:'anonymous'}}}])await assert.rejects(()=>verifyOwner(bad,uid,async()=>owner,now));
 for(const bad of [{...owner,disabled:true},{...owner,emailVerified:false},{...owner,email:'other@example.test'},{...owner,tokensValidAfterTime:new Date(now-30000).toISOString()}])await assert.rejects(()=>verifyOwner(auth,uid,async()=>bad,now));
 await assert.rejects(()=>verifyOwner(auth,'',async()=>owner,now));
});
test('accepts only exact operations, explicit consent and app-specific password shape',()=>{
 assert.deepEqual(requestData({op:'availability'}),{op:'availability'});assert.equal(requestData(data).op,'discover');
 for(const bad of [{...data,password:'primary-password'},{...data,email:'x:y@example.test'},{...data,consent:false},{...data,server:'https://example.com'},{...data,uid:'owner-id'},{...data,op:'write'},{...data,op:'read',calendarIds:['https://example.com']},{...data,op:'read',calendarIds:['a'.repeat(64),'a'.repeat(64)]}])assert.throws(()=>requestData(bad));
 assert.equal(requestData({...data,op:'read',calendarIds:['a'.repeat(64)]}).calendarIds.length,1);
});
test('availability never calls Apple; unauthorized requests never reach adapter; quota and operations',async()=>{
 let calls=0,limits=0;const adapter={listCalendars:async()=>{calls++;return []},readCalendars:async()=>{calls++;return {sources:[]}}};
 const handler=makeHandler({ownerUid:()=>uid,lookup:async()=>owner,adapter,clock:()=>now,limit:()=>limits++});
 assert.equal((await handler({auth,data:{op:'availability'}})).available,true);assert.equal(calls,0);assert.equal(limits,0);
 await assert.rejects(()=>handler({auth:{...auth,uid:'other'},data}));assert.equal(calls,0);
 await handler({auth,data});await handler({auth,data:{...data,op:'read',calendarIds:['a'.repeat(64)]}});assert.equal(calls,2);assert.equal(limits,2);
 const limit=createLimiter(()=>now);limit();limit();limit();assert.throws(limit);
});
