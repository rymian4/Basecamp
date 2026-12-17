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
test('top elastic gesture offset is bounded, damped and zero for upward motion; fixed nav is excluded',()=>{
 const start=connected.indexOf('function bcPullDistance('),end=connected.indexOf('function bcInstallPull()',start);
 const distance=vm.runInNewContext(connected.slice(start,end)+';bcPullDistance');
 assert.equal(distance(-100),0);assert.equal(distance(0),0);assert.ok(distance(100)>25&&distance(100)<100);assert.equal(distance(99999),96);
 assert.match(connected,/viewport.scrollTop>1/);assert.match(connected,/event.touches.length!==1/);assert.match(connected,/event.preventDefault\(\);body.style.setProperty\('--bc-pull'/);
 assert.match(connected,/data-bc-pulling\]>\.hub-header,html body\[data-bc-pulling\]>#bc-mobile-scroll\{transform:/);
 assert.doesNotMatch(connected,/data-bc-pulling\][^{}]*app-bottom-nav/);
 assert.match(connected,/touch-action|role=slider/);
});
