'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('../integrations-assistant-link-alpha/node_modules/playwright');
(async()=>{
const safari=process.env.WEBKIT_TEST==="yes";
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
try{
 const {html,empty}=await require('./test637.cjs')();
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
  assert.ok(data.root<=data.win+1,'Overflow in '+name+' at '+data.win+'px');
  if(photo&&process.env.RENDER_PLANNER==='yes'&&name){
   const data=(await page.screenshot({type:'jpeg',quality:67})).toString('base64');
   for(let i=0;i<data.length;i+=5500)console.log('MOBPHOTO '+name+' '+data.slice(i,i+5500));
  }
 }
 async function dismiss(){
  await frame.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()});await page.waitForTimeout(80);
 }

 const field=id=>'#bc-drink-'+id;
 const click=id=>frame.click(field(id)), select=(k,v)=>frame.selectOption(field(k),v);
 const visible=k=>frame.isVisible(field(k));
 const preview=()=>frame.innerText(field('values'));
 const kind=type=>select('kind',type);
 const product=id=>select('product',id);
 const style=id=>frame.click('#bc-drink-style [data-style="'+id+'"]');
 const size=n=>frame.click('#bc-drink-sizes [data-size="'+n+'"]');
 const day=()=>frame.evaluate(()=>bcDrinks.nutrition(localDate()));
 const assertCount=async n=>assert.equal((await day()).length,n);
 const kcal=async n=>assert.equal(await frame.innerText('#menu .b5315-summary .b5315-metric[data-macro=calories] strong'),String(n));
 const open=async()=>{await frame.click('#menu .bc-fluids button');await frame.waitForSelector('#bc-drinks[open]')};
 const close=async()=>{await click('close');await frame.waitForSelector('#bc-drinks',{state:'hidden'})};
 const logged=()=>frame.evaluate(()=>Object.values(state.preferences?.drinksById||{}));
 const edit=async()=>frame.locator('#bc-drinks [data-edit]').first().click();
 const remove=async()=>{await frame.locator('#bc-drinks [data-delete]').first().click();await frame.click('#bc-drinks [data-confirm]')};
 await page.setViewportSize({width:393,height:747});
 await frame.evaluate(()=>v6OpenNutrition('plan'));
 await open();
 assert.equal(await visible('facts'),false);
 await kind('soda');
 await product('coke');await size(12);
 assert.match(await preview(),/140 kcal.*39 g sugar.*39 g carbs/);
 await sample('regular');
 await style('diet');
 assert.equal(await frame.inputValue(field('product')),'diet-coke');
 assert.match(await preview(),/^0 kcal.*0 g sugar/);
 await style('zero');
 assert.equal(await frame.inputValue(field('product')),'coke-zero');
 await sample('zero');
 await style('regular');
 await size(24);
 assert.match(await preview(),/280 kcal.*78 g sugar/);
 await size(12);await click('log');await close();
 await assertCount(1);await kcal(140);
 assert.equal(await frame.locator('#dayeditor .bc-fluids').count(),1);
 assert.match(await frame.innerText('#dayeditor .bc-drink-sugar'),/39 g/);
 await sample('total');
 await open();await edit();await select('unit','ml');
 assert.equal(await frame.inputValue(field('amount')),'355');
 await frame.fill(field('amount'),'500');
 assert.match(await preview(),/197 kcal.*54.9 g sugar/);
 await click('preview');
 assert.match(await frame.innerText(field('explain')),/500 mL/);
 await click('preview');
 await click('log');
 assert.equal((await day())[0].calories,197);
 await edit();await style('diet');await click('log');
 assert.equal((await day())[0].calories,0);await assertCount(1);
 await remove();await assertCount(0);await close();
 await page.setViewportSize({width:340,height:620});
 await open();await kind('juice');await product('orange-juice');await size(8);
 assert.match(await preview(),/110 kcal.*23 g sugar/);
 await sample('juice');
 await click('preview');
 await frame.fill(field('calories'),'98');
 await frame.fill(field('sugar'),'30');
 await click('log');await assertCount(0);
 assert.match(await frame.innerText(field('error')),/carbs/);
 await frame.fill(field('sugar'),'15');
 assert.equal(await frame.textContent(field('error')),'');
 await frame.fill(field('carbs'),'22');
 await frame.fill(field('protein'),'1');
 await sample('label');
 await click('log');
 const juice=(await day())[0];
 assert.deepEqual([juice.calories,juice.sugar,juice.carbs,juice.protein],[98,15,22,1]);
 await edit();await size(16);assert.match(await preview(),/196 kcal.*30 g sugar/);
 await click('log');
 await edit();await click('preview');await click('volume');await click('log');
 await assertCount(0);
 assert.equal(await frame.evaluate(()=>bcDrinks.total(localDate()).all),473);
 await edit();await click('preview');await click('volume');await click('log');
 assert.equal((await day())[0].sugar,30);await assertCount(1);
 await close();await kcal(196);
 await open();await click('quick');
 const quick=async (phrase,expect)=>{
  await frame.fill('#bc-cap-input',phrase);
  await frame.waitForSelector('#bc-cap-rows label');
  assert.match(await frame.innerText('#bc-cap-rows'),expect);
  await frame.click('#bc-cap-save');await frame.waitForSelector('#bc-capture',{state:'hidden'});
 };
 await quick('12 oz Diet Coke',/0 kcal.*0 g sugar/);
 await frame.evaluate(()=>bcQuickHome());
 await quick('I drank 12 oz Dr. Pepper and 8 oz apple juice',/150 kcal.*39 g sugar/);
 await assertCount(4);
 await kcal(456);
 assert.equal((await logged()).length,4);
 assert.equal(await frame.evaluate(()=>Object.keys(state.mealEntries||{}).length),0);
 await frame.evaluate(()=>{chooseFitnessTheme('midnight');bcDrinks.open(localDate())});
 await kind('soda');await product('pepsi');await style('diet');
 await sample('dietDark');
 await frame.evaluate(()=>{const el=document.getElementById('bc-drink-day');el.value=mealShift(localDate(),-1);el.dispatchEvent(new Event('change'))});
 assert.equal(await frame.inputValue(field('product')),'diet-pepsi');
 await click('log');await close();await assertCount(4);
 assert.equal(await frame.evaluate(()=>bcDrinks.nutrition(mealShift(localDate(),-1))[0].calories),0);
 await frame.evaluate(()=>{chooseFitnessTheme('slate');state.preferences.drinksById={original:{name:'Coca-Cola',date:localDate(),type:'soda',ml:355,at:1}};window.renderPlanner()});
 await assertCount(0);await open();await edit();await size(20);await click('log');await assertCount(0);
 assert.equal((await logged())[0].ml,591);
 await remove();await close();
 await require('./review-meal-ui633.cjs')(frame);
 await require('./review-adaptive-ui632.cjs')(frame,sample);
 assert.deepEqual(errors,[]);
 console.log('Drink presets, label editing, scaling, water-only tracking, legacy records, nutrition totals, date isolation, Quick Add and meal workflows passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
