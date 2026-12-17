'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,fieldsFor,createReview,confirmPlan}=require('./action-provider.cjs');
const today='2026-12-16',date='2026-12-17',now=Date.parse(today+'T18:00:00Z'),id='12345678-1234-4234-9234-123456789abc';
const recipe={servings:2,portion:1,ingredients:[{name:'Rice',quantity:2,unit:'cup',category:'Bread & grains'},{name:'Eggs',quantity:4,unit:'pieces',category:'Dairy & eggs'}],instructions:'Cook and serve.'};
const meal={mealType:'Dinner',name:'Rice bowl',recipe};
const task={type:'add_task',title:'Meal prep',date:'2026-12-20'};
const command={type:'meal_workflow',plan:{type:'plan_meals',date,today,meals:[meal]},exclude:[],task};
const planner={groceries:[{id:'g1',name:'Eggs',qty:'6 pieces',checked:true}],mealEntries:{[date+'|0']:{name:'Breakfast',status:'eaten',mealType:'Breakfast'}},todoItems:{},unrelated:{secret:'untouched'}};
const review=(c=command,p=planner)=>createReview(validateCommand(c,now),p,now,id);
test('meal workflow previews without writes and commits only new native meal, ingredient and dated to-do together',()=>{
 const original=structuredClone(planner),r=review(),s=r.summary;
 assert.deepEqual(planner,original);assert.equal(s.meals[0].name,'Rice bowl');assert.equal(s.groceryRows.find(x=>x.name==='Rice').qty,'1 cup');assert.equal(s.groceryRows.find(x=>x.name==='Eggs').kind,'keep');assert.deepEqual(s.task,{title:'Meal prep',date:task.date});
 assert.deepEqual(fieldsFor(command),['data.mealEntries','data.groceries','data.todoItems']);
 const out=confirmPlan(r.record,id,command,planner,now+1);assert.equal(out.writes.length,3);assert.equal(out.writes[0].path[1],'mealEntries');assert.equal(out.writes[0].value.status,'planned');assert.deepEqual(out.writes[1].value.slice(0,1),planner.groceries);assert.equal(out.writes[1].value[1].name,'Rice');assert.equal(out.writes[2].value.title,'Meal prep');assert.equal(out.writes[2].value.date,task.date);
 assert.deepEqual(confirmPlan(out.record,id,command,planner,now+2),{replayed:true});
});
test('workflow exclusions and no-task plans save meals without duplicate groceries',()=>{
 const c=validateCommand({...command,task:null,exclude:['RICE']},now),r=review(c);
 assert.equal(r.summary.groceryRows.find(x=>x.name==='Rice').kind,'skip');assert.equal(r.summary.task,null);assert.equal(confirmPlan(r.record,id,c,planner,now+1).writes.length,1);
 assert.throws(()=>confirmPlan(r.record,id,command,planner,now+1),{code:'failed-precondition'});
});
test('weekly workflow consolidates new recipes only across dates, avoids logged/kept slots',()=>{
 const dates=[date,'2026-12-18','2026-12-19'],c=validateCommand({...command,plan:{type:'plan_weekly_meals',date,end:dates[2],today,mode:'fill',days:dates.map(date=>({date,meals:[meal]}))}},now);
 const p=structuredClone(planner);p.mealEntries[date+'|3']={name:'Existing dinner',mealType:'Dinner',status:'planned',recipe:{...recipe,ingredients:[{name:'Unrelated',quantity:1,unit:'cup',category:'Produce'}]}};
 const r=review(c,p);assert.equal(r.summary.days[0].meals[0].kind,'keep');assert.equal(r.summary.groceryRows.find(x=>x.name==='Rice').qty,'2 cup');assert.ok(!r.summary.groceryRows.some(x=>x.name==='Unrelated'));assert.equal(confirmPlan(r.record,id,c,p,now+1).writes.length,4);
});
test('nested commands are closed, no replacement, no extra writes, and stale changes fail atomically',()=>{
 for(const c of [{...command,extra:1},{...command,plan:{...command.plan,type:'replace_planned_meals'}},{...command,task:{type:'add_grocery',name:'Eggs'}},{...command,plan:{...command.plan,fields:[]}},{...command,task:{...task,date:'2026-12-15'}},{...command,exclude:['rice','RICE']},{...command,plan:command}])assert.throws(()=>validateCommand(c,now),{code:'invalid-argument'});
 const r=review();for(const p of [{...planner,groceries:[...planner.groceries,{id:'g2',name:'Rice',qty:'2 cup',checked:false}]},{...planner,mealEntries:{...planner.mealEntries,[date+'|3']:{name:'New dinner',mealType:'Dinner',status:'planned'}}},{...planner,todoItems:{x:{type:'task',title:'Meal prep',date:task.date}}}])assert.throws(()=>confirmPlan(r.record,id,command,p,now+1),{code:'failed-precondition'});
 assert.equal(confirmPlan(r.record,id,command,{...planner,unrelated:{secret:'changed'}},now+1).writes.length,3);
});
