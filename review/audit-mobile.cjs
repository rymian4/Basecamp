'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
try{
 const {html,empty}=await require('./test631.cjs')();
 const js=v=>JSON.stringify(v).replaceAll('<','\\u003c');
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  page.on('dialog',d=>d.accept());
  await page.route('**/*',r=>{
   if(r.request().url()!=='https://rymian4.github.io/Basecamp/workout-order-fixture.html')return r.abort();
   return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><iframe id="fixture" sandbox="allow-scripts allow-modals allow-forms" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe><script>
   const fixture=document.getElementById('fixture');window.messages=[];
   window.addEventListener('message',e=>{if(e.source!==fixture.contentWindow||e.data!=='basecamp:preview-port')return;const port=e.ports[0];window.port=port;port.onmessage=e=>messages.push(e.data);port.postMessage(${js(empty)})});
   fixture.srcdoc=${js(html)};
   </script>`});
  });
  await page.goto('https://rymian4.github.io/Basecamp/workout-order-fixture.html');
  await page.waitForFunction(()=>messages.some(m=>m?.type==='ready'||m==='failed'));
  assert.equal(await page.evaluate(()=>messages.includes('failed')),false);
  const frame=page.frames().find(f=>f.parentFrame()===page.mainFrame());
  assert.ok(frame);
  page.setDefaultTimeout(6000);

 async function sample(name,photo=true){
  await page.waitForTimeout(245);
  const data=await frame.evaluate(()=>{
   const root=document.querySelector('dialog[open]')||document.getElementById('bc-mobile-scroll');
   const small=[],spill=[];
   const view=document.querySelector('.tab-panel:not([hidden])')?.id;
   for(const b of root.querySelectorAll('button,a,input,select,textarea,summary')){
    const {x,y,width,height}=b.getBoundingClientRect();
    if(width<=0||height<=0||x>=innerWidth||y<0||y>=innerHeight||getComputedStyle(b).visibility==='hidden')continue;
    const label=b.id||b.title||b.getAttribute('aria-label')||b.innerText?.trim().slice(0,24)||b.className;
    if((width<36||height<35)&&b.tagName!=='INPUT')small.push([label,Math.round(width),Math.round(height)]);
    if((x+width>innerWidth+1||x<-1)&&!b.closest('nav')||b.scrollWidth>b.clientWidth+4&&b.tagName==='BUTTON')spill.push([label,Math.round(x),Math.round(width),b.scrollWidth]);
   }
   return {view,name:document.querySelector('dialog[open]')?.id||'',root:root.scrollWidth,win:innerWidth,small:small.slice(0,14),spill:spill.slice(0,10)};
  });
  console.log('MOBILE',name,JSON.stringify(data));
  if(photo&&process.env.RENDER_PLANNER==='yes'){
   const data=(await page.screenshot({type:'jpeg',quality:67})).toString('base64');
   for(let i=0;i<data.length;i+=5500)console.log('MOBPHOTO '+name+' '+data.slice(i,i+5500));
  }
 }
 async function dismiss(){
  await frame.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()});await page.waitForTimeout(80);
 }
 for(const width of [390,340]){
  await page.setViewportSize({width,height:width===390?802:620});
  const snap=(k)=>sample(k,width===390);
  for(const id of ['home','workouts','meals','health','lists','home']){
   await frame.locator('#app-bottom-nav [data-app-tab="'+id+'"]').click();
   if(id==='home')continue;
   if(width===390)await snap(id);else await sample(id,false);
   const nav={workouts:'workout-subtabs',meals:'meal-subtabs',health:'a81-health-views',lists:'v6-life-subtabs'}[id];
   const items=frame.locator('#'+nav+' button');
   for(let i=1;i<await items.count();i++){
    await items.nth(i).click();
    await sample(id+i, width===340&&[1,2].includes(i));
   }
   await items.first().click();
   await frame.locator('#app-bottom-nav [data-app-tab="'+id+'"].active').waitFor();
   if(width===340)await sample(id+'n',true);
  }
  await snap('home');
  await frame.evaluate(()=>v6OpenHomeCustomize());
  await snap('layout');await dismiss();
  await frame.evaluate(()=>{chooseFitnessTheme('midnight');renderHomeDashboard()});
  await snap('dark');
  await frame.evaluate(()=>{chooseFitnessTheme('slate');renderHomeDashboard()});
  await frame.evaluate(()=>toggleAppSettings());
  await snap('settings');await dismiss();
  await frame.evaluate(()=>document.getElementById('bc-notification-bell').click());
  await snap('inbox');await dismiss();
  await frame.locator('.bc-home-capture').click();
  await snap('capture');
  await frame.locator('#bc-cap-input').fill('Two eggs for breakfast, call the tailor Friday at 2pm, and need to pick up dog food tomorrow');
  await page.waitForTimeout(270);
  await page.setViewportSize({width,height:368});
  await sample('typing',width===390);await dismiss();
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
