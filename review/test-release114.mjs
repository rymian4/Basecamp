import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const live=read('index.html');
const {editor}=JSON.parse(read('planner-6.0.2.json'));
const digest=raw=>createHash('sha256').update(raw).digest('hex');
test('production preserves the installed app’s identity, update marker and beta welcome entry',()=>{
 const classic=read('classic.html');
 assert.equal(createHash('sha1').update(classic).digest('hex'),'66af9e3076aa39047e044c281ec5a7561f61be49');
 assert.match(live,/class="app-build">App build 6\.0\.2</);
 for(const link of classic.match(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/g))assert.ok(live.includes(link));
 assert.match(live,/data-release="6.0.2"/);assert.match(live,/href=".\/beta.html"/);
 const ids=[...live.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const name of ['alpha-connected.js','alpha-sheet.js','release-update.js']){
  const source=read('releases/6.0.2/'+name);
  for(const [,id] of source.matchAll(/\b(?:byId|el)\('([a-z0-9-]+)'\)/g))
   assert.ok(ids.includes(name==='release-update.js'?'update-'+id:id),id);
 }
});
test('production editor is pinned, private and free of the sample records',()=>{
 assert.ok(live.includes('data-editor-hash="'+digest(editor)+'"'));
 assert.match(editor,/connect-src 'none'/);
 assert.doesNotMatch(editor,/\bseedDemo\b|\bfetch\(|\.localStorage|\.sessionStorage|\bcloudSave\b|Sample data ·/);
 assert.match(editor,/id="release-sync"/);assert.match(editor,/id="alpha-intelligence"/);
 for(const [,code] of editor.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(code);
});
test('the production script graph and embedded chat load the tested frozen sources',async()=>{
 for(const file of ['alpha-connected.js','alpha-merge.js','alpha-sheet.js','alpha-codec.js','alpha-sync.js','alpha-sandbox.js','intelligence-access.js','intelligence-access.css','release-update.js']){
  const entry=read('releases/6.0.2/'+file);
  const prior=read('releases/6.0.1/'+file);
  if(file==='alpha-connected.js'){assert.match(entry,/dataset\?\.release==='6\.0\.2'/);assert.match(entry,/basecamp\.pending\.v6:basecamp-app-beta:/);assert.match(entry,/users',request\.uid,'planner','main'/);assert.match(entry,/getDocFromServer\(request\.ref\)/);assert.match(entry,/frame\.setAttribute\('sandbox',FRAME_PERMISSIONS\)/);}
  else if(file==='alpha-sheet.js')assert.equal(entry,prior.replaceAll('6.0.1','6.0.2'),file);
  else assert.equal(entry,prior,file);
 }
 const app=await import('../releases/6.0.2/alpha-sheet.js');
 const url=app.chatRoute({type:'intelligence',section:'home',destination:'home'},true);
 assert.equal(url.split('?')[0],'./intelligence-6.0.2.html');
 assert.ok(!url.includes('alpha=1'));
 const chat=read('intelligence-6.0.2.html');
 assert.equal(chat,read('intelligence-6.0.1.html').replaceAll('6.0.1','6.0.2'));
 assert.deepEqual(chat.match(/<script src="[^"]+"/g),['<script src="./releases/6.0.2/intelligence-access.js"']);
});

test('6.0.2 editor changes are CSS only; existing account data and action code remain unchanged',()=>{
 const previous=JSON.parse(read('planner-6.0.1.json')).editor;
 assert.equal(editor.replace(/<style id="bc602-mobile">[\s\S]*?<\/style>/,''),previous);
 assert.match(live,/apple-mobile-web-app-status-bar-style" content="black-translucent"/);
 assert.match(live,/body\.viewing #preview\{background:var\(--bc-surface\);padding-bottom:var\(--bc-safe-bottom\)/);
 assert.match(editor,/grid-template-rows:76px/);assert.match(editor,/max-block-size:76px/);
});
test('preview and production use the exact same released assets',()=>{
 for(const path of ['index.html','beta.html','setup.html','setup.js','planner-6.0.2.json','intelligence-6.0.2.html','releases/6.0.2/alpha-connected.js','releases/6.0.2/alpha-sheet.js'])assert.equal(read('beta-preview/'+path),read(path),path)
});
