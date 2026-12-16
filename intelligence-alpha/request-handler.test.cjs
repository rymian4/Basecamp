'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {makeHandler}=require('./request-handler.cjs');
const {authorizedConversation,CONSENT_VERSION}=require('./conversation-provider.cjs');
const auth={uid:'test',token:{email:'tester@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const data={scope:'sample',consent:CONSENT_VERSION,messages:[{role:'user',text:'How many sample steps remain?'}]};
const req={auth,data};
const setup=extra=>makeHandler({validate:authorizedConversation,authorizeEmail:()=>auth.token.email,reserve:async()=>{},callProvider:async()=>({mode:'live-conversation'}),mapError:e=>e,...extra});
test('authorize and validate before quota or provider',async()=>{
 const handler=setup({reserve:()=>assert.fail('quota touched'),callProvider:()=>assert.fail('provider called')});
 await assert.rejects(()=>handler({...req,auth:null}),{code:'unauthenticated'});
 await assert.rejects(()=>handler({...req,data:{...data,consent:false}}),{code:'failed-precondition'});
});
test('quota is reserved first and failure prevents provider call',async()=>{
 const handler=setup({reserve:async()=>{throw Error('quota blocked');},callProvider:()=>assert.fail('provider called')});
 await assert.rejects(()=>handler(req),/quota blocked/);
});
test('provider called once only after quota, with validated history',async()=>{
 const seen=[];
 const handler=setup({reserve:async()=>seen.push('reserve'),callProvider:async messages=>{seen.push('provider');assert.deepEqual(messages,data.messages);return {mode:'live-conversation'};}});
 assert.deepEqual(await handler(req),{mode:'live-conversation'});assert.deepEqual(seen,['reserve','provider']);
});
