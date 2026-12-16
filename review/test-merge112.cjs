const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const source=readFileSync(require('node:path').join(__dirname,'..','alpha-merge.js'));
let merge,fields;
test.before(async()=>{
  ({mergePlanner:merge,EDITABLE_FIELDS:fields}=await import('data:text/javascript;base64,'+source.toString('base64')));
});
const day='2026-12-16', next='2026-12-17',later='2026-12-18';
const first=day+'T12:00:00.000Z',last=day+'T12:05:00.000Z';
const pending={todoItems:{h:{id:'h',type:'habit',date:day,title:'Read'}},todoCompletions:{},habitMissed:{},recurringCompletionDays:{}};
const entry='h|'+day;
const done={...pending,todoCompletions:{[entry]:first}};
const missed={...pending,habitMissed:{[entry]:last}};
const x={id:'x',name:'Press'},y={id:'y',name:'Curl'};
const log={exercises:[x,y],status:'planned',sets:{x:[{reps:7,weight:80}]},notes:''};
const session=data=>({workoutLogs:{[day]:{...log,...data}}});
const base=session({});
function rejects(r,b,d){
  for(const args of [[r,b,d],[d,b,r]]){
    assert.throws(()=>merge(...args),e=>e.code==='conflict'&&e.message==='Conflicting planner changes.');
  }
}
test('only declared fields can change, no incoming object or nested reference is reused',()=>{
  assert.ok(Object.isFrozen(fields));
  assert.equal(fields.length,new Set(fields).size);
  const b={...base,healthSnapshot:{count:100},unknown:{label:'old'}};
  const r={...b,healthSnapshot:{count:105},unknown:{label:'server'},serverMetadata:{day}};
  const d={...b,healthSnapshot:{},unknown:{},newUnknown:'oops',goals:{steps:8000}};
  const inputs=structuredClone([r,b,d]);
  const out=merge(r,b,d);
  assert.deepEqual(out,{...r,goals:{steps:8000}});
  out.workoutLogs[day].exercises[0].name='changed';out.goals.steps=7000;out.unknown.label='revised';
  assert.deepEqual([r,b,d],inputs);
  assert.throws(()=>merge(null,b,d),{code:'conflict'});
});
test('no local changes adopts current server data without creating absent fields',()=>{
  const b={...base,...pending},r={...done,workoutLogs:{},workoutRemovedDates:{[day]:true}};
  assert.deepEqual(merge(r,b,structuredClone(b)),r);
  assert.deepEqual(merge({}, {}, {}),{});
});
test('different map entries merge, same record collisions fail, and deletion does not erase remote additions',()=>{
  for(const key of ['trainingPrograms','trainingProgramRuns','mealWeekPlans','dailyCheckins','foodLibrary','bodyMeasurements','recipeLibrary','performanceGoals','customListEntries','mealLibrary','preferences','alphaStorage','goals']){
    const r={[key]:{a:'remote'}},d={[key]:{b:'local'}};
    const out=merge(r,{},d);
    assert.deepEqual(out,{[key]:{a:'remote',b:'local'}});
    assert.deepEqual(merge(out,{},d),out);
    assert.deepEqual(merge(out,d,{[key]:{}}),r);
    rejects(r,{}, {[key]:{a:'different'}});
    rejects(r,{[key]:{a:'old'}},{[key]:{}});
  }
});
test('planned workout and meal arrays survive the decoded merge',()=>{
  const plan={days:[[],[],[{name:'Pasta'}],[],[],[],[]]};
  const training={weeks:[[null,{kind:'rest'},null,null,null,null,null]]};
  assert.deepEqual(merge({mealWeekPlans:{p:plan}},{},{trainingPrograms:{t:training}}),
    {mealWeekPlans:{p:plan},trainingPrograms:{t:training}});
});
test('different task fields on one item reconcile but a recurrence cannot be spliced together',()=>{
  const edit=changes=>({...pending,todoItems:{h:{...pending.todoItems.h,...changes}}});
  assert.deepEqual(merge(edit({notes:'Memo'}),pending,edit({title:'Write'})),edit({title:'Write',notes:'Memo'}));
  rejects(edit({title:'Review'}),pending,edit({title:'Write'}));
  rejects(edit({date:later}),pending,edit({days:[2]}));
  rejects(edit({date:later}),pending,done);
  rejects({...pending,todoItems:{}},pending,done);
  assert.deepEqual(merge(edit({title:'Revise'}),pending,done),{...done,todoItems:edit({title:'Revise'}).todoItems});
});
test('completion, missed and calendar dates resolve atomically, preferring the earliest actual tap',()=>{
  rejects(done,pending,missed);
  rejects(missed,done,pending);
  const early={...done,recurringCompletionDays:{[entry]:day}};
  const late={...done,todoCompletions:{[entry]:last},recurringCompletionDays:{[entry]:next}};
  assert.deepEqual(merge(early,pending,late),early);
  assert.deepEqual(merge(late,pending,early),early);
  assert.deepEqual(merge(early,early,pending),pending);
  rejects(early,pending,{...late,todoCompletions:{[entry]:'bad-date'}});
  assert.throws(()=>merge(pending,pending,{...done,habitMissed:missed.habitMissed}),{code:'conflict'});
});
test('recording a rest day or replacing rest with a workout clears the original in the same update',()=>{
  const rest={trainingRestDays:{[day]:{createdAt:first}},workoutLogs:{}};
  for(const workout of [log,{dayType:'rest',exercises:[],status:'finished',finishedAt:last}]){
    const d={trainingRestDays:{},workoutLogs:{[day]:workout}};
    assert.deepEqual(merge(rest,rest,d),d);
    assert.deepEqual(merge(d,rest,d),d);
    rejects({trainingRestDays:{[day]:{createdAt:last}},workoutLogs:{}},rest,d);
  }
  rejects(rest,{},base);
  rejects(rest,{}, {workoutRemovedDates:{[day]:true}});
  assert.throws(()=>merge({}, {}, {...rest,...base}), {code:'conflict'});
});
test('automatic imports, log removals and schedule moves cannot overwrite in-progress work',()=>{
  const imported=session({exercises:[{id:'id2'}],importSource:'automatic'});
  const progress=session({sets:{x:[{reps:10}]}});
  const removed={workoutLogs:{},workoutRemovedDates:{[day]:true}};
  rejects(imported,base,progress);
  rejects(removed,base,progress);
  rejects(removed,base,imported);
  rejects({workoutLogs:{[next]:log}},base,{workoutLogs:{[later]:log}});
  assert.deepEqual(merge({...base,workoutLogs:{...base.workoutLogs,[next]:log}},base,removed),{...removed,workoutLogs:{[next]:log}});
});
test('reordering exercises preserves independent sets, but editing a logged exercise conflicts',()=>{
  const actual=session({sets:{x:[{reps:8,weight:80}]}});
  assert.deepEqual(merge(actual,base,session({exercises:[y,x]})),session({exercises:[y,x],sets:actual.workoutLogs[day].sets}));
  rejects(actual,base,session({exercises:[y]}));
  rejects(actual,base,session({exercises:[{...x,name:'Different'},y]}));
  rejects(actual,base,session({exercises:[x,x]}));
});
test('separate set data merges and two finishes preserve the earliest time',()=>{
  const a=session({sets:{x:[{reps:8,weight:80}]},status:'finished',finishedAt:first});
  const b=session({sets:{x:[{reps:7,weight:85},{reps:10}]},status:'finished',finishedAt:last});
  assert.deepEqual(merge(a,base,b),session({sets:{x:[{reps:8,weight:85},{reps:10}]},status:'finished',finishedAt:first}));
  rejects(a,base,session({sets:{x:[{reps:9,weight:80}]}}));
});
test('a confirmed Intelligence meal update cannot be silently undone by a stale move, removal or prep check',()=>{
  const k=day+'|lunch', meal={name:'Wrap',status:'planned'};
  const b={mealEntries:{[k]:meal}}, r={mealEntries:{[k]:{...meal,status:'eaten'}}};
  rejects(r,b,{mealEntries:{}});
  rejects(r,b,{mealEntries:{[next+'|extra-b']:meal}});
  rejects(r,b,{...b,prepMealChecks:{[k]:'sig'}});
  rejects({mealEntries:{[later+'|extra-c']:meal}},b,{mealEntries:{[next+'|extra-b']:meal}});
  const snack={name:'Banana',status:'planned'};
  assert.deepEqual(merge(r,b,{mealEntries:{...b.mealEntries,snack}}),{mealEntries:{...r.mealEntries,snack}});
});
test('concurrent grocery additions retain a remote check-off and preserve order, duplicate ids fail closed',()=>{
  const eggs={id:'e',name:'Eggs',checked:false},milk={id:'m',name:'Milk'},bread={id:'b',name:'Bread'};
  const b={groceries:[eggs]},r={groceries:[{...eggs,checked:true},milk]},d={groceries:[eggs,bread]};
  const merged=merge(r,b,d);
  assert.deepEqual(merged,{groceries:[...r.groceries,bread]});
  assert.deepEqual(merge(merged,b,d),merged);
  rejects(r,b,{groceries:[]});
  rejects(r,b,{groceries:[eggs,eggs]});
  rejects({groceries:[milk,eggs,bread]},{groceries:[eggs,milk,bread]},{groceries:[eggs,bread,milk]});
});
test('program cancellation cannot restore a moved assignment on another date',()=>{
  const tag={runId:'run',assignmentId:'a'},run={id:'run',slots:[{assignmentId:'a',date:day}]};
  for(const [key,item] of [['trainingRestDays',tag],['workoutLogs',{...log,trainingPlan:tag}]]){
    const b={[key]:{[day]:item},trainingProgramRuns:{run}};
    const r={[key]:{},trainingProgramRuns:{run:{...run,cancelledAt:last}}};
    const d={...b,[key]:{[later]:item}};
    rejects(r,b,d);
    const other={id:'other',slots:[]};
    assert.deepEqual(merge({...b,trainingProgramRuns:{run,other}},b,d),{...d,trainingProgramRuns:{run,other}});
  }
});
test('a prep task reorder cannot map stale checkboxes to different items',()=>{
  const b={prep:[0],prepTasks:['a','b']};
  rejects({...b,prepTasks:['b','a']},b,{...b,prep:[0,1]});
});
test('replay after a lost acknowledgement does not duplicate schedule moves or undo unrelated newer records',()=>{
  const r={workoutLogs:{[next]:log,[later]:{...log,notes:'Extra'}}};
  assert.deepEqual(merge(r,base,{workoutLogs:{[next]:log}}),r);
});
