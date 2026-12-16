// No remote reads or writes. Exercise the real transaction and renderer on
// disposable dates, including delivery races and restart after a lost reply.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import test from 'node:test';
import {readPlanner,proposedPlanner,syncPlanner,unprotectedRestDates,protectRestDates,draftText,recoverDraft,describeChanges} from '../alpha-sync.js';
const today='2026-12-16',next='2026-12-17',later='2026-12-18',past='2026-12-15';
const rest={createdAt:'2026-12-16T12:00:00.000Z'};
const blank=()=>({menu:{},groceries:[],workoutLogs:{},workoutRemovedDates:{}});
const restDate=(date=today)=>({...blank(),trainingRestDays:{[date]:rest}});
const sha='a'.repeat(40);
const workout={title:'Cardio',day:'Wednesday',exercises:[{id:'walk',name:'Walk',sets:1}],sets:{},importSource:'chatgpt',sourceSha:sha};
const delivery=()=>({...blank(),workoutLogs:{[today]:workout},workoutImportReceipts:{[today]:{sha}}});
const snap=data=>({exists:()=>true,metadata:{fromCache:false,hasPendingWrites:false},data:()=>({data})});
function store(data){
 const writes=[];
 const wire=structuredClone(data);
 const read=()=>readPlanner(snap(wire));
 const sdk={ref:'fixture',serverTimestamp:()=>42,current:()=>true,
  runTransaction:(_,run)=>run({get:()=>snap(wire),update:(_,patch)=>{
   writes.push(patch);
   for(const [key,value] of Object.entries(patch)){
    if(key==='updatedAt')continue;
    assert.match(key,/^data\.\w+$/);
    wire[key.slice(5)]=structuredClone(value);
   }
  }})};
 return {wire,read,writes,sdk,save:(base,desired)=>syncPlanner({...sdk,base,desired}),
  repair:(base,options)=>protectRestDates({...sdk,base,today,...options})};
}
const page=readFileSync(new URL('../alpha.html',import.meta.url),'utf8');
const src=JSON.parse(page.match(/const snapshot=("(?:\\.|[^"\\])*");\s*\/\/ LIVE_ENTRY_START/)[1]);
function fn(name){
 const i=src.indexOf('\nfunction '+name+'(');
 assert.ok(i>=0,name);
 const e=src.indexOf('\n',i+1);
 return src.slice(i,src.slice(i,e).trimEnd().endsWith('}')?e:src.indexOf('\n}',e)+2);
}
const ui=new Function([
 ['mealValidDate','mealShift','hasPerformanceValue','a641HasValues','isNonWorkoutDay','isUntouchedTemplate',
  'homeWorkoutFor','homeWorkoutStats','a610Map','a610RestFor','a610Slot','a610DateAllowed',
  'a610Protected','a610FindMovable','a610MovePatch','a643ReplaceReason','b53142HasActual'].map(fn).join('\n'),
 'const dayForDate=d=>d;return {slot:a610Slot,move:a610MovePatch};'
].join('\n'))();
test('saving rest atomically pauses delivery, keeps Fitness editable and preserves manual exclusions on clear',async()=>{
 const base={...blank(),workoutRemovedDates:{[later]:true}};
 const s=store(base);
 const desired=proposedPlanner(base,base,{...base,trainingRestDays:{[today]:rest}});
 const saved=await s.save(base,desired);
 assert.equal(s.writes.length,1);
 assert.deepEqual(saved.written.sort(),['trainingRestDays','workoutRemovedDates']);
 const pause=s.wire.workoutRemovedDates[today];
 assert.ok(pause&&pause!==true);
 assert.deepEqual(saved.planner,desired);
 assert.deepEqual(saved.planner,s.read());
 assert.equal(ui.slot(s.read(),today).status,'planned-rest');
 assert.equal(ui.slot(s.read(),later).status,'blocked');
 assert.deepEqual(unprotectedRestDates(saved.planner,today),[]);
 assert.deepEqual(unprotectedRestDates(s.read(),today),[]);
 assert.deepEqual(await s.save(base,desired),{planner:desired,written:[]});
 await s.save(s.read(),{...s.read(),trainingRestDays:{}});
 assert.deepEqual(s.wire.workoutRemovedDates,{[later]:true});
 assert.equal(ui.slot(s.read(),today).status,'empty');
});
test('program rest follows a move or swap while a completed rest record allows normal history',async()=>{
 const s=store(blank());
 const p={...restDate(),trainingRestDays:{[today]:{...rest,runId:'p',assignmentId:'a'}},trainingProgramRuns:{p:{id:'p'}}};
 await s.save(blank(),p);
 let base=s.read();
 await s.save(base,{...base,...ui.move(base,today,next,today)});
 assert.deepEqual(Object.keys(s.wire.workoutRemovedDates),[next]);
 s.wire.workoutLogs[today]=workout;
 base=s.read();
 await s.save(base,{...base,...ui.move(base,next,today,today)});
 assert.equal(ui.slot(s.read(),today).rest.assignmentId,'a');
 assert.equal(ui.slot(s.read(),next).log.title,workout.title);
 assert.deepEqual(Object.keys(s.wire.workoutRemovedDates),[today]);
 const logged={dayType:'rest',sets:{},exercises:[],status:'finished',finishedAt:rest.createdAt};
 base=s.read();
 await s.save(base,{...base,trainingRestDays:{},workoutLogs:{...base.workoutLogs,[today]:logged}});
 assert.deepEqual(s.wire.workoutRemovedDates,{});
 assert.deepEqual(s.read().workoutLogs[today],logged);
});
test('a race, manual exclusion, or existing progress cannot be silently replaced with rest',async()=>{
 const started={...workout,sets:{walk:[{weight:0,done:false}]}};
 const finished={...workout,status:'finished'};
 for(const cloud of [delivery(),{...blank(),workoutRemovedDates:{[today]:true}}]){
  const s=store(cloud);
  await assert.rejects(s.save(blank(),restDate()),{code:'conflict'});
  assert.equal(s.writes.length,0);
 }
 for(const log of [started,finished,{...workout,exercises:[{skipped:true}]}]){
  const s=store({...blank(),workoutLogs:{[today]:log}});
  await assert.rejects(s.save(s.read(),restDate()),{code:'conflict'});
  assert.equal(s.writes.length,0);
 }
});
test('manual pauses preserve scheduled protection and unrelated edits do not silently repair old dates',async()=>{
 const s=store(restDate(next));
 await s.save(s.read(),{...s.read(),goals:{steps:8000}});
 assert.deepEqual(Object.keys(s.writes[0]),['data.goals','updatedAt']);
 assert.deepEqual(unprotectedRestDates(s.read(),today),[next]);
 await s.save(s.read(),{...s.read(),trainingRestDays:{[today]:rest,[next]:rest}});
 assert.deepEqual(unprotectedRestDates(s.read(),today),[next]);
 const prior=s.wire.workoutRemovedDates[today];
 await s.save(s.read(),{...s.read(),workoutRemovedDates:{[later]:true}});
 assert.deepEqual(s.wire.workoutRemovedDates,{[today]:prior,[later]:true});
 await s.save(s.read(),{...s.read(),workoutRemovedDates:{}});
 assert.deepEqual(s.wire.workoutRemovedDates,{[today]:prior});
 await assert.rejects(s.save(s.read(),{...s.read(),workoutRemovedDates:{[later]:prior}}),{code:'planner-invalid'});
});
test('one-time protection of older dates rechecks time, ownership, occupancy, and the exact reviewed rest in the transaction',async()=>{
 const active='2026-12-19',manual='2026-12-20',another='2026-12-21';
 const data={...blank(),trainingRestDays:{[today]:rest,[next]:rest,[later]:rest,[past]:rest,[active]:rest,[manual]:rest,'2026-02-30':rest},
  workoutLogs:{[active]:workout},workoutRemovedDates:{[manual]:true}};
 const s=store(data);
 const before=s.read();
 assert.deepEqual(unprotectedRestDates(before,today),[today,next,later]);
 assert.deepEqual(unprotectedRestDates(before,'2026-02-31'),[]);
 s.wire.trainingRestDays[next]={...rest,runId:'other'};
 s.wire.trainingRestDays[another]=rest;
 s.wire.workoutLogs[today]={...workout,status:'finished'};
 let count=0;
 await assert.rejects(s.repair(before,{current:()=>++count<3}),{code:'stale'});
 assert.equal(s.writes.length,0);
 const result=await s.repair(before);
 assert.deepEqual(result.protectedDates,[later]);
 assert.deepEqual(result.planner,s.read());
 assert.deepEqual(unprotectedRestDates(result.planner,today),[next,another]);
 assert.deepEqual(Object.keys(s.writes[0]),['data.workoutRemovedDates','updatedAt']);
 assert.deepEqual(Object.keys(s.wire.workoutRemovedDates).sort(),[later,manual]);
 assert.equal(s.wire.workoutRemovedDates[manual],true);
 await s.repair(before);
 assert.equal(s.writes.length,1);
});
test('moving a delivered session pauses only the source date, survives draft replay, and can be resumed',async()=>{
 const s=store(delivery()),base=s.read();
 const desired={...base,...ui.move(base,today,next,today)};
 const draft=draftText('uid',base,desired);
 assert.equal(describeChanges(base,desired)[0][0],'Workout delivery');
 await s.save(base,desired);
 assert.equal(ui.slot(s.read(),today).status,'blocked');
 assert.equal(ui.slot(s.read(),next).log.sourceSha,sha);
 assert.deepEqual(s.wire.workoutImportReceipts,base.workoutImportReceipts);
 assert.equal(recoverDraft(draft,'uid',s.read()).conflict,undefined);
 assert.deepEqual((await s.save(base,desired)).written,[]);
 await s.save(s.read(),{...s.read(),workoutRemovedDates:{}});
 assert.equal(ui.slot(s.read(),today).status,'empty');
 const unqueued=store({...delivery(),workoutImportReceipts:{}});
 await unqueued.save(unqueued.read(),{...unqueued.read(),...ui.move(unqueued.read(),today,next,today)});
 assert.deepEqual(unqueued.wire.workoutRemovedDates,{});
});
