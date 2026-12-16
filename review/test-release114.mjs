import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const live=read('index.html');
const {editor}=JSON.parse(read('planner-6.0.1.json'));
const digest=raw=>createHash('sha256').update(raw).digest('hex');
test('production preserves the installed app’s identity, update marker and beta welcome entry',()=>{
 const classic=read('classic.html');
 assert.equal(createHash('sha1').update(classic).digest('hex'),'66af9e3076aa39047e044c281ec5a7561f61be49');
 assert.match(live,/class="app-build">App build 6\.0\.1</);
 for(const link of classic.match(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/g))assert.ok(live.includes(link));
 assert.match(live,/data-release="6.0.1"/);assert.match(live,/href=".\/beta.html"/);
 const ids=[...live.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const name of ['alpha-connected.js','alpha-sheet.js','release-update.js']){
  const source=read('releases/6.0.1/'+name);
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
  const entry=read('releases/6.0.1/'+file);
  assert.equal(digest(entry),digest(read(file).replaceAll('.js?build=11.4','.js')),file);
 }
 const app=await import('../releases/6.0.1/alpha-sheet.js');
 const url=app.chatRoute({type:'intelligence',section:'home',destination:'home'},true);
 assert.equal(url.split('?')[0],'./intelligence-6.0.1.html');
 assert.ok(!url.includes('alpha=1'));
 const chat=read('intelligence-6.0.1.html');
 assert.equal(digest(chat),digest(read('intelligence-actions.html').replaceAll(/\.\/intelligence-access\.(css|js)\?build=11\.1/g,'./releases/6.0.1/intelligence-access.$1')));
 assert.deepEqual(chat.match(/<script src="[^"]+"/g),['<script src="./releases/6.0.1/intelligence-access.js"']);
});
