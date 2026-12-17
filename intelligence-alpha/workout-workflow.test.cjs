'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,fieldsFor,createReview,confirmPlan}=require('./action-provider.cjs');
const today='2026-12-16',date='2026-12-17',now=Date.parse(today+'T18:00:00Z'),id='12345678-1234-4234-9234-123456789abc';
const exercise={name:'Easy treadmill walk',block:'Warmup',sets:1,reps:'5 min',rest:'-',trackingType:'duration',completionMode:'single',superset:''};
const plan={type:'plan_workout',date,today,title:'Tomorrow workout',mode:'create',exercises:[exercise]};
const task={type:'add_task',title:'Pack gym bag',date:today},habit={type:'complete_habit',title:'Drink water',today},grocery={type:'add_grocery',name:'Eggs'};
const command={type:'workout_workflow',plan,actions:[task,habit,grocery]};
const planner={groceries:[{id:'milk',name:'Milk',checked:false}],todoItems:{water:{id:'water',title:'Drink water',type:'habit',date:today,frequency:'days',interval:1}},workoutLogs:{[today]:{title:'Today workout',importSource:'manual',exercises:[{id:'walk',name:'Walk',sets:1,block:'Cardio',trackingType:'completion'}],sets:{walk:[{done:true}]} }},menu:{},todoCompletions:{},habitMissed:{},unrelated:{keep:true}};
const review=(c=command,p=planner)=>createReview(validateCommand(c,now),p,now,id);
test('new workout plus to-do, habit and grocery is one reviewed, exact, independent write',()=>{
 const original=structuredClone(planner),r=review(),s=r.summary;
 assert.deepEqual(planner,original);assert.equal(s.exercises[0].title,exercise.name);assert.equal(s.replacement,false);
 assert.deepEqual(s.actions.map(a=>a.type),[task.type,habit.type,grocery.type]);assert.ok(s.actions[0].detail.includes('no notification'));
 assert.deepEqual(fieldsFor(command),['data.workoutLogs','data.workoutRemovedDates','data.trainingRestDays','data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays','data.customLists','data.groceries']);
 const out=confirmPlan(r.record,id,command,planner,now+1);assert.equal(out.writes.length,4);
 assert.deepEqual(out.writes[0].path,['data','workoutLogs',date]);assert.equal(out.writes[0].value.title,plan.title);assert.deepEqual(out.writes[0].value.sets,{});
 assert.equal(out.writes[1].value.title,task.title);assert.deepEqual(out.writes[2].path,['data','todoCompletions','water|'+today]);assert.deepEqual(out.writes[3].value.slice(0,1),planner.groceries);assert.equal(out.writes[3].value[1].name,'Eggs');
 assert.deepEqual(confirmPlan(out.record,id,command,planner,now+2),{replayed:true});
});
test('protected workout, stale side action, expired review and injected fields block whole workflow',()=>{
 const r=review();for(const p of [{...planner,workoutLogs:{...planner.workoutLogs,[date]:planner.workoutLogs[today]}},{...planner,trainingRestDays:{[date]:true}},{...planner,todoCompletions:{['water|'+today]:new Date(now).toISOString()}},{...planner,groceries:[...planner.groceries,{id:'eggs',name:'Eggs',checked:false}]}])assert.throws(()=>confirmPlan(r.record,id,command,p,now+1),{code:'failed-precondition'});
 assert.throws(()=>confirmPlan(r.record,id,command,planner,now+300001),{code:'failed-precondition'});
 for(const c of [{...command,plan:{...plan,mode:'replace'}},{...command,actions:[]},{...command,actions:[{type:'finish_workout',date:today,today}]},{...command,actions:[{...task,uid:'other'}]},{...command,actions:[command]},{...command,unknown:true}])assert.throws(()=>validateCommand(c,now),{code:'invalid-argument'});
 assert.equal(confirmPlan(r.record,id,command,{...planner,unrelated:{keep:false}},now+1).writes.length,4);
});
test('finish workout and other check-ins can save together, but never with the same session sets or conflicting habit outcomes',()=>{
 const finish={type:'finish_workout',date:today,today},miss={type:'miss_habit',title:'Drink water',today},c=validateCommand({type:'batch_actions',commands:[finish,miss,task]},now),r=review(c);
 assert.equal(r.summary.actions[0].type,'finish_workout');assert.ok(r.summary.actions[0].rows.some(x=>x.value.includes('1')));
 const out=confirmPlan(r.record,id,c,planner,now+1);assert.ok(out.writes.some(w=>w.path[1]==='workoutLogs'));assert.ok(out.writes.some(w=>w.path[1]==='habitMissed'));
 for(const commands of [[habit,miss],[finish,{type:'complete_exercise',exercise:'Walk',date:today,today}],[finish,{type:'reopen_workout',date:today,today}]])assert.throws(()=>review({type:'batch_actions',commands}),{code:'invalid-argument'});
 assert.throws(()=>review({...command,actions:[habit,miss]}),{code:'invalid-argument'});
});

