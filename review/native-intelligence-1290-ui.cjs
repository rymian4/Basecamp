const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2}),errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.message));
 const ref={category:'life',date:'2026-12-19'},multiRef={categories:['life','fitness'],date:'2026-12-13',endDate:'2026-12-19'},session='s'.repeat(43),reviewId='r'.repeat(43),command={type:'add_task',title:'Native UI fixture',date:'2026-12-19'};
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.origin==='https://rymian4.github.io'){
   const rel=p.slice('/Basecamp/'.length);if(['integrations-alpha/intelligence-alpha.html','integrations-alpha/intelligence-alpha.mjs','integrations-alpha/intelligence-alpha.css','integrations-alpha/intelligence-preferences.mjs'].includes(rel))return r.fulfill({contentType:rel.endsWith('.html')?'text/html':rel.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(ROOT,rel),'utf8')});
  }
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-app.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:'export const initializeApp=()=>({});'});
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-auth.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`const auth={currentUser:null};let cb;export const initializeAuth=()=>auth,inMemoryPersistence={},browserPopupRedirectResolver={},onAuthStateChanged=(a,fn)=>{cb=fn;fn(a.currentUser)},GoogleAuthProvider=class{},signInWithPopup=async()=>{auth.currentUser={uid:'fixture-owner',email:'fixture@example.invalid',getIdToken:async()=>'fake-firebase-token'};cb(auth.currentUser)},signInWithEmailAndPassword=signInWithPopup,signOut=async()=>{auth.currentUser=null;cb(null)};`});
  if(u.hostname==='us-central1-basecamp-app-beta.cloudfunctions.net'){
   const headers={'access-control-allow-origin':'https://rymian4.github.io','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST,OPTIONS'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   const op=p.split('/').at(-1),data=r.request().postDataJSON();calls.push({op,data});let result;
   if(op==='session')result={session,expiresAt:Date.now()+600000,read:data.read,write:data.write,analysis:data.analysis,contextPlanning:data.contextPlanning};
   if(op==='ask'&&data.message==='How many are left?')result={state:'answer',text:'One open task.',contextSource:ref,followUp:ref};
   else if(op==='ask'&&['Compare tasks and workouts this week','What about that period?'].includes(data.message))result={state:'answer',text:data.message.startsWith('Compare')?'Compared tasks and fitness.':'Reviewed the same period.',contextSource:multiRef,followUp:multiRef};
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
 await page.getByRole('checkbox',{name:'Analyze Health & wellness'}).check();assert.equal(await page.getByRole('checkbox',{name:'Read Health & wellness'}).isChecked(),true);await page.getByRole('checkbox',{name:'Read Health & wellness'}).uncheck();assert.equal(await page.getByRole('checkbox',{name:'Analyze Health & wellness'}).isChecked(),false);
 await page.getByRole('checkbox',{name:'Actions Life & tasks'}).check();
 assert.equal(await page.getByRole('checkbox',{name:'Read Life & tasks'}).isChecked(),true);
 await page.getByRole('checkbox',{name:'Read Apple Calendar'}).check();
 await page.getByRole('checkbox',{name:'Analyze Life & tasks'}).check();await page.getByRole('checkbox',{name:'Analyze Fitness'}).check();assert.equal(await page.locator('#context-planning').isDisabled(),true);await page.getByRole('checkbox',{name:'Actions Fitness'}).check();await page.locator('#context-planning').check();await page.getByRole('checkbox',{name:'Remember my choices on this device'}).check();
 await page.getByRole('button',{name:'Start private session'}).click();await page.locator('#chat').waitFor();
 assert.deepEqual(calls[0].data.read,['life','fitness','calendar']);assert.deepEqual(calls[0].data.write,['life','fitness']);assert.equal(calls[0].data.confirmed,true);assert.deepEqual(calls[0].data.analysis,['life','fitness']);assert.equal(calls[0].data.analysisConsent,'native-context-v1');assert.equal(calls[0].data.contextPlanning,true);assert.equal(calls[0].data.planningConsent,'native-planning-v1');
 await page.locator('#quick').getByRole('button',{name:'Life & tasks'}).click();await page.getByText('Fixture task',{exact:true}).waitFor();
 await page.locator('#context-indicator').waitFor();await page.locator('#prompt').fill('How many are left?');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('One open task.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1).data.previousRead,ref);
 await page.locator('#prompt').fill('Compare tasks and workouts this week');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('Compared tasks and fitness.',{exact:true}).waitFor();
 assert.match(await page.locator('#context-indicator').textContent(),/Life & tasks \+ Fitness/);
 await page.locator('#prompt').fill('What about that period?');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('Reviewed the same period.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1).data.previousRead,multiRef);
 await page.locator('#prompt').fill('Add Native UI fixture for today');await page.getByRole('button',{name:'Send',exact:true}).click();await page.locator('#review').waitFor();
 assert.equal(calls.filter(c=>c.op==='confirm').length,0);await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(calls.filter(c=>c.op==='confirm').length,0);
 await page.locator('#prompt').fill('Add Native UI fixture for today');await page.getByRole('button',{name:'Send',exact:true}).click();await page.locator('#review').waitFor();await page.getByRole('button',{name:'Confirm & save'}).click();
 await page.getByText('Saved exact reviewed change.',{exact:true}).waitFor();assert.deepEqual(calls.at(-1),{op:'confirm',data:{session,reviewId,command,confirmed:true}});
 await page.getByRole('button',{name:'Change access'}).click();await page.locator('#permissions').waitFor();assert.equal(calls.at(-1).op,'revoke');assert.equal(await page.locator('#messages > *').count(),0);assert.equal(await page.locator('#context-indicator').isVisible(),false);
 const stored=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('basecamp.intelligence.choices.v1.')).map(k=>JSON.parse(localStorage.getItem(k))));
 assert.equal(stored.length,1);assert.equal(stored[0].contextPlanning,true);assert.deepEqual(stored[0].analysis,['life','fitness']);assert.doesNotMatch(JSON.stringify(stored),/session|fixture-owner|token|reviewId/);
 const sessionCount=calls.filter(x=>x.op==='session').length;
 await page.getByRole('button',{name:'Sign out'}).click();await page.locator('#signin').waitFor();
 await page.getByRole('button',{name:'Continue with Google'}).click();await page.locator('#permissions').waitFor();await page.waitForFunction(()=>!document.getElementById('start').disabled);
 assert.equal(await page.getByRole('checkbox',{name:'Analyze Fitness'}).isChecked(),true);assert.equal(await page.locator('#context-planning').isChecked(),true);assert.equal(await page.getByRole('checkbox',{name:'Remember my choices on this device'}).isChecked(),true);
 assert.equal(calls.filter(x=>x.op==='session').length,sessionCount);assert.equal(await page.locator('#chat').isVisible(),false);
 await page.getByRole('button',{name:'Forget saved choices'}).click();assert.equal(await page.locator('#context-planning').isChecked(),false);assert.equal(await page.locator('[data-analysis]:checked').count(),0);assert.equal(await page.locator('[data-read]:checked').count(),0);
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('basecamp.intelligence.choices.v1.')).length),0);assert.deepEqual(errors,[]);
 console.log('Mobile native session, separate reads and exact confirmation fixture passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
