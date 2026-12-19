'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm');
const path='releases/6.1.15/',read=p=>fs.readFileSync(p,'utf8');
test('large task widget preview excludes only the featured occurrence and includes up to three other pending occurrences',async()=>{
 const {lifeWidgetData,widgetOccurrenceCanComplete}=await import('../'+path+'home-grid.js');
 const today='2026-12-18',make=(id,date,extra={})=>({item:{id,title:id==='other'?'Same title':'Task '+id},date,key:id+'|'+date,...extra});
 const rows=[make('future','2026-12-19'),make('other','2026-12-17'),make('other','2026-12-18'),make('done',today,{completed:true}),make('missed',today,{missed:true}),make('last',today),make('fourth',today)];
 const snapshot=JSON.stringify(rows),m=lifeWidgetData(rows,today);
 assert.equal(m.next,rows[1]);assert.equal(m.action,rows[1]);assert.deepEqual(m.additionalRows,[rows[0],rows[2],rows[5]]);
 assert.equal(m.remaining,5);assert.equal(m.overdue,1);assert.equal(JSON.stringify(rows),snapshot);
 assert.equal(lifeWidgetData([rows[1]],today).additionalRows.length,0);
 assert.deepEqual(lifeWidgetData([],today).additionalRows,[]);
 assert.equal(widgetOccurrenceCanComplete(rows[0],rows,today),false);
 const source=read(path+'home-grid.js');
 assert.match(source,/if\(large&&m.additionalRows.length\)side=sideRows\(isHabit\?'More habits':'More to-dos'/);
 assert.match(source,/r.date<today\?'overdue':''/);
});
test('visual polish is inserted once after the existing contrast layers, planner bytes and data contracts unchanged',async()=>{
 const {addVisualPolish,VISUAL_POLISH_CSS}=await import('../'+path+'visual-polish.js');
 const {editor}=JSON.parse(read('planner-6.1.15.json')),result=addVisualPolish(editor);
 const nav=editor.match(/<nav id="a81-health-views"[^>]*>[\s\S]*?<\/nav>/)[0],heading='<div class="progress-heading bc-page-head a76-progress-head">';
 assert.equal(result.replace('<style id="bc-visual-polish">'+VISUAL_POLISH_CSS+'</style>',''),editor.replace(nav,'').replace(heading,nav+heading));
 assert.ok(result.indexOf(nav)<result.indexOf(heading));
 assert.equal((result.match(/id="a81-health-views"/g)||[]).length,1);
 assert.throws(()=>addVisualPolish(result));assert.throws(()=>addVisualPolish('x'));
 assert.equal(crypto.createHash('sha256').update(editor).digest('hex'),read('index.html').match(/data-editor-hash="([a-f0-9]+)"/)[1]);
 const source=read(path+'alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const libs=['briefing.js','guide.js','home-grid.js','surface-contrast.js','visual-polish.js'].map(p=>read(path+p).replaceAll('export ','')).join('\n');
 const a=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:crypto.createHash('sha256').update(editor).digest('hex'),release:'6.1.15'}}},crypto.webcrypto);
 const full=await a(read('planner-6.1.15.json'));
 assert.equal((full.match(/id="bc-visual-polish"/g)||[]).length,1);
 assert.ok(full.indexOf('id="bc-visual-polish"')>full.indexOf('id="bc-surface-contrast"'));
 assert.doesNotThrow(()=>new vm.Script(full.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1]));
});
test('semantic text colors maintain contrast on all themes, including forced light/dark widgets',async()=>{
 const {VISUAL_POLISH_CSS:css}=await import('../'+path+'visual-polish.js');
 const lum=h=>h.slice(1).match(/../g).map(t=>parseInt(t,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const [fg,bgs] of [[['#9d373e','#805219','#21664c'],['#fffFFF','#e9edf3','#e6edf7','#eeebf5','#f1eae5','#e7eee7']],[['#f2aeb2','#efd096','#a0d9bb'],['#202d40','#243447','#173756','#30294f','#623a36','#183f34','#101d30']]]){
  for(const c of fg){assert.ok(css.includes(c));for(const bg of bgs)assert.ok(ratio(c,bg)>=4.5,c+' on '+bg)}
 }
 for(const selector of ['.bc-grid-shortcut[data-widget-tone=theme]','.workout-group>summary','.todo-row.todo-overdue','.meal-log-button[aria-pressed=true]','.a83-measure-tile','.v6-settings-group','.bc-notice-row[data-attention=true]'])assert.ok(css.includes(selector),selector);
 // No new positional geometry, events, or global layout hiding.
 assert.doesNotMatch(css,/\b(?:position\s*:\s*(?:fixed|absolute)|display\s*:\s*none|pointer-events\s*:|z-index\s*:)/);
});
test('release entrypoints and chat version are aligned',()=>{
 for(const f of ['index.html','demo-app.html'])assert.match(read(f),/data-release="6\.1\.15"/);
 assert.match(read(path+'alpha-connected.js'),/planner-6\.1\.15\.json/);
 assert.match(read(path+'alpha-sheet.js'),/intelligence-6\.1\.15\.html/);
 assert.match(read('intelligence-6.1.15.html'),/q\.get\('build'\)==='6\.1\.15'/);
 assert.match(read(path+'release-notes.js'),/build:"6\.1\.15"/);
});

test('section heading palette differs visibly from both page and card, with readable labels and statuses',async()=>{
 const {VISUAL_POLISH_CSS:css}=await import('../'+path+'visual-polish.js');
 const {SURFACE_CONTRAST_CSS:base}=await import('../'+path+'surface-contrast.js');
 const tokenMap=(s,selector)=>Object.fromEntries([...s.slice(s.indexOf(selector+' {')+selector.length).split('}')[0].matchAll(/(--[\w-]+):\s*(#[a-f0-9]{6})\b/gi)].map(m=>[m[1],m[2]]));
 const common=tokenMap(css,':root'),original=tokenMap(base,':root');
 // Select the second root block, which defines the section-specific palette.
 const at=css.indexOf('/* Section fills');
 const section=css.slice(at);
 const root=tokenMap(section,':root');
 const lum=h=>h.slice(1).match(/../g).map(t=>parseInt(t,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const theme of ['slate','ocean','indigo','clay','forest','midnight']){
  const selector=':root[data-theme="'+theme+'"]';
  const themeTokens=s=>s.includes(selector+' {')?tokenMap(s,selector):{};
  const palette={...root,...themeTokens(section)},canvas={...original,...themeTokens(base)},card=canvas['--surface']||'#ffffff';
  const fill=palette['--bc-section-fill'];
  assert.ok(ratio(fill,canvas['--page'])>=1.2,theme+' heading/page');
  assert.ok(ratio(fill,card)>=1.35,theme+' heading/card');
  for(const key of ['--bc-section-ink','--bc-section-meta'])assert.ok(ratio(fill,palette[key])>=4.5,theme+' '+key);
  for(const state of ['done','overdue'])assert.ok(ratio(palette['--bc-section-'+state],palette['--bc-section-'+state+'-ink'])>=4.5,theme+' '+state);
 }
 for(const selector of ['#bc-train-preview .a644-review-section>summary','.workout-group:not([data-complete=true])>summary:not(.is-drop-group)','.grocery-group>summary','.todo-group:not([data-agenda-kind=overdue])>h3','.meal-library-group h3','.bc-session-section>h3','.v6-goals-link'])assert.ok(section.includes(selector),selector);
});

test('skipped sections use a distinct readable amber, regardless of native resolution state',async()=>{
 const {VISUAL_POLISH_CSS:css}=await import('../'+path+'visual-polish.js');
 const skipped=css.slice(css.indexOf('/* Final consistency pass:'));
 assert.match(skipped,/\.workout-group:has\(\.b53142-skipped\)>summary:not\(\.is-drop-group\)/);
 assert.match(skipped,/\.superset-cluster:has\(\.b53142-skipped\)>summary/);
 assert.match(skipped,/\.a91-life-attention small/);
 assert.match(skipped,/--bc-section-skipped:#ecd9bb;--bc-section-skipped-ink:#734913/);
 assert.match(skipped,/--bc-section-skipped:#654e2f;--bc-section-skipped-ink:#f8e5c3/);
 const lum=h=>h.slice(1).match(/../g).map(t=>parseInt(t,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 for(const [fill,ink] of [['#ecd9bb','#734913'],['#654e2f','#f8e5c3']])assert.ok((Math.max(lum(fill),lum(ink))+.05)/(Math.min(lum(fill),lum(ink))+.05)>=4.5);
});
