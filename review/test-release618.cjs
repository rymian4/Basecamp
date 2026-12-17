'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
test('release shell, embedded Intelligence, onboarding and verified unchanged planner payload agree',()=>{
 const index=fs.readFileSync('index.html','utf8'),beta=fs.readFileSync('beta.html','utf8'),connected=fs.readFileSync('releases/6.0.18/alpha-connected.js','utf8'),sheet=fs.readFileSync('releases/6.0.18/alpha-sheet.js','utf8');
 assert.match(index,/data-release="6\.0\.18"/);assert.match(index,/App build 6\.0\.18/);
 for(const file of ['alpha-connected.js','alpha-sheet.js','alpha-codec.js','alpha-merge.js','alpha-sandbox.js','alpha-sync.js','display-diagnostics.js','email-auth.js','email-auth.css','intelligence-access.js','intelligence-access.css','release-update.js'])assert.ok(fs.existsSync('releases/6.0.18/'+file),file);
 assert.match(connected,/planner-6\.0\.18\.json/);assert.match(sheet,/intelligence-6\.0\.18\.html/);assert.match(beta,/releases\/6\.0\.18\/email-auth\.js/);
 const editor=JSON.parse(fs.readFileSync('planner-6.0.18.json','utf8')).editor;
 assert.equal(crypto.createHash('sha256').update(editor).digest('hex'),index.match(/data-editor-hash="([a-f0-9]+)"/)[1]);
 assert.equal(fs.readFileSync('planner-6.0.18.json','utf8'),fs.readFileSync('planner-6.0.17.json','utf8'));
 assert.ok(!/6\.0\.17/.test(index+connected+sheet));
});
