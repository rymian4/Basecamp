// Exercise the generated frame and its real routing, bootstrap, memory store,
// edit hook and refresh handler. The DOM and page renderers are in-memory doubles.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const fixture=readFileSync(path.join(__dirname,'..','alpha.html'),'utf8');
const origin='https://planner.example.test';
const blank={menu:{},groceries:[]};
const nav='basecamp-v6-nav-order',lib='basecamp-v6-fitness-library-v1';
const app=import('../alpha-sandbox.js').then(async mod=>{
 const html=mod.sandboxPage(await mod.extractSnapshot(fixture),origin);
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 const shell=scripts.find(([,attrs])=>attrs.includes('private-source'))[2];
 return {html,shell,boot:scripts.at(-1)[2],memory:scripts[0][2]};
});

async function open(initial=blank){
 const {shell,boot,memory}=await app;
 const lines=shell.split('\n');
 function line(start){
  const result=lines.find(v=>v.startsWith(start));
  assert.ok(result,start);return result;
 }
 function fn(name){
  const start=line('function '+name+'('),i=lines.indexOf(start);
  return start.endsWith('}')?start:lines.slice(i,lines.indexOf('}',i+1)+1).join('\n');
 }
 const fixture=[
  ...['const sectionGroup=','const KEY=','const clone=x=>','const makeWorkoutTemplates=','const localDate=',
   'const v6NavKey=','const v6NavDefaults=','let v6NavOrder=','try{v6NavOrder=','const v6ModuleKey=',
   'let v6ModulePrefs=','const a94OrderKey=','let a94Orders=','const todoTabDefaultKey=','const todoTabViews=',
   'let todoTabDefault=','const homeLayoutKey=','const FITNESS_THEMES=','let v6NavDrag=','let v6ModuleArea=',
   'let a94OrderScope=','let activeExerciseDrag=','let activeHomeDrag=','let activeHabitDrag=','let homeActionDrag=',
   'let flTemplateDrag=','let mealReorderDate=','let editingGrocery=','let addingExerciseIn=','let workoutDate=',
   'const workoutTimer=','let b5313EditExercises=','let listsGroceries=','let progressView=','let a761Trail=',
   'let a81HealthView=','let a84TrendEnd=','let a651GoalDomain=','let habitTrackerDate=','const a651Domains='].map(line),
  shell.slice(shell.indexOf('const builtinScheduledLists='),shell.indexOf('function scheduledListDefinition(')),
  ...['showTab','activeSectionGroup','v6ProgressGroup','v6NormalizeNavOrder','v6ApplyNavOrder','validListsDefault',
   'ensureWorkoutState','a76LifeSubview','homeOpenWorkout','homeOpenMeals','navigateAppTab','mealToday',
   'openListGroceries','openListsOverview','openCustomList','scheduledListDefinition','scheduledList',
   'validTodoTabView','todoViewForEntry','activeCustomList','a81OpenHealth','openProgress','a651OpenDomainGoals'].map(fn),
  `let homeLayoutEditing=false,homeLayout={},renderCount=0;
   const noop=()=>{},renderHomeDashboard=noop,renderMenu=noop,renderListsOverview=noop,renderTodos=noop,
    renderGroceries=noop,renderProgressPage=noop,a92ClearTaskFilters=noop,refreshAppNavigation=noop,
    v6RefreshSubtabs=noop,a761Route=noop,a761TrackNavigation=noop,selectWorkoutDate=d=>{workoutDate=d},selectMealDate=noop,
    a82HealthMetrics=[],a83IsBody=()=>false;
   window.renderPlanner=()=>{renderCount++;window.scrollY=0};
   ensureWorkoutState();`,
  shell.slice(shell.indexOf('window.connectAlphaControls('))
 ].join('\n');
 const messages=[],listeners={},elements={},timers=[];
 const panels=['home','workouts','menu','groceries','todos','progress','lists','fitness-library'].map(id=>({id,hidden:id!=='home'}));
 const document={
  addEventListener:(type,handler)=>listeners[type]=handler,
  querySelector(selector){
   if(selector==='.tab-panel:not([hidden])')return panels.find(p=>!p.hidden);
   if(selector.includes('dialog[open]'))return document.dialog;
   return null;
  },
  querySelectorAll:selector=>selector==='.tab-panel'?panels:[],
  createElement:()=>({remove(){}}),
  getElementById(id){
   if(id==='private-source')return {textContent:fixture,remove(){}};
   return panels.find(p=>p.id===id)||(elements[id]??={
    id,focus(){document.activeElement=this},matches:()=>false,closest:()=>document.dialog,classList:{contains:()=>false}
   });
  },
  body:{appendChild:node=>evaluate(node.textContent)}
 };
 let port;
 class MessageChannel{
  constructor(){this.port1={postMessage:m=>messages.push(structuredClone(m))};this.port2={peer:this.port1}}
 }
 const window={addEventListener:document.addEventListener,scrollY:0,scrollX:0,scrollTo({top}){window.scrollY=top},
  parent:{postMessage(type,target,ports){
   assert.equal(type,'basecamp:preview-port');assert.equal(target,origin);port=ports[0].peer;
  }}};
 const context=vm.createContext({window,document,MessageChannel,queueMicrotask,setTimeout:fn=>timers.push(fn)});
 const evaluate=code=>vm.runInContext(code,context);
 const send=data=>port.onmessage({data:structuredClone(data)});
 const refresh=(id,data,revision=0,reply='applied')=>{
  send({type:'refresh',id,data,revision});
  assert.deepEqual(messages.splice(0),[{type:reply,id}]);
 };
 const event=(type,e={})=>{listeners[type](e);while(timers.length)timers.shift()()};
 evaluate(memory);evaluate(boot);send(initial);
 assert.deepEqual(messages.splice(0),[{type:'ready',data:initial}]);
 return {document,window,messages,evaluate,send,refresh,event};
}

