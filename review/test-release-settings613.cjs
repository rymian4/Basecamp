'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const index=fs.readFileSync('index.html','utf8'),build=index.match(/data-release="([^"]+)"/)[1];
assert.equal(build,'6.0.13');
const script=fs.readFileSync('releases/'+build+'/alpha-connected.js','utf8');
const fn=script.slice(script.indexOf('function releaseSettingsEditor('),script.indexOf('async function releaseEditor('));
const transform=new Function(fn+';return releaseSettingsEditor;')();
const {editor}=JSON.parse(fs.readFileSync('planner-'+build+'.json','utf8'));
assert.equal(crypto.createHash('sha256').update(editor).digest('hex'),index.match(/data-editor-hash="([^"]+)"/)[1]);
for(const version of [build,'7.2.1']){
 const result=transform(editor,version);
 const header=result.match(/class="hub-header-actions"[\s\S]*?<\/header>/)[0];
 assert.equal((header.match(/<button\b/g)||[]).length,2);
 assert.ok(header.includes('id="alpha-intelligence"')&&header.includes('id="app-settings-toggle"'));
 assert.ok(!header.includes('id="release-sync"'));
 assert.equal((result.match(/id="release-sync"/g)||[]).length,1);
 assert.match(result,/<h3>About Basecamp<\/h3><button type="button" id="release-sync"/);
 assert.ok(result.includes('<p class="app-build">App build '+version+'</p>'));
}
assert.throws(()=>transform(editor,'not a build'));
assert.throws(()=>transform(editor.replace('id="release-sync"','id="missing-sync"'),build));
assert.ok(script.includes('return releaseSettingsEditor(mobileScrollEditor(editor),document.body.dataset.release);'));
console.log('PASS: authenticated release snapshot unchanged; two header buttons, sync details retained, dynamic version and fail-closed transform.');
