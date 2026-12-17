'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('releases/6.0.44/alpha-connected.js','utf8');
const gs=fs.readFileSync('releases/6.0.44/guide.js','utf8').replaceAll('export ','');
const bs=fs.readFileSync('releases/6.0.44/briefing.js','utf8').replaceAll('export ','');
const model=new Function(gs+';return {guideEmpty,GUIDE_CHAPTERS,connectGuide}')();
test('only real readings, active lists, scheduled tasks or saved workout templates remove first-use guidance',()=>{
 const d={healthSnapshot:{exportedAt:'2026-12-17',series:{steps:[],sleepMinutes:[{date:'bad',value:0}]}},customLists:{archived:{archived:true}},todoItems:{starter:{type:'habit'}}};
 const before=JSON.stringify(d);
 for(const key of ['home','fitness','nutrition','life','health'])assert.equal(model.guideEmpty(d,key),true,key);
 assert.equal(model.guideEmpty(d,'fitness',1),false);
 assert.equal(model.guideEmpty({...d,healthSnapshot:{series:{steps:[{date:'2026-12-17',value:0}]}}},'health'),false);
 assert.equal(model.guideEmpty({...d,todoItems:{repeat:{type:'recurring'}}},'life'),false);
 assert.equal(model.guideEmpty({...d,customLists:{active:{archived:false}}},'life'),false);
 assert.equal(JSON.stringify(d),before);
});
test('single-interest free of irrelevant guidance; first-use action routes open native editors, without record writes',()=>{
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.open=false;this.parentNode=null;}
  setAttribute(){} append(...nodes){for(const n of nodes){if(n.parentNode)n.parentNode.children=n.parentNode.children.filter(v=>v!==n);n.parentNode=this;this.children.push(n)}}
  prepend(n){this.append(n);this.children.unshift(this.children.pop())}
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  showModal(){this.open=true}close(){this.open=false}click(){this.onclick?.()}
 }
 const ids=['home','workouts','menu','lists','progress','fitness-library','todos','groceries'];
 const panels=ids.map(id=>Object.assign(new Node('section'),{id}));
 const body=new Node('body'),settings=new Node('button'),settingsDialog=new Node('dialog'),ai=new Node('button'),calls=[],msgs=[];
 let shown=panels[0],observe;
 const by=new Map([['bc-guide-settings',settings],['v6-settings-dialog',settingsDialog],['alpha-intelligence',ai]]);
 const doc={body,createElement:t=>new Node(t),getElementById:id=>by.get(id),querySelector:()=>shown,querySelectorAll:()=>panels};
 const state={preferences:{basecampSetup:{choices:{focus:['nutrition']}}}};
 const before=JSON.stringify(state),show=(id)=>{shown=panels.find(p=>p.id===id);calls.push(id)};
 const ctx={document:doc,window:{scrollTo(){}},MutationObserver:class{constructor(fn){observe=fn}observe(){}},state,mealMode:'plan',a81HealthView:'today',
  activeSectionGroup:id=>({home:'home',workouts:'workouts',menu:'meals',lists:'lists',progress:'health','fitness-library':'workouts',todos:'lists',groceries:'lists'})[id],
  showTab:show,flRead:()=>[],v6OpenNutrition:()=>show('menu'),a71OpenAdd:d=>calls.push('meal:'+d),mealToday:()=> '2026-12-17',
  bcCreateFirstWorkout:()=>calls.push('template-editor'),a96OpenTaskNew:()=>calls.push('task-editor'),a81OpenHealth:()=>show('progress'),b5310OpenCheckin:()=>calls.push('health-editor')};
 const guide=vm.runInNewContext('('+model.connectGuide.toString()+')',ctx)(m=>msgs.push(m),model.GUIDE_CHAPTERS,model.guideEmpty);
 guide.init([],false);const card=panels[0].children[0],primary=()=>card.children.at(-1).children[0];
 assert.equal(primary().textContent,'Add a meal');primary().click();assert.ok(calls.includes('meal:2026-12-17'));
 ctx.mealMode='history';observe();assert.equal(card.hidden,true);ctx.mealMode='library';observe();assert.equal(card.hidden,true);
 ctx.mealMode='plan';observe();assert.equal(card.hidden,false);
 show('fitness-library');observe();assert.equal(card.hidden,true);
 show('workouts');observe();assert.equal(primary().textContent,'Create workout template');primary().click();assert.ok(calls.includes('template-editor'));
 show('lists');observe();assert.equal(primary().textContent,'Add a to-do');primary().click();assert.ok(calls.includes('task-editor'));
 show('progress');observe();assert.equal(primary().textContent,'Record a check-in');primary().click();assert.ok(calls.includes('health-editor'));
 ctx.a81HealthView='trends';observe();assert.equal(card.hidden,true);
 assert.equal(JSON.stringify(state),before);assert.deepEqual(msgs,[]);
});
test('complete release preserves manual JSON import, date-scoped add forms, intelligent routes and scroll layout',()=>{
 const h=JSON.parse(fs.readFileSync('planner-6.0.44.json','utf8')).editor;
 const code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const a=new Function(bs+'\n'+gs+'\n'+code+';return {releaseAuditEditor,releaseWorkoutPreviewEditor,releaseWorkoutImportEditor,releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
 const out=a.releaseAuditEditor(a.releaseWorkoutPreviewEditor(a.releaseWorkoutImportEditor(a.releaseBriefingEditor(a.releaseNutritionGroceriesEditor(a.releaseListHeadersEditor(a.releaseSettingsEditor(a.mobileScrollEditor(a.releaseGuidedEditor(h)),'6.0.44')))))));
 const script=out.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new vm.Script(script));
 assert.match(out,/function bcCreateFirstWorkout\(\)\{showTab\('fitness-library'\);flMode='workouts';flRender\(\);flOpen\(\)\}/);
 assert.match(out,/flRead\(\)\.length\?'<button[^>]*onclick="a643OpenWorkoutSwap\(\)">Choose from Library/);
 assert.match(out,/onclick="bcOpenWorkoutImport\(\)">Paste workout JSON/);
 assert.match(out,/entries\.length\?'':'<div class="bc-first-actions"><button[^>]*onclick="a71OpenAdd\(selectedMealDate\)">Add meal/);
 assert.match(out,/onclick="openLibraryMeal\(\)">Create saved meal/);
 assert.match(out,/onclick="a96OpenTaskNew\(\)">Add to-do/);assert.match(out,/onclick="a96OpenTaskNew\(\)">Create habit/);
 assert.match(out,/groceries:\(\)=>activeSectionGroup\(document\.querySelector\('\.tab-panel:not\(\[hidden\]\)'\)\?\.id\)==='meals'\?openNutritionGroceries\(\):openListGroceries\(\)/);
 assert.match(out,/@media\(max-width:700px\), \(pointer:coarse\) and \(max-height:500px\)/);
 assert.match(out,/matchMedia\('\(max-width:700px\), \(pointer:coarse\) and \(max-height:500px\)'\)/);
 assert.match(out,/<\/main><\/div><nav id="app-bottom-nav"/);
 assert.match(fs.readFileSync('setup.html','utf8'),/href="\.\/">Open Basecamp/);
 assert.match(fs.readFileSync('releases/6.0.44/setup-flow.js','utf8'),/Settings → Personalize Basecamp/);
});
