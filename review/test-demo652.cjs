'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const path='releases/6.0.52/';
const moduleModel=(file,exports)=>new Function(fs.readFileSync(path+file,'utf8').replaceAll('export ','')+';return {'+exports+'}')();
const {demoSession,demoStorage,emptyDemoPlanner}=moduleModel('demo-store.js','demoSession,demoStorage,emptyDemoPlanner');
const {syncDeliveryStatus}=moduleModel('sync-status.js','syncDeliveryStatus');
function storage(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
test('demo starts blank, persists in its namespace, resets only demo keys',()=>{
 const s=storage();s.setItem('firebase:authUser:real','live-auth');s.setItem('basecamp.intelligence.access.v1:basecamp-app-beta:real','live-preferences');
 const d=demoSession(s);assert.equal(d.read(),null);assert.deepEqual(d.start(),emptyDemoPlanner());
 const data=d.read();data.todoItems.demo={title:'Practice task'};d.save(data);d.device.setItem('other','demo-only');assert.equal(demoSession(s).read().todoItems.demo.title,'Practice task');
 d.reset();assert.equal(d.read(),null);assert.equal(d.device.getItem('other'),null);
 assert.equal(s.getItem('firebase:authUser:real'),'live-auth');assert.equal(s.getItem('basecamp.intelligence.access.v1:basecamp-app-beta:real'),'live-preferences');assert.equal(s.length,2);
});
test('demo CSP prohibits remote services and actual setup flow is shared without importing real auth',()=>{
 const demo=fs.readFileSync('demo.html','utf8'),setup=fs.readFileSync('demo-setup.html','utf8'),app=fs.readFileSync('demo-app.html','utf8');
 for(const h of [demo,setup,app]){const csp=h.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];assert.ok(!csp.includes('googleapis'));assert.ok(!csp.includes('firebaseapp'));assert.ok(!csp.includes('openai'))}
 assert.match(demo,/Simulate Google sign-in/);assert.match(demo,/Simulate email sign-in/);
 assert.match(setup,/demo-setup\.js/);assert.match(setup,/demo-app\.html\?bc-guide=1/);
 assert.match(app,/data-demo="true"/);assert.doesNotMatch(app,/src="[^"]*intelligence-access\.js/);
 const connected=fs.readFileSync(path+'alpha-connected.js','utf8'),demoJS=fs.readFileSync(path+'demo-app.js','utf8'),entry=fs.readFileSync(path+'demo-setup.js','utf8');
 assert.match(connected,/export \{releaseEditor\};\s*if\(document\.body\.dataset\.demo!=='true'\)initialize\(\)/);
 assert.match(demoJS,/event\.source!==frame\.contentWindow\|\|event\.origin!=='null'/);assert.match(demoJS,/frame\.setAttribute\('sandbox',FRAME_PERMISSIONS\)/);
 assert.match(demoJS,/demo\.save\(encodePlanner\(next\)\)/);assert.doesNotMatch(demoJS,/firebasejs|httpsCallable|localStorage|initializeApp/);
 assert.match(entry,/mountSetup\(\{auth,session,deviceStorage:/);assert.doesNotMatch(entry,/firebasejs|localStorage/);
 assert.match(fs.readFileSync('setup.js','utf8'),/setup-flow\.js/);assert.match(connected,/msg\.type==='demo-open'/);
});
test('sync receipt display handles intentional rest, removal, manual workout and missing records without claiming job failure',()=>{
 const date='2026-12-17',previous='2026-12-16',receipt={appliedAt:'2026-12-16T13:00:00Z'},d={workoutImportReceipts:{[previous]:receipt},healthSnapshot:{exportedAt:'2026-12-16T15:00:00Z'}};
 let result=syncDeliveryStatus(d,date);assert.match(result.workout,/No workout or import receipt/);assert.equal(result.latest.date,previous);assert.equal(result.health,Date.parse(d.healthSnapshot.exportedAt));
 assert.match(syncDeliveryStatus({...d,trainingRestDays:{[date]:{}}},date).workout,/Rest day/);
 assert.match(syncDeliveryStatus({...d,workoutRemovedDates:{[date]:true}},date).workout,/paused/);
 assert.match(syncDeliveryStatus({...d,workoutLogs:{[date]:{exercises:[{}]}}},date).workout,/record available/);
 assert.match(syncDeliveryStatus({...d,workoutImportReceipts:{[date]:receipt}},date).workout,/receipt recorded, but no current workout/);
 assert.match(syncDeliveryStatus({...d,workoutImportReceipts:{[date]:receipt},workoutLogs:{[date]:{exercises:[{}]}}},date).workout,/record and import receipt/);
 assert.match(syncDeliveryStatus(null,date).workout,/Unavailable/);
});
test('startup preloads only public verified code and concurrently reads authenticated planner',()=>{
 const source=fs.readFileSync(path+'alpha-connected.js','utf8'),page=fs.readFileSync('index.html','utf8');
 assert.match(page,/<body data-launching data-release="6\.0\.52"/);assert.match(page,/id="bc-launch" aria-label="Opening Basecamp" aria-busy="true"/);
 assert.match(source,/if\(production\)preparedEditor=fetchEditor\(\).catch\(\(\)=>null\)/);
 assert.match(source,/const \[html,snapshot\]=await Promise\.all\(\[htmlJob,getDocFromServer\(request\.ref\)\]\)/);
 assert.match(source,/auth\.currentUser!==user\|\|active\)return/);
 assert.match(source,/const cloud=readPlanner\(snapshot\),draft=readDraft\(request\.uid\)/);
 assert.match(source,/if\(r.remote&&!r.offline&&r.watchFailed\)watch\(r\)/);
 assert.match(source,/r\.watchFailed=true;markOffline\(r\)/);
 assert.match(page,/Checking sync refreshes your saved planner; it does not run an import/);
});
