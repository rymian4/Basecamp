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
   if(rel==='connection-fixture.html')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>dialog{height:90vh;width:90vw;max-width:100%;margin:auto;box-sizing:border-box}#chat-host{height:85%;display:flex;flex-direction:column}iframe{flex:1;width:100%;min-height:0;border:0}iframe[hidden]{display:none!important}</style><body data-release="6.2.3"><dialog id="chat-sheet"><b id="chat-title">Intelligence</b><button id="native-intelligence-toggle" hidden>Classic chat</button><button id="chat-close">Close</button><p id="chat-notice"></p><div id="chat-host"><div id="chat-state"><span id="chat-load"></span><button id="chat-retry" hidden>Retry</button></div></div></dialog><script type="module">
    import {createAlphaSheet} from './releases/6.2.3/alpha-sheet.js';
    const fixture={uid:'fixture-owner',ready:true,port:{postMessage(){}}};
    const flags=Object.fromEntries(['fitnessLibrary','nutritionLibrary','customLists','habits','checkins','calendar'].map(k=>[k,false]));
    const base={writeEligible:false,writeLife:false,groceryEligible:false,writeGroceries:false,expandedTasks:false,fitnessEligible:false,nutritionEligible:false,writeFitness:false,writeNutrition:false,workflows:false,profileEligible:false,goalsEligible:false,writeProfile:false,writeGoals:false,extensionEligible:flags,extensionWrites:flags};
    const chatgpt={...base,provider:'chatgpt',linked:true,accountMode:'owner',categories:['life','fitness','calendar'],expiresAt:Date.now()+86400000,permissionRevision:'a'.repeat(43),extensionEligible:{...flags,calendar:true},extensionWrites:{...flags,calendar:true}};
    const claude={...base,provider:'claude',linked:true,accountMode:'owner',categories:['fitness'],expiresAt:Date.now()+86400000,permissionRevision:'b'.repeat(43),fitnessEligible:true,writeFitness:true};
    window.calls=[];window.recent=false;
    const assistantTransport=async(r,op,body)=>{
     if(r!==fixture)throw Error('Wrong account');window.calls.push({op,body});
     if(op==='verify'){window.recent=true;return {verified:true}}
     if(!window.recent){const e=Error('Verify your Basecamp account to manage connections.');e.httpStatus=401;throw e}
     if(op==='status')return {connections:[chatgpt,claude]};
     if(op==='permissions'){Object.assign(claude,{categories:body.categories,writeFitness:body.writeFitness,permissionRevision:'c'.repeat(43)});return {connection:claude}}
     throw Error('Unexpected mutation')
    };
    const sheet=createAlphaSheet({win:window,doc:document,origin:location.origin,current:r=>r===fixture,dirty:()=>false,onSaved:()=>{},onReturn:()=>{},assistantTransport});
    window.addEventListener('message',sheet.message);window.openConnections=()=>sheet.open(fixture,{type:'intelligence',section:'home',destination:'home'},'connections');openConnections();
   </script></body>`});
   const allow=['releases/6.2.3/alpha-sheet.js','assistant-link-production.html','assistant-link-production.js','assistant-link-alpha.css','assistant-assets/chatgpt.svg','assistant-assets/claude.svg'];
   if(allow.includes(rel))return r.fulfill({contentType:rel.endsWith('.html')?'text/html':rel.endsWith('.css')?'text/css':rel.endsWith('.svg')?'image/svg+xml':'application/javascript',body:fs.readFileSync(path.join(ROOT,rel),'utf8')});
   return r.abort();
  });
  await page.goto('https://rymian4.github.io/Basecamp/connection-fixture.html');
  const frame=page.frameLocator('iframe[src*="assistant-link-production.html"]');
  await frame.getByRole('heading',{name:'Verify your Basecamp account'}).waitFor();
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.op==='verify').length),0);
  assert.equal(await page.getByRole('button',{name:'Classic chat'}).isVisible(),false);
  assert.equal(await page.evaluate(async()=>{try{await basecampAssistantRequest(window,'status',{});return false}catch{return true}}),true);
  await frame.getByRole('button',{name:'Verify with Google'}).click();
  await frame.getByRole('heading',{name:'ChatGPT'}).waitFor();
  await frame.getByRole('heading',{name:'Claude'}).waitFor();
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.op==='verify').length),1);
  const g=frame.locator('article.provider').filter({hasText:'ChatGPT'}),c=frame.locator('article.provider').filter({hasText:'Claude'});
  await g.getByRole('button',{name:'Manage permissions'}).click();
  await g.getByText(/^Not offered by this connection:.*Fitness/).waitFor();
  await g.getByRole('button',{name:'Full available access'}).click();
  assert.equal(await g.locator('input[data-fitness]').count(),0);
  assert.equal(await g.locator('input[data-extension=calendar]').isChecked(),true);
  assert.equal(await g.locator('input[data-workflow]').isDisabled(),true);
  assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.op==='permissions').length),0);
  assert.equal(await g.locator('input[data-fitness]').count(),0);
  // With the other grant, the action can be revoked with the existing expected revision.
  await c.getByRole('button',{name:'Manage permissions'}).click();
  await c.locator('input[data-fitness]').uncheck();
  await c.getByRole('button',{name:'Save permissions'}).click();
  await frame.getByText('Claude permissions updated.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.op==='permissions'&&x.body.provider==='claude'&&x.body.writeFitness===false&&x.body.expectedRevision==='b'.repeat(43)).length),1);
  assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.op==='disconnect').length),0);
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.locator('iframe[src*="assistant-link-production.html"]').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Production connection manager: account reuse, recent-auth step-up, scope distinction, reviewed revocation and frame guard passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
