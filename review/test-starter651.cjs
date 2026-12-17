'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const schema=fs.readFileSync('setup-schema.mjs','utf8').replaceAll('export ','');
const guide=fs.readFileSync('releases/6.0.51/guide.js','utf8').replaceAll('export ','');
const flow=fs.readFileSync('releases/6.0.51/setup-flow.js','utf8');
const setup=flow.slice(flow.indexOf('const $=id'),flow.lastIndexOf('}'));
const connected=fs.readFileSync('releases/6.0.51/alpha-connected.js','utf8');
const model=new Function(schema+';return {emptyProfile,recommendStarterLayout,starterLayoutDefault,planSetupChanges,STARTER_LAYOUT_KEYS,STARTER_CARD_LABELS,STARTER_ACTION_LABELS}')();
const {emptyProfile,recommendStarterLayout,starterLayoutDefault,planSetupChanges,STARTER_LAYOUT_KEYS:keys}=model;
const empty=()=>({menu:{},groceries:[],prep:[],progress:[],workoutLogs:{},workoutTemplates:{},mealEntries:{},mealLibrary:{},todoItems:{},goals:{},dailyCheckins:{},bodyMeasurements:{},alphaStorage:{}});
const profile=(focus,extra={})=>({...emptyProfile(),focus,...extra});
const today='2026-12-16';
test('each single-area starter has relevant cards, shortcut buttons and prioritized native navigation',()=>{
 const f=recommendStarterLayout(empty(),profile(['fitness']));assert.deepEqual(f.visible,['briefing','training','upcomingTraining']);assert.deepEqual(f.actions,['workout','training-plan','history','goals']);assert.deepEqual(f.navigation.slice(0,2),['home','workouts']);
 const n=recommendStarterLayout(empty(),profile(['nutrition'],{planning:['groceries','recipes']}));assert.deepEqual(n.visible,['briefing','meals','pinned']);assert.deepEqual(n.layout.pinnedLists,['groceries']);assert.deepEqual(n.actions,['add-meal','meal-library','add-grocery','meal-plan']);assert.deepEqual(n.navigation.slice(0,2),['home','meals']);
 const l=recommendStarterLayout(empty(),profile(['life'],{life:['lists']}));assert.deepEqual(l.visible,['briefing','todos','habits']);assert.equal(l.actions[0],'lists');assert.equal(l.layout.todoHabits,'hide');assert.deepEqual(l.navigation.slice(0,2),['home','lists']);
 const h=recommendStarterLayout(empty(),profile(['health'],{wellness:['sleep','recovery']}));assert.deepEqual(h.visible,['briefing','checkin','health']);assert.equal(h.actions[0],'health-checkin');assert.deepEqual(h.navigation.slice(0,2),['home','health']);assert.deepEqual(h.layout.cardSettings.health.metrics,['sleepMinutes','restingHR','hrv']);assert.deepEqual(h.healthMetrics,['sleepMinutes','restingHR','hrv']);
 assert.equal(JSON.parse(h.updates[keys.modules]).health.hidden.includes('steps'),true);
 for(const r of [f,n,l,h]){assert.equal(new Set(r.navigation).size,5);assert.equal(r.layout.order.length,Object.keys(model.STARTER_CARD_LABELS).length);assert.ok(r.visible.every(x=>!r.layout.hidden.includes(x)));assert.equal(new Set(r.actions).size,4)}
});
test('combined and no-focus recommendations stay compact, keep all tabs available, and never invent planner data',()=>{
 const d=empty(),before=JSON.stringify(d),p=profile(['fitness','nutrition','life','health']);
 const r=recommendStarterLayout(d,p);assert.deepEqual(r.actions,['workout','add-meal','add-todo','health-today']);for(const card of ['training','meals','todos','health'])assert.ok(r.visible.includes(card));assert.ok(r.visible.length<=8);
 assert.deepEqual(recommendStarterLayout(d,profile([])),r);assert.equal(JSON.stringify(d),before);
 const plan=planSetupChanges(d,p,today,{applyLayout:true});assert.equal(plan.layoutApplied,true);assert.deepEqual(Object.keys(plan.updates).sort(),['alphaStorage','preferences']);assert.equal(JSON.stringify(d),before);
});
test('only a blank new account defaults to the recommendation; keeping current layout never writes alphaStorage',()=>{
 assert.equal(starterLayoutDefault(empty()),true);
 for(const patch of [{preferences:{basecampSetup:{version:1}}},{alphaStorage:{[keys.home]:'{}'}},{alphaStorage:{[keys.nav]:'[]'}},{todoItems:{x:{title:'task'}}},{mealEntries:{x:{}}},{healthSnapshot:{series:{}}}])assert.equal(starterLayoutDefault({...empty(),...patch}),false);
 const d={...empty(),alphaStorage:{[keys.home]:'{"hidden":["training"]}',[keys.nav]:'["home","lists","meals","health","workouts"]',unknown:'keep'}};
 for(const options of [{},{applyLayout:false}]){const result=planSetupChanges(d,profile(['fitness']),today,options);assert.equal(result.layoutApplied,false);assert.equal(Object.hasOwn(result.updates,'alphaStorage'),false)}
});
test('explicit replacement preserves pinned lists, per-card settings, existing H&W modules and unrelated storage',()=>{
 const home={order:['todos'],hidden:['training'],actions:['habits'],pinnedLists:['custom-list'],tones:{todos:'dark'},cardSettings:{health:{metrics:['steps'],range:30}},todoView:'upcoming'};
 const modules={health:{order:['steps'],hidden:['sleepMinutes']},fitness:{order:['details']}};
 const d={...empty(),alphaStorage:{[keys.home]:JSON.stringify(home),[keys.nav]:'["home","lists","meals","health","workouts"]',[keys.modules]:JSON.stringify(modules),other:'opaque'}};
 const before=JSON.stringify(d),r=planSetupChanges(d,profile(['nutrition','health'],{wellness:['sleep']}),today,{applyLayout:true}),out=r.updates.alphaStorage,layout=JSON.parse(out[keys.home]);
 assert.deepEqual(layout.pinnedLists,['custom-list','groceries']);assert.deepEqual(layout.tones,home.tones);assert.deepEqual(layout.cardSettings,home.cardSettings);assert.equal(layout.todoView,'upcoming');assert.equal(out[keys.modules],d.alphaStorage[keys.modules]);assert.equal(out.other,'opaque');assert.equal(JSON.stringify(d),before);
 assert.throws(()=>recommendStarterLayout({...empty(),alphaStorage:{[keys.home]:'bad json'}},profile(['fitness'])),/could not be read/);
});
test('starter choices are accepted by actual native planner normalizers and wellness shortcut handlers are present',()=>{
 const gs=fs.readFileSync('releases/6.0.51/guide.js','utf8').replaceAll('export ','');
 const source=connected.slice(connected.indexOf('function mobileScrollEditor('),connected.indexOf('function status(message='));
 const bs=fs.readFileSync('releases/6.0.51/briefing.js','utf8').replaceAll('export ','');
 const a=new Function(bs+'\n'+gs+'\n'+source+';return {releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
 const editor=JSON.parse(fs.readFileSync('planner-6.0.51.json','utf8')).editor;
 const out=a.releaseBriefingEditor(a.releaseNutritionGroceriesEditor(a.releaseListHeadersEditor(a.releaseSettingsEditor(a.mobileScrollEditor(a.releaseGuidedEditor(editor)),'6.0.51'))));
 const script=out.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(script));
 assert.match(out,/id="bc-personalize"/);assert.match(out,/'health-checkin':\{label:'Check in',icon:'check',run:\(\)=>b5310OpenCheckin\(\)/);assert.match(out,/'health-trends':\{label:'Health trends',icon:'chart',run:\(\)=>a81OpenHealth\('trends'\)/);
 const cardCode=out.slice(out.indexOf('const homeCardNames='),out.indexOf('let homeActionDraft='));
 const settingsCode=out.slice(out.indexOf('const b5312Schema='),out.indexOf('function b5312Pref('));
 const normalizeCode=out.slice(out.indexOf('function normalizeHomeLayout('),out.indexOf('let homeLayout='));
 const native=new Function(cardCode+settingsCode+normalizeCode+";function validHomeTodoView(v){return v||'today'};return {normalizeHomeLayout,homeCardKeys,homeActionCatalog}")();
 const areas=['fitness','nutrition','life','health'];
 for(let mask=0;mask<16;mask++){
  const p=profile(areas.filter((_,i)=>mask&(1<<i))),r=recommendStarterLayout(empty(),p),normalized=native.normalizeHomeLayout(r.layout);
  assert.deepEqual(normalized.order.filter(x=>!normalized.hidden.includes(x)),r.visible);
  assert.deepEqual(normalized.actions,r.actions);
  assert.ok(r.actions.every(x=>Object.hasOwn(native.homeActionCatalog,x)));
 }
 assert.match(connected,/if\(msg\.type==='personalize'&&Object\.keys\(msg\)\.length===1\)/);assert.match(connected,/canUpdate\(\)\.then\(note=>\{\s*if\(!current\(request\)\)return;\s*if\(note===true\)window\.location\.assign\('\.\/setup.html'\)/);
});
function harness(initial,p){
 class N{constructor(tag){this.tag=tag;this.children=[];this.classList={toggle(){}};this.checked=false;this.hidden=false;}append(...nodes){this.children.push(...nodes)}replaceChildren(...nodes){this.children=nodes;}}
 const nodes=new Map(),doc={getElementById:id=>{if(!nodes.has(id))nodes.set(id,new N('root'));return nodes.get(id)},createElement:tag=>new N(tag),body:{dataset:{},style:{}},documentElement:{style:{setProperty(){}}},querySelector:()=>null};
 const account={uid:'own',emailVerified:true},auth={currentUser:account},writes=[],map=new Map();let remote=initial;
 const ctx={auth,db:{},demo:false,session:null,deviceStorage:()=>ctx.localStorage,doc:(_db,...path)=>path,onAuthStateChanged:()=>{},getDocFromServer:async()=>({exists:()=>true,data:()=>({data:remote})}),runTransaction:async(_db,fn)=>fn({get:async()=>({exists:()=>true,data:()=>({data:remote})}),update:(...args)=>writes.push(args)}),FieldPath:class{constructor(...args){this.args=args}},serverTimestamp:()=>0,document:doc,window:{scrollTo(){}},localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
 const a=new Function(...Object.keys(ctx),schema+'\n'+guide+'\n'+setup+';return {init(data,p){uid="own";baseline=data;profile=p;summary(document.getElementById("fields"))},chooseTheme(value){themeChoice=value},save};')(...Object.values(ctx));
 a.init(initial,p);
 const find=(n,id)=>n.id===id?n:n.children?.map(x=>find(x,id)).find(Boolean);
 return {choose:find(doc.getElementById('fields'),'applyLayout'),nodes,writes,save:a.save,chooseTheme:a.chooseTheme,remote:d=>{remote=d}};
}
test('setup review actually defaults new accounts to previewed layout and saves only through private account transaction',async()=>{
 const d=empty(),h=harness(d,profile(['nutrition']));assert.equal(h.choose.checked,true);await h.save();assert.equal(h.writes.length,1);assert.deepEqual(h.writes[0][0],['users','own','planner','main']);assert.ok(h.writes[0].some(x=>x?.args?.join('.')==='data.alphaStorage'));assert.match(h.nodes.get('result').textContent,/personalized/);assert.deepEqual(h.nodes.get('setup-start').children.slice(1).map(x=>x.href),['./?bc-open=nutrition']);
 const older={...empty(),alphaStorage:{[keys.home]:'{"actions":["habits"]}'}},x=harness(older,profile(['nutrition']));assert.equal(x.choose.checked,false);await x.save();assert.equal(x.writes.length,1);assert.equal(x.writes[0].some(v=>v?.args?.join('.')==='data.alphaStorage'),false);assert.match(x.nodes.get('result').textContent,/current layout was kept/);
 const y=harness(older,profile(['fitness']));y.choose.checked=true;y.choose.onchange();y.remote({...older,alphaStorage:{[keys.home]:'{"actions":["add-todo"]}'}});await y.save();assert.equal(y.writes.length,0);assert.match(y.nodes.get('status').textContent,/changed on another device/);
 const z=harness(older,profile(['fitness']));z.choose.checked=true;z.choose.onchange();await z.save();assert.equal(z.writes.length,1);assert.ok(z.writes[0].some(v=>v?.args?.join('.')==='data.alphaStorage'));
});

test('setup saves only an explicitly selected theme and protects concurrent account appearance edits',async()=>{
 const d={...empty(),preferences:{theme:'forest',other:'preserve'}};
 const h=harness(d,profile(['nutrition']));await h.save();
 const pref=h.writes[0].findIndex(x=>x?.args?.join('.')==='data.preferences');
 assert.equal(h.writes[0][pref+1].theme,'forest');assert.equal(h.writes[0][pref+1].other,'preserve');
 const selected=harness(d,profile(['nutrition']));selected.chooseTheme('clay');await selected.save();const i=selected.writes[0].findIndex(x=>x?.args?.join('.')==='data.preferences');assert.equal(selected.writes[0][i+1].theme,'clay');
 const conflict=harness(d,profile(['nutrition']));conflict.chooseTheme('ocean');conflict.remote({...d,preferences:{...d.preferences,theme:'midnight'}});await conflict.save();assert.equal(conflict.writes.length,0);
 const untouched=harness(d,profile(['nutrition']));untouched.remote({...d,preferences:{...d.preferences,theme:'midnight'}});await untouched.save();const j=untouched.writes[0].findIndex(x=>x?.args?.join('.')==='data.preferences');assert.equal(untouched.writes[0][j+1].theme,'midnight');
});
