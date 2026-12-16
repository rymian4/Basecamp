'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,authorizePreview,authorizeConfirm,fieldsFor,sessionKey,createReview,checkReview,confirmPlan}=require('./action-provider.cjs');
const now=Date.parse('2026-12-16T04:00:00Z'),id='12345678-1234-4234-9234-123456789abc',id2='12345678-1234-4234-9234-123456789abd';
const email='tester@example.invalid',auth={uid:'user-1',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const add={type:'add_task',title:'Call dentist',date:'2026-12-16'},done={type:'complete_task',title:'Call dentist',today:'2026-12-15'},grocery={type:'add_grocery',name:'Eggs'};
const existing={id:'todo-1',title:'Call dentist',type:'task',date:'2026-12-15',notes:'Private notes',listId:'builtin-todos'};
const planner={todoItems:{'todo-1':existing},todoCompletions:{},groceries:[{id:'g-1',name:'Milk',category:'Other',qty:'1',checked:false}],mealEntries:{untouched:'yes'}};
test('closed set of exact commands, bounded labels and date range; no inherited fields or arbitrary paths',()=>{
 assert.deepEqual(validateCommand(add,now),add);
 assert.deepEqual(validateCommand(done,now),done);
 assert.deepEqual(validateCommand(grocery,now),grocery);
 for(const bad of [{...add,date:'2026-02-31'},{...add,date:'2028-01-01'},{...done,today:'2026-12-22'},{...grocery,path:'users/other'},Object.create(grocery),{type:'delete_task',title:'X'},{...grocery,name:'someone@example.invalid'},{...grocery,name:'foo\nbar'},{...grocery,name:'x'.repeat(121)}])assert.throws(()=>validateCommand(bad,now),{code:'invalid-argument'});
});
test('both actions authenticate the verified tester and confirm requires explicit true and UUID',()=>{
 assert.deepEqual(authorizePreview(auth,{command:add},email,now),add);
 assert.deepEqual(authorizeConfirm(auth,{command:add,reviewId:id,confirm:true},email,now),{command:add,reviewId:id});
 for(const wrong of [null,{...auth,token:{...auth.token,email:'other@example.invalid'}},{...auth,token:{...auth.token,email_verified:false}}]){
  assert.throws(()=>authorizePreview(wrong,{command:add},email,now));
  assert.throws(()=>authorizeConfirm(wrong,{command:add,reviewId:id,confirm:true},email,now));
 }
 for(const bad of [{command:add,reviewId:id,confirm:false},{command:add,reviewId:'x',confirm:true},{command:add,reviewId:id,confirm:true,uid:'x'}]) assert.throws(()=>authorizeConfirm(auth,bad,email,now));
 assert.notEqual(sessionKey('one'),sessionKey('two'));assert.ok(!sessionKey('user-1').includes('user-1'));
});
test('preview scopes exactly the fields required, stores only hashes and does not mutate records',()=>{
 assert.deepEqual(fieldsFor(add),['data.todoItems']);assert.deepEqual(fieldsFor(grocery),['data.groceries']);assert.deepEqual(fieldsFor(done),['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays']);
 const before=structuredClone(planner),p=createReview(done,planner,now,id);
 assert.deepEqual(planner,before);assert.equal(p.summary.detail,'2026-12-15 · mark complete');
 assert.ok(!JSON.stringify(p).includes('Private notes'));assert.ok(!JSON.stringify(p.record).includes('Call dentist'));
});
test('add a normal native one-time task with only its own field; preserves independent edits',()=>{
 const p=createReview(add,planner,now,id),later={...planner,todoItems:{...planner.todoItems,other:{id:'other',title:'Other',type:'task',date:add.date}}};
 const result=confirmPlan(p.record,id,add,later,now+2);
 assert.deepEqual(result.writes[0].path,['data','todoItems',id]);
 assert.deepEqual(result.writes[0].value,{id,title:add.title,type:'task',listId:'builtin-todos',icon:'',category:'Uncategorized',date:add.date,time:'',interval:1,frequency:'days',days:[],priority:'normal',notes:''});
 assert.equal(result.record.status,'committed');assert.equal(result.replayed,false);
 assert.deepEqual(confirmPlan(result.record,id,add,later,now+3),{replayed:true});
});
test('reject changed command, stale review, expired review and duplicate task',()=>{
 const p=createReview(add,planner,now,id);
 for(const [reviewId,command,when] of [[id2,add,now],[id,{...add,title:'Different'},now],[id,add,now+300001]])assert.throws(()=>checkReview(p.record,reviewId,command,when),{code:'failed-precondition'});
 const duplicate={...planner,todoItems:{...planner.todoItems,other:{id:'other',title:' Call DENTIST ',type:'task',date:add.date}}};
 assert.throws(()=>createReview(add,duplicate,now,id),{code:'already-exists'});
 assert.throws(()=>confirmPlan(p.record,id,add,duplicate,now+1),{code:'failed-precondition'});
});
test('complete exact due one-time task only, never toggle or advance a habit or recurring occurrence',()=>{
 const p=createReview(done,planner,now,id),result=confirmPlan(p.record,id,done,planner,now+1);
 assert.deepEqual(result.writes[0].path,['data','todoCompletions','todo-1|2026-12-15']);
 assert.equal(result.writes[0].value,new Date(now+1).toISOString());
 for(const changed of [{...planner,todoItems:{'todo-1':{...existing,notes:'changed'}}},{...planner,todoItems:{'todo-1':{...existing,type:'habit'}}},{...planner,todoItems:{'todo-1':{...existing,type:'recurring'}}},{...planner,todoItems:{'todo-1':{...existing,date:'2026-12-16'}}},{...planner,todoCompletions:{'todo-1|2026-12-15':'done'}},{...planner,todoItems:{...planner.todoItems,other:{...existing,id:'other'}}}])assert.throws(()=>confirmPlan(p.record,id,done,changed,now+1),{code:'failed-precondition'});
});
test('grocery append never overwrites existing items and refuses duplicate names, including checked',()=>{
 const p=createReview(grocery,planner,now,id),later={...planner,groceries:[...planner.groceries,{id:'g-2',name:'Bread',checked:false}]};
 const result=confirmPlan(p.record,id,grocery,later,now+1);
 assert.deepEqual(result.writes[0].path,['data','groceries']);
 assert.deepEqual(result.writes[0].value,[...later.groceries,{id,name:'Eggs',category:'Other',qty:'',checked:false}]);
 assert.throws(()=>createReview(grocery,{...planner,groceries:[...planner.groceries,{id:'g-2',name:' EGGS ',checked:true}]},now,id),{code:'already-exists'});
 assert.throws(()=>confirmPlan(p.record,id,grocery,{...planner,groceries:[...planner.groceries,{id:'g-2',name:'Eggs',checked:false}]},now+1),{code:'failed-precondition'});
 assert.throws(()=>createReview(grocery,{groceries:{}},now,id),{code:'failed-precondition'});
});
