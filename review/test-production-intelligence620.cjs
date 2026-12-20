'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm');
const path='releases/6.2.0/',read=p=>fs.readFileSync(p,'utf8');
test('6.2.0 production shell retains verified payload, settings routes and Classic chat',async()=>{
 const {editor}=JSON.parse(read('planner-6.1.15.json')),hash=crypto.createHash('sha256').update(editor).digest('hex');
 const html=read('index.html');assert.equal(hash,html.match(/data-editor-hash="([a-f0-9]+)"/)[1]);assert.match(html,/data-release="6\.2\.0"/);assert.match(html,/App build 6\.2\.0/);
 const source=read(path+'alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const libs=['briefing.js','guide.js','home-grid.js','surface-contrast.js','visual-polish.js'].map(p=>read(path+p).replaceAll('export ','')).join('\n');
 const transform=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:hash,release:'6.2.0'}}},crypto.webcrypto);
 const full=await transform(read('planner-6.1.15.json'));
 assert.equal((full.match(/id="bc-native-access"/g)||[]).length,1);
 assert.match(full,/Intelligence permissions<\/button>/);
 assert.match(full,/Classic &amp; daily briefing access/);
 assert.match(full,/native-access-open/);
 assert.doesNotThrow(()=>new vm.Script(full.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1]));
 assert.match(source,/if\(msg\.type==='native-access-open'/);
 assert.match(read(path+'alpha-sheet.js'),/intelligence-6\.1\.15\.html/);
 assert.doesNotMatch(read('integrations-alpha/intelligence-production.mjs'),/getIdToken|localStorage|signInWith|initializeAuth/);
});
