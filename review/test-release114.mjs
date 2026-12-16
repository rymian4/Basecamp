import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const live=read('index.html');
const {editor}=JSON.parse(read('planner-6.0.3.json'));
const digest=raw=>createHash('sha256').update(raw).digest('hex');
test('production preserves the installed app’s identity, update marker and beta welcome entry',()=>{
 const classic=read('classic.html');
 assert.equal(createHash('sha1').update(classic).digest('hex'),'66af9e3076aa39047e044c281ec5a7561f61be49');
 assert.match(live,/class="app-build">App build 6\.0\.3</);
 for(const link of classic.match(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/g))assert.ok(live.includes(link));
 assert.match(live,/data-release="6.0.3"/);assert.match(live,/href=".\/beta.html"/);
 const ids=[...live.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const name of ['alpha-connected.js','alpha-sheet.js','release-update.js']){
  const source=read('releases/6.0.3/'+name);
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
  const entry=read('releases/6.0.3/'+file);
  const prior=read('releases/6.0.2/'+file);
  if(file==='alpha-connected.js'){assert.match(entry,/dataset\?\.release==='6\.0\.3'/);assert.match(entry,/basecamp\.pending\.v6:basecamp-app-beta:/);assert.match(entry,/users',request\.uid,'planner','main'/);assert.match(entry,/getDocFromServer\(request\.ref\)/);assert.match(entry,/frame\.setAttribute\('sandbox',FRAME_PERMISSIONS\)/);}
  else if(file==='alpha-sheet.js')assert.equal(entry,prior.replaceAll('6.0.2','6.0.3'),file);
  else assert.equal(entry,prior,file);
 }
 const app=await import('../releases/6.0.3/alpha-sheet.js');
 const url=app.chatRoute({type:'intelligence',section:'home',destination:'home'},true);
 assert.equal(url.split('?')[0],'./intelligence-6.0.3.html');
 assert.ok(!url.includes('alpha=1'));
 const chat=read('intelligence-6.0.3.html');
 assert.equal(chat,read('intelligence-6.0.2.html').replaceAll('6.0.2','6.0.3'));
 assert.deepEqual(chat.match(/<script src="[^"]+"/g),['<script src="./releases/6.0.3/intelligence-access.js"']);
});

test('the two visible build labels match; editor changes are only build text and padding',()=>{
 const previous=JSON.parse(read('planner-6.0.2.json')).editor;
 assert.equal(editor,previous.replace('App build 6.0.1','App build 6.0.3').replace('html body .hub-header{padding:7px 12px;min-height:58px','html body .hub-header{padding:8px 12px 7px;min-height:59px').replace('html body #planner-content>.app-bottom-nav{padding:6px 5px;gap:2px;box-shadow:none}','html body #planner-content>.app-bottom-nav{padding:6px 5px 8px;gap:2px;box-shadow:none}'));
 const label=s=>[...s.matchAll(/class="app-build">App build ([\d.]+)</g)].map(m=>m[1]);
 assert.deepEqual(label(live),['6.0.3']);assert.deepEqual(label(editor),label(live));
 assert.doesNotMatch(live,/apple-mobile-web-app-status-bar-style/);
 assert.match(live,/body\.viewing \.bc-native-edge\{display:block;position:fixed/);
 assert.match(live,/height:max\(8px,var\(--bc-safe-top\)\);background-color:var\(--bc-header\)/);
 assert.match(live,/height:max\(8px,var\(--bc-safe-bottom\)\);background-color:var\(--bc-surface\)/);
 assert.match(editor,/grid-template-rows:76px/);assert.match(editor,/max-block-size:76px/);
 const diagnostic=read('releases/6.0.3/display-diagnostics.js');
 assert.doesNotMatch(diagnostic,/\bfetch\(|localStorage|sessionStorage|currentUser|\.email|XMLHttpRequest/);
 new vm.Script(diagnostic);
});
test('preview and production use the exact same released assets',()=>{
 for(const path of ['index.html','beta.html','setup.html','setup.js','planner-6.0.3.json','intelligence-6.0.3.html','releases/6.0.3/alpha-connected.js','releases/6.0.3/alpha-sheet.js','releases/6.0.3/display-diagnostics.js'])assert.equal(read('beta-preview/'+path),read(path),path)
});
