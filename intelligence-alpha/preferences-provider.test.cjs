'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeWithPreferences,validatePreferences,addPreferences,categoriesForScopes}=require('./preferences-provider.cjs');
const {authorizeGeneralChat,requestGeneralChat}=require('./general-chat-provider.cjs');
const {authorizedContextChat,requestContextual}=require('./contextual-provider.cjs');
const {authorizeWorkoutPlan,requestWorkoutPlan}=require('./workout-plan-provider.cjs');
const {authorizeMealPlan,requestMealPlan}=require('./meal-plan-provider.cjs');
const {authorizeContinue,requestContinue,authorizeRefine,requestRefine}=require('./continuity-provider.cjs');
const email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const general={category:'general',text:'Keep answers concise'},fitness={category:'fitness',text:'Prefer supersets and a short warm-up'},nutrition={category:'nutrition',text:'Quick dinners and simple ingredients'},life={category:'life',text:'Batch chores on weekends'};
const envelope=items=>({consent:'preferences-v1',items});
const today='2026-12-16',now=Date.parse(today+'T12:00:00Z'),messages=[{role:'user',text:'Should I use dumbbells?'}],chat={consent:'general-chat-v1',messages};
const exercise={name:'Bench press',block:'Lift',sets:3,reps:'10 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:''};
const recipe={servings:2,portion:1,ingredients:[{name:'Rice',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook and serve.'};
const workout={kind:'plan',title:'Push',exercises:[exercise]},meal={kind:'plan',meals:[{mealType:'Dinner',name:'Rice bowl',recipe}]};
const mock=(items,response)=>async(_url,opts)=>{
 const body=JSON.parse(opts.body),input=JSON.parse(body.input);
 assert.deepEqual(input.userPreferences,items);assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.match(body.instructions,/background preferences/);assert.match(body.instructions,/safety rules take priority/);assert.match(body.instructions,/Do not claim to have saved/);
 return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:typeof response==='string'?response:JSON.stringify(response)}]}]})};
};
test('optional preference envelope requires verified owner, exact explicit consent and legacy flow authorization',()=>{
 assert.deepEqual(authorizeWithPreferences(auth,chat,email,authorizeGeneralChat),{payload:messages,preferences:[]});
 assert.deepEqual(authorizeWithPreferences(auth,{...chat,preferences:envelope([general,fitness])},email,authorizeGeneralChat),{payload:messages,preferences:[general,fitness]});
 for(const a of [null,{...auth,token:{...auth.token,email:'other@example.invalid'}},{...auth,token:{...auth.token,email_verified:false}}])assert.throws(()=>authorizeWithPreferences(a,{...chat,preferences:envelope([fitness])},email,authorizeGeneralChat));
 for(const data of [{...chat,preferences:[fitness]},{...chat,preferences:{consent:'wrong',items:[fitness]}},{...chat,preferences:{...envelope([fitness]),uid:'other'}},{...chat,preferences:envelope([])},{...chat,preferences:envelope([fitness]),planner:{}},{...chat,consent:'wrong',preferences:envelope([fitness])}])assert.throws(()=>authorizeWithPreferences(auth,data,email,authorizeGeneralChat));
});
test('preference input rejects out-of-scope, unsafe, sensitive, duplicate and excessive values',()=>{
 assert.deepEqual(categoriesForScopes(['activity','life']),['general','fitness','life']);
 assert.deepEqual(validatePreferences([general,fitness,nutrition,life]),[general,fitness,nutrition,life]);
 for(const items of [[fitness,fitness],[{...fitness,uid:'other'}],[{category:'unknown',text:'Test'}],[{...fitness,text:'x'.repeat(241)}],[{...fitness,text:'test@example.invalid'}],[{...fitness,text:'https://example.invalid'}],[{...fitness,text:'Eat 500 calories per day'}],[{...fitness,text:'Use my API key'}],[{...nutrition,text:'A fasting plan'}],Array.from({length:5},(_,i)=>({category:'fitness',text:'Preference '+i})),Array.from({length:13},(_,i)=>({category:['general','fitness','nutrition','life'][i%4],text:'Preference '+i}))])assert.throws(()=>validatePreferences(items));
 assert.throws(()=>validatePreferences([nutrition],['fitness']));
 assert.throws(()=>authorizeWithPreferences(auth,{...chat,preferences:envelope([nutrition])},email,authorizeGeneralChat,['fitness']));
});
test('preference input is separate from explicit instructions and does not alter no-memory requests',()=>{
 const base={model:'example',instructions:'Safe instructions',input:JSON.stringify({request:'Make a plan'}),store:false};
 assert.strictEqual(addPreferences(base,[]),base);
 const withMem=addPreferences(base,[fitness],['fitness']);assert.deepEqual(JSON.parse(withMem.input),{request:'Make a plan',userPreferences:[fitness]});assert.equal(withMem.store,false);assert.equal(withMem.tools,undefined);assert.equal(base.instructions,'Safe instructions');
});
test('general, reviewed context and prior-confirmation chat receive only consented relevant preferences and stay read-only',async()=>{
 const g=authorizeWithPreferences(auth,{...chat,preferences:envelope([general,fitness])},email,authorizeGeneralChat);
 assert.equal((await requestGeneralChat(g.payload,{apiKey:'fake',preferences:g.preferences,fetchImpl:mock([general,fitness],'Dumbbells are an option.')})).mode,'live-general-chat');
 const contextInput={consent:'context-chat-v1',scopes:['fitness'],date:today,digests:{fitness:'a'.repeat(64)},messages};
 assert.throws(()=>authorizeWithPreferences(auth,{...contextInput,preferences:envelope([nutrition])},email,authorizedContextChat,p=>categoriesForScopes(p.scopes)));
 const reviewed=authorizeWithPreferences(auth,{...contextInput,preferences:envelope([general,fitness])},email,authorizedContextChat,p=>categoriesForScopes(p.scopes));
 assert.equal((await requestContextual([{scope:'fitness',context:{rows:[]}}],reviewed.payload.messages,{apiKey:'fake',preferences:reviewed.preferences,fetchImpl:mock([general,fitness],'A useful alternative.')})).mode,'live-contextual');
 const c=authorizeWithPreferences(auth,{consent:'receipt-chat-v1',receipt:'Planned workout: Push',messages,preferences:envelope([fitness])},email,authorizeContinue);
 assert.equal((await requestContinue(c.payload,{apiKey:'fake',preferences:c.preferences,fetchImpl:mock([fitness],'A useful alternative.')})).mode,'live-receipt-chat');
});
test('workout, meal and refinement requests use only domain preference and preserve strict native draft parser',async()=>{
 const wt={consent:'workout-plan-v1',message:'Plan a push workout',date:today,today,mode:'create'};
 const mt={consent:'daily-meal-plan-v1',message:'Plan dinner',date:today,today,mealTypes:['Dinner']};
 const wAuth=(a,d,e)=>authorizeWorkoutPlan(a,d,e,now),mAuth=(a,d,e)=>authorizeMealPlan(a,d,e,now);
 const w=authorizeWithPreferences(auth,{...wt,preferences:envelope([fitness])},email,wAuth,['fitness']);
 const m=authorizeWithPreferences(auth,{...mt,preferences:envelope([nutrition])},email,mAuth,['nutrition']);
 assert.throws(()=>authorizeWithPreferences(auth,{...wt,preferences:envelope([nutrition])},email,wAuth,['fitness']));
 assert.throws(()=>authorizeWithPreferences(auth,{...mt,preferences:envelope([fitness])},email,mAuth,['nutrition']));
 const wr=await requestWorkoutPlan(w.payload,{apiKey:'fake',preferences:w.preferences,fetchImpl:mock([fitness],workout),now});assert.equal(wr.result.command.type,'plan_workout');assert.equal(wr.result.command.date,today);
 const mr=await requestMealPlan(m.payload,{apiKey:'fake',preferences:m.preferences,fetchImpl:mock([nutrition],meal),now});assert.equal(mr.result.command.type,'plan_meals');assert.equal(mr.result.command.date,today);
 const ref={consent:'refine-plan-v1',message:'Use a different ingredient',originalRequest:'Plan dinner',draft:mr.result.command,preferences:envelope([nutrition])};
 const r=authorizeWithPreferences(auth,ref,email,(a,d,e)=>authorizeRefine(a,d,e,now),p=>[p.workout?'fitness':'nutrition']);
 const revised=await requestRefine(r.payload,{apiKey:'fake',preferences:r.preferences,fetchImpl:mock([nutrition],meal),now});assert.equal(revised.mode,'refined-plan-draft');assert.equal(revised.result.command.date,today);
 await assert.rejects(requestMealPlan(m.payload,{apiKey:'fake',preferences:m.preferences,fetchImpl:mock([nutrition],{...meal,write:true}),now}));
});
