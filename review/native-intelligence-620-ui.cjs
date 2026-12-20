const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url()),rel=u.pathname.slice('/Basecamp/'.length);
   if(u.origin!=='https://rymian4.github.io')return r.abort();
   if(rel==='production-fixture.html')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>dialog{height:90vh;width:90vw;max-width:100%;margin:auto;box-sizing:border-box}#chat-host{height:85%;display:flex;flex-direction:column}iframe{flex:1;width:100%;min-height:0;border:0}iframe[hidden]{display:none!important}</style><body data-release="6.2.0"><dialog id="chat-sheet"><div><b id="chat-title">Intelligence</b><button id="native-intelligence-toggle" hidden>Classic chat</button><button id="chat-close">Close</button></div><p id="chat-notice"></p><div id="chat-host"><div id="chat-state"><span id="chat-load"></span><button id="chat-retry" hidden>Retry</button></div></div></dialog><script type="module">
    import {createAlphaSheet} from './releases/6.2.0/alpha-sheet.js';
    window.fixture={uid:'fixture-owner',ready:true,port:{postMessage(){}}};
    window.saved=0;window.calls=[];window.prefs={state:'preferences',version:'6.2.0',revision:null,choices:null,expiresAt:null};window.service='ready';
    const transport=async(r,op,data)=>{
     if(r.uid!=='fixture-owner')throw Error('owner_sign_in_required');
     window.calls.push({op,data});
     if(window.service==='old')throw Error('invalid_origin_or_route');
     if(window.service==='denied')throw Error('owner_sign_in_required');
     if(op==='preferences')return structuredClone(window.prefs);
     if(op==='preferences-save'){
      if(window.prefs.revision!==data.expectedRevision)throw Error('native_preferences_changed');
      window.prefs={state:'preferences',version:'6.2.0',revision:(window.prefs.revision==='a'.repeat(43)?'b':'a').repeat(43),choices:data.choices,expiresAt:data.choices?Date.now()+2592000000:null};return structuredClone(window.prefs)
     }
     if(op==='session')return {state:'ready',session:'s'.repeat(43),expiresAt:Date.now()+600000,read:data.read,write:data.write,analysis:data.analysis,contextPlanning:data.contextPlanning,conversation:data.conversation};
     if(op==='ask')return {state:'review_required',reviewId:'r'.repeat(43),command:{type:'add_task',title:'Fixture'},preview:{action:'Add task',title:'Fixture'},expiresAt:Date.now()+120000};
     if(op==='confirm')return {state:'saved',action:{title:'Fixture'}};
     if(op==='read')return {state:'read',result:{records:[{title:'Fixture task'}]}};
     if(op==='revoke')return {state:'revoked'};
     throw Error('unexpected');
    };
    const chat=createAlphaSheet({win:window,doc:document,origin:location.origin,current:r=>r===window.fixture,dirty:()=>false,onSaved:()=>window.saved++,onReturn:()=>{},nativeTransport:transport});
    window.addEventListener('message',chat.message);window.openChat=(view='')=>chat.open(window.fixture,{type:'intelligence',section:'home',destination:'home'},view);window.openChat();
   </script></body>`});
   if(rel==='intelligence-6.1.15.html')return r.fulfill({contentType:'text/html',body:`<p id="classic">Classic chat state</p><script>parent.postMessage({type:'basecamp:intelligence-ready'},location.origin)</script>`});
   const allowed=['releases/6.2.0/alpha-sheet.js','integrations-alpha/intelligence-production.html','integrations-alpha/intelligence-production.mjs','integrations-alpha/intelligence-production.css','integrations-alpha/intelligence-alpha.css','integrations-alpha/intelligence-preferences.mjs','integrations-alpha/intelligence-alpha.html'];
   if(allowed.includes(rel))return r.fulfill({contentType:rel.endsWith('.html')?'text/html':rel.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(ROOT,rel),'utf8')});
   return r.abort();
  });
  await page.goto('https://rymian4.github.io/Basecamp/production-fixture.html');
  const native=()=>page.frameLocator('iframe[src*="intelligence-production.html"]');
  await native().getByRole('button',{name:'Full Intelligence'}).click();
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.op==='session').length),0);
  assert.equal(await native().locator('[data-read]:checked').count(),13);
  // No Firebase prompt or credential storage in production.
  assert.equal(await native().locator('#signin').count(),0);
  await native().getByRole('button',{name:'Save choices'}).click();await native().getByText('Choices saved for your Basecamp account. No session started.').waitFor();
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.op==='session').length),0);
  assert.equal(await page.evaluate(()=>window.prefs.choices.write.length),12);
  assert.equal(await page.evaluate(()=>window.prefs.choices.analysis.length),4);
  await native().getByRole('button',{name:'Start Intelligence'}).click();await native().locator('#chat').waitFor();
  await native().locator('#prompt').fill('Add fixture');await native().getByRole('button',{name:'Send',exact:true}).click();await native().locator('#review').waitFor();
  assert.equal(await page.evaluate(()=>window.saved),0);
  await native().getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.evaluate(()=>window.saved),0);
  await native().locator('#prompt').fill('Add fixture');await native().getByRole('button',{name:'Send',exact:true}).click();await native().locator('#review').waitFor();
  await native().getByRole('button',{name:'Confirm & save'}).click();await native().getByText('Saved exact reviewed change.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.saved),1);
  assert.equal(await page.evaluate(async()=>{try{await basecampNativeRequest(window,'preferences',{});return false}catch{return true}}),true);
  await page.getByRole('button',{name:'Classic chat'}).click();
  await page.frameLocator('iframe[src*="intelligence-6.1.15.html"]').getByText('Classic chat state').waitFor();
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.locator('iframe[src*="intelligence-production.html"]').waitFor({state:'detached'});
  // The settings view loads the account template, but never starts a chat session.
  await page.evaluate(()=>window.openChat('permissions'));
  await native().getByRole('heading',{name:'Intelligence permissions'}).waitFor();
  await native().getByRole('button',{name:'Forget saved choices'}).waitFor();
  assert.equal(await native().getByRole('button',{name:'Start Intelligence'}).isVisible(),false);
  assert.equal(await native().locator('[data-read]:checked').count(),13);
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.op==='session').length),1);
  await native().getByRole('button',{name:'Forget saved choices'}).click();await native().getByText('Saved choices forgotten. No session started.').waitFor();
  assert.equal(await page.evaluate(()=>window.prefs.choices),null);
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.locator('iframe[src*="intelligence-production.html"]').waitFor({state:'detached'});
  await page.evaluate(()=>window.openChat());await native().getByRole('button',{name:'Start Intelligence'}).waitFor();
  assert.equal(await native().locator('[data-read]:checked').count(),0);
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.locator('iframe[src*="intelligence-production.html"]').waitFor({state:'detached'});
  // Older service and uninvited accounts fall back without breaking the planner.
  await page.evaluate(()=>{window.service='old';window.openChat()});await page.getByRole('button',{name:'New preview'}).waitFor();
  await page.frameLocator('iframe[src*="intelligence-6.1.15.html"]').getByText('Classic chat state').waitFor();
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.locator('iframe[src*="intelligence-production.html"]').waitFor({state:'detached'});
  await page.evaluate(()=>{window.service='denied';window.openChat()});await page.getByRole('button',{name:'New Intelligence'}).waitFor();
  await page.frameLocator('iframe[src*="intelligence-6.1.15.html"]').getByText('Classic chat state').waitFor();
  assert.deepEqual(errors,[]);
  console.log('6.2.0 mobile embedded account preferences, confirmed action, source guard and old-service fallback passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
