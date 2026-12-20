const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2}),errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.message));
 const draftCommand={type:'plan_workout',date:'2026-12-20',mode:'create',title:'Mock workout',exercises:[{name:'Walk',block:'Warmup',sets:1,reps:'5 min',rest:'',trackingType:'completion',completionMode:'single',superset:''}]},draftId='d'.repeat(43),revisedId='v'.repeat(43);
 const ref={category:'life',date:'2026-12-19'},multiRef={categories:['life','fitness'],date:'2026-12-13',endDate:'2026-12-19'},session='s'.repeat(43),reviewId='r'.repeat(43),command={type:'add_task',title:'Native UI fixture',date:'2026-12-19'};
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.origin==='https://rymian4.github.io'){
   const rel=p.slice('/Basecamp/'.length);
   if(rel==='preview-fixture.html')return r.fulfill({contentType:'text/html',body:`<!doctype html><body data-release="6.1.15"><dialog id="chat-sheet"><div><button id="native-intelligence-toggle" hidden>New preview</button><button id="chat-close">Close</button></div><p id="chat-notice"></p><div id="chat-host"><div id="chat-state"><span id="chat-load"></span><button id="chat-retry" hidden>Retry</button></div></div></dialog><script type="module">import {createAlphaSheet} from './releases/6.1.15/alpha-sheet-native-preview.js';window.fixture={uid:'fixture-owner',ready:true,port:{postMessage(){}}};window.saved=0;const chat=createAlphaSheet({win:window,doc:document,origin:location.origin,current:r=>r===window.fixture,dirty:()=>false,onSaved:()=>window.saved++,onReturn:()=>{}});window.addEventListener('message',chat.message);chat.open(window.fixture,{type:'intelligence',section:'home',destination:'home'});</script></body>`});
   if(rel==='intelligence-6.1.15.html')return r.fulfill({contentType:'text/html',body:`<p id="classic">Classic chat state</p><script>parent.postMessage({type:'basecamp:intelligence-ready'},location.origin)</script>`});
   if(rel==='releases/6.1.15/alpha-sheet-native-preview.js')return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(ROOT,rel),'utf8')});
   if(['integrations-alpha/intelligence-alpha.html','integrations-alpha/intelligence-alpha.mjs','integrations-alpha/intelligence-alpha.css','integrations-alpha/intelligence-preferences.mjs'].includes(rel))return r.fulfill({contentType:rel.endsWith('.html')?'text/html':rel.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(ROOT,rel),'utf8')});
  }
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-app.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:'export const initializeApp=()=>({});'});
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-auth.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`const auth={currentUser:null};let cb;export const initializeAuth=()=>auth,inMemoryPersistence={},browserPopupRedirectResolver={},onAuthStateChanged=(a,fn)=>{cb=fn;fn(a.currentUser)},GoogleAuthProvider=class{},signInWithPopup=async()=>{auth.currentUser={uid:'fixture-owner',email:'fixture@example.invalid',getIdToken:async()=>'fake-firebase-token'};cb(auth.currentUser)},signInWithEmailAndPassword=signInWithPopup,signOut=async()=>{auth.currentUser=null;cb(null)};`});
  if(u.hostname==='us-central1-basecamp-app-beta.cloudfunctions.net'){
   const headers={'access-control-allow-origin':'https://rymian4.github.io','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST,OPTIONS'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   const op=p.split('/').at(-1),data=r.request().postDataJSON();calls.push({op,data});let result;
   if(op==='session')result={session,expiresAt:Date.now()+600000,read:data.read,write:data.write,analysis:data.analysis,contextPlanning:data.contextPlanning,conversation:data.conversation};
   if(op==='ask'&&data.message==='How many are left?')result={state:'answer',text:'One open task.',contextSource:ref,followUp:ref};
   else if(op==='ask'&&['Compare tasks and workouts this week','What about that period?'].includes(data.message))result={state:'answer',text:data.message.startsWith('Compare')?'Compared tasks and fitness.':'Reviewed the same period.',contextSource:multiRef,followUp:multiRef};
   else if(op==='ask'&&['Explain mobility','Tell me more','Start over'].includes(data.message))result={state:'answer',text:data.message==='Explain mobility'?'Mobility is controlled movement.':'A general explanation.'};
   else if(op==='ask'&&data.message==='Draft tomorrow workout')result={state:'review_required',reviewId:draftId,command:draftCommand,preview:{type:'plan_workout',title:'Mock workout',detail:'Dec 20',exercises:[{title:'Walk',detail:'5 min'}]},expiresAt:Date.now()+300000,contextDraft:true,refinable:true};
   else if(op==='revise')result={state:'review_required',reviewId:revisedId,command:{...draftCommand,title:'Revised workout'},preview:{type:'plan_workout',title:'Revised workout',detail:'Dec 20',exercises:[{title:'Walk',detail:'7 min'}]},expiresAt:Date.now()+300000,contextDraft:true,refinable:true,revised:true};
   else if(op==='discard')result={state:'discarded'};
   else if(op==='ask')result={state:'review_required',reviewId,command,preview:{action:'Add task',date:command.date,title:command.title},expiresAt:Date.now()+300000};
   if(op==='read')result={state:'read',result:{records:[{title:'Fixture task'}]},followUp:ref};
   if(op==='confirm')result={state:'saved',action:{title:command.title}};
   if(op==='revoke')result={state:'revoked'};
   return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});
  }
  return r.abort();
 });
 await page.goto('https://rymian4.github.io/Basecamp/integrations-alpha/intelligence-alpha.html');
 await page.getByRole('button',{name:'Continue with Google'}).click();await page.locator('#permissions').waitFor();await page.waitForFunction(()=>!document.getElementById('start').disabled);
 assert.equal(await page.locator('html').evaluate(e=>e.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('[data-read]:checked').count(),0);assert.equal(await page.locator('[data-write]:checked').count(),0);assert.equal(await page.locator('[data-analysis]:checked').count(),0);
 // Presets only change local selections; they never start a session.
 await page.getByRole('button',{name:'Full Intelligence'}).click();
 assert.equal(await page.locator('[data-read]:checked').count(),13);
 assert.equal(await page.locator('[data-write]:checked').count(),12);
 assert.equal(await page.locator('[data-analysis]:checked').count(),4);
 assert.equal(await page.locator('#context-planning').isChecked(),true);
 assert.equal(await page.locator('#conversation').isChecked(),true);
 assert.equal(await page.locator('#workflows').isChecked(),true);
 assert.equal(calls.length,0);
 await page.getByRole('button',{name:'Read only'}).click();
 assert.equal(await page.locator('[data-read]:checked').count(),13);
 assert.equal(await page.locator('[data-write]:checked').count(),0);
 assert.equal(await page.locator('[data-analysis]:checked').count(),0);
 await page.getByRole('button',{name:'General chat only'}).click();
 assert.equal(await page.locator('[data-read]:checked').count(),0);
 assert.equal(calls.length,0);
 await page.locator('#custom-access summary').click();

 await page.getByRole('checkbox',{name:'Analyze Health & wellness'}).check();assert.equal(await page.getByRole('checkbox',{name:'Read Health & wellness'}).isChecked(),true);await page.getByRole('checkbox',{name:'Read Health & wellness'}).uncheck();assert.equal(await page.getByRole('checkbox',{name:'Analyze Health & wellness'}).isChecked(),false);
 await page.getByRole('checkbox',{name:'Actions Life & tasks'}).check();
 assert.equal(await page.getByRole('checkbox',{name:'Read Life & tasks'}).isChecked(),true);
 await page.getByRole('checkbox',{name:'Read Apple Calendar'}).check();
 await page.getByRole('checkbox',{name:'Analyze Life & tasks'}).check();await page.getByRole('checkbox',{name:'Analyze Fitness'}).check();assert.equal(await page.locator('#context-planning').isDisabled(),true);await page.getByRole('checkbox',{name:'Actions Fitness'}).check();await page.locator('#context-planning').check();await page.locator('#conversation').check();await page.getByRole('checkbox',{name:'Remember my choices on this device'}).check();
 await page.getByRole('button',{name:'Start Intelligence'}).click();await page.locator('#chat').waitFor();
 assert.deepEqual(calls[0].data.read,['life','fitness','calendar']);assert.deepEqual(calls[0].data.write,['life','fitness']);assert.equal(calls[0].data.confirmed,true);assert.deepEqual(calls[0].data.analysis,['life','fitness']);assert.equal(calls[0].data.analysisConsent,'native-context-v1');assert.equal(calls[0].data.contextPlanning,true);assert.equal(calls[0].data.planningConsent,'native-planning-v1');assert.equal(calls[0].data.conversation,true);assert.equal(calls[0].data.conversationConsent,'native-conversation-v1');
 await page.locator('#quick').getByRole('button',{name:'Life & tasks'}).click();await page.getByText('Fixture task',{exact:true}).waitFor();
 await page.locator('#context-indicator').waitFor();await page.locator('#prompt').fill('How many are left?');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('One open task.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1).data.previousRead,ref);
 await page.locator('#prompt').fill('Compare tasks and workouts this week');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('Compared tasks and fitness.',{exact:true}).waitFor();
 assert.match(await page.locator('#context-indicator').textContent(),/Life & tasks \+ Fitness/);
 await page.locator('#prompt').fill('What about that period?');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('Reviewed the same period.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1).data.previousRead,multiRef);
 await page.locator('#prompt').fill('Add Native UI fixture for today');await page.getByRole('button',{name:'Send',exact:true}).click();await page.locator('#review').waitFor();
 assert.equal(calls.filter(c=>c.op==='confirm').length,0);await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(calls.filter(c=>c.op==='confirm').length,0);
 await page.locator('#prompt').fill('Add Native UI fixture for today');await page.getByRole('button',{name:'Send',exact:true}).click();await page.locator('#review').waitFor();await page.getByRole('button',{name:'Confirm & save'}).click();
 await page.getByText('Saved exact reviewed change.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1),{op:'confirm',data:{session,reviewId,command,confirmed:true}});
 // New conversation context deliberately excludes saved record and preview output.
 await page.locator('#prompt').fill('Explain mobility');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('Mobility is controlled movement.',{exact:true}).waitFor();
 assert.equal(calls.at(-1).data.conversation,undefined);
 await page.locator('#prompt').fill('Tell me more');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('A general explanation.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1).data.conversation,[{user:'Explain mobility',assistant:'Mobility is controlled movement.'}]);
 await page.getByRole('button',{name:'New conversation'}).click();assert.equal(await page.locator('#messages > *').count(),0);
 await page.locator('#prompt').fill('Start over');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('A general explanation.',{exact:true}).waitFor();assert.equal(calls.at(-1).data.conversation,undefined);
 await page.locator('#prompt').fill('Draft tomorrow workout');await page.getByRole('button',{name:'Send',exact:true}).click();await page.locator('#review').waitFor();assert.equal(await page.locator('#refine-form').isVisible(),true);assert.equal(await page.locator('#send').isDisabled(),true);
 await page.locator('#refine-prompt').fill('Make it 7 minutes');await page.getByRole('button',{name:'Revise draft'}).click();await page.getByRole('heading',{name:'Revised workout'}).waitFor();
 assert.deepEqual(calls.at(-1),{op:'revise',data:{session,reviewId:draftId,command:draftCommand,message:'Make it 7 minutes',consent:'native-revision-v1'}});
 await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByText('Draft cancelled. Nothing changed.',{exact:true}).waitFor();assert.equal(calls.at(-1).op,'discard');assert.equal(calls.at(-1).data.reviewId,revisedId);
 assert.equal(calls.filter(c=>c.op==='confirm').length,1);
 await page.getByRole('button',{name:'Change access'}).click();await page.locator('#permissions').waitFor();assert.equal(calls.at(-1).op,'revoke');assert.equal(await page.locator('#messages > *').count(),0);assert.equal(await page.locator('#context-indicator').isVisible(),false);
 const stored=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('basecamp.intelligence.choices.v1.')).map(k=>JSON.parse(localStorage.getItem(k))));
 assert.equal(stored.length,1);assert.equal(stored[0].contextPlanning,true);assert.equal(stored[0].conversation,true);assert.deepEqual(stored[0].analysis,['life','fitness']);assert.doesNotMatch(JSON.stringify(stored),/session|fixture-owner|token|reviewId/);
 const sessionCount=calls.filter(x=>x.op==='session').length;
 await page.getByRole('button',{name:'Sign out'}).click();await page.locator('#signin').waitFor();
 await page.getByRole('button',{name:'Continue with Google'}).click();await page.locator('#permissions').waitFor();await page.waitForFunction(()=>!document.getElementById('start').disabled);
 assert.equal(await page.getByRole('checkbox',{name:'Analyze Fitness'}).isChecked(),true);assert.equal(await page.locator('#context-planning').isChecked(),true);assert.equal(await page.locator('#conversation').isChecked(),true);assert.equal(await page.getByRole('checkbox',{name:'Remember my choices on this device'}).isChecked(),true);
 assert.equal(calls.filter(x=>x.op==='session').length,sessionCount);assert.equal(await page.locator('#chat').isVisible(),false);
 await page.getByRole('button',{name:'Forget saved choices'}).click();assert.equal(await page.locator('#context-planning').isChecked(),false);assert.equal(await page.locator('#conversation').isChecked(),false);assert.equal(await page.locator('[data-analysis]:checked').count(),0);assert.equal(await page.locator('[data-read]:checked').count(),0);
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('basecamp.intelligence.choices.v1.')).length),0);assert.deepEqual(errors,[]);
 // Real production sheet module, with fake classic route and a separate native iframe.
 await page.goto('https://rymian4.github.io/Basecamp/preview-fixture.html');
 await page.getByRole('button',{name:'New preview'}).click();
 let native=page.frameLocator('iframe[title="Basecamp Intelligence private preview"]');
 await native.getByRole('button',{name:'Continue with Google'}).click();
 await native.getByRole('button',{name:'Full Intelligence'}).click();
 await native.getByRole('button',{name:'Start Intelligence'}).click();
 await native.locator('#chat').waitFor();
 assert.equal(calls.at(-1).data.read.length,13);
 assert.equal(calls.at(-1).data.analysis.length,4);
 assert.equal(calls.at(-1).data.write.length,12);
 assert.equal(calls.at(-1).data.workflows,true);
 assert.equal(await page.evaluate(()=>basecampNativeAccountMatches(window,'fixture-owner')),false);
 assert.equal(await page.evaluate(()=>basecampNativeAccountMatches(document.querySelector('iframe[title="Basecamp Intelligence private preview"]').contentWindow,'another-owner')),false);
 await native.locator('#prompt').fill('Add Native UI fixture for today');await native.getByRole('button',{name:'Send',exact:true}).click();await native.locator('#review').waitFor();
 await native.getByRole('button',{name:'Confirm & save'}).click();
 await native.getByText('Saved exact reviewed change.',{exact:true}).waitFor();await page.waitForFunction(()=>window.saved===1);
 await page.getByRole('button',{name:'Classic Intelligence'}).click();
 assert.equal(await page.locator('iframe[title="Basecamp Intelligence private preview"]').count(),0);
 assert.equal(await page.frameLocator('iframe[title="Basecamp Intelligence"]').locator('#classic').isVisible(),true);
 await page.getByRole('button',{name:'New preview'}).click();
 await page.evaluate(()=>window.fixture.uid='another-owner');
 native=page.frameLocator('iframe[title="Basecamp Intelligence private preview"]');
 const previousCalls=calls.length;await native.getByRole('button',{name:'Continue with Google'}).click();
 await native.locator('#signin').waitFor();assert.equal(calls.length,previousCalls);
 await page.getByRole('button',{name:'Classic Intelligence'}).click();
 assert.deepEqual(errors,[]);
 console.log('Mobile native session, separate reads and exact confirmation fixture passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
