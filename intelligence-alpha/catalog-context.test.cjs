'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {LOOKUP_SCOPES,buildLookup}=require('./catalog-context.cjs');
const {authorizedReview,authorizedContextChat,fieldsForScopes,buildReviewedContexts,verifyContextGroup,buildContextualRequest}=require('./contextual-provider.cjs');
const date=new Date().toISOString().slice(0,10),auth={uid:'fixture',token:{email:'tester@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}},email=auth.token.email;
const planner={
 mealLibrary:Object.fromEntries([...Array.from({length:100},(_,i)=>['id-'+i,{name:'Breakfast '+i,notes:'HIDDEN NOTES'}]),['target',{name:'Chipotle Chicken Rice Bowl',calories:650,protein:42,recipe:{ingredients:[{name:'Rice',quantity:3}],instructions:'HIDDEN RECIPE'},notes:'HIDDEN NOTES'}]]),
 groceries:[{id:'milk',name:'Milk',qty:'1 gallon',checked:false},{id:'rice',name:'Rice',checked:true}],
 customLists:{packing:{id:'packing',name:'Packing',type:'checklist'},archived:{id:'archived',name:'Archived',type:'checklist',archived:true}},
 customListEntries:{a:{listId:'packing',name:'Passport',done:false,notes:'HIDDEN NOTES'},b:{listId:'archived',name:'Hidden entry',done:false}},
 alphaStorage:{'basecamp-v6-fitness-library-v1':JSON.stringify([{id:'secret-id',name:'Push Day',exercises:[{name:'Bench press',notes:'HIDDEN NOTES'}]}]),'basecamp-v6-exercise-catalog-v1':JSON.stringify([{name:'Barbell bench press',equipment:'Barbell',aliases:['Flat bench'],notes:'HIDDEN NOTES'}]),'unrelated':'HIDDEN STORAGE'},
 workoutTemplates:{Monday:{title:'Monday Push',exercises:[{name:'Push-up'}]}},performanceGoals:{a:{exerciseName:'Bench press',kind:'weight_reps',target:225,qualifier:4,unit:'kg'},b:{exerciseName:'Archived goal',kind:'reps',target:10,archived:true}},
 preferences:{basecampSetup:{version:1,choices:{location:'gym',focus:['fitness','nutrition'],approach:'vegetarian',fitnessNote:'HIDDEN PROFILE',duration:'45'}},basecampPrivateProfile:{version:1,ageYears:30,heightCm:175,weightKg:78,gender:'man'},other:'HIDDEN OTHER'},privateNotes:'HIDDEN PRIVATE'
};
const lookup=(scope,q,p=planner)=>buildLookup(p,scope,date,undefined,q);
test('search all saved meals beyond first page, returns relevant recorded fields only; no guessed macros',()=>{
 const c=lookup('meal_library','Find chicken rice bowl in my meal library');assert.equal(c.rows.length,1);assert.equal(c.rows[0].label,'Chipotle Chicken Rice Bowl');
 assert.match(c.rows[0].value,/650 kcal.*42 g protein/);assert.doesNotMatch(JSON.stringify(c),/HIDDEN|target|quantity/);assert.ok(c.limitations.some(x=>x.includes('101 total')));
 const no=lookup('meal_library','Find salmon in my meal library');assert.match(no.rows[0].value,/No shareable/);assert.doesNotMatch(JSON.stringify(no),/Chipotle/);
 const all=lookup('meal_library','Show my saved meals');assert.equal(all.rows.length,30);assert.ok(all.limitations.some(x=>x.includes('30 of 101')));
});
test('scoped list search distinguishes grocery checks, named custom list and archived entries',()=>{
 const grocery=lookup('lists','What is on my grocery list?');assert.deepEqual(grocery.rows.map(r=>r.label),['Milk','Rice']);assert.match(grocery.rows[0].value,/pending/);assert.match(grocery.rows[1].value,/checked/);
 const custom=lookup('lists','Show my packing list');assert.deepEqual(new Set(custom.rows.map(r=>r.label)),new Set(['Passport','Packing']));assert.doesNotMatch(JSON.stringify(custom),/HIDDEN|Archived|Milk/);
});
test('saved training templates and exercise catalog search use synchronized library keys, only relevant labels and aliases',()=>{
 const template=lookup('training_library','Show my saved workout templates');assert.ok(template.rows.some(r=>r.label==='Push Day'));assert.ok(template.rows.some(r=>r.label==='Monday Push'));
 const exercise=lookup('training_library','Find flat bench in my exercise library');assert.equal(exercise.rows[0].label,'Barbell bench press');assert.doesNotMatch(JSON.stringify(exercise),/HIDDEN|secret-id/);
});
test('profile is opt-in, body values selected individually, no notes or unrelated domains; exercise goals use canonical units',()=>{
 const profile=lookup('profile','What is my age?');assert.deepEqual(profile.rows,[{label:'Age',value:'30 years'}]);
 const tall=lookup('profile','How tall am I?');assert.deepEqual(tall.rows,[{label:'Height',value:'175 cm'}]);
 const preferences=lookup('profile','What are my nutrition preferences?');assert.match(JSON.stringify(preferences),/vegetarian/);assert.doesNotMatch(JSON.stringify(preferences),/HIDDEN|78 kg|175 cm|30 years|Training location/);
 const goal=lookup('performance_goals','What is my bench press goal?');assert.equal(goal.rows[0].label,'Bench press');assert.match(goal.rows[0].value,/225 lb.*minimum 4 reps/);assert.doesNotMatch(JSON.stringify(goal),/Archived goal/);
});
test('lookup request requires exact consent and new scopes, query-bound proof and authenticated account; unselected data never forwarded',()=>{
 const q='Show my saved meals',selection={scopes:['meal_library'],date,lookup:q,review:true};assert.deepEqual(authorizedReview(auth,selection,email),{scopes:['meal_library'],date,lookup:q});
 for(const bad of [{...selection,lookup:undefined},{...selection,lookup:'me@example.invalid'},{...selection,uid:'other'},{...selection,scopes:['nutrition']},{...selection,scopes:['all']}])assert.throws(()=>authorizedReview(auth,bad,email));
 assert.throws(()=>authorizedReview(null,selection,email));
 assert.deepEqual(fieldsForScopes(['meal_library']),['data.mealLibrary']);assert.deepEqual(fieldsForScopes(['training_library']),LOOKUP_SCOPES.training_library.fields);assert.ok(!fieldsForScopes(['profile']).includes('data.preferences'));
 const review=buildReviewedContexts(planner,['meal_library'],date,undefined,q),payload={scopes:['meal_library'],date,lookup:q,consent:'context-chat-v1',digests:{meal_library:review[0].digest},messages:[{role:'user',text:q}]};
 assert.equal(authorizedContextChat(auth,payload,email).lookup,q);
 assert.throws(()=>authorizedContextChat(auth,{...payload,lookup:'Show my grocery list'},email),{code:'failed-precondition'});
 const stale=buildReviewedContexts(planner,['meal_library'],date,undefined,'List saved meals');assert.throws(()=>verifyContextGroup(stale,payload.digests),{code:'failed-precondition'});
 const context=verifyContextGroup(review,payload.digests),provider=buildContextualRequest(context,payload.messages);assert.doesNotMatch(provider.input,/HIDDEN|Passport|Barbell bench|175 cm|78 kg/);assert.equal(provider.store,false);assert.equal(provider.tools,undefined);
});
test('non-catalog contexts and automations retain their original explicit scope mask',()=>{
 const {SCOPES}=require('./awareness-provider.cjs');assert.deepEqual(Object.keys(SCOPES),['fitness','nutrition','activity','life','goals']);
 const contexts=buildReviewedContexts(planner,['nutrition'],date);assert.doesNotMatch(JSON.stringify(contexts),/Chipotle|Passport|78 kg/);
});

