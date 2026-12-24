'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm');
const path='releases/6.2.5/',read=p=>fs.readFileSync(p,'utf8');
test('6.2.5 production shell retains verified payload, settings routes and Classic chat',async()=>{
 const {editor}=JSON.parse(read('planner-6.1.15.json')),hash=crypto.createHash('sha256').update(editor).digest('hex');
 const html=read('index.html');assert.equal(hash,html.match(/data-editor-hash="([a-f0-9]+)"/)[1]);assert.match(html,/data-release="6\.2\.5"/);assert.match(html,/App build 6\.2\.5/);
 const source=read(path+'alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const libs=['briefing.js','guide.js','home-grid.js','surface-contrast.js','visual-polish.js','workout-order.js','workout-editing.js'].map(p=>read(path+p).replaceAll('export ','')).join('\n');
 const transform=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:hash,release:'6.2.5'}}},crypto.webcrypto);
 const full=await transform(read('planner-6.1.15.json'));
 assert.equal((full.match(/id="bc-native-access"/g)||[]).length,1);
 assert.match(full,/Intelligence permissions<\/button>/);
 assert.match(full,/Classic &amp; daily briefing access/);
 assert.match(full,/native-access-open/);
 assert.equal((full.match(/id="bc-assistant-settings"/g)||[]).length,1);
 assert.match(full,/Connected assistants<\/button>/);
 assert.match(full,/assistant-settings-open/);
 assert.match(source,/if\(msg\.type==='assistant-settings-open'/);
 assert.doesNotMatch(read("assistant-link-production.js"),/getIdToken|localStorage|initializeApp|signInWithPopup/);
 assert.match(full,/id="v6-settings-title" tabindex="-1"/);
 assert.match(full,/v6-settings-title'\)\.focus/);
 assert.doesNotThrow(()=>new vm.Script(full.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1]));
 assert.match(source,/if\(msg\.type==='native-access-open'/);
 assert.match(read(path+'alpha-sheet.js'),/intelligence-6\.1\.15\.html/);
 assert.doesNotMatch(read('integrations-alpha/intelligence-production-621.mjs'),/getIdToken|localStorage|signInWith|initializeAuth/);
});

async function workoutSource(){
 const raw=read('planner-6.1.15.json'),{editor}=JSON.parse(raw),hash=crypto.createHash('sha256').update(editor).digest('hex');
 const source=read(path+'alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const libs=['briefing.js','guide.js','home-grid.js','surface-contrast.js','visual-polish.js','workout-order.js','workout-editing.js'].map(p=>read(path+p).replaceAll('export ','')).join('\n');
 const transform=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:hash,release:'6.2.5'}}},crypto.webcrypto);
 return (await transform(raw)).match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
}
test('ordered workout runs, import builder, next set, and group edits maintain supplied order',async()=>{
 const native=await workoutSource();
 const slice=(a,b)=>native.slice(native.indexOf(a),native.indexOf(b,native.indexOf(a)+a.length));
 const context={a6427Label:e=>e.superset||'',a643IdentityIndex:()=>({}),flExCatalog:()=>[],a643NormalizeExercise:(e,i)=>({...e,id:String(i)}),isNonWorkoutDay:()=>false,flSwapName:e=>e,a6427Canonical:x=>x};
 vm.createContext(context);vm.runInContext([
  slice('const WORKOUT_BLOCKS=','const WORKOUT_ADD_DEFAULTS='),
  slice('function a6427Units(','function a6426PrepareGroups('),
  slice('function a6427Assign(','function a6426SelectGroup('),
  slice('function a643BuildPlan(','let a643WorkoutSwap'),
  slice('function b5313NextSet(','function b5313ClusterStats('),
  slice('function insertExerciseAtBlockEnd(','function toggleAddWorkoutExercise(')
 ].join('\n'),context);
 const names=rows=>Array.from(rows,e=>e.name),make=(blocks)=>blocks.map((block,i)=>({block,name:'Exercise '+i,sets:1,sectionExplicit:true}));
 for(const blocks of [['Warmup','Core','Lift','Cardio'],['Core','Warmup','Lift','Cardio'],['Warmup','MobilityWork','Cardio','Core','Lift'],['Warmup','Cardio','Core','Cardio','Recovery']]){
  const rows=make(blocks),expected=names(rows);
  for(const source of ['manual','library']){
   const plan=context.a643BuildPlan(rows,source);assert.deepEqual(names(plan),expected);
   const runs=context.bcWorkoutRuns(plan,context.workoutSection);assert.deepEqual(Array.from(runs,r=>r.block),blocks);
   assert.equal(new Set(Array.from(runs,r=>r.key)).size,runs.length);
   const log={exercises:plan,sets:{}};
   for(const e of plan){assert.equal(context.b5313NextSet(log).ex.id,e.id);log.sets[e.id]={0:{done:true}}}
   assert.equal(context.b5313NextSet(log),null);assert.deepEqual(names(plan),expected);
  }
 }
 const rows=make(['Warmup','Cardio','Core','Cardio','Cardio','Core']);
 rows[1].superset=rows[3].superset=rows[4].superset='Superset A';
 const units=context.a6427Units(rows,context.workoutSection);assert.deepEqual(Array.from(units,u=>Array.from(u.indices)),[[0],[1],[2],[3,4],[5]]);
 const log={exercises:rows,sets:{}};const added={name:'First cardio addition',block:'Cardio',sets:1};context.insertExerciseAtBlockEnd(log,added,'Cardio','Cardio-0');assert.equal(rows[2],added);
 const before=names(rows);context.a6427Assign(rows,rows[0],'Core','',context.workoutSection);assert.deepEqual(names(rows),before);assert.equal(rows[0].block,'Core');
});
test('section reorder moves entire contiguous run without touching labels, IDs or set records',async()=>{
 const native=await workoutSource(),slice=(a,b)=>native.slice(native.indexOf(a),native.indexOf(b,native.indexOf(a)+a.length));
 const ctx={a6427Label:e=>e.superset||''};
 vm.createContext(ctx);vm.runInContext([
  slice('const WORKOUT_BLOCKS=','const WORKOUT_ADD_DEFAULTS='),
  slice('function a6427Units(','function a6427SetLabel('),
  slice('function bcWorkoutSectionMove(','function bcSectionRunForId(')
 ].join('\n'),ctx);
 const rows=['Warmup','Core','Core','Lift','Cardio','Core'].map((block,i)=>({id:'e'+i,name:'Fixture '+i,block,sets:2,sectionExplicit:true,superset:i===1||i===2?'Superset A':''}));
 const log={exercises:rows,sets:{e1:{0:{done:true,weight:10}}}},refs=rows.slice(),before=JSON.stringify(log.sets);
 assert.equal(ctx.bcWorkoutSectionMove(rows,ctx.workoutSection,'Core-0','Warmup-0',false),true);
 assert.deepEqual(rows.map(e=>e.id),['e1','e2','e0','e3','e4','e5']);
 for(const row of rows)assert.equal(row,refs.find(e=>row.id===e.id));
 assert.equal(JSON.stringify(log.sets),before);assert.equal(rows[0].superset,'Superset A');assert.equal(rows[1].superset,'Superset A');
 assert.equal(ctx.bcWorkoutSectionMove(rows,ctx.workoutSection,'Core-0','Core-0',true),false);
});
