'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const gs=fs.readFileSync('releases/6.0.46/guide.js','utf8').replaceAll('export ','');
const {SHELL_THEMES,safeTheme,applySetupTheme,setShellTheme}=new Function(gs+';return {SHELL_THEMES,safeTheme,applySetupTheme,setShellTheme}')();
const connected=fs.readFileSync('releases/6.0.46/alpha-connected.js','utf8');
test('all six theme colors are allowlisted, update iPhone shell and match the actual native planner',()=>{
 const editor=JSON.parse(fs.readFileSync('planner-6.0.46.json','utf8')).editor;
 const meta={content:'#243447'},edge={style:{}},style=()=>({setProperty(k,v){this[k]=v}});
 const doc={body:{dataset:{},style:style()},documentElement:{style:style()},querySelector:()=>meta,getElementById:()=>edge};
 for(const [theme,color] of Object.entries(SHELL_THEMES)){
  setShellTheme(doc,theme);assert.equal(meta.content,color);assert.equal(doc.documentElement.style.backgroundColor,color);assert.equal(doc.body.style['--bc-header'],color);assert.equal(edge.style.backgroundColor,color);
  assert.ok(editor.includes('--hero:'+color),theme);
 }
 assert.equal(safeTheme('__proto__'),'slate');setShellTheme(doc,null);assert.equal(meta.content,SHELL_THEMES.slate);assert.equal(doc.body.dataset.plannerTheme,undefined);
 for(const p of ['index.html','demo-app.html'])assert.match(fs.readFileSync(p,'utf8'),/name="apple-mobile-web-app-status-bar-style" content="black-translucent"/);
});
test('theme onboarding changes presentation only, does not touch memory or update unrelated preferences',()=>{
 const plan={updates:{preferences:{theme:'ocean',measurements:{systems:{mass:'us'}}},goals:{weeklyWorkouts:3}},items:[{category:'general',text:'Example'}]};
 const before=JSON.stringify(plan);
 assert.equal(applySetupTheme(plan,null),plan);const chosen=applySetupTheme(plan,'midnight');assert.equal(chosen.updates.preferences.theme,'midnight');assert.deepEqual(chosen.items,plan.items);assert.deepEqual(chosen.updates.goals,plan.updates.goals);assert.deepEqual(chosen.updates.preferences.measurements,plan.updates.preferences.measurements);assert.equal(JSON.stringify(plan),before);
 for(const bad of ['red','__proto__',{},false])assert.throws(()=>applySetupTheme(plan,bad));
});
test('native top overscroll stays in a single scroller and the fixed nav is outside it',()=>{
 assert.match(connected,/overflow-y:auto;overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch/);
 assert.match(connected,/#bc-mobile-scroll>\.hub-header\{position:sticky;top:0/);
 assert.match(connected,/min-height:calc\(100% - var\(--bc-scroll-header\) \+ 2px\)/);
 assert.match(connected,/new ResizeObserver\(refresh\)\.observe\(header\)/);
 assert.match(connected,/\.replace\('<header class="hub-header">','<div id="bc-mobile-scroll"><header class="hub-header">'\)/);
 assert.match(connected,/\.replace\('<\/main>','<\/main><\/div>'\+nav\[0\]\)/);
 assert.doesNotMatch(connected.slice(connected.indexOf('function mobileScrollEditor('),connected.indexOf('function releaseSettingsEditor(')),/touchmove|bcPullDistance|data-bc-pulling/);
});
