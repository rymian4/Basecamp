// Synthetic external writes only. The scheduler and wearable export service
// run separately. These tests exercise their receiving endpoint and UI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {readPlanner,draftText,recoverDraft,describeChanges,validateEdit,syncPlanner} from '../alpha-sync.js';
import {mergePlanner} from '../alpha-merge.js';

const html=readFileSync(new URL('../alpha.html',import.meta.url),'utf8');
const src=JSON.parse(html.match(/const snapshot=("(?:\\.|[^"\\])*");\s*\/\/ LIVE_ENTRY_START/)[1]);
const span=(a,b)=>{
 const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
 assert.ok(i>=0&&j>i,'Missing Alpha renderer '+a);
 return src.slice(i,j);
};
function fn(name){
 const i=src.indexOf('\nfunction '+name+'(');
 assert.ok(i>=0,'Missing '+name);
 const e=src.indexOf('\n',i+1);
 if(src.slice(i,e).trimEnd().endsWith('}'))return src.slice(i,e);
 return src.slice(i,src.indexOf('\n}',e)+2);
}
const today='2026-12-16',yesterday='2026-12-15';
const blank={menu:{},groceries:[]};
const workout={
 day:'Wednesday',title:'Bike & mobility',importSource:'chatgpt',sourceSha:'a'.repeat(40),
 importedAt:'2026-12-16T13:03:00.000Z',sets:{},
 exercises:[{id:'warm',block:'Warmup',name:'Stationary bike',sets:1,reps:'5 min'},
            {id:'row',block:'Lift',name:'Row',sets:3,reps:'10'}]
};
const receipt=log=>({sha:log.sourceSha,requestId:'daily-'+log.sourceSha.at(0),appliedAt:log.importedAt});
const withPlan=(data,log=workout)=>({...data,workoutLogs:{[today]:log},workoutImportReceipts:{[today]:receipt(log)}});
const healthSnapshot={exportedAt:'2026-12-16T15:00:00.000Z',series:{
 steps:[{date:yesterday,value:7280},{date:today,value:4113}],
 sleepMinutes:[{date:today,value:405}],exerciseMinutes:[{date:today,value:23}]
}};
const server=data=>({data:()=>({data}),exists:()=>true,metadata:{hasPendingWrites:false,fromCache:false}});
const delivered=readPlanner(server(withPlan({...blank,healthSnapshot})));

// Evaluate shipped Home, Fitness and H&W functions. Stub only unrelated cards,
// preferences and the document shell. No external code or real account is used.
const functions=[
 'mealValidDate','mealShift','mealDateText','mealNumber','hasPerformanceValue','a641HasValues',
 'isNonWorkoutDay','isUntouchedTemplate','homeWorkoutFor','homeWorkoutStats','homeDateKey','homeWeek',
 'a610Map','a610RestFor','a610Slot','a610SlotTitle','a610StatusLabel',
 'healthRows','healthDisplayValue','healthDateShort','a82ValidSleep','a82SleepRows','a82SleepText',
 'a82SleepNote','a81Rows','a81Period','a81DisplayReading','a81IsActivity','a81Unit','a81Label',
 'a81MetricDef','a81DisplayMetric','a81Source','a81GoalLink','a813Spark','a81Today',
 'p52Chart','p521Info','b539Num','b539HealthCell','overviewDay','b533HomeSummary'
].map(fn).join('\n');
const render=new Function('state','today',[
 span('const esc=s=>','const go=id=>'),
 span('const healthDisplayMetrics=[','function a82ValidSleep('),
 span('const p52Number=','\n'),
 functions,
 `const localDate=()=>today,homeGlyph=()=>'',mealDayEntries=()=>[],mealTotals=()=>({}),
  habitTrackerStats=()=>({}),WORKOUT_SECTION_LABELS={},workoutSection=e=>e.block,
  b5312Schema={},b5312Pref=()=>({metrics:['steps','exerciseMinutes','sleepMinutes'],range:7}),
  a83BodyLatest=()=>null,a83BodyToday=()=>'',b5310ReadCheckin=()=>({}),a6411Prefs=()=>({long:'mi'}),
  readGoals=()=>({}),v6ModulePref=()=>({order:['steps','exerciseMinutes','sleepMinutes'],hidden:[]});`,
 'function hero(){',
 span(' const today=localDate(),now=new Date(),log=homeWorkoutFor(state,today),stats=homeWorkoutStats(log);',' const meals=mealDayEntries(state,today);'),
 'const htmlParts=[];',
 span(' const ring=stats.total?', ' htmlParts.push(b539Weekly(today,week));'),
 'return htmlParts.join("");}',
 `const slot=a610Slot(state,today);
 return {training:hero(),fitnessTitle:a610SlotTitle(slot),fitnessStatus:slot.status,
   summary:b533HomeSummary('health'),steps:b539HealthCell(a81MetricDef('steps'),today),health:a81Today(today),
   sleep:a82SleepRows(state.healthSnapshot,state.dailyCheckins),week:a81Period(state.healthSnapshot,'steps',today,7)};`
].join('\n'));

test('incoming session populates Home and Fitness, checking a set updates status, removed dates remain hidden',()=>{
 const empty=render(blank,today),next=render(delivered,today);
 assert.match(empty.training,/No workout planned yet/);
 assert.match(next.training,/Bike &amp; mobility/);
 assert.match(next.training,/0 of 4 sets checked/);
 assert.match(next.training,/Start workout/);
 assert.equal(next.fitnessTitle,workout.title);
 assert.equal(next.fitnessStatus,'planned');
 const edited=structuredClone(delivered);
 edited.workoutLogs[today].sets.row=[{done:true,actualReps:10}];
 const progress=render(edited,today);
 assert.match(progress.training,/1 of 4 sets checked/);
 assert.match(progress.training,/Continue workout/);
 assert.equal(progress.fitnessStatus,'progress');
 const removed=render({...edited,workoutRemovedDates:{[today]:true}},today);
 assert.equal(removed.fitnessStatus,'blocked');
 assert.doesNotMatch(removed.training,/Bike/);
 assert.equal(render({...blank,trainingRestDays:{[today]:{planned:true}}},today).fitnessStatus,'planned-rest');
});

test('Home and H&W recalculate readings on a new snapshot without adding partial steps to past-week averages',()=>{
 const view=render(delivered,today);
 assert.match(view.summary,/4,113 steps/);
 assert.match(view.steps,/4,113/);
 assert.match(view.health,/View Steps trend, 4,113, Today so far/);
 assert.match(view.health,/6h 45m/);
 assert.match(view.health,/Last export/);
 assert.deepEqual(view.week.complete,[{date:yesterday,value:7280}]);
 const newer=structuredClone(delivered);
 newer.healthSnapshot.series.steps.push({date:today,value:7501},{date:'2026-12-17',value:8999});
 newer.dailyCheckins={[today]:{sleepMinutes:460}};
 const refreshed=render(newer,today);
 for(const panel of [refreshed.steps,refreshed.summary,refreshed.health]){
  assert.match(panel,/7,501/);
  assert.doesNotMatch(panel,/4,113|8,999/);
 }
 assert.deepEqual(refreshed.sleep,[{date:today,value:460,source:'Manual'}]);
 assert.match(refreshed.health,/7h 40m/);
 assert.equal(delivered.healthSnapshot.series.steps.length,2);
});

test('an external upload and a pending task merge without treating the upload as an app edit',async()=>{
 const pending={...blank,todoItems:{item:{id:'item',type:'task',title:'Take a walk'}}};
 const draft=draftText('fixture',blank,pending);
 assert.doesNotMatch(draft,/healthSnapshot|workoutLogs|workoutImportReceipts/);
 const {base,desired}=recoverDraft(draft,'fixture',delivered);
 assert.deepEqual(desired,mergePlanner(delivered,blank,pending));
 assert.deepEqual(describeChanges(base,desired),[['Tasks & habits','1 added']]);
 assert.deepEqual(render(desired,today),render(delivered,today));
 let mask;
 await syncPlanner({base,desired,current:()=>true,ref:'sample',serverTimestamp:()=>1,
   runTransaction:(_,run)=>run({get:()=>server(delivered),update:(_,patch)=>mask=patch})});
 assert.deepEqual(mask,{'data.todoItems':pending.todoItems,updatedAt:1});
 for(const field of ['healthSnapshot','workoutImportReceipts']){
  assert.throws(()=>validateEdit(base,{...desired,[field]:{}}),{code:'planner-invalid'});
 }
});

test('a replacement never inherits a draft for removed exercises or a competing rest day',()=>{
 const revision={...workout,title:'Revised plan',sourceSha:'b'.repeat(40),exercises:[{id:'other',name:'Walk',sets:1}]};
 const remote=withPlan(delivered,revision);
 const local=structuredClone(delivered);
 local.workoutLogs[today].sets.warm=[{done:true}];
 assert.throws(()=>mergePlanner(remote,delivered,local),{code:'conflict'});
 assert.equal(recoverDraft(draftText('fixture',delivered,local),'fixture',remote).conflict,true);
 assert.throws(()=>mergePlanner(delivered,blank,{...blank,trainingRestDays:{[today]:{planned:true}}}),{code:'conflict'});
 assert.deepEqual(mergePlanner(remote,delivered,delivered),remote);
});

test('even identical exercise IDs cannot carry stale set data into a different delivery revision',async()=>{
 const revised=withPlan(delivered,{...workout,sourceSha:'c'.repeat(40)});
 const pending=structuredClone(delivered);
 pending.workoutLogs[today].sets.row=[{done:true,weight:30,actualReps:8}];
 const draft=draftText('fixture',delivered,pending);
 const restored=recoverDraft(draft,'fixture',revised);
 assert.equal(restored.conflict,true);
 assert.deepEqual(restored.desired.workoutLogs[today].sets,pending.workoutLogs[today].sets);
 let writes=0;
 await assert.rejects(syncPlanner({base:restored.base,desired:restored.desired,current:()=>true,ref:'sample',
   serverTimestamp:()=>1,runTransaction:(_,run)=>run({get:()=>server(revised),update:()=>writes++})}),{code:'conflict'});
 assert.equal(writes,0);
 const healthOnly={...delivered,healthSnapshot:{series:{steps:[{date:today,value:8200}]}}};
 const combined=mergePlanner(healthOnly,delivered,pending);
 assert.deepEqual(combined.healthSnapshot,healthOnly.healthSnapshot);
 assert.deepEqual(combined.workoutLogs[today],pending.workoutLogs[today]);
 assert.deepEqual(combined.workoutImportReceipts,delivered.workoutImportReceipts);
});
