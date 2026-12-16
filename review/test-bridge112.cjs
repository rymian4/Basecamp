const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=file=>readFileSync(path.join(__dirname,'..',file),'utf8');
globalThis.crypto ||= require('node:crypto').webcrypto;
const base='https://planner.example.test';
const app=import('data:text/javascript;base64,'+Buffer.from(read('alpha-sandbox.js')).toString('base64')).then(async mod=>{
 const html=await mod.extractSnapshot(read('alpha.html'));
 const frame=mod.sandboxPage(html,base);
 const scripts=[...frame.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 const shell=scripts.find(([,attrs])=>attrs.includes('private-source'))[2];
 return {mod,frame,scripts,shell};
});

// Execute the real bootstrap with only the renderers stubbed. The production
// sample's stores, getter, save hook and planner defaults run inside the VM.
async function open(initial){
 const {scripts,shell}=await app;
 function line(start){
  const result=shell.split('\n').find(v=>v.startsWith(start));
  assert.ok(result,start);return result;
 }
 function span(start,end){
  const i=shell.indexOf(start),j=shell.indexOf(end,i+1);
  assert.ok(i>=0&&j>i,start);return shell.slice(i,j);
 }
 const fixture=[
  line('const v6NavKey='),line('const v6NavDefaults='),line('function v6NormalizeNavOrder('),
  line('let v6NavOrder='),line('try{v6NavOrder='),
  line('const KEY='),line('const clone=x=>'),
  line('const flKey='),line('function flRead('),line('function flWrite('),
  line('const flExKey='),line('function flExId('),line('function flExRead('),line('function flExWrite('),
  line('const makeWorkoutTemplates='),line('function ensureWorkoutState('),
  'const localDate=()=>"2026-12-16",workoutDate=localDate(),isUntouchedTemplate=()=>false;',
  line('function a6422ValidMode('),span('function normalizeCardioInterval(','function workoutPlan()'),
  'ensureWorkoutState();getWorkoutLog();demoLocal.setItem("fitness-hub-theme-v2","slate");',
 ].join('\n');
 const sent=[],events={};
 let handshake;
 class MessageChannel{
  constructor(){this.port1={postMessage:value=>sent.push(structuredClone(value))};this.port2={peer:this.port1}}
 }
 const window={addEventListener:(type,fn)=>events[type]=fn,parent:{postMessage:(type,target,ports)=>{handshake={type,target,ports}}}};
 const document={
  getElementById:id=>id==='private-source'?{textContent:fixture,remove(){}}:{classList:{contains:()=>false}},
  createElement:()=>({remove(){}}),
  body:{appendChild:node=>evaluate(node.textContent)}
 };
 const ctx=vm.createContext({window,document,MessageChannel,queueMicrotask});
 const evaluate=code=>vm.runInContext(code,ctx);
 evaluate(scripts[0][2]);
 evaluate(scripts.at(-1)[2]);
 assert.equal(handshake.type,'basecamp:preview-port');assert.equal(handshake.target,base);
 assert.equal(handshake.ports.length,1);assert.equal(sent.length,0);
 const {peer}=handshake.ports[0];
 peer.onmessage({data:structuredClone(initial)});
 assert.equal(peer.onmessage,null);
 return {window,sent,events,evaluate};
}
const blank=()=>({menu:{},groceries:[]});
const home='basecamp-home-layout-v1',nav='basecamp-v6-nav-order',templates='basecamp-v6-fitness-library-v1',exercises='basecamp-v6-exercise-catalog-v1';

test('only an isolated message channel carries the edited copy',async()=>{
 const {frame,shell,scripts,mod}=await app;
 assert.equal(mod.FRAME_PERMISSIONS,'allow-scripts allow-modals allow-forms');
 assert.match(frame,/connect-src 'none'/);
 assert.doesNotMatch(frame,/\.cloudSave|setDoc\(|runTransaction\(|onSnapshot|\.localStorage|\.sessionStorage|navigator.clipboard|type="file"|seedDemo|\bfetch\(/);
 assert.equal((frame.match(/window\.parent\.postMessage/g)||[]).length,1);
 for(const [,attrs,body] of scripts){assert.doesNotMatch(attrs,/src=/);new vm.Script(body)}
 for(const key of mod.STORAGE_KEYS)assert.ok(shell.includes("'"+key+"'"),key);
 assert.doesNotMatch(shell,/demoLocal\.setItem\(homeLayoutKey[^;]*applyHomeCardCollapse/);
 assert.match(shell,/delete state\.workoutRemovedDates\[workoutDate\];if\(state.trainingRestDays\)delete state.trainingRestDays\[workoutDate\]/);
});
test('browsing, default maps, themes, timers and no-op saves leave an empty account unchanged',async()=>{
 const initial=blank();
 const {sent,evaluate,window}=await open(initial);
 assert.ok(!window.takePreviewCopy&&!window.connectPreviewState);
 evaluate('getWorkoutLog();ensureWorkoutState();save();save(true);demoSession.setItem("tab","home");demoLocal.setItem("basecamp-shopping-mode","1");demoLocal.setItem("basecamp-last-quick-list","list1");');
 await Promise.resolve();
 assert.deepEqual(sent,[{type:'ready',data:initial}]);
 evaluate('state.groceries.push({id:"abc",name:"Cucumber"});save(true);save()');
 await Promise.resolve();
 assert.deepEqual(sent[1],{type:'edit',data:{...initial,groceries:[{id:'abc',name:'Cucumber'}]}});
 assert.equal(sent.length,2);
 evaluate('state.groceries=[];save()');await Promise.resolve();
 assert.deepEqual(sent[2],{type:'edit',data:initial});
});
test('opening real interval plans leaves prescriptions intact and edits preserve unknown values',async()=>{
 const exercise={id:'run',block:'Cardio',name:'Run intervals',sets:7,reps:'1 min run + 1 min walk'};
 const initial={...blank(),workoutLogs:{'2026-12-16':{exercises:[exercise],sets:{}}},healthSnapshot:{unchanged:true},futureField:['<fixture>']};
 const {sent,evaluate}=await open(initial);
 evaluate('getWorkoutLog();getWorkoutLog();save()');await Promise.resolve();
 assert.deepEqual(sent,[{type:'ready',data:initial}]);
 evaluate('getWorkoutLog().notes="Done";save()');await Promise.resolve();
 const expected=structuredClone(initial);expected.workoutLogs['2026-12-16'].notes='Done';
 assert.deepEqual(sent[1],{type:'edit',data:expected});
});
test('libraries and preferences hydrate before render, coalesce, round-trip and support removal',async()=>{
 const initial={...blank(),alphaStorage:{
  [nav]:'["workouts","home"]',[templates]:'[{"id":"t","name":"Run","exercises":[]}]',
  [exercises]:'[{"name":"Squat"}]',other:'ignore'
 }};
 const {sent,evaluate}=await open(initial);
 assert.equal(evaluate('v6NavOrder[0]'),'workouts');
 assert.equal(evaluate('flRead()[0].name'),'Run');
 assert.equal(evaluate('flExRead()[0].name'),'Squat');
 assert.equal(evaluate('demoLocal.getItem("other")'),null);
 evaluate('flWrite(flRead());flExWrite(flExRead())');await Promise.resolve();
 assert.deepEqual(sent,[{type:'ready',data:initial}]);
 evaluate('flWrite([]);flExWrite([{name:"Bench press"}]);demoLocal.setItem("'+home+'","{}");demoLocal.removeItem("'+nav+'");');
 await Promise.resolve();
 const desired={...blank(),alphaStorage:{[templates]:'[]',[exercises]:'[{"name":"Bench press"}]',[home]:'{}',other:'ignore'}};
 assert.deepEqual(sent[1],{type:'edit',data:desired});
 assert.equal(sent.length,2);
 const reopened=await open(sent[1].data);
 assert.equal(reopened.evaluate('flExRead()[0].name'),'Bench press');
 reopened.evaluate('demoLocal.clear()');await Promise.resolve();
 assert.deepEqual(reopened.sent[1],{type:'edit',data:{...blank(),alphaStorage:{other:'ignore'}}});
});
test('invalid metadata or a fatal frame error stops transmission',async()=>{
 for(const alphaStorage of [[],{[templates]:{}},false]){
  const {sent}=await open({...blank(),alphaStorage});
  assert.deepEqual(sent,['failed']);
 }
 const {sent,evaluate,events}=await open(blank());
 evaluate('state.goals={target:1};save()');events.error();events.unhandledrejection();
 await Promise.resolve();
 assert.deepEqual(sent,[{type:'ready',data:blank()},'failed']);
});
