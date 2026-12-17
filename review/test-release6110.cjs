'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
test('release shell, embedded Intelligence, onboarding and verified unchanged planner payload agree',()=>{
 const index=fs.readFileSync('index.html','utf8'),beta=fs.readFileSync('beta.html','utf8'),connected=fs.readFileSync('releases/6.1.10/alpha-connected.js','utf8'),sheet=fs.readFileSync('releases/6.1.10/alpha-sheet.js','utf8');
 assert.match(index,/data-release="6\.1\.10"/);assert.match(index,/App build 6\.1\.10/);
 for(const file of ['alpha-connected.js','alpha-sheet.js','alpha-codec.js','alpha-merge.js','alpha-sandbox.js','alpha-sync.js','display-diagnostics.js','email-auth.js','email-auth.css','intelligence-access.js','intelligence-access.css','release-update.js','release-notes.js','home-grid.js','briefing.js','daily-ai.js','automation-home.js'])assert.ok(fs.existsSync('releases/6.1.10/'+file),file);
 assert.match(connected,/planner-6\.1\.10\.json/);assert.match(sheet,/intelligence-6\.1\.10\.html/);assert.match(beta,/releases\/6\.1\.10\/email-auth\.js/);
 const editor=JSON.parse(fs.readFileSync('planner-6.1.10.json','utf8')).editor;
 assert.equal(crypto.createHash('sha256').update(editor).digest('hex'),index.match(/data-editor-hash="([a-f0-9]+)"/)[1]);
 assert.equal(fs.readFileSync('planner-6.1.10.json','utf8'),fs.readFileSync('planner-6.1.1.json','utf8'));
 assert.ok(!/6\.1\.1(?!\d)/.test(index+connected+sheet));
});

test('existing device grants do not expand to new categories, and access remains tied to the bound account',()=>{
 const vm=require('node:vm'),map=new Map(),window={localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},dispatchEvent(){},addEventListener(){}};
 const uid='fixture',key='basecamp.intelligence.access.v1:basecamp-app-beta:'+uid;
 map.set(key,JSON.stringify({version:1,enabled:true,scopes:['fitness','nutrition']}));
 vm.runInNewContext(fs.readFileSync('releases/6.1.10/intelligence-access.js','utf8'),{window,document:{getElementById:()=>null}});
 window.BasecampAccess.bind(uid);assert.deepEqual(Array.from(window.BasecampAccess.read(uid).scopes),['fitness','nutrition']);
 map.set(key,JSON.stringify({version:1,enabled:true,scopes:['nutrition','meal_library','profile']}));assert.deepEqual(Array.from(window.BasecampAccess.read(uid).scopes),['nutrition','meal_library','profile']);
 window.BasecampAccess.bind('other');assert.equal(window.BasecampAccess.read(uid),null);assert.equal(window.BasecampAccess.read('other'),null);
});
