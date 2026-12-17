'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const code=fs.readFileSync('releases/6.1.10/release-notes.js','utf8').replaceAll('export ','');
const {registerRelease,acknowledgeRelease,compareBuild,releaseUpdateEntry,RELEASE_NOTES}=new Function(code+';return {registerRelease,acknowledgeRelease,compareBuild,releaseUpdateEntry,RELEASE_NOTES}')();
const storage=()=>{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
test('release announcements occur only for returning users and noteworthy builds, with correct numeric ordering',()=>{
 const s=storage(),notes=[...RELEASE_NOTES,{build:'6.1.1',announce:false},{build:'6.2.0',announce:true}];
 assert.equal(compareBuild('6.0.9','6.0.52'),-1);assert.equal(compareBuild('x','6.1.0'),null);
 assert.equal(registerRelease(s,'new','6.1.0',{notes}),null);
 assert.equal(registerRelease(s,'old','6.0.52',{notes}),null);
 assert.equal(registerRelease(s,'old','6.1.0',{notes}),'6.1.0');
 assert.equal(acknowledgeRelease(s,'old','6.1.0'),true);
 assert.equal(registerRelease(s,'old','6.1.1',{notes}),null);
 assert.equal(registerRelease(s,'old','6.0.52',{notes}),null);
 assert.equal(registerRelease(s,'old','6.2.0',{notes}),'6.2.0');
 assert.equal(registerRelease(s,'new','6.1.1',{notes}),null);
 assert.equal(RELEASE_NOTES.find(n=>n.build==='6.0.52').title,'6.0 improvements');
 assert.equal(RELEASE_NOTES.find(n=>n.build==='6.1.0').tour,'home-grid');
});
test('pending announcement survives reload and deep links, device/account scope prevents repeats, and storage failure is safe',()=>{
 const s=storage();assert.equal(registerRelease(s,'one','6.1.0',{returning:true}),'6.1.0');
 assert.equal(registerRelease(s,'one','6.1.0',{onboarding:true}),null);
 assert.equal(registerRelease(s,'one','6.1.0'),'6.1.0');
 assert.equal(registerRelease(s,'two','6.1.0'),null);
 assert.equal(acknowledgeRelease(s,'one','6.1.0'),true);
 assert.equal(registerRelease(s,'one','6.1.0',{returning:true}),null);
 assert.equal(registerRelease(s,'fresh','6.1.0',{returning:true,onboarding:true}),null);
 assert.equal(registerRelease({getItem(){throw Error()},setItem(){throw Error()}},'one','6.1.0',{returning:true}),null);
 assert.equal(releaseUpdateEntry(new URL('https://example.test/?hub_refresh=123&build=6.1.0'),'6.1.0'),true);
 assert.equal(releaseUpdateEntry(new URL('https://example.test/?build=6.1.0'),'6.1.0'),false);
});
test('offline chat and sync preserve edit state; release history is fieldless and separately mounted',()=>{
 const host=fs.readFileSync('releases/6.1.10/alpha-connected.js','utf8'),chat=fs.readFileSync('intelligence-6.1.10.html','utf8');
 assert.match(host,/byId\('save'\)\.disabled=!!\(r\.saving\|\|r\.offline\)/);
 assert.match(host,/r\.noStorage\?'Offline\. Your edits are only in this tab/);
 assert.match(host,/msg\.type==='release-notes-open'&&Object\.keys\(msg\)\.length===1/);
 assert.match(chat,/window\.navigator\?\.onLine===false\)\{feedback\('You’re offline/);
 assert.match(chat,/window\.navigator\?\.onLine===false\)\{actionFeedback\('You’re offline/);
});

test('6.1.10 is a refinement without a new popup, but users skipping 6.1.0 receive its announcement',()=>{
 const s=storage();registerRelease(s,'old','6.0.52');assert.equal(registerRelease(s,'old','6.1.10'),'6.1.0');
 acknowledgeRelease(s,'old','6.1.0');assert.equal(registerRelease(s,'old','6.1.10'),null);
 registerRelease(s,'already','6.1.0');assert.equal(registerRelease(s,'already','6.1.10'),null);
});