test('connected controls use only the isolated port and always return to their opener',async()=>{
 const {html}=await app;
 assert.equal((html.match(/id="alpha-intelligence"/g)||[]).length,1);
 assert.equal((html.match(/id="alpha-access"/g)||[]).length,1);
 assert.equal((html.match(/window\.parent\.postMessage/g)||[]).length,1);
 assert.equal(/id="(?:a102-open|a102-dialog)"|[.]cloudSave|localStorage|sessionStorage|indexedDB/.test(html),false);
 const {document,send,messages,window}=await open();
 assert.equal(window.connectAlphaControls,undefined);
 document.dialog=true;
 const access=document.getElementById('alpha-access');
 access.onclick();
 assert.deepEqual(messages.splice(0),[{type:'access'}]);
 send({type:'focus'});assert.equal(document.activeElement,access);
 document.dialog=false;
 send({type:'focus'});assert.equal(document.activeElement.id,'alpha-intelligence');
});

test('all nine sheet links open the matching planner pages without edits or private data',async()=>{
 const {document,send,messages}=await open({...blank,privateTag:'kept local'});
 const id=()=>document.querySelector('.tab-panel:not([hidden])').id;
 for(const destination of ['__proto__','constructor','other',['train']])send({type:'navigate',destination});
 send({type:'navigate',destination:'train',extra:1});
 assert.equal(id(),'home');
 for(const [destination,section,panel] of [
  ['train','fitness','workouts'],['nutrition','nutrition','menu'],['groceries','life','groceries'],
  ['tasks','life','todos'],['habits','life','todos'],['life','life','lists'],
  ['health','health','progress'],['goals','home','progress'],['home','home','home']
 ]){
  send({type:'navigate',destination});
  assert.equal(id(),panel);
  document.getElementById('alpha-intelligence').onclick();
  assert.deepEqual(messages.splice(0),[{type:'intelligence',section,destination}]);
 }
 await Promise.resolve();assert.deepEqual(messages,[]);
});

