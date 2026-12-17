'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,fieldsFor,createReview,confirmPlan}=require('./action-provider.cjs');
const today='2026-12-15',now=Date.parse(today+'T18:00:00Z'),id='12345678-1234-4234-9234-123456789abc',lunch=today+'|1',snack=today+'|2',dinner=today+'|3',extra=today+'|extra-12345678-1234-4234-9234-123456789abd';
const template={mealEntries:{
 [lunch]:{name:'Chicken wrap',notes:'Saved portion notes',status:'planned',calories:430,protein:35},
 [snack]:{name:'Apple',status:'planned',mealType:'Afternoon snack'},
 [dinner]:{name:'Rice bowl',status:'planned',mealType:'Dinner',protein:20,fat:12,notes:'Dinner notes'},
 [extra]:{name:'Yogurt',status:'eaten',mealType:'Morning snack',protein:15},
 '2026-12-14|1':{name:'Soup yesterday',status:'planned'},
 '2026-12-16|1':{name:'Soup tomorrow',status:'planned'}
},mealOrder:{[today]:['1','2','3',extra.split('|')[1]]},mealLibrary:{
 saved:{name:'Chicken and rice',notes:'Original notes',mealType:'Lunch',calories:620,protein:45,carbs:70,fat:20,macroSource:'label',recipe:{servings:4,portion:1,ingredients:[{name:'Rice',quantity:400,unit:'g',category:'Pantry'}],instructions:'Cook rice.'}},
 unknown:{name:'Simple soup',notes:'Homemade',mealType:'Lunch'}
}};
const cmd=(type,target,date=today)=>({type,target,date,today});
const swap={...cmd('swap_planned_meal','Dinner'),replacement:'Chicken and rice'};
const schedule={type:'schedule_library_meal',replacement:'Simple soup',mealType:'Breakfast',date:today,today};
function review(command,planner=template){return createReview(validateCommand(command,now),planner,now,id);}
function confirm(command,planner,r){return confirmPlan(r.record,id,validateCommand(command,now),planner,now+1);}
test('nutrition command schema is closed, dates bounded, future logging blocked, saved schedule types explicit',()=>{
 assert.deepEqual(validateCommand(cmd('log_meal','Lunch'),now),{type:'log_meal',date:today,today,target:'Lunch'});
 assert.equal(validateCommand(schedule,now).mealType,'Breakfast');
 assert.deepEqual(fieldsFor(swap),['data.mealEntries','data.mealLibrary']);assert.deepEqual(fieldsFor(cmd('log_meal','Lunch')),['data.mealEntries']);
 for(const bad of [{...swap,path:'users/other'},{...schedule,mealType:'snack'},{...schedule,date:'2026-12-14'},cmd('log_meal','Lunch','2026-12-16'),cmd('unlog_meal','Lunch','2026-12-16'),cmd('remove_planned_meal','Lunch','2026-12-01'),cmd('log_meal','Lunch','2026-12-99'),cmd('log_meal','abc@example.invalid')])assert.throws(()=>validateCommand(bad,now),{code:'invalid-argument'});
});
test('log planned native legacy slot by type or exact meal name; use recorded macros and status only',()=>{
 const command=cmd('log_meal','Lunch'),before=structuredClone(template),r=review(command);
 assert.deepEqual(template,before);assert.equal(r.summary.title,'Chicken wrap');assert.match(r.summary.rows[0].value,/430 kcal · 35 g protein/);assert.match(r.summary.rows[0].value,/Other values not recorded/);assert.ok(!JSON.stringify(r).includes('Saved portion notes'));
 assert.deepEqual(confirm(command,template,r).writes,[{path:['data','mealEntries',lunch,'status'],value:'eaten'}]);
 assert.equal(review(cmd('log_meal','Chicken wrap')).summary.title,'Chicken wrap');
 assert.equal(review(cmd('log_meal','Lunch','2026-12-14')).summary.title,'Soup yesterday');
 assert.throws(()=>review(cmd('log_meal','Morning snack')),{code:'already-exists'});
 const invalid=structuredClone(template);invalid.mealEntries[lunch].calories=-1;assert.throws(()=>review(command,invalid),{code:'failed-precondition'});
 assert.throws(()=>review(cmd('log_meal','Snack')),{code:'failed-precondition'});
 const duplicate=structuredClone(template);duplicate.mealEntries[today+'|extra-12345678-1234-4234-9234-123456789abe']={name:'Second wrap',mealType:'Lunch',status:'planned'};
 assert.throws(()=>review(command,duplicate),{code:'failed-precondition'});assert.equal(review(cmd('log_meal','Second wrap'),duplicate).summary.title,'Second wrap');
});
test('explicit unlog flips only eaten status; removal refuses logged history and removes only dated unlogged record',()=>{
 const unlog=cmd('unlog_meal','Morning snack'),remove=cmd('remove_planned_meal','Afternoon snack');
 const r=review(unlog);assert.deepEqual(confirm(unlog,template,r).writes,[{path:['data','mealEntries',extra,'status'],value:'planned'}]);
 assert.throws(()=>review(cmd('unlog_meal','Lunch')),{code:'already-exists'});
 const r2=review(remove);assert.deepEqual(confirm(remove,template,r2).writes,[{path:['data','mealEntries',snack],remove:true}]);
 assert.throws(()=>review(cmd('remove_planned_meal','Morning snack')),{code:'failed-precondition'});
 assert.throws(()=>review({...swap,target:'Morning snack'}),{code:'failed-precondition'});
});
test('swap keeps dated slot and destination meal type, copies only native saved fields and known macro/portion data',()=>{
 const p=structuredClone(template);p.mealLibrary.saved.arbitrary='not copied';
 const r=review(swap,p);assert.equal(r.summary.title,'Chicken and rice');assert.deepEqual(r.summary.rows[0],{label:'Replace',value:'Rice bowl'});assert.match(r.summary.rows[1].value,/620 kcal/);assert.match(r.summary.detail,/Dinner/);assert.ok(!JSON.stringify(r.record).includes('Original notes'));
 const {writes}=confirm(swap,p,r),{mealType,...savedWithoutType}=p.mealLibrary.saved;delete savedWithoutType.arbitrary;
 assert.deepEqual(writes,[{path:['data','mealEntries',dinner],value:{...savedWithoutType,mealType:'Dinner',status:'planned'}}]);
 const unknown={...swap,replacement:'Simple soup'},r2=review(unknown);assert.equal(r2.summary.rows[1].value,'Not recorded');assert.deepEqual(confirm(unknown,template,r2).writes[0].value,{name:'Simple soup',notes:'Homemade',mealType:'Dinner',status:'planned'});
 const bad=structuredClone(template);bad.mealLibrary.saved.recipe.ingredients[0].quantity=-1;assert.throws(()=>review(swap,bad),{code:'failed-precondition'});
 assert.throws(()=>review({...swap,replacement:'Missing meal'}),{code:'failed-precondition'});
 const duplicate=structuredClone(template);duplicate.mealLibrary.same={...duplicate.mealLibrary.saved};assert.throws(()=>review(swap,duplicate),{code:'failed-precondition'});
});
test('schedule saved meal only into an unused meal type, creates native extra slot without guessed nutrition or order writes',()=>{
 const r=review(schedule);assert.equal(r.summary.title,'Simple soup');assert.deepEqual(confirm(schedule,template,r).writes,[{path:['data','mealEntries',today+'|extra-'+id],value:{name:'Simple soup',notes:'Homemade',mealType:'Breakfast',status:'planned'}}]);
 assert.throws(()=>review({...schedule,mealType:'Lunch'}),{code:'already-exists'});assert.equal(review({...schedule,date:'2026-12-16',mealType:'Dinner'}).summary.title,'Simple soup');
});
test('changes to exact target, source or matching set invalidate reviewed mutations; unrelated updates preserved',()=>{
 const r=review(swap);
 for(const mutate of [p=>{p.mealEntries[dinner].status='eaten'},p=>{p.mealEntries[dinner].notes='Updated'},p=>{p.mealLibrary.saved.calories=630},p=>{delete p.mealLibrary.saved},p=>{p.mealEntries[today+'|extra-12345678-1234-4234-9234-123456789abe']={name:'Other dinner',mealType:'Dinner',status:'planned'}}]){
  const p=structuredClone(template);mutate(p);assert.throws(()=>confirm(swap,p,r),{code:'failed-precondition'});
 }
 const other=structuredClone(template);other.mealEntries[lunch].notes='Other edit';assert.deepEqual(confirm(swap,other,r).writes,confirm(swap,template,r).writes);
 const rem=cmd('remove_planned_meal','Afternoon snack'),rr=review(rem),changed=structuredClone(template);changed.mealEntries[snack].status='eaten';assert.throws(()=>confirm(rem,changed,rr),{code:'failed-precondition'});
 const sr=review(schedule),inserted=structuredClone(template);inserted.mealEntries[today+'|0']={name:'New breakfast',status:'planned'};assert.throws(()=>confirm(schedule,inserted,sr),{code:'failed-precondition'});
});
const described={type:'log_described_meal',name:"Wendy's spicy chicken sandwich and medium fries",mealType:'Dinner',date:today,today,nutrition:null,saveToLibrary:false,keepPlanned:false};
test('close meal suggestions are limited, account-local, and never silently reuse nutrition or recipes',()=>{
 const command={...described,name:'rice with chicken'},r=review(command);
 assert.equal(r.summary.mealResolution.kind,'new');
 assert.deepEqual(r.summary.mealResolution.matches.map(x=>[x.kind,x.name]),[['saved','Chicken and rice']]);
 assert.equal(confirm(command,template,r).writes[0].value.calories,undefined);
 const chosen={...command,name:r.summary.mealResolution.matches[0].name},exact=review(chosen);
 assert.equal(exact.summary.mealResolution.kind,'saved');
 assert.equal(confirm(chosen,template,exact).writes[0].value.calories,620);
 const duplicate=structuredClone(template);duplicate.mealLibrary.duplicate={...duplicate.mealLibrary.saved};
 assert.deepEqual(review(command,duplicate).summary.mealResolution.matches,[]);
 const planned={...command,name:'bowl of rice and chicken'};
 assert.ok(review(planned).summary.mealResolution.matches.some(x=>x.kind==='planned'&&x.name==='Rice bowl'));
 assert.deepEqual(review({...command,name:'Tomato stew'}).summary.mealResolution.matches,[]);
});
test('restaurant reference is preview-only until selected and values remain estimates',()=>{
 const command={...described,name:'spicy chicken sandwich and medium fry from chik fil a'},r=review(command);
 assert.equal(r.summary.mealResolution.reference.nutrition.calories,870);
 assert.equal(confirm(command,template,r).writes[0].value.calories,undefined);
 const filled={...command,nutrition:r.summary.mealResolution.reference.nutrition},next=review(filled);
 assert.ok(next.summary.rows.some(x=>x.value.includes('published US menu reference')));
 assert.equal(confirm(filled,template,next).writes[0].value.macroSource,'estimated');
 const ambiguous=review({...command,name:'chicken rice bowl from Chipotle'});
 assert.equal(ambiguous.summary.mealResolution.needsDetails,true);
});
test('described meal defaults to unknown nutrition, keeps combined food, replaces exactly one planned meal with explicit proof',()=>{
 const r=review(described);assert.equal(r.summary.title,"Wendy's Spicy Chicken Sandwich and Medium Fries");assert.match(r.summary.detail,/replace planned meal and log as eaten/);assert.deepEqual(r.summary.rows[0],{label:'Replace planned',value:'Rice bowl'});assert.ok(r.summary.rows.some(row=>row.value==='Not recorded'));
 assert.deepEqual(confirm(described,template,r).writes,[{path:['data','mealEntries',dinner],value:{name:"Wendy's Spicy Chicken Sandwich and Medium Fries",notes:'',mealType:'Dinner',status:'eaten'}}]);
 const keep={...described,keepPlanned:true},kr=review(keep);assert.ok(kr.summary.rows.some(row=>row.label==='Existing plan'));assert.equal(confirm(keep,template,kr).writes[0].path.at(-1),today+'|extra-'+id);
 const changed=structuredClone(template);changed.mealEntries[dinner].status='eaten';assert.throws(()=>confirm(described,changed,r),{code:'failed-precondition'});
 const duplicate=structuredClone(template);duplicate.mealEntries[dinner]={name:described.name,status:'eaten',mealType:'Dinner'};assert.throws(()=>review(described,duplicate),{code:'already-exists'});
});
test('described exact planned match logs without duplication, preserves saved nutrition, supports explicit unlog',()=>{
 const command={...described,name:'a Chicken wrap',mealType:'Lunch'},r=review(command);
 assert.match(r.summary.detail,/log existing planned meal/);assert.deepEqual(confirm(command,template,r).writes,[{path:['data','mealEntries',lunch,'status'],value:'eaten'}]);
 const after=structuredClone(template);after.mealEntries[lunch].status='eaten';const undo=cmd('unlog_meal','Chicken wrap');assert.deepEqual(confirm(undo,after,review(undo,after)).writes,[{path:['data','mealEntries',lunch,'status'],value:'planned'}]);
});
test('described meal exact library match copies known nutrition and recipe; manual/estimated values override without stale macros',()=>{
 const command={...described,name:'Chicken and rice',mealType:'Dinner'},r=review(command),value=confirm(command,template,r).writes[0].value;
 assert.equal(value.calories,620);assert.equal(value.protein,45);assert.equal(value.mealType,'Dinner');assert.equal(value.status,'eaten');assert.deepEqual(value.recipe,template.mealLibrary.saved.recipe);
 const override={...command,nutrition:{source:'estimated',calories:650,protein:40}},o=review(override),changed=confirm(override,template,o).writes[0].value;
 assert.equal(changed.calories,650);assert.equal(changed.protein,40);assert.equal(changed.carbs,undefined);assert.equal(changed.fat,undefined);assert.equal(changed.macroSource,'estimated');assert.ok(o.summary.rows.some(row=>row.value.includes('not a verified restaurant label')));
});
test('described meal can add a reusable library copy only with explicit opt-in, and exact schemas reject malformed nutrition',()=>{
 const command={...described,mealType:'Breakfast',saveToLibrary:true,nutrition:{source:'user-provided',calories:500,protein:25}},r=review(command),writes=confirm(command,template,r).writes;
 assert.deepEqual(writes.map(w=>w.path),[['data','mealEntries',today+'|extra-'+id],['data','mealLibrary',id]]);
 assert.equal(writes[0].value.status,'eaten');assert.equal(writes[1].value.status,undefined);assert.equal(writes[1].value.macroSource,'user-provided');
 assert.equal(writes[1].value.name,"Wendy's Spicy Chicken Sandwich and Medium Fries");
 for(const bad of [{...described,nutrition:{source:'label',calories:200}},{...described,nutrition:{source:'estimated',calories:-1}},{...described,nutrition:{source:'estimated',freeText:'bad'}},{...described,nutrition:{source:'estimated'}},{...described,date:'2026-12-16'},{...described,mealType:''},{...described,saveToLibrary:'yes'}])assert.throws(()=>validateCommand(bad,now),{code:'invalid-argument'});
});
const dailyRecipe={servings:2,portion:1,ingredients:[{name:'Oats',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook oats and serve warm.'};
test('polishes a newly described meal, labels incomplete-order estimates and saves the same display name in the library',()=>{
 const command={...described,name:'chipotle chicken rice bowl',saveToLibrary:true,nutrition:{source:'estimated',calories:390,protein:30}},r=review(command),writes=confirm(command,template,r).writes;
 assert.equal(r.summary.title,'Chipotle Chicken Rice Bowl');assert.equal(writes[0].value.name,r.summary.title);assert.equal(writes[1].value.name,r.summary.title);
 assert.ok(r.summary.rows.some(x=>x.value.includes('unspecified ingredients may change totals')));
 const already=structuredClone(template);already.mealLibrary.saved={name:'Chipotle Chicken Rice Bowl',calories:390,protein:30};const matched=review({...command,nutrition:null},already);assert.equal(matched.summary.mealResolution.kind,'saved');assert.equal(confirm({...command,nutrition:null},already,matched).writes.length,1);
});
const fullDay={type:'plan_meals',date:today,today,meals:['Breakfast','Lunch','Afternoon snack','Dinner','Evening snack'].map(mealType=>({mealType,name:'New '+mealType,recipe:dailyRecipe}))};
test('daily meal plan fills only empty types, preserves existing planned/logged records, and writes native recipes atomically',()=>{
 const p=structuredClone(template);p.mealEntries[lunch].status='eaten';p.prepMealChecks={[dinner]:'already prepared'};
 const before=structuredClone(p),r=review(fullDay,p);assert.deepEqual(p,before);
 assert.deepEqual(fieldsFor(fullDay),['data.mealEntries']);
 assert.deepEqual(r.summary.meals.map(x=>[x.mealType,x.kind]),[['Breakfast','add'],['Lunch','keep'],['Afternoon snack','keep'],['Dinner','keep'],['Evening snack','add']]);
 const result=confirm(fullDay,p,r);assert.equal(result.writes.length,2);assert.notEqual(result.writes[0].path[2],result.writes[1].path[2]);
 for(const w of result.writes){assert.deepEqual(w.path.slice(0,2),['data','mealEntries']);assert.match(w.path[2],/^2026-12-15\|extra-[a-f0-9-]{36}$/);assert.deepEqual(w.value.recipe,dailyRecipe);assert.equal(w.value.status,'planned');assert.equal(w.value.calories,undefined);}
 assert.ok(!JSON.stringify(r.summary).includes('already prepared'));assert.deepEqual(p,before);
});
test('daily meal plan fails closed on all filled slots, duplicate types, bad date and concurrent changes',()=>{
 const filled={...fullDay,meals:fullDay.meals.filter(m=>['Lunch','Dinner'].includes(m.mealType))};
 assert.throws(()=>review(filled),{code:'already-exists'});
 for(const bad of [{...fullDay,date:'2026-12-14'},{...fullDay,meals:[fullDay.meals[0],fullDay.meals[0]]},{...fullDay,meals:[{...fullDay.meals[0],nutrition:{calories:1}}]},{...fullDay,meals:[{...fullDay.meals[0],recipe:{...dailyRecipe,ingredients:[{...dailyRecipe.ingredients[0],category:'Invented'}]}}]}])assert.throws(()=>review(bad),{code:'invalid-argument'});
 const p=structuredClone(template),r=review(fullDay,p);p.mealEntries[today+'|0']={name:'Someone just logged breakfast',status:'eaten'};
 assert.throws(()=>confirm(fullDay,p,r),{code:'failed-precondition'});
 const changed=structuredClone(template);changed.mealEntries['2026-12-14|1'].name='Different yesterday';assert.equal(confirm(fullDay,changed,r).writes.length,2);
 const malformed=structuredClone(template);malformed.mealEntries[today+'|unknown']={name:'Unknown slot'};assert.throws(()=>review(fullDay,malformed),{code:'failed-precondition'});
});
test('AI plan saved meal references copy native recipe, notes and recorded values without inventing nutrition',()=>{
 const command={type:'plan_meals',date:today,today,meals:[{mealType:'Breakfast',savedMeal:'Chicken and rice'},{mealType:'Evening snack',savedMeal:'Simple soup'}]};
 assert.deepEqual(fieldsFor(command),['data.mealEntries','data.mealLibrary']);
 const r=review(command),result=confirm(command,template,r);
 assert.equal(r.summary.meals[0].source,'library');assert.equal(r.summary.meals[0].notes,'Original notes');assert.match(r.summary.meals[0].nutrition[0].value,/620 kcal/);assert.deepEqual(r.summary.meals[0].recipe,template.mealLibrary.saved.recipe);
 const saved=result.writes[0].value;assert.equal(saved.calories,620);assert.equal(saved.protein,45);assert.equal(saved.macroSource,'label');assert.deepEqual(saved.recipe,template.mealLibrary.saved.recipe);assert.equal(saved.status,'planned');assert.equal(saved.mealType,'Breakfast');assert.equal(result.writes[1].value.calories,undefined);assert.equal(r.summary.meals[1].recipe,null);
 const changed=structuredClone(template);changed.mealLibrary.saved.calories=670;assert.throws(()=>confirm(command,changed,r),{code:'failed-precondition'});
 const duplicate=structuredClone(template);duplicate.mealLibrary.other={name:'Chicken and rice'};assert.throws(()=>review(command,duplicate),{code:'failed-precondition'});
 assert.throws(()=>review({...command,meals:[{mealType:'Breakfast',savedMeal:'Chicken and rice',calories:500}]}),{code:'invalid-argument'});
});
test('explicit replacement mode updates only one unlogged unprepared slot at a time, preserves all other meal records and order',()=>{
 const p=structuredClone(template);p.prepMealChecks={[snack]:'prep marker'};p.mealEntries[today+'|extra-12345678-1234-4234-9234-123456789abe']={name:'Second lunch',mealType:'Lunch',status:'planned'};
 const command={type:'replace_planned_meals',date:today,today,meals:['Breakfast','Morning snack','Lunch','Afternoon snack','Dinner'].map(mealType=>({mealType,savedMeal:'Chicken and rice'}))};
 assert.deepEqual(fieldsFor(command),['data.mealEntries','data.mealLibrary','data.prepMealChecks']);
 const r=review(command,p);assert.deepEqual(r.summary.meals.map(m=>m.kind),['keep','keep','keep','keep','replace']);
 assert.match(r.summary.meals[1].detail,/Logged/);assert.match(r.summary.meals[2].detail,/Multiple/);assert.match(r.summary.meals[3].detail,/prep/);
 assert.equal(r.summary.meals[4].previous,'Rice bowl');
 const result=confirm(command,p,r);assert.equal(result.writes.length,1);assert.deepEqual(result.writes[0].path,['data','mealEntries',dinner]);assert.deepEqual(result.writes[0].value.recipe,template.mealLibrary.saved.recipe);
 const newlyPrepared=structuredClone(p);newlyPrepared.prepMealChecks[dinner]='new';assert.throws(()=>confirm(command,newlyPrepared,r),{code:'failed-precondition'});
 const nowEaten=structuredClone(p);nowEaten.mealEntries[dinner].status='eaten';assert.throws(()=>confirm(command,nowEaten,r),{code:'failed-precondition'});
 assert.throws(()=>review(command,newlyPrepared),{code:'already-exists'});
 assert.throws(()=>review({...command,date:'2026-12-14'},p),{code:'invalid-argument'});
});
test('generated replacement stores a new recipe without stale recorded nutrition and never fills nonexistent slots',()=>{
 const command={type:'replace_planned_meals',date:today,today,meals:[{mealType:'Breakfast',name:'New breakfast',recipe:dailyRecipe},{mealType:'Dinner',name:'New dinner',recipe:dailyRecipe}]};
 const r=review(command),result=confirm(command,template,r);assert.equal(result.writes.length,1);assert.deepEqual(result.writes[0],{path:['data','mealEntries',dinner],value:{name:'New dinner',mealType:'Dinner',status:'planned',notes:'',recipe:dailyRecipe}});
 assert.equal(r.summary.meals[0].detail,'No planned meal to replace');
});

