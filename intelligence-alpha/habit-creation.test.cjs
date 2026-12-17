'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,fieldsFor,createReview,confirmPlan}=require('./action-provider.cjs');
const {todoDue,habitLogStatus}=require('./awareness-provider.cjs');
const {parseIntent,buildIntentRequest}=require('./intent-provider.cjs');
const {authorizeHandoff,parseHandoff}=require('./handoff-provider.cjs');
const today='2026-12-16',now=Date.parse(today+'T18:00:00Z'),id='12345678-1234-4234-9234-123456789abc';
const daily={type:'add_habit',title:'Stretch',date:today,today,frequency:'days',interval:1,days:[],time:'07:00',category:'Morning'};
const weekly={...daily,title:'Prep lunch',frequency:'weeks',days:[4,0,2],time:'',category:'Uncategorized'};
const planner={todoItems:{other:{id:'other',title:'Other',type:'task',date:today}},todoCompletions:{},habitMissed:{}};
const review=(c,p=planner)=>createReview(validateCommand(c,now),p,now,id);
test('native add habit exact schema, date bounds, weekday canonicalization and narrow field mask',()=>{
 assert.deepEqual(validateCommand(daily,now),daily);assert.deepEqual(validateCommand(weekly,now).days,[0,2,4]);assert.deepEqual(fieldsFor(daily),['data.todoItems']);
 for(const c of [{...daily,writePath:'users/another'},{...daily,date:'2026-12-15'},{...daily,days:[1]},{...weekly,days:[]},{...weekly,days:[1,1]},{...weekly,days:[7]},{...daily,interval:0},{...daily,frequency:'years'},{...daily,time:'24:00'},{...daily,category:'Unknown'},{...daily,title:'hello@example.com'}])assert.throws(()=>validateCommand(c,now),{code:'invalid-argument'});
});
test('new habit uses native record and schedule, no history or unrelated writes, no notification',()=>{
 const r=review(daily),before=structuredClone(planner);assert.equal(r.summary.list,'Habits');assert.match(r.summary.detail,/Every day.*no notification/);
 const result=confirmPlan(r.record,id,validateCommand(daily,now),planner,now+1);assert.deepEqual(planner,before);
 assert.deepEqual(result.writes,[{path:['data','todoItems',id],value:{id,title:'Stretch',type:'habit',listId:'builtin-habits',icon:'',category:'Morning',date:today,time:'07:00',interval:1,frequency:'days',days:[],priority:'normal',notes:''}}]);
 const rec=result.writes[0].value;assert.ok(todoDue(rec,today));assert.ok(todoDue(rec,'2026-12-17'));assert.ok(!todoDue(rec,'2026-12-15'));assert.equal(habitLogStatus(planner,id,today),'pending');
 const wr=review(weekly);const w=confirmPlan(wr.record,id,validateCommand(weekly,now),planner,now+1).writes[0].value;assert.ok(todoDue(w,today));assert.ok(!todoDue(w,'2026-12-17'));assert.ok(todoDue(w,'2026-12-18'));
});
test('duplicate habit names and intervening identical creation block confirmation; unrelated tasks preserved',()=>{
 const r=review(daily);
 const changed=structuredClone(planner);changed.todoItems.same={id:'same',type:'habit',title:'stretch'};
 assert.throws(()=>review(daily,changed),{code:'already-exists'});assert.throws(()=>confirmPlan(r.record,id,daily,changed,now+1),{code:'failed-precondition'});
 const unrelated=structuredClone(planner);unrelated.todoItems.other.title='New unrelated task';assert.equal(confirmPlan(r.record,id,daily,unrelated,now+1).writes.length,1);
});
test('review multiple native habits together, stable unique IDs and duplicate protection',()=>{
 const batch=validateCommand({type:'batch_actions',commands:[daily,weekly]},now),r=review(batch);
 assert.equal(r.summary.actions.length,2);assert.ok(r.summary.actions.every(a=>a.type==='add_habit'&&a.list==='Habits'&&a.rows.length===4));
 const result=confirmPlan(r.record,id,batch,planner,now+1);assert.equal(result.writes.length,2);assert.notEqual(result.writes[0].path[2],result.writes[1].path[2]);
 assert.throws(()=>review({type:'batch_actions',commands:[daily,{...daily,title:'stretch',time:'09:00'}]}),{code:'invalid-argument'});
});
test('intent provider supports explicit single and routine commands, adds local date, refuses hidden fields',()=>{
 const {today:_,...d}=daily,{today:__,...w}=weekly;
 assert.deepEqual(parseIntent(JSON.stringify({kind:'action',command:d}),today,now).command,daily);
 assert.equal(parseIntent(JSON.stringify({kind:'action',command:{type:'batch_actions',commands:[d,w]}}),today,now).command.commands.length,2);
 assert.throws(()=>parseIntent(JSON.stringify({kind:'action',command:{...d,today}}),today,now));
 assert.match(buildIntentRequest({message:'Create a habit to stretch',today}).instructions,/Mon=0/);
});
test('handoff only accepts a concrete named habit or explicitly accepted named routine; grounds dates, repeats and times',()=>{
 const email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
 const message=(q,a,final)=>authorizeHandoff(auth,{today,lane:'general',anchorDate:null,consent:'conversation-handoff-v1',messages:[{role:'user',text:q},{role:'assistant',text:a},{role:'user',text:final}]},email,now);
 const p=message('Help me build morning habits','Stretch daily at 7 AM in the Morning and Prep lunch on Mondays, Wednesdays and Fridays. Start today.','Add those habits');
 const {today:_,...d}=daily,{today:__,...w}=weekly;
 const batch={kind:'action',command:{type:'batch_actions',commands:[d,w]}};
 assert.equal(parseHandoff(JSON.stringify(batch),p,now).command.commands.length,2);
 assert.deepEqual(parseHandoff(JSON.stringify({kind:'action',command:{...d,time:'22:00'}}),p,now),{kind:'clarify',reason:'unclear'});
 assert.deepEqual(parseHandoff(JSON.stringify({kind:'action',command:{...w,days:[1]}}),p,now),{kind:'clarify',reason:'unclear'});
 const vague=message('What habits are useful?', 'Stretch daily at 7 AM in the Morning and Prep lunch Mondays Wednesdays Fridays.', 'Do that');
 assert.deepEqual(parseHandoff(JSON.stringify(batch),vague,now),{kind:'clarify',reason:'multiple_actions'});
});
