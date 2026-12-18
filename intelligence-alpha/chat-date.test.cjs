'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateLocalToday,authorizeDatedChat}=require('./chat-date.cjs');
const {authorizeGeneralChat,requestGeneralChat}=require('./general-chat-provider.cjs');
const {authorizedContextChat,requestContextual}=require('./contextual-provider.cjs');
const {authorizeContinue,requestContinue}=require('./continuity-provider.cjs');
const now=Date.parse('2026-12-18T01:47:00Z'),localToday='2026-12-17',email='owner@example.invalid',auth={uid:'u',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const messages=[{role:'user',text:'What should my workout be for tomorrow?'}],general={consent:'general-chat-v1',messages};
const context={scopes:['fitness'],date:new Date().toISOString().slice(0,10),digests:{fitness:'a'.repeat(64)},consent:'context-chat-v1',messages};
const receipt={consent:'receipt-chat-v1',receipt:'Workout planned',messages};
test('device day is separate from UTC and selected context, no extra permission',()=>{
 assert.equal(validateLocalToday(localToday,now),localToday);
 assert.equal(validateLocalToday('2026-12-18',now),'2026-12-18');
 for(const invalid of ['2026-02-30','2026-12-30','2026-12-17T01:00:00Z','2026-12-17\n',null,{}])assert.throws(()=>validateLocalToday(invalid,now));
 for(const [data,authorize] of [[general,authorizeGeneralChat],[context,authorizedContextChat],[receipt,authorizeContinue]]){
  const base=authorizeDatedChat(auth,data,email,authorize,undefined,now);
  const dated=authorizeDatedChat(auth,{...data,localToday},email,authorize,undefined,now);
  assert.deepEqual(dated,{...base,localToday});
  assert.throws(()=>authorizeDatedChat(null,{...data,localToday},email,authorize,undefined,now));
  assert.throws(()=>authorizeDatedChat(auth,{...data,localToday,uid:'other'},email,authorize,undefined,now));
 }
});
test('actual provider requests ground relative dates without changing records or conversation',async()=>{
 const reviewed=[{scope:'fitness',context:{date:'2026-12-11',endDate:'2026-12-18',rows:[]}}];
 const fetchImpl=async(_url,opt)=>{
  const body=JSON.parse(opt.body),input=JSON.parse(body.input);
  assert.equal(input.deviceLocalToday,localToday);
  assert.deepEqual(input.conversation,messages);
  assert.match(body.instructions,/not the selected record date/);
  if(input.reviewedContexts)assert.deepEqual(input.reviewedContexts,reviewed);
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'December 18'}]}]})};
 };
 const options={localToday,apiKey:'fake',fetchImpl};
 await requestGeneralChat(messages,options);
 await requestContextual(reviewed,messages,options);
 await requestContinue({receipt:receipt.receipt,messages},options);
});
