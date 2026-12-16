'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {explicitHandoff,authorizeHandoff,buildHandoffRequest,parseHandoff,requestHandoff}=require('./handoff-provider.cjs');
const today='2026-12-16',now=Date.parse(today+'T18:00:00Z'),email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const messages=[{role:'user',text:'Should I swap Bench press for Dumbbell bench press?'},{role:'assistant',text:'Dumbbell bench press is a reasonable alternative if you prefer independent arm motion.'},{role:'user',text:"Okay, let's make that change."}];
const data={consent:'conversation-handoff-v1',today,lane:'general',anchorDate:null,messages};
const payload=authorizeHandoff(auth,data,email,now);
const swap={kind:'action',command:{type:'swap_exercise',exercise:'Bench press',replacement:'Dumbbell bench press',date:today}};
test('explicit implementation request is required; ordinary agreement and advice cannot authorize handoff',()=>{
 for(const q of ["Okay, let's make that change","Let's do it","Could you switch to that?","Go with the second option","Add that to my groceries"])assert.equal(explicitHandoff(q),true,q);
 for(const q of ["Sounds good","Yes","I like that","Should I swap that?","What do you think?","Tell me more"])assert.equal(explicitHandoff(q),false,q);
 assert.deepEqual(payload,{today,lane:'general',anchorDate:null,messages});
 for(const d of [{...data,consent:'general-chat-v1'},{...data,planner:{}},{...data,anchorDate:today},{...data,messages:[messages.at(-1)]},{...data,messages:[...messages.slice(0,2),{role:'user',text:'Sounds good'}]}])assert.throws(()=>authorizeHandoff(auth,d,email,now));
 assert.throws(()=>authorizeHandoff(null,data,email,now),{code:'unauthenticated'});
 assert.throws(()=>authorizeHandoff(auth,{...data,lane:'context',anchorDate:'2026-01-01'},email,now));
});
test('handoff model has only active conversation and reviewed date, no records, tools or storage',()=>{
 const request=buildHandoffRequest(payload);
 assert.deepEqual(JSON.parse(request.input),{today,lane:'general',reviewedDate:null,conversation:messages});
 assert.equal(request.tools,undefined);assert.equal(request.store,false);assert.match(request.instructions,/FINAL user message/);assert.match(request.instructions,/No log, unlog, delete/);
});
test('grounded swap is converted to existing closed command, impossible names and unmentioned dates clarify',()=>{
 const r=parseHandoff(JSON.stringify(swap),payload,now);
 assert.deepEqual(r,{kind:'action',command:{...swap.command,today}});
 assert.deepEqual(parseHandoff(JSON.stringify({...swap,command:{...swap.command,replacement:'Invented exercise'}}),payload,now),{kind:'clarify',reason:'target'});
 assert.deepEqual(parseHandoff(JSON.stringify({...swap,command:{...swap.command,date:'2026-12-19'}}),payload,now),{kind:'clarify',reason:'date'});
 const tomorrow={...payload,messages:[...messages.slice(0,2),{role:'user',text:"Let's make that change tomorrow"}]};
 assert.equal(parseHandoff(JSON.stringify({...swap,command:{...swap.command,date:'2026-12-17'}}),tomorrow,now).kind,'action');
 assert.deepEqual(parseHandoff(JSON.stringify(swap),tomorrow,now),{kind:'clarify',reason:'date'});
 const reviewed={...payload,lane:'context',anchorDate:today};assert.equal(parseHandoff(JSON.stringify(swap),reviewed,now).kind,'action');
 for(const v of [{...swap,command:{...swap.command,path:['users','other']}},{kind:'action',command:{type:'remove_planned_meal',target:'Dinner',date:today}},{kind:'action',command:{type:'log_meal',target:'Dinner',date:today}},{kind:'action',command:{type:'log_workout_set',exercise:'Bench press',setNumber:1,actuals:null,date:today}},{kind:'action',command:{...swap.command,today}}])assert.throws(()=>parseHandoff(JSON.stringify(v),payload,now),{code:'invalid-intent'});
});
test('saved meal action requires a discussed saved meal, ambiguous or conversational intent never becomes a write',()=>{
 const mealPayload={...payload,messages:[{role:'user',text:'Should I swap dinner for chicken rice bowl?'},{role:'assistant',text:'Chicken rice bowl is another option.'},messages[2]]};
 const v={kind:'action',command:{type:'swap_planned_meal',target:'Dinner',replacement:'chicken rice bowl',date:today}};
 assert.deepEqual(parseHandoff(JSON.stringify(v),mealPayload,now),{kind:'clarify',reason:'replacement'});
 mealPayload.messages[1].text='Chicken rice bowl is a saved meal in your meal library.';
 assert.equal(parseHandoff(JSON.stringify(v),mealPayload,now).kind,'action');
 for(const kind of [{kind:'clarify',reason:'multiple_actions'},{kind:'conversation'}])assert.deepEqual(parseHandoff(JSON.stringify(kind),payload,now),kind);
});
test('discussed prescription quantities and plan requests are bounded, no invented settings or direct recipe writes',()=>{
 const p={...payload,messages:[{role:'user',text:'Should I do 3 sets of Bench press?'},{role:'assistant',text:'Three sets of 10 reps is an option.'},messages[2]]};
 const v={kind:'action',command:{type:'edit_exercise_prescription',exercise:'Bench press',changes:{sets:3,target:'10 reps'},date:today}};
 assert.equal(parseHandoff(JSON.stringify(v),p,now).kind,'action');
 assert.deepEqual(parseHandoff(JSON.stringify({...v,command:{...v.command,changes:{sets:12}}}),p,now),{kind:'clarify',reason:'unclear'});
 const planPayload={...payload,messages:[{role:'user',text:'What would a 45-minute push workout with dumbbells look like?'},{role:'assistant',text:'A 45-minute push session could include dumbbell pressing.'},{role:'user',text:"Let's plan that"}]};
 const plan={kind:'workout_plan_request',date:today,mode:'create',request:'Generate a 45-minute push workout with dumbbells'};
 assert.deepEqual(parseHandoff(JSON.stringify(plan),planPayload,now),plan);
 assert.deepEqual(parseHandoff(JSON.stringify({...plan,request:'Generate a 90-minute push workout'}),planPayload,now),{kind:'clarify',reason:'unclear'});
 assert.throws(()=>parseHandoff(JSON.stringify({...plan,request:'Contact test@example.invalid'}),planPayload,now),{code:'invalid-intent'});
});
test('resolver makes one provider request and returns only a validated proposed intent',async()=>{
 let count=0;const result=await requestHandoff(payload,{now,apiKey:'fake',fetchImpl:async(url,o)=>{
  count++;assert.equal(url,'https://api.openai.com/v1/responses');assert.deepEqual(JSON.parse(JSON.parse(o.body).input).conversation,messages);
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(swap)}]}]})};
 }});
 assert.equal(count,1);assert.equal(result.mode,'conversation-handoff');assert.equal(result.result.command.type,'swap_exercise');
});

test('consented receipt continuation grounds a new proposed change without treating receipt as live data or consent',()=>{
 const input={...data,lane:'continuation',receipt:'Planned workout: Bench press · '+today,messages:[{role:'user',text:'What would you swap that for?'},{role:'assistant',text:'Dumbbell bench press would be an option.'},{role:'user',text:"Let's make that change"}]};
 const p=authorizeHandoff(auth,input,email,now);
 assert.equal(JSON.parse(buildHandoffRequest(p).input).priorConfirmedChange,input.receipt);
 assert.equal(parseHandoff(JSON.stringify(swap),p,now).kind,'action');
 assert.throws(()=>authorizeHandoff(auth,{...input,lane:'general'},email,now));
 assert.throws(()=>authorizeHandoff(auth,{...input,receipt:'private@example.invalid'},email,now));
 assert.throws(()=>authorizeHandoff(auth,{...input,messages:[...input.messages.slice(0,2),{role:'user',text:'Sounds good'}]},email,now));
});