test('refresh preserves section, scroll and local preferences with no edit echo or revision reset',async()=>{
 const order=['lists','home','workouts','meals','health'];
 const initial={...blank,alphaStorage:{[nav]:JSON.stringify(order),future:'unchanged'}};
 const {document,window,send,refresh,evaluate,messages}=await open(initial);
 send({type:'navigate',destination:'groceries'});
 window.scrollY=240;
 const remote={...initial,groceries:[{name:'Broccoli',id:'1'}],healthSnapshot:{steps:1241},alphaStorage:{...initial.alphaStorage,[lib]:'[]'}};
 refresh(1,remote);
 assert.equal(document.querySelector('.tab-panel:not([hidden])').id,'groceries');
 assert.equal(window.scrollY,240);
 assert.deepEqual([...evaluate('v6NavOrder')],order);
 assert.equal(evaluate('demoLocal.getItem("basecamp-v6-fitness-library-v1")'),'[]');
 await Promise.resolve();assert.deepEqual(messages,[]);
 evaluate('state.groceries[0].name="My edit";save();save()');
 refresh(2,remote,0,'deferred');
 await Promise.resolve();
 const changed={...remote,groceries:[{name:'My edit',id:'1'}]};
 assert.deepEqual(messages.splice(0),[{type:'edit',data:changed}]);
 refresh(3,remote,0,'deferred');
 assert.equal(evaluate('state.groceries[0].name'),'My edit');
 const combined={...changed,healthSnapshot:{steps:3670},alphaStorage:{...remote.alphaStorage,[nav]:'["workouts"]'}};
 refresh(4,combined,1);
 refresh(5,remote,0,'deferred');
 refresh(4,remote,1,'deferred');
 assert.equal(evaluate('v6NavOrder[0]'),'workouts');
 assert.equal(evaluate('state.healthSnapshot.steps'),3670);
 assert.equal(evaluate('renderCount'),2);
 evaluate('demoLocal.removeItem("basecamp-v6-fitness-library-v1");save()');
 await Promise.resolve();
 const removed={...combined,alphaStorage:{[nav]:'["workouts"]',future:'unchanged'}};
 assert.deepEqual(messages.splice(0),[{type:'edit',data:removed}]);
 refresh(6,removed,2);
});

test('dialogs, draft fields, swipes, edits and active timers block refresh until idle',async()=>{
 const {document,refresh,evaluate,event,messages}=await open();
 const remote={...blank,groceries:[{id:'1',name:'Later'}]};
 const idle=()=>assert.deepEqual(messages.splice(0),[{type:'idle'}]);
 document.dialog=true;
 refresh(1,remote,0,'deferred');
 document.activeElement={matches:()=>true};
 document.dialog=false;event('close');
 assert.deepEqual(messages,[]);
 refresh(2,remote,0,'deferred');
 document.activeElement=null;event('focusout');idle();
 event('pointerdown',{pointerId:7});
 refresh(3,remote,0,'deferred');
 event('pointercancel',{pointerId:7});idle();
 for(const key of ['workoutTimer.running','activeExerciseDrag','editingWorkout','editingGrocery','addingExerciseIn']){
  evaluate(key+'=true');
  refresh(4,remote,0,'deferred');
  evaluate(key+'=false');event('click');idle();
 }
 assert.equal(evaluate('state.groceries.length'),0);
 refresh(5,remote);
 assert.equal(evaluate('state.groceries[0].name'),'Later');
 event('click');assert.deepEqual(messages,[]);
});

test('navigation preserves the running workout and cannot interrupt an open editor',async()=>{
 const {document,send,refresh,evaluate,messages}=await open();
 const session=evaluate('workoutDate="2025-01-01";workoutTimer.running=true;workoutTimer.startedAt=1234;JSON.stringify(workoutTimer)');
 const active=()=>document.querySelector('.tab-panel:not([hidden])').id;
 send({type:'navigate',destination:'health'});assert.equal(active(),'progress');
 send({type:'navigate',destination:'train'});assert.equal(active(),'workouts');
 assert.equal(evaluate('workoutDate'),'2025-01-01');
 assert.equal(evaluate('JSON.stringify(workoutTimer)'),session);
 refresh(1,blank,0,'deferred');
 evaluate('editingWorkout=true');
 send({type:'navigate',destination:'goals'});assert.equal(active(),'workouts');
 await Promise.resolve();assert.deepEqual(messages,[]);
});
