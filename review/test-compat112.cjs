'use strict';
// Mixed-version tests use only synthetic records and the code shipped to users.
// No browser, Firebase account or network access is required.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {validateCommand,createReview,confirmPlan}=require('../intelligence-alpha/action-provider.cjs');
const {prepSignature}=require('../intelligence-alpha/grocery-action-plans.cjs');
const text=name=>readFileSync(join(__dirname,'..',name),'utf8');
// Intentional 5.x fixture. A phone can still have the previous app open during an upgrade.
const live=text('classic.html');
const sample=JSON.parse(text('alpha.html').match(/const snapshot=("(?:\\.|[^"\\])*");\s*\/\/ LIVE_ENTRY_START/)[1]);
function part(source,start,end){
 const i=source.indexOf(start),j=source.indexOf(end,i+start.length);
 assert.ok(i>=0&&j>i,'Cannot locate source for '+start);
 return source.slice(i,j);
}
const productionMerge=new Function(part(live,'\nconst stable=v=>','// Journal only unsynced edits')+'\nreturn mergePlanner;')();
const today='2026-12-16',now=Date.parse(today+'T16:00:00Z'),slot=today+'|1',id='1f991864-13ef-4fda-8955-6a1cac7f230b';
function fixture(){
 return {menu:{},groceries:[],workoutTemplates:{},workoutRemovedDates:{},
  mealEntries:{[slot]:{name:'Eggs',status:'planned',mealType:'Lunch',protein:14,
   recipe:{servings:1,portion:1,ingredients:[{name:'Eggs',quantity:2,unit:'pieces',category:'Dairy & eggs'}],instructions:'Cook thoroughly.'},
   components:[{kind:'food',amount:2,record:{name:'Eggs',quantity:1,unit:'pieces',category:'Dairy & eggs'}}]}},
  workoutLogs:{[today]:{title:'Test session',importSource:'training-program',trainingPlan:{runId:'first'},notes:'',exercises:[{id:'row',name:'Row',sets:2,block:'Lift',reps:'10',completionMode:'sets',trackingType:'weight_reps',superset:'A'}],sets:{}}},
  healthSnapshot:{series:{steps:[{date:today,value:1234}]}},futureField:{key:'opaque'},
  goals:{sleepHours:8,steps:7500},dailyCheckins:{[today]:{mood:'Good',sleepMinutes:452,sleepQuality:'Good'}},
  trainingRestDays:{'2026-12-17':{createdAt:new Date(now).toISOString()}},
  trainingPrograms:{p:{id:'p',name:'Cycle',weeks:[{items:[{kind:'workout',templateId:'my-wkt'},{kind:'rest'},null,null,null,null,null]}]}},
  mealWeekPlans:{m:{id:'m',name:'Menu',days:Array.from({length:7},(_,i)=>({items:i?[]:[{name:'Eggs',mealType:'Lunch'}]}))}},
  alphaStorage:{'basecamp-v6-fitness-library-v1':JSON.stringify([{id:'my-wkt',name:'Test session',exercises:[]}])}};
}
// Mimic the server's application of the exact paths returned from its preview
// and confirm functions. No unrelated fields are reconstituted by the test.
function applyIntelligence(planner,input){
 const cmd=validateCommand(input,now);
 const {record}=createReview(cmd,planner,now,id);
 const {writes}=confirmPlan(record,id,cmd,planner,now+1);
 const result=structuredClone(planner);
 for(const {path,value,remove} of writes){
  assert.equal(path[0],'data');
  assert.ok(path.length>=2);
  let parent=result;
  for(const key of path.slice(1,-1))parent=parent[key]??={};
  if(remove)delete parent[path.at(-1)];
  else parent[path.at(-1)]=value;
 }
 return result;
}
test('current app cloud hydration and backup preserve Alpha-only maps',async()=>{
 const base=fixture();
 let saved,backup;
 const window={scrollY:0,renderPlanner(){}};
 const document={querySelector:()=>null,createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}};
 const url={createObjectURL:blob=>{backup=blob;return 'blob:test';},revokeObjectURL(){}};
 const source='let state;const clone=structuredClone,KEY="test",FITNESS_THEMES=[],localDate=()=>"2026-12-16";\n'+
  part(live,'function ensureWorkoutState()', 'const localDate=')+
  part(live,'window.getLocalPlanner=()=>',';window.renderPlanner=()=>')+';\n'+
  part(live,'function exportFitnessBackup()', "document.addEventListener('pointerdown',e=>{const p=document.getElementById('theme-picker')")+
  '\nreturn exportFitnessBackup';
 const exportBackup=new Function('window','document','localStorage','URL','setTimeout',source)(window,document,{setItem:(_,value)=>saved=JSON.parse(value)},url,()=>{});
 window.applyCloudPlanner(base);
 assert.deepEqual(saved,base);
 assert.deepEqual(window.getLocalPlanner(),base);
 exportBackup();
 assert.deepEqual(JSON.parse(await backup.text()).data,base);
});
test('older app with a stale journal preserves concurrent Alpha data on an independent save',()=>{
 const remote=fixture(),base={menu:{},groceries:[],healthSnapshot:{series:{}}};
 const draft={...base,groceries:[{id:'g',name:'Milk',checked:false}],healthSnapshot:{series:{steps:[]}}};
 assert.deepEqual(productionMerge(remote,base,draft),{...remote,groceries:draft.groceries});
});
test('prepared meal signatures agree in Alpha, production, and Intelligence',()=>{
 const rec=fixture().mealEntries[slot];
 for(const html of [live,sample]){
  const sign=new Function(part(html,'function b53162PrepSignature(', 'function b53162PrepRows(')+'return b53162PrepSignature')();
  assert.equal(sign(rec),prepSignature(rec));
 }
});
test('confirmed Intelligence meal logging keeps Alpha components and unrelated app edits',()=>{
 const base=fixture();
 const remote=applyIntelligence(base,{type:'log_meal',target:'Lunch',date:today,today});
 const desired=structuredClone(base);
 desired.goals.steps=9000;
 const result=productionMerge(remote,base,desired);
 assert.deepEqual(result,{...desired,mealEntries:{[slot]:{...base.mealEntries[slot],status:'eaten'}}});
 const removed=structuredClone(base);delete removed.mealEntries[slot];
 assert.throws(()=>productionMerge(remote,base,removed),/Conflicting/);
});
test('Intelligence refuses a new workout on an Alpha planned rest day',()=>{
 const command={type:'plan_workout',date:'2026-12-17',today,mode:'create',title:'Test',exercises:[{name:'Row',block:'Lift',sets:2,reps:'10 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:''}]};
 const planner=fixture(),cmd=validateCommand(command,now);
 assert.throws(()=>createReview(cmd,planner,now,id),{code:'failed-precondition'});
 delete planner.trainingRestDays[command.date];
 assert.ok(createReview(cmd,planner,now,id).summary);
});
test('current app preserves independent Intelligence set logging but rejects a concurrent workout deletion',()=>{
 const base=fixture();
 const remote=applyIntelligence(base,{type:'log_workout_set',date:today,today,exercise:'Row',setNumber:1,actuals:{weight:{value:45,unit:'lb'},reps:10}});
 const draft=structuredClone(base);
 draft.workoutLogs[today].notes='Changed in app';
 const result=productionMerge(remote,base,draft);
 assert.deepEqual(result.workoutLogs[today],{...remote.workoutLogs[today],notes:'Changed in app'});
 assert.equal(result.workoutLogs[today].sets.row[0].weight,45);
 delete draft.workoutLogs[today];draft.workoutRemovedDates[today]=true;
 assert.throws(()=>productionMerge(remote,base,draft),/Conflicting/);
});

// Simulate both transaction orders with the actual Alpha storage and merge
// modules. Fixtures never leave this process.
async function modules(){
 const [{mergePlanner},{encodePlanner,decodePlanner,validateWrite}]=await Promise.all([
  import('../alpha-merge.js'),import('../alpha-codec.js')
 ]);
 return {mergePlanner,encodePlanner,decodePlanner,validateWrite};
}
test('11.2 schedules, libraries and live-app edits survive a complete mixed-version round trip',async()=>{
 const {mergePlanner,encodePlanner,decodePlanner,validateWrite}=await modules();
 const initial=fixture(),base=decodePlanner(initial),alpha=structuredClone(base);
 alpha.trainingPrograms.p.weeks[0][2]={kind:'rest'};
 alpha.mealWeekPlans.m.days[2].push({name:'Lunch bowl',mealType:'Lunch'});
 alpha.alphaStorage['basecamp-v6-nav-order']=JSON.stringify(['home','health','meals','fitness','life']);
 const oldDraft=structuredClone(initial);
 oldDraft.mealEntries[slot].status='eaten';
 const first=encodePlanner(mergePlanner(base,base,alpha));
 validateWrite(first);
 const oldAfterAlpha=productionMerge(first,initial,oldDraft);
 const alphaAfterOld=encodePlanner(mergePlanner(decodePlanner(oldDraft),base,alpha));
 validateWrite(oldAfterAlpha);
 validateWrite(alphaAfterOld);
 assert.deepEqual(oldAfterAlpha,alphaAfterOld);
 assert.deepEqual(decodePlanner(oldAfterAlpha),{...alpha,mealEntries:oldDraft.mealEntries});
 assert.deepEqual(initial,fixture());
});
test('Alpha reconciles independent edits with an actual confirmed Intelligence write and rejects stale removal',async()=>{
 const {mergePlanner,encodePlanner,decodePlanner,validateWrite}=await modules();
 const initial=fixture(),base=decodePlanner(initial),draft=structuredClone(base);
 const remote=applyIntelligence(initial,{type:'log_workout_set',date:today,today,exercise:'Row',setNumber:1,actuals:{weight:{value:45,unit:'lb'},reps:10}});
 draft.workoutLogs[today].sets.row=[null,{done:true,weight:50,weightUnit:'lb',actualReps:8}];
 const expected=structuredClone(remote);
 expected.workoutLogs[today].sets.row.push(draft.workoutLogs[today].sets.row[1]);
 const saved=encodePlanner(mergePlanner(decodePlanner(remote),base,draft));
 validateWrite(saved);
 assert.deepEqual(saved,expected);
 delete draft.workoutLogs[today];draft.workoutRemovedDates[today]=true;
 assert.throws(()=>mergePlanner(decodePlanner(remote),base,draft),{code:'conflict'});
});
test('a stale Alpha meal removal cannot erase an Intelligence-confirmed meal log',async()=>{
 const {mergePlanner,decodePlanner}=await modules();
 const initial=fixture(),base=decodePlanner(initial),draft=structuredClone(base);
 const remote=applyIntelligence(initial,{type:'log_meal',target:'Lunch',date:today,today});
 delete draft.mealEntries[slot];
 assert.throws(()=>mergePlanner(decodePlanner(remote),base,draft),{code:'conflict'});
});
