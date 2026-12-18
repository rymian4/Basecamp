'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm');
const dir='releases/6.1.12/',read=p=>fs.readFileSync(p,'utf8');
test('pure CSS injection retains all immutable editor bytes and fails closed on bad markup',async()=>{
 const {addSurfaceContrast,SURFACE_CONTRAST_CSS}=await import('../'+dir+'surface-contrast.js');
 const {editor}=JSON.parse(read('planner-6.1.12.json'));
 const result=addSurfaceContrast(editor);
 assert.equal(result.replace('<style id="bc-surface-contrast">'+SURFACE_CONTRAST_CSS+'</style>',''),editor);
 assert.throws(()=>addSurfaceContrast(result));
 assert.throws(()=>addSurfaceContrast('<html>'));
 assert.equal(crypto.createHash('sha256').update(editor).digest('hex'),read('index.html').match(/data-editor-hash="([a-f0-9]+)"/)[1]);
 const source=read(dir+'alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const libs=['briefing.js','guide.js','home-grid.js','surface-contrast.js'].map(p=>read(dir+p).replaceAll('export ','')).join('\n');
 const a=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:crypto.createHash('sha256').update(editor).digest('hex'),release:'6.1.12'}}},crypto.webcrypto);
 const full=await a(read('planner-6.1.12.json'));
 assert.equal((full.match(/id="bc-surface-contrast"/g)||[]).length,1);
 assert.ok(full.indexOf('id="bc-surface-contrast"')>full.indexOf('id="bc-home-grid-css"'));
 assert.doesNotThrow(()=>new vm.Script(full.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1]));
});
test('six themes preserve readable normal and muted text against both page and surface',async()=>{
 const {SURFACE_CONTRAST_CSS:css}=await import('../'+dir+'surface-contrast.js');
 const editor=JSON.parse(read('planner-6.1.12.json')).editor;
 const vars=s=>Object.fromEntries([...s.matchAll(/(--[a-z-]+):\s*(#[\da-f]{6})\b/gi)].map(m=>[m[1],m[2]]));
 const base=editor.match(/:root\s*\{\s*color-scheme: light;([\s\S]*?)\}/)[1],over=css.match(/:root\s*\{([^}]+)\}/)[1];
 const lum=s=>s.slice(1).match(/../g).map(t=>parseInt(t,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const theme of ['slate','ocean','indigo','clay','forest','midnight']){
  const re=new RegExp(':root\\[data-theme="'+theme+'"\\]\\s*\\{([^}]+)\\}');
  const prior={...vars(base),...vars(editor.match(re)?.[1]||'')},next={...prior,...vars(over),...vars(css.match(re)?.[1]||'')};
  assert.ok(ratio(next['--page'],next['--surface'])>ratio(prior['--page'],prior['--surface']),theme+' greater separation');
  for(const bg of ['--page','--surface','--subtle-surface'])for(const fg of ['--ink','--muted'])assert.ok(ratio(next[bg],next[fg])>=4.5,theme+' '+bg+' '+fg);
 }
 assert.doesNotMatch(css,/[;{]\s*(?:padding|margin|width|height|display|position|overflow|grid-template-columns|font-size)\s*:/);
});
test('versioned application, demo, and chat agree, with unchanged verified data hash',()=>{
 for(const file of ['index.html','demo-app.html'])assert.match(read(file),/data-release="6\.1\.12"/);
 assert.match(read(dir+'alpha-connected.js'),/planner-6\.1\.12\.json/);
 assert.match(read(dir+'alpha-sheet.js'),/intelligence-6\.1\.12\.html/);
 assert.match(read('intelligence-6.1.12.html'),/q\.get\('build'\)==='6\.1\.12'/);
 assert.match(read(dir+'demo-app.js'),/planner-6\.1\.12\.json/);
 assert.match(read(dir+'release-notes.js'),/build:"6\.1\.12"/);
});
