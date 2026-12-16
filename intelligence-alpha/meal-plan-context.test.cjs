'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeMealContextPreview,fieldsFor,buildMealContext,digest,verifyMealContext}=require('./meal-plan-context.cjs');
const {authorizeMealPlan,buildMealPlanRequest,requestMealPlan}=require('./meal-plan-provider.cjs');
const today='2026-12-15',date='2026-12-16',now=Date.parse(today+'T18:00:00Z'),email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const selection={date,today,mealTypes:['Breakfast','Lunch','Dinner'],scopes:['library','history','schedule']};
const library={privateId:{name:'Chicken rice bowl',mealType:'Dinner',calories:765,protein:49,notes:'PRIVATE notes',recipe:{servings:2,portion:1,ingredients:[{name:'Chicken',quantity:123,unit:'g'},{name:'Brown rice',quantity:456,unit:'g'},{name:'person@example.invalid',quantity:1}],instructions:'PRIVATE instructions'}},untyped:{name:'Greek yogurt'},hidden:{name:'person@example.invalid'},breakfast:{name:'Egg toast',mealType:'Breakfast'}};
const planner={mealLibrary:library,mealEntries:{'2026-12-15|0':{name:'Oatmeal',status:'eaten',calories:332,notes:'PRIVATE'},'2026-12-15|1':{name:'Not logged',status:'planned'},'2026-12-14|extra-12345678-1234-4234-9234-123456789abc':{name:'Taco bowl',mealType:'Dinner',status:'eaten'},'2026-12-01|2':{name:'Too old',status:'eaten'},'2026-12-16|3':{name:'Pasta dinner',status:'planned'},'2026-12-16|0':{name:'Saved breakfast',status:'eaten'},'2026-12-17|3':{name:'Future other',status:'planned'}},goals:{secret:'PRIVATE'},healthSnapshot:{secret:'PRIVATE'},mealLibraryLayout:{secret:'PRIVATE'}};
test('owner-only preview, exact meal slots/date/scopes and minimal masks',()=>{
 assert.deepEqual(authorizeMealContextPreview(auth,{...selection,review:true},email,now),selection);
 for(const bad of [{...selection,review:false},{...selection,review:true,uid:'other'},{...selection,scopes:['health'],review:true},{...selection,scopes:['library','library'],review:true},{...selection,date:'2026-12-14',review:true}])assert.throws(()=>authorizeMealContextPreview(auth,bad,email,now));
 assert.throws(()=>authorizeMealContextPreview(null,{...selection,review:true},email,now),{code:'unauthenticated'});
 assert.deepEqual(fieldsFor(['library']),['data.mealLibrary']);assert.deepEqual(fieldsFor(['history','schedule']),['data.mealEntries']);assert.deepEqual(fieldsFor(selection.scopes),['data.mealLibrary','data.mealEntries']);
});
test('reduced context has saved names/ingredients, eaten history and selected-day statuses, but no native data, nutritional values or directions',()=>{
 const c=buildMealContext(planner,selection),s=JSON.stringify(c);
 for(const name of ['Chicken rice bowl','Brown rice','Egg toast','Greek yogurt','Type not specified','Oatmeal','Taco bowl','Pasta dinner · planned','Saved breakfast · logged'])assert.ok(s.includes(name),name);
 for(const name of ['PRIVATE','person@example.invalid','privateId','Not logged','Too old','Future other','765','332','quantity','123,','456'])assert.ok(!s.includes(name),name);
 assert.equal(c.groups.length,3);assert.ok(!JSON.stringify(c.groups[1]).includes('Pasta dinner'));assert.ok(!JSON.stringify(c.groups[2]).includes('Oatmeal'));
 assert.equal(c.groups[0].rows[0].label,'Chicken rice bowl');
 assert.equal(c.groups[0].rows.at(-1).label,'Greek yogurt');
 const libraryOnly=buildMealContext(planner,{...selection,scopes:['library']});assert.equal(libraryOnly.groups.length,1);assert.ok(!JSON.stringify(libraryOnly).includes('Taco bowl'));
});
test('digest binds date, slots, scoped data and statuses; unrelated fields and omitted nutrition values do not change it',()=>{
 const before=buildMealContext(planner,selection),hash=digest(before),changed=structuredClone(planner);
 changed.mealLibrary.privateId.calories=500;changed.mealLibrary.privateId.notes='changed';changed.goals={};
 assert.equal(digest(buildMealContext(changed,selection)),hash);
 changed.mealLibrary.privateId.recipe.ingredients[0].name='Turkey';assert.throws(()=>verifyMealContext(buildMealContext(changed,selection),hash),{code:'failed-precondition'});
 assert.throws(()=>verifyMealContext(buildMealContext(planner,{...selection,date:'2026-12-17'}),hash),{code:'failed-precondition'});
 assert.throws(()=>verifyMealContext(buildMealContext(planner,{...selection,mealTypes:['Dinner']}),hash),{code:'failed-precondition'});
 assert.equal(verifyMealContext(before,hash),before);
});
test('provider input only contains typed request, selected date/types, and approved reduced record context',async()=>{
 const c=buildMealContext(planner,selection),data={...selection,message:'Plan meals based on my saved meals',consent:'daily-meal-context-v1',digest:digest(c)};
 const payload=authorizeMealPlan(auth,data,email,now);
 for(const bad of [{...data,context:planner},{...data,digest:'fake'},{...data,scopes:[]},{...data,consent:'daily-meal-plan-v1'},{...data,message:'Make a calorie deficit diet'}])assert.throws(()=>authorizeMealPlan(auth,bad,email,now));
 const body=buildMealPlanRequest(payload,undefined,c);
 assert.deepEqual(JSON.parse(body.input),{request:data.message,date,mealTypes:data.mealTypes,reviewedMeals:c});assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.ok(!body.input.includes(data.digest));assert.ok(!body.input.includes('PRIVATE'));
 // End-to-end adapter forwards approved context, not arbitrary fields; output still validates exact drafted slots.
 const recipe={servings:1,portion:1,ingredients:[{name:'Oats',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook oats.'};
 const result=await requestMealPlan(payload,{context:c,now,apiKey:'fake-key',fetchImpl:async(url,o)=>{
  assert.deepEqual(JSON.parse(JSON.parse(o.body).input).reviewedMeals,c);
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({kind:'plan',meals:selection.mealTypes.map(mealType=>({mealType,name:'New recipe',recipe}))})}]}]})};
 }});
 assert.equal(result.result.command.type,'plan_meals');
});
test('meal context volume is bounded even when library and dated entries are large',()=>{
 const p={mealLibrary:Object.fromEntries(Array.from({length:100},(_,i)=>['id'+i,{name:'Meal '+i,recipe:{ingredients:Array.from({length:20},(_,j)=>({name:'ingredient '+j}))}}])),mealEntries:{}};
 for(let i=0;i<50;i++){
  const id=String(i).padStart(12,'0'),slot='extra-12345678-1234-4234-9234-'+id;
  p.mealEntries[today+'|'+slot]={name:'Logged '+i,status:'eaten'};
  p.mealEntries[date+'|'+slot]={name:'Planned '+i,status:'planned'};
 }
 const c=buildMealContext(p,selection);
 assert.deepEqual(c.groups.map(g=>g.rows.length),[30,24,16]);assert.ok(!JSON.stringify(c).includes('ingredient 8'));assert.ok(JSON.stringify(c).length<12000);
});
test('saved meal reuse is limited to uniquely named, untruncated reviewed library rows',()=>{
 const {parseMealPlan}=require('./meal-plan-provider.cjs');
 const c=buildMealContext(planner,selection),data={...selection,mealTypes:['Dinner'],mode:'replace',message:'Suggest a replacement dinner',consent:'daily-meal-context-v1',digest:digest(c)};
 const chosen=authorizeMealPlan(auth,data,email,now);
 const row=c.groups[0].rows.find(r=>r.label==='Chicken rice bowl');assert.equal(row.reuse,true);assert.match(row.value,/Saved copy available/);
 const v={kind:'plan',meals:[{mealType:'Dinner',savedMeal:'Chicken rice bowl'}]};
 assert.deepEqual(parseMealPlan(JSON.stringify(v),chosen,now,c).command,{type:'replace_planned_meals',date,today,meals:v.meals});
 assert.throws(()=>parseMealPlan(JSON.stringify(v),chosen,now,null),{code:'invalid-plan'});
 for(const meal of [{mealType:'Dinner',savedMeal:'Invented meal'},{...v.meals[0],calories:500},{...v.meals[0],recipe:{}}])assert.throws(()=>parseMealPlan(JSON.stringify({kind:'plan',meals:[meal]}),chosen,now,c),{code:'invalid-plan'});
 const duplicate=structuredClone(planner);duplicate.mealLibrary.other={name:'chicken rice bowl',recipe:{ingredients:[]}};
 const ambiguous=buildMealContext(duplicate,selection);assert.equal(ambiguous.groups[0].rows.find(r=>r.label==='Chicken rice bowl').reuse,false);assert.throws(()=>parseMealPlan(JSON.stringify(v),chosen,now,ambiguous),{code:'invalid-plan'});
 const differentMode=buildMealContext(planner,{...selection,mode:'replace'});assert.throws(()=>verifyMealContext(differentMode,digest(c)),{code:'failed-precondition'});
 assert.throws(()=>authorizeMealPlan(auth,{...data,mode:'overwrite'},email,now));
 assert.deepEqual(authorizeMealContextPreview(auth,{...selection,mode:'replace',review:true},email,now),{...selection,mode:'replace'});
});
