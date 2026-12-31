'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright');

const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const origin='https://basecamp.test',base=origin+'/Basecamp/';
const chat='intelligence-6.3.1.html';
// Keep the production dialog, viewport, CSP and styles. Don't start the planner or its sync.
const index=read('index.html');
const head=index.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)[0]
 .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b(?![^>]*stylesheet)[^>]*>/gi,'');
const dialog=index.match(/<dialog id="chat-sheet"[\s\S]*?<\/dialog>/)[0];
const shell='<!doctype html><html>'+head+'<body class="viewing">'+dialog+'</body></html>';

// The real embedded chat still authenticates against the real parent account guard.
const firebase={
 'firebase-app.js':'export const initializeApp=()=>({});',
 'firebase-auth.js':`
  export const getAuth=()=>({currentUser:{uid:parent.owner.uid,emailVerified:true}}), initializeAuth=getAuth;
  export function onAuthStateChanged(auth,notify){queueMicrotask(()=>notify(auth.currentUser));return ()=>{}}
  export const browserPopupRedirectResolver={},browserSessionPersistence={},GoogleAuthProvider=class {};
  export const signInWithPopup=unexpected,signInWithRedirect=unexpected,getRedirectResult=unexpected,
    signOut=unexpected,setPersistence=unexpected;
  function unexpected(){parent.calls.push('unexpected auth');throw Error('Unexpected auth operation')}
 `,
 'firebase-functions.js':`
  export const getFunctions=()=>({});
  export const httpsCallable=(_,name)=>async payload=>{
   if(name!=='basecampIntelligenceChat'){parent.calls.push(name);throw Error('Unexpected callable '+name)}
   parent.chatRequests.push(structuredClone(payload));
   return {data:{mode:'live-general-chat',text:'Fixture reply '+parent.chatRequests.length}};
  };
 `
};

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,
   reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(7000);
  const problems=[],loads=[];
  page.on('pageerror',e=>{problems.push(e.message);console.error(e)});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   const sdk=url.href.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/(firebase-[\w-]+\.js)$/);
   if(sdk&&firebase[sdk[1]])return route.fulfill({contentType:'application/javascript',
    headers:{'Access-Control-Allow-Origin':origin},body:firebase[sdk[1]]});
   const file=url.href.startsWith(base)?url.pathname.slice('/Basecamp/'.length):'';
   if(file==='index.html')return route.fulfill({contentType:'text/html',body:shell});
   if(file===chat){loads.push(url.href);return route.fulfill({contentType:'text/html',body:read(file)})}
   if(/^releases\/[\w.-]+\/[\w.-]+\.(?:css|m?js)$/.test(file)&&fs.existsSync(path.join(root,file)))
    return route.fulfill({contentType:file.endsWith('.css')?'text/css':'application/javascript',body:read(file)});
   if(url.href===origin+'/favicon.ico')return route.fulfill({status:204});
   problems.push('Unexpected request '+url.href);console.error(problems.at(-1));return route.abort();
  });
  await page.goto(base+'index.html');
  await page.evaluate(async()=>{
   const {createAlphaSheet}=await import('./releases/6.3.1/alpha-sheet.js');
   window.calls=[];window.chatRequests=[];window.portMessages=[];
   window.account=uid=>({uid,ready:true,port:{postMessage:m=>portMessages.push(structuredClone(m))}});
   window.owner=account('fixture-owner');
   const transport=async(_,path)=>{calls.push(path);throw Error('Unexpected transport '+path)};
   window.sheet=createAlphaSheet({win:window,doc:document,origin:location.origin,current:r=>r===owner,
    dirty:()=>false,onSaved:()=>{},onReturn:()=>{},nativeTransport:transport,assistantTransport:transport});
   addEventListener('message',e=>sheet.message(e));
   window.openChat=(section,destination)=>sheet.open(owner,{type:'intelligence',section,destination});
   openChat('home','home');
  });
  const frame=page.frameLocator('#chat-host iframe:visible'),question=frame.locator('#question');
  const ready=async()=>{
   await page.locator('#chat-sheet[open]').waitFor();
   await page.locator('#chat-state').waitFor({state:'hidden'});
   await frame.locator('#workspace[data-signed-in="true"] #question:enabled').waitFor();
   assert.equal(await page.locator('#chat-title').innerText(),'Intelligence');
   assert.equal(await page.locator('#native-intelligence-toggle:visible').count(),0);
   assert.equal(await page.getByRole('button',{name:/classic chat|new (?:intelligence|preview)/i}).count(),0);
   assert.deepEqual(await page.evaluate(()=>calls),[],'Opening Intelligence must not fetch calendar or account data');
  };
  async function checkSize(height){
   // Shrink only the visual viewport, as a mobile keyboard does, leaving the layout viewport intact.
   await page.evaluate(h=>{
    Object.defineProperty(visualViewport,'height',{configurable:true,value:h});
    visualViewport.dispatchEvent(new Event('resize'));
   },height);
   assert.equal(await page.evaluate(()=>innerWidth),390);
   assert.equal(await page.locator('body').evaluate(b=>b.hasAttribute('data-soft-keyboard')),height<844);
   for(const el of [page.locator('#chat-sheet'),page.locator('#chat-close'),question,frame.locator('#send')]){
    const box=await el.boundingBox();
    assert.ok(box&&box.width>0&&box.height>0&&box.x>=-1&&box.x+box.width<=391&&box.y>=-1&&box.y+box.height<=height+1,
     'Control outside 390x'+height+' viewport: '+el+' '+JSON.stringify(box));
   }
   assert.ok(await question.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
  }
  await ready();
  await checkSize(844);
  const draft='I want 3 sets of 100 jump rope swings';
  await question.fill(draft);
  assert.equal(await frame.locator('#send').isEnabled(),true);
  await checkSize(420);
  await checkSize(844);
  for(const [section,destination,prompt] of [
   ['fitness','train',/workout|training/i],['nutrition','nutrition',/meal|protein/i],
   ['life','tasks',/task|to-do/i],['life','habits',/habit/i],['nutrition','groceries',/grocer|shopping/i]
  ]){
   await page.locator('#chat-close').click();
   await page.locator('#chat-sheet').waitFor({state:'hidden'});
   await page.evaluate(([s,d])=>openChat(s,d),[section,destination]);
   await ready();
   await frame.locator('#starters button:visible:enabled').filter({hasText:prompt}).first().waitFor();
   assert.equal(await question.inputValue(),draft);
  }
  const first='Explain the purpose of a warmup.',followup='Why does that help?';
  await question.fill(first);
  await frame.locator('#send').click();
  await frame.locator('#chat-enable').waitFor();
  assert.deepEqual(await page.evaluate(()=>chatRequests),[],'No messages before chat consent');
  await frame.locator('#chat-enable').click();
  const replies=frame.locator('#log .turn.assistant');
  await replies.filter({hasText:'Fixture reply 1'}).waitFor();
  await question.fill(followup);
  await question.press('Enter');
  await replies.filter({hasText:'Fixture reply 2'}).waitFor();
  assert.equal(await replies.count(),2);
  const firstMessage={role:'user',text:first};
  assert.deepEqual(await page.evaluate(()=>chatRequests.map(r=>r.messages)),[
   [firstMessage],[firstMessage,{role:'assistant',text:'Fixture reply 1'},{role:'user',text:followup}]
  ],'Follow-up must include the earlier conversation');

  await question.fill(draft);
  await frame.locator('#tools-toggle').click();
  await frame.locator('#chat-quick-add').click();
  await page.locator('#chat-sheet').waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>portMessages.filter(m=>m.type==='chat-quick')),[{type:'chat-quick',text:draft}]);
  await page.evaluate(()=>openChat('home','home'));
  await ready();
  assert.equal(await question.inputValue(),draft,'Quick Add must preserve the unsent draft');
  assert.equal(await replies.count(),2);
  assert.equal(await page.evaluate(()=>chatRequests.length),2,'Quick Add must not send the draft as a chat');
  assert.equal(loads.length,1,'Same account should keep its chat session');
  await page.evaluate(()=>sheet.reset());
  assert.equal(await page.locator('#chat-host iframe').count(),0);
  await page.evaluate(()=>{window.owner=account('other-owner');openChat('home','home')});
  await ready();
  assert.equal(loads.length,2);
  assert.equal(await question.inputValue(),'','A new account must never inherit the previous draft');
  assert.equal(await frame.locator('#log .turn').count(),0,'A new account must not inherit messages');
  assert.equal(await question.evaluate(()=>parent.basecampAlphaAccountMatches(window,'fixture-owner')),false);
  assert.deepEqual(problems,[]);
  console.log('Phone Intelligence passed at 390px, including keyboard, context, follow-ups, Quick Add and account isolation');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
