'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,fieldsFor,createReview,confirmPlan,authorizePreview,authorizeConfirm}=require('./action-provider.cjs');
const {prepSignature}=require('./grocery-action-plans.cjs');
const now=Date.parse('2026-12-16T04:00:00Z'),id='12345678-1234-4234-9234-123456789abc';
const today='2026-12-15',command={type:'plan_groceries',start:today,end:'2026-12-18',today,exclude:[]};
const ing=(name,quantity,unit,category='Produce')=>({name,quantity,unit,category});
const meal=(name,ingredients,servings=2,portion=1,status='planned')=>({name,notes:'private directions',mealType:'Dinner',status,recipe:{servings,portion,ingredients,instructions:'Cook.'}});
const a=meal('One',[ing('Rice',200,'g','Bread & grains'),ing('Eggs',4,'pieces','Dairy & eggs'),ing('Milk',2,'cups','Dairy & eggs')]);
const b=meal('Two',[ing(' rice ',.2,'kg','Bread & grains'),ing('Salt',2,'tsp','Pantry & condiments'),ing('Salt',1,'tbsp','Pantry & condiments'),ing('Rice',1,'cup','Bread & grains')],1,1.5);
const prepared=meal('Prepared',[ing('Nothing',1,'piece')]),eaten=meal('Eaten',[ing('Already eaten',1,'piece')],1,1,'eaten');
const planner={groceries:[{id:'g1',name:'eggs',category:'Dairy & eggs',qty:'6 pieces',checked:true},{id:'g2',name:'Milk',category:'Dairy & eggs',qty:'1 cup',checked:false}],mealEntries:{'2026-12-15|3':a,'2026-12-16|3':b,'2026-12-17|3':prepared,'2026-12-17|2':eaten,'2026-12-18|3':{name:'No recipe',mealType:'Dinner'},'2026-12-19|3':meal('Out of range',[ing('Outside',1,'piece')])},prepMealChecks:{'2026-12-17|3':prepSignature(prepared)},menu:{other:1}};
const review=(c=command,p=planner)=>createReview(validateCommand(c,now),p,now,id);
test('closed date bounds, exclusions, exact inputs and narrow grocery fields',()=>{
 assert.deepEqual(fieldsFor(command),['data.mealEntries','data.prepMealChecks','data.groceries']);
 assert.deepEqual(validateCommand(command,now),command);
 for(const c of [{...command,today:'2026-12-12'},{...command,end:'2026-12-31'},{...command,start:'2026-12-14'},{...command,end:'2026-12-14'},{...command,end:'2026-12-99'},{...command,exclude:['Rice','rice']},{...command,exclude:['x@example.invalid']},{...command,items:[{name:'bad'}]}])assert.throws(()=>validateCommand(c,now),{code:'invalid-argument'});
 const auth={uid:'u',token:{email:'t@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
 assert.deepEqual(authorizePreview(auth,{command},'t@example.invalid',now),command);
 assert.throws(()=>authorizePreview(null,{command},'t@example.invalid',now));
 assert.throws(()=>authorizeConfirm(auth,{command,reviewId:id,confirm:false},'t@example.invalid',now));
});
test('uses recorded portions, compatible units, separates incompatible units and protects existing groceries',()=>{
 const copy=structuredClone(planner),r=review(),s=r.summary;
 assert.deepEqual(planner,copy);assert.deepEqual(s.coverage,{recipes:2,prepared:1,eaten:1});
 assert.deepEqual(s.missingMeals,[{name:'No recipe',date:'2026-12-18',reason:'No usable structured recipe'}]);
 const rows=Object.fromEntries(s.groceryRows.map(r=>[r.name,r]));
 assert.equal(rows.Rice.qty,'400 g + 1.5 cup');assert.equal(rows.Rice.mixed,true);assert.equal(rows.Rice.sources,2);
 assert.equal(rows.Salt.qty,'7.5 tsp');assert.equal(rows.Eggs.kind,'keep');assert.deepEqual(rows.Eggs.existing,[{qty:'6 pieces',checked:true}]);assert.equal(rows.Milk.kind,'keep');
 assert.ok(!JSON.stringify(r).includes('private directions'));assert.ok(!JSON.stringify(r.record).includes('Rice'));
 const result=confirmPlan(r.record,id,command,planner,now+1);
 assert.equal(result.writes.length,1);assert.deepEqual(result.writes[0].path,['data','groceries']);assert.deepEqual(result.writes[0].value.slice(0,2),planner.groceries);
 assert.deepEqual(result.writes[0].value.slice(2).map(({name,qty,checked})=>({name,qty,checked})),[{name:'Rice',qty:'400 g + 1.5 cup',checked:false},{name:'Salt',qty:'7.5 tsp',checked:false}]);
 assert.deepEqual(confirmPlan(result.record,id,command,planner,now+2),{replayed:true});
});
test('exclusions need fresh review, no-change previews cannot write, and repeat avoids duplicate names',()=>{
 const c=validateCommand({...command,exclude:['Rice']},now),r=review(c);
 assert.equal(r.summary.groceryRows.find(r=>r.name==='Rice').kind,'skip');
 const update=confirmPlan(r.record,id,c,planner,now+1).writes[0].value;
 assert.equal(update.at(-1).name,'Salt');assert.equal(update.length,3);
 assert.throws(()=>confirmPlan(r.record,id,command,planner,now+1),{code:'failed-precondition'});
 assert.throws(()=>review({...command,exclude:['Not an ingredient']}),{code:'failed-precondition'});
 const all=validateCommand({...command,exclude:['Rice','Salt']},now),no=review(all);
 assert.ok(no.summary.groceryRows.every(r=>r.kind!=='add'));assert.throws(()=>confirmPlan(no.record,id,all,planner,now+1),{code:'failed-precondition'});
 const initial=review(),list=confirmPlan(initial.record,id,command,planner,now+1).writes[0].value;
 const second=review(command,{...planner,groceries:list});assert.ok(second.summary.groceryRows.every(r=>r.kind==='keep'));
});
test('stale grocery, meal portions, preparation or newly scheduled meal invalidate review but unrelated records do not',()=>{
 const r=review();
 for(const p of [{...planner,groceries:[...planner.groceries,{id:'extra',name:'Rice',checked:false}]},{...planner,mealEntries:{...planner.mealEntries,'2026-12-15|3':{...a,recipe:{...a.recipe,portion:2}}}},{...planner,prepMealChecks:{...planner.prepMealChecks,'2026-12-15|3':prepSignature(a)}},{...planner,mealEntries:{...planner.mealEntries,'2026-12-18|2':b}},{...planner,groceries:planner.groceries.map(g=>({...g,checked:!g.checked}))}])assert.throws(()=>confirmPlan(r.record,id,command,p,now+1),{code:'failed-precondition'});
 assert.ok(confirmPlan(r.record,id,command,{...planner,unrelated:true,mealEntries:{...planner.mealEntries,'2026-12-20|3':a}},now+1).writes.length);
 const edited={...planner,mealEntries:{...planner.mealEntries,'2026-12-17|3':{...prepared,notes:'Changed'}}};
 assert.ok(review(command,edited).summary.groceryRows.some(x=>x.name==='Nothing'));
});
test('malformed recipes are reported instead of guessed; category conflicts create one row',()=>{
 const p={...planner,mealEntries:{...planner.mealEntries,'2026-12-18|0':meal('Bad',[ing('Apple',0,'piece')]),'2026-12-18|1':meal('Conflicting',[ing('Rice',100,'g','Other')])}};
 const r=review(command,p);assert.ok(r.summary.missingMeals.some(m=>m.name==='Bad'));assert.equal(r.summary.groceryRows.filter(x=>x.name==='Rice').length,1);assert.equal(r.summary.groceryRows.find(x=>x.name==='Rice').category,'Other');
});
