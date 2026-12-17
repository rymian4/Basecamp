'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const gs=fs.readFileSync('releases/6.0.52/guide.js','utf8').replaceAll('export ','');
const {SHELL_THEMES,safeTheme,applySetupTheme,setShellTheme,cacheShellTheme,shellLaunchTheme,setupLaunchOptions,readLaunchRoute}=new Function(gs+';return {SHELL_THEMES,safeTheme,applySetupTheme,setShellTheme,cacheShellTheme,shellLaunchTheme,setupLaunchOptions,readLaunchRoute}')();
const connected=fs.readFileSync('releases/6.0.52/alpha-connected.js','utf8');
test('all six theme colors are allowlisted, update iPhone shell and match the actual native planner',()=>{
 const editor=JSON.parse(fs.readFileSync('planner-6.0.52.json','utf8')).editor;
 const meta={content:'#243447'},edge={style:{}},style=()=>({setProperty(k,v){this[k]=v}});
 const doc={body:{dataset:{},style:style()},documentElement:{style:style()},querySelector:()=>meta,getElementById:()=>edge};
 for(const [theme,color] of Object.entries(SHELL_THEMES)){
  setShellTheme(doc,theme);assert.equal(meta.content,color);assert.equal(doc.documentElement.style.backgroundColor,color);assert.equal(doc.body.style['--bc-header'],color);assert.equal(edge.style.backgroundColor,color);
  assert.ok(editor.includes('--hero:'+color),theme);
 }
 assert.equal(safeTheme('__proto__'),'slate');setShellTheme(doc,null);assert.equal(meta.content,SHELL_THEMES.slate);assert.equal(doc.body.dataset.plannerTheme,undefined);
 for(const p of ['index.html','demo-app.html']){const html=fs.readFileSync(p,'utf8');assert.doesNotMatch(html,/name="apple-mobile-web-app-status-bar-style"/);assert.match(html,/height:max\(12px,var\(--bc-safe-top\)\)/);}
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

test('appearance cache is presentation-only and the first paint uses all six valid palettes',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const index=fs.readFileSync('index.html','utf8'),script=index.match(/<script id="bc-launch-theme">([\s\S]*?)<\/script>/)[1];
 for(const [theme,color] of Object.entries(SHELL_THEMES)){
  cacheShellTheme(storage,theme);assert.equal(shellLaunchTheme(storage),theme);
  const meta={},style={setProperty(k,v){this[k]=v}},doc={documentElement:{style},querySelector:()=>meta};
  vm.runInNewContext(script,{document:doc,localStorage:storage});
  assert.equal(meta.content,color);assert.equal(style.backgroundColor,color);assert.equal(style['--bc-launch-header'],color);
 }
 assert.equal(values.size,1);cacheShellTheme(storage,'__proto__');assert.equal(shellLaunchTheme(storage),'slate');cacheShellTheme(storage,null);assert.equal(values.size,0);assert.equal(shellLaunchTheme(storage),'slate');
 assert.ok(index.indexOf('id="bc-launch-theme"')<index.indexOf('<title>'));
 let edge,swaps=0;const make=theme=>({dataset:{nativeTheme:theme},style:{},cloneNode(){return make(this.dataset.nativeTheme)},replaceWith(next){edge=next;swaps++}});
 edge=make('slate');const doc={body:{dataset:{},style:{}},documentElement:{style:{}},querySelector:()=>null,getElementById:()=>edge};
 setShellTheme(doc,'clay');assert.equal(swaps,1);assert.equal(edge.style.backgroundColor,SHELL_THEMES.clay);setShellTheme(doc,'clay');assert.equal(swaps,1);setShellTheme(doc,'forest');assert.equal(swaps,2);assert.equal(edge.dataset.nativeTheme,'forest');
});
test('successful onboarding launches only selected areas using safe one-time routes',()=>{
 assert.deepEqual(setupLaunchOptions(['nutrition']).map(x=>x.route),['nutrition']);
 assert.deepEqual(setupLaunchOptions(['fitness','life']).map(x=>x.route),['train','life']);
 assert.deepEqual(setupLaunchOptions([]).map(x=>x.route),['train','nutrition','life','health']);
 const url=q=>new URL('https://example.test/?'+q);
 assert.equal(readLaunchRoute(url('bc-open=nutrition')),'nutrition');assert.equal(readLaunchRoute(url('bc-open=nutrition&bc-open=life')),null);
 assert.equal(readLaunchRoute(url('bc-open=https://evil.test')),null);assert.equal(readLaunchRoute(url('bc-open=__proto__')),null);
 for(const path of ['releases/6.0.52/alpha-connected.js','releases/6.0.52/demo-app.js']){const source=fs.readFileSync(path,'utf8');assert.match(source,/readLaunchRoute\(url\)/);assert.match(source,/url.searchParams.delete\('bc-open'\)/)}
});

test('ordinary pagehide preserves the appearance cache; explicit account exit clears it',()=>{assert.match(connected,/pagehide'[\s\S]*?clear\('',false,true\)/);assert.match(connected,/if\(production&&!preserveShell\)\{setShellTheme\(document,null\);try\{cacheShellTheme\(localStorage,null\)/)});
