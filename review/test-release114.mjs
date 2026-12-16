import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const live=read('index.html');
const {editor}=JSON.parse(read('planner-6.0.4.json'));
const digest=raw=>createHash('sha256').update(raw).digest('hex');
test('production preserves the installed app’s identity, update marker and beta welcome entry',()=>{
 const classic=read('classic.html');
 assert.equal(createHash('sha1').update(classic).digest('hex'),'66af9e3076aa39047e044c281ec5a7561f61be49');
 assert.match(live,/class="app-build">App build 6\.0\.4</);
 for(const link of classic.match(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/g))assert.ok(live.includes(link));
 assert.match(live,/data-release="6.0.4"/);assert.match(live,/href=".\/beta.html"/);
 const ids=[...live.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const name of ['alpha-connected.js','alpha-sheet.js','release-update.js']){
  const source=read('releases/6.0.4/'+name);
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
  const entry=read('releases/6.0.4/'+file);
  const prior=read('releases/6.0.3/'+file);
  if(file==='alpha-connected.js'){assert.match(entry,/dataset\?\.release==='6\.0\.4'/);assert.match(entry,/basecamp\.pending\.v6:basecamp-app-beta:/);assert.match(entry,/users',request\.uid,'planner','main'/);assert.match(entry,/getDocFromServer\(request\.ref\)/);assert.match(entry,/frame\.setAttribute\('sandbox',FRAME_PERMISSIONS\)/);}
  else if(file==='alpha-sheet.js')assert.equal(entry,prior.replaceAll('6.0.3','6.0.4'),file);
  else if(file==='release-update.js')assert.equal(entry,read('release-update.js'),file);
  else assert.equal(entry,prior,file);
 }
 const app=await import('../releases/6.0.4/alpha-sheet.js');
 const url=app.chatRoute({type:'intelligence',section:'home',destination:'home'},true);
 assert.equal(url.split('?')[0],'./intelligence-6.0.4.html');
 assert.ok(!url.includes('alpha=1'));
 const chat=read('intelligence-6.0.4.html');
 assert.equal(chat,read('intelligence-6.0.3.html').replaceAll('6.0.3','6.0.4'));
 assert.deepEqual(chat.match(/<script src="[^"]+"/g),['<script src="./releases/6.0.4/intelligence-access.js"']);
});

test('the two visible build labels match; editor changes are only build text and scroll canvas colors',()=>{
 const previous=JSON.parse(read('planner-6.0.3.json')).editor;
 assert.equal(editor.replace(" /* Keep the iframe's exposed scroll canvas themed as well as the host. */\n html:root{background-color:var(--hero);background-image:linear-gradient(to bottom,var(--hero) 0 50%,var(--surface) 50% 100%);background-attachment:fixed}\n html:root body{background:transparent}\n html body main.wrap{background-color:var(--page)}\n",''),previous.replace('App build 6.0.3','App build 6.0.4'));
 const label=s=>[...s.matchAll(/class="app-build">App build ([\d.]+)</g)].map(m=>m[1]);
 assert.deepEqual(label(live),['6.0.4']);assert.deepEqual(label(editor),label(live));
 assert.doesNotMatch(live,/apple-mobile-web-app-status-bar-style/);
 assert.match(live,/body\.viewing \.bc-native-edge\{display:block;position:fixed/);
 assert.match(live,/height:max\(8px,var\(--bc-safe-top\)\);background-color:var\(--bc-header\)/);
 assert.match(live,/height:max\(8px,var\(--bc-safe-bottom\)\);background-color:var\(--bc-surface\)/);
 assert.match(editor,/grid-template-rows:76px/);assert.match(editor,/max-block-size:76px/);
 const diagnostic=read('releases/6.0.4/display-diagnostics.js');
 assert.doesNotMatch(diagnostic,/\bfetch\(|localStorage|sessionStorage|currentUser|\.email|XMLHttpRequest/);
 new vm.Script(diagnostic);
});
test('preview and production use the exact same released assets',()=>{
 for(const path of ['index.html','beta.html','setup.html','setup.js','setup-schema.mjs','release-update.js','planner-6.0.4.json','intelligence-6.0.4.html','releases/6.0.4/alpha-connected.js','releases/6.0.4/alpha-sheet.js','releases/6.0.4/display-diagnostics.js'])assert.equal(read('beta-preview/'+path),read(path),path)
});

test('header updater is an accessible direct button, profile uses guarded navigation and no private data in AI memory',()=>{
 assert.match(live,/<button id="update-dot" type="button" hidden aria-label="Install available Basecamp update">/);
 assert.match(live,/id="update-feedback" role="status" hidden/);
 const connection=read('releases/6.0.4/alpha-connected.js');
 assert.match(connection,/byId\('preferences-tools'\)\.onclick=async/);
 const setup=read('setup.js');assert.match(setup,/basecampPrivateProfile/);assert.match(setup,/normalizePrivateProfile/);
});
