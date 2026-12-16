'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeIntent,buildIntentRequest,parseIntent,requestIntent}=require('./intent-provider.cjs');
const today='2026-12-15',now=Date.parse(today+'T18:00:00Z'),email='tester@example.invalid';
const auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const payload={message:'i had an afternoon snack of a wendys spicy chicken sandwhich and medium fries',today,consent:'intent-route-v1'};
const parse=x=>parseIntent(JSON.stringify(x),today,now);
test('intent requires owner, exact consent and a valid current date; rejects sensitive input',()=>{
 assert.deepEqual(authorizeIntent(auth,payload,email,now),{message:payload.message,today});
 for(const data of [{...payload,consent:'no'},{...payload,uid:'owner'},{...payload,today:'2025-02-01'},{...payload,message:'a@example.invalid'},{...payload,message:'https://example.invalid'},Object.assign(Object.create({today}),{message:payload.message,consent:payload.consent})])assert.throws(()=>authorizeIntent(auth,data,email,now));
 assert.throws(()=>authorizeIntent(null,payload,email,now));
});
test('intent request sends only consented message/date; no tools or stored response',()=>{
 const body=buildIntentRequest({message:payload.message,today,uid:'owner',planner:{secret:true}});
 assert.deepEqual(JSON.parse(body.input),{message:payload.message,today});assert.equal(body.store,false);assert.equal(body.tools,undefined);
});
test('strict closed command schema validates supported actions and explicit described meals',()=>{
 assert.deepEqual(parse({kind:'action',command:{type:'complete_habit',title:'Stretch'}}),{kind:'action',command:{type:'complete_habit',title:'Stretch',today}});
 const result=parse({kind:'described_meal',name:'wendys spicy chicken sandwhich and medium fries',mealType:'Afternoon snack',date:today});
 assert.equal(result.command.mealType,'Afternoon snack');assert.equal(result.command.nutrition,null);assert.equal(result.command.keepPlanned,false);assert.equal(result.command.saveToLibrary,false);
 assert.equal(parse({kind:'described_meal',name:'burrito',mealType:'',date:today}).command.mealType,'');
 assert.deepEqual(parse({kind:'unlog_last_meal'}),{kind:'unlog_last_meal'});
 assert.deepEqual(parse({kind:'unsupported',domain:'fitness'}),{kind:'unsupported',domain:'fitness'});
 assert.deepEqual(parse({kind:'clarify',reason:'multiple_actions'}),{kind:'clarify',reason:'multiple_actions'});
});
test('model cannot supply extra fields, credentials, write paths, future meal logs, or new capabilities',()=>{
 for(const x of [
  {kind:'action',command:{type:'complete_task',title:'x',today}},
  {kind:'action',command:{type:'delete_workouts'}},
  {kind:'action',command:{type:'add_grocery',name:'eggs',uid:'other'}},
  {kind:'action',command:{type:'add_grocery',name:'test@example.invalid'}},
  {kind:'action',command:{type:'log_meal',target:'Lunch',date:'2026-12-16'}},
  {kind:'described_meal',name:'burrito',mealType:'Evening',date:today},
  {kind:'described_meal',name:'burrito',mealType:'Lunch',date:today,nutrition:{calories:123}},
  {kind:'question',confirm:true},{kind:'unsupported',domain:'arbitrary'}, {kind:'clarify',reason:'invented'},
 ])assert.throws(()=>parse(x),{code:'invalid-intent'});
 assert.throws(()=>parseIntent('not JSON',today,now),{code:'invalid-intent'});
});
test('provider adapter accepts only validated JSON and returns no confirmation or execution result',async()=>{
 const result=await requestIntent({message:payload.message,today},{apiKey:'fake-test-key',now,fetchImpl:async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');assert.deepEqual(JSON.parse(JSON.parse(options.body).input),{message:payload.message,today});
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({kind:'described_meal',name:'wendys spicy chicken sandwhich and medium fries',mealType:'Afternoon snack',date:today})}]}]})};
 }});
 assert.equal(result.mode,'intent-route');assert.equal(result.result.command.mealType,'Afternoon snack');assert.equal(result.result.command.nutrition,null);
});
test('intent interpreter accepts only supported native workout actions',()=>{
 const command={type:'log_workout_set',exercise:'Bench press',setNumber:1,actuals:{weight:{value:135,unit:'lb'},reps:10},date:today};
 assert.deepEqual(parse({kind:'action',command}).command,{...command,today});
 assert.throws(()=>parse({kind:'action',command:{...command,actuals:{weight:{value:135,unit:'stones'}}}}),{code:'invalid-intent'});
 assert.deepEqual(parse({kind:'action',command:{type:'finish_workout',date:today}}).command,{type:'finish_workout',date:today,today});
 assert.deepEqual(parse({kind:'action',command:{type:'swap_exercise',exercise:'Bench press',replacement:'Incline dumbbell press',date:today}}).command,{type:'swap_exercise',exercise:'Bench press',replacement:'Incline dumbbell press',date:today,today});
 assert.throws(()=>parse({kind:'action',command:{type:'delete_workout',date:today}}),{code:'invalid-intent'});
});
