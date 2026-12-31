'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright');
const root=path.resolve(__dirname,'../integrations-alpha');
const origin='https://basecamp.test';
const parentHtml=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0}iframe{border:0;width:100%;height:650px}</style>
<script>
 window.calls=[];window.events=[];window.choices=null;window.revision=null;
 const preferences=()=>({state:'preferences',version:'6.2.0',choices,revision,expiresAt:Date.now()+86400000});
 addEventListener('message',e=>events.push(e.data));
 window.basecampNativeRequest=async(source,path,body)=>{
  if(source!==document.querySelector('iframe').contentWindow)throw Error('Wrong source');
  calls.push({path,body});
  if(path==='preferences')return preferences();
  if(path==='preferences-save'){
   if(body.expectedRevision!==revision||!body.confirmed||body.consent!=='native-preferences-v1')throw Error('Invalid revision');
   choices=body.choices;revision='a'.repeat(43);return preferences();
  }
  if(path==='session')return {session:'fixture',expiresAt:Date.now()+600000};
  if(body.session!=='fixture')throw Error('Wrong session');
  if(path==='read')return {result:[{title:'Bike ride'}],followUp:{category:'calendar',date:'2026-10-08'}};
  if(path==='ask')return {state:'review_required',reviewId:'pending-1',command:{name:'Ride'},preview:{title:'Ride'},expiresAt:Date.now()+60000};
  if(path==='confirm')return {state:'saved',action:'Ride'};
  if(path==='revoke')return {};
  throw Error('Unexpected route');
 };
</script><iframe src="records-631.html"></iframe>`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const issues=[];page.on('pageerror',error=>issues.push(error.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=url.pathname.slice(1);
   if(url.origin!==origin)return route.abort();
   if(!file)return route.fulfill({contentType:'text/html',body:parentHtml});
   if(!/^(?:records-631\.(?:html|css|mjs)|intelligence-preferences\.mjs)$/.test(file))return route.abort();
   return route.fulfill({contentType:file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(root,file),'utf8')});
  });
  await page.goto(origin);
  const frame=page.frames().find(f=>f.parentFrame()===page.mainFrame());
  const draft=text=>page.evaluate(text=>document.querySelector('iframe').contentWindow.postMessage({type:'basecamp:record-draft',text},location.origin),text);
  const paths=()=>page.evaluate(()=>calls.map(c=>c.path));
  const fits=async()=>assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
  await frame.waitForSelector('#preset-calendar:enabled');await fits();
  await frame.evaluate(()=>postMessage({type:'basecamp:record-draft',text:'Wrong source'},location.origin));
  await page.evaluate(()=>document.querySelector('iframe').contentWindow.postMessage({type:'basecamp:record-draft',text:'Bad shape',send:true},location.origin));
  await draft('x'.repeat(801));
  await draft('Calendar tomorrow');
  await frame.waitForFunction(()=>document.querySelector('#prompt').value==='Calendar tomorrow');
  assert.equal(await frame.locator('[data-read]:checked').count(),0);
  assert.ok(await frame.isDisabled('#start'));
  await frame.click('#preset-calendar');assert.deepEqual(await paths(),['preferences']);
  await frame.click('#start');
  await frame.waitForSelector('#quick button');
  const session=await page.evaluate(()=>calls[1].body);
  assert.deepEqual(session.read,['calendar']);assert.deepEqual(session.write,[]);assert.deepEqual(session.analysis,[]);
  assert.equal(session.confirmed,true);assert.equal(session.consent,'native-session-v1');
  await frame.click('#quick button');await frame.getByText('Bike ride').waitFor();await fits();
  assert.deepEqual(await paths(),['preferences','session','read']);
  await frame.click('#change');
  await frame.click('#custom-access summary');
  await frame.check('[data-write=calendar]');
  await frame.click('#account-settings summary');
  await frame.click('#save-preferences');
  await frame.waitForSelector('#preset-calendar',{state:'hidden'});
  assert.deepEqual(await paths(),['preferences','session','read','revoke','preferences','preferences-save']);
  await frame.click('#start');
  await frame.fill('#prompt','Add Ride tomorrow');
  await frame.press('#prompt','Enter');await frame.waitForSelector('#review');
  await page.locator('iframe').evaluate(el=>{el.hidden=true;el.hidden=false;el.style.height='385px'});
  await draft('Next request');
  await frame.waitForSelector('#draft-note');await fits();
  assert.match(await frame.innerText('#preview'),/Title\s*Ride/);
  assert.equal(await frame.isDisabled('#send'),true);
  assert.ok(!(await paths()).includes('confirm'));
  await frame.click('#confirm');
  await frame.waitForFunction(()=>document.querySelector('#prompt').value==='Next request');
  assert.deepEqual(await page.evaluate(()=>calls.at(-1)),{path:'confirm',body:{session:'fixture',reviewId:'pending-1',command:{name:'Ride'},confirmed:true}});
  await frame.fill('#prompt','Typed here');await draft('New question');
  await frame.waitForSelector('#draft-note');
  assert.equal(await frame.inputValue('#prompt'),'Typed here');
  await frame.click('#end');await frame.waitForSelector('#start:enabled');await fits();
  assert.equal(await frame.inputValue('#prompt'),'Typed here');
  assert.equal(await frame.isHidden('#preset-calendar'),true);
  assert.deepEqual((await paths()).slice(-5),['session','ask','confirm','revoke','preferences']);
  assert.deepEqual(issues,[]);
  console.log('Calendar tool on phone passed permission, draft, quick read, keyboard, review and revoke checks.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
