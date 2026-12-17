'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const gs=fs.readFileSync('releases/6.0.40/guide.js','utf8').replaceAll('export ','');
const source=fs.readFileSync('releases/6.0.40/alpha-connected.js','utf8');
const model=new Function(gs+';return {guideEmpty,readGuideState,dismissGuide,GUIDE_CHAPTERS,GUIDE_IDS,setShellTheme,connectGuide}')();
const makeDoc=()=>{const meta={content:'#243447'};return {meta,body:{dataset:{}},documentElement:{style:{}},querySelector:q=>q==='meta[name="theme-color"]'?meta:null}};
test('top-level native theme and overscroll match each theme and restore slate on sign-out',()=>{
 const doc=makeDoc(),palette={slate:'#243447',ocean:'#173756',indigo:'#30294f',clay:'#623a36',forest:'#183f34',midnight:'#101d30'};
 for(const [theme,color]of Object.entries(palette)){model.setShellTheme(doc,theme);assert.equal(doc.body.dataset.plannerTheme,theme);assert.equal(doc.meta.content,color);assert.equal(doc.documentElement.style.backgroundColor,color)}
 model.setShellTheme(doc,'__proto__');assert.equal(doc.meta.content,palette.slate);
 model.setShellTheme(doc,'clay');model.setShellTheme(doc,null);assert.equal(doc.meta.content,palette.slate);assert.equal(doc.body.dataset.plannerTheme,undefined);
 assert.match(source,/setShellTheme\(document,theme\|\|'slate'\)/);assert.match(source,/setShellTheme\(document,null\)/);
});
test('device walkthrough dismissals are account-specific and reject invalid values',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 model.dismissGuide(storage,'one','fitness');model.dismissGuide(storage,'one','fitness');model.dismissGuide(storage,'two','nutrition');
 model.dismissGuide(storage,'one','unexpected');assert.deepEqual(model.readGuideState(storage,'one'),['fitness']);assert.deepEqual(model.readGuideState(storage,'two'),['nutrition']);
 map.set('basecamp.guide.v1:three','["fitness","fitness","__proto__"]');assert.deepEqual(model.readGuideState(storage,'three'),['fitness']);
 map.set('basecamp.guide.v1:four','invalid');assert.deepEqual(model.readGuideState(storage,'four'),[]);
});
test('empty areas get a useful starting point, established content is not hidden or modified',()=>{
 const d={menu:{},groceries:[],todoItems:{starter:{type:'habit'}},preferences:{basecampSetup:{choices:{focus:['nutrition']}}}};
 const before=JSON.stringify(d);
 for(const k of ['home','fitness','nutrition','life','health'])assert.equal(model.guideEmpty(d,k),true,k);
 assert.equal(model.guideEmpty({...d,workoutLogs:{date:{}}},'fitness'),false);
 assert.equal(model.guideEmpty({...d,mealEntries:{date:{}}},'nutrition'),false);
 assert.equal(model.guideEmpty({...d,todoItems:{task:{type:'task'}}},'life'),false);
 assert.equal(model.guideEmpty({...d,dailyCheckins:{date:{}}},'health'),false);
 assert.equal(model.guideEmpty({...d,workoutLogs:{date:{}}},'home'),false);assert.equal(JSON.stringify(d),before);
});
test('release composes complete verified planner with guide, retains two-button header and fixed nav',()=>{
 const h=JSON.parse(fs.readFileSync('planner-6.0.40.json','utf8')).editor;
 const code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const bs=fs.readFileSync('releases/6.0.40/briefing.js','utf8').replaceAll('export ','');
 const api=new Function(bs+'\n'+gs+'\n'+code+';return {releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
 const out=api.releaseBriefingEditor(api.releaseNutritionGroceriesEditor(api.releaseListHeadersEditor(api.releaseSettingsEditor(api.mobileScrollEditor(api.releaseGuidedEditor(h)),'6.0.40'))));
 assert.match(out,/id="bc-guide-settings"/);assert.match(out,/type==='guide-init'&&n===3/);assert.match(out,/id="bc-guide-style"/);assert.match(out,/App build 6\.0\.40/);assert.match(out,/<\/main><\/div><nav id="app-bottom-nav"/);
 assert.equal((out.match(/id="bc-guide-settings"/g)||[]).length,1);
 assert.match(out,/function connectGuide\(send,chapters,isEmpty\)/);assert.match(out,/function openNutritionGroceries\(/);
 const script=out.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(script));
 const boot=out.match(/<\/script><script>(\(\(\)=>\{\s*const channel=[\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(boot));
 assert.match(fs.readFileSync('setup.html','utf8'),/href="\.\/\?bc-guide=1">Start guided walkthrough/);
 assert.match(source,/if\(!current\(request\)\)return;[\s\S]*?msg\.type==='guide-dismiss'/);
});
test('guided chapters use real native routes, focus-based sequence, per-section dismissal and replay',()=>{
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.open=false;this.style={};this.parentNode=null;}
  setAttribute(){} append(...nodes){for(const n of nodes){if(n.parentNode)n.parentNode.children=n.parentNode.children.filter(v=>v!==n);n.parentNode=this;this.children.push(n)}}
  prepend(n){this.append(n);this.children.unshift(this.children.pop())}
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  showModal(){this.open=true}close(){this.open=false}click(){this.onclick?.()}
 }
 const home=new Node('section'),fit=new Node('section'),nut=new Node('section'),life=new Node('section'),health=new Node('section'),settings=new Node('button'),settingsDialog=new Node('dialog'),ai=new Node('button');
 Object.assign(home,{id:'home'});Object.assign(fit,{id:'workouts'});Object.assign(nut,{id:'menu'});Object.assign(life,{id:'lists'});Object.assign(health,{id:'progress'});
 const panels=[home,fit,nut,life,health],body=new Node('body'),calls=[],messages=[],nodes=new Map([[settings,'bc-guide-settings'],[settingsDialog,'v6-settings-dialog'],[ai,'alpha-intelligence']].map(([n,id])=>[id,n]));
 let shown=home,observer,show=(id)=>{shown=panels.find(p=>p.id===id)||home;calls.push(id)};
 const doc={body,createElement:tag=>new Node(tag),getElementById:id=>nodes.get(id),querySelector:()=>shown,querySelectorAll:()=>panels};
 const state={menu:{},groceries:[],preferences:{basecampSetup:{choices:{focus:['nutrition']}}}};
 const before=JSON.stringify(state);
 const ctx={document:doc,window:{scrollTo(){}},MutationObserver:class{constructor(fn){observer=fn}observe(){}},state,activeSectionGroup:id=>({home:'home',workouts:'workouts',menu:'meals',lists:'lists',progress:'health'})[id],showTab:show,v6OpenNutrition:()=>show('menu'),v6OpenHomeCustomize:()=>calls.push('home-customize'),openHomeActionsEditor:()=>calls.push('quick-actions'),openProgress:()=>show('progress'),a610OpenPlan:()=>calls.push('fitness-plan'),openListsOverview:()=>show('lists'),openCustomList:()=>calls.push('habits'),a81OpenHealth:()=>show('progress'),openNutritionGroceries:()=>calls.push('groceries'),a71OpenPlan:()=>calls.push('meal-plan'),v6OpenModules:()=>calls.push('modules'),toggleAppSettings:()=>settingsDialog.close()};
 const factory=vm.runInNewContext('('+model.connectGuide.toString()+')',ctx);
 const guide=factory(msg=>messages.push(msg),model.GUIDE_CHAPTERS,model.guideEmpty);
 guide.init([],true);const dialog=body.children.find(n=>n.id==='bc-guide-dialog'),card=home.children.find(n=>n.id==='bc-first-use');
 assert.equal(dialog.open,true);assert.equal(card.hidden,false);
 const controls=dialog.children.at(-1).children,back=controls[0],next=controls[1];assert.equal(next.textContent,'Next: Nutrition');assert.equal(back.disabled,true);
 next.click();observer();assert.equal(shown,nut);assert.equal(next.textContent,'Next: Intelligence');assert.equal(dialog.children[1].children[1].textContent,'2 of 3');
 assert.equal(nut.children[0],card);
 const items=dialog.children.find(n=>n.className==='bc-guide-items');items.children[3].children.at(-1).click();assert.equal(dialog.open,false);assert.ok(calls.includes('groceries'));
 card.children.at(-1).children.at(-1).click();assert.equal(card.hidden,true);assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1))),{type:'guide-dismiss',chapter:'nutrition'});
 settingsDialog.open=true;settings.click();assert.equal(settingsDialog.open,false);assert.equal(dialog.open,true);assert.equal(dialog.children[1].children[1].textContent,'3 of 6');
 dialog.close();state.workoutLogs={today:{}};shown=fit;observer();assert.equal(card.hidden,true);
 delete state.workoutLogs;assert.equal(JSON.stringify(state),before);
});
