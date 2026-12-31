'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('../integrations-assistant-link-alpha/node_modules/playwright');
(async()=>{
const safari=process.env.WEBKIT_TEST==="yes";
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
try{
 const {html,empty}=await require('./test633.cjs')();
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
  if(photo&&process.env.RENDER_PLANNER==='yes'&&['drinkKeyboard','drinkDark','homeAdvice','mealAdjust','workoutAdvice'].includes(name)){
   const data=(await page.screenshot({type:'jpeg',quality:67})).toString('base64');
   for(let i=0;i<data.length;i+=5500)console.log('MOBPHOTO '+name+' '+data.slice(i,i+5500));
  }
 }
 async function dismiss(){
  await frame.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()});await page.waitForTimeout(80);
 }
 for(const width of safari?[]:[390,340]){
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
   if(width===340){
    await sample(id+'n',true);
    if(id==='meals'){
     const slot=await frame.locator('#dayeditor .bc-slot-quick[data-type="Breakfast"]').boundingBox();
     assert.ok(slot&&slot.y+slot.height<=560,'Empty breakfast shortcut should fit above phone navigation');
    }
   }
  }
  await snap('home');
  await frame.evaluate(()=>v6OpenHomeCustomize());
  assert.equal(await frame.locator('#bc-grid-title').isVisible(),true);
  await snap('layout');await dismiss();
  await frame.evaluate(()=>{chooseFitnessTheme('midnight');renderHomeDashboard()});
  await snap('dark');
  await frame.evaluate(()=>{chooseFitnessTheme('slate');renderHomeDashboard()});
  await frame.evaluate(()=>toggleAppSettings());
  await snap('settings');
  await frame.fill('#bc-find-setting','updates');
  assert.equal(await frame.isVisible('#release-sync'),true);
  assert.equal(await frame.isVisible('#bc-personalize'),false);
  await frame.fill('#bc-find-setting','theme');
  assert.equal(await frame.isVisible('#theme-picker'),true);
  await frame.fill('#bc-find-setting','xyzmissing');
  assert.equal(await frame.isVisible('#bc-no-setting'),true);
  await dismiss();
  await frame.evaluate(()=>toggleAppSettings());
  assert.equal(await frame.inputValue('#bc-find-setting'),'');
  assert.equal(await frame.isVisible('#bc-personalize'),true);
  await dismiss();
  await frame.evaluate(()=>document.getElementById('bc-notification-bell').click());
  await snap('inbox');await dismiss();
  await frame.locator('.bc-home-capture').click();
  await snap('capture');
  await frame.locator('#bc-cap-input').fill('Two eggs for breakfast, call the tailor Friday at 2pm, and need to pick up dog food tomorrow');
  await page.waitForTimeout(270);
  await page.setViewportSize({width,height:368});
  await sample('typing',width===390);
  assert.equal(await frame.locator('#bc-cap-rows label').count(),3);
  await frame.click('#bc-cap-all');
  assert.ok(await frame.isDisabled('#bc-cap-save'));
  await frame.click('#bc-cap-all');
  assert.equal(await frame.innerText('#bc-cap-count'),'3 of 3 selected');
  const save=await frame.locator('#bc-cap-save').boundingBox();
  assert.ok(save.y+save.height<=369,'Save is outside keyboard viewport');
  await dismiss();
  await page.setViewportSize({width,height:width===390?802:620});
  await frame.evaluate(()=>openGroceryAdd(localDate()));
  await frame.fill('#newGName','eggs, spinach, chicken');
  await frame.press('#newGName','Enter');
  await frame.waitForSelector('#bc-capture[open]');
  assert.equal(await frame.inputValue('#bc-cap-input'),'eggs, spinach, chicken');
  await frame.click('#bc-cap-close');
  assert.equal(await frame.inputValue('#newGName'),'eggs, spinach, chicken');
  await dismiss();
  await frame.evaluate(()=>a71OpenAdd(mealToday()));
  await frame.fill('#a71-add-dialog .bc-quick input','I had two eggs for breakfast');
  await sample('addMeal',width===340);
  await dismiss();
  for(const [tab,selector] of [['lists','#v6-life-subtabs button:nth-child(2)'],['health','#a81-health-views button:nth-child(3)']]){
   await frame.click('#app-bottom-nav [data-app-tab='+tab+']');
   await frame.click(selector);
   await frame.click(tab==='lists'?'#bc-schedule-quick':'[data-life-entry=checkin]');
   await frame.waitForSelector('#bc-capture[open]');
   await dismiss();
  }
 }
 await page.setViewportSize({width:393,height:747});
 await frame.evaluate(()=>v6OpenNutrition('plan'));
 await frame.click('#menu .bc-fluids button');
 await sample('drinks');
 assert.equal(await frame.isVisible('#bc-drink-name'),false);
 assert.equal(await frame.evaluate(()=>document.activeElement?.id),'bc-drink-title');
 await frame.click('#bc-drink-expand');await frame.fill('#bc-drink-name','Spring');
 assert.equal(await frame.isVisible('#bc-drink-name'),true);
 await frame.fill('#bc-drink-name','');
 await frame.selectOption('#bc-drink-kind','soda');
 await frame.fill('#bc-drink-name','Cola');
 await frame.click('#bc-drink-sizes [data-size="12"]');
 await sample('soda');
 await frame.evaluate(()=>{const d=document.getElementById('bc-drink-day');d.value=mealShift(localDate(),-1);d.dispatchEvent(new Event('change'))});
 assert.equal(await frame.inputValue('#bc-drink-kind'),'soda');
 assert.equal(await frame.inputValue('#bc-drink-name'),'Cola');
 assert.equal(await frame.inputValue('#bc-drink-amount'),'12');
 const heights=await frame.evaluate(()=>['kind','amount','unit'].map(k=>document.getElementById('bc-drink-'+k).getBoundingClientRect().y));
 assert.ok(Math.max(...heights)-Math.min(...heights)<=2,JSON.stringify(heights));
 await page.setViewportSize({width:393,height:367});
 await frame.focus('#bc-drink-amount');
 await frame.fill('#bc-drink-amount','16.9');
 await frame.locator('#bc-drink-log').scrollIntoViewIfNeeded();
 await sample('drinkKeyboard');
 const editing=await frame.locator('#bc-drink-amount').boundingBox();
 assert.ok(editing.y>40&&editing.y+editing.height<368,JSON.stringify(editing));
 await frame.click('#bc-drink-close');
 await page.setViewportSize({width:340,height:620});
 await require('./review-drinks-ui632.cjs')(frame,sample);
 await frame.evaluate(()=>{chooseFitnessTheme('midnight');bcDrinks.open(localDate())});
 await sample('drinkDark');
 assert.ok(await frame.evaluate(()=>Array.from(document.querySelectorAll('.bc-drink-recent button')).every(b=>b.getBoundingClientRect().right<=innerWidth)));
 await frame.click('#bc-drink-close');
 await frame.evaluate(()=>chooseFitnessTheme('slate'));
 await require('./review-meal-ui633.cjs')(frame);
 await page.setViewportSize({width:393,height:747});
 await frame.evaluate(()=>{
  homeOpenMeals();
  const meal=mealDayEntries(state,mealToday())[0];
  state.mealEntries[meal.key]={...state.mealEntries[meal.key],name:'Breakfast sandwich and fruit',protein:20,carbs:47,fat:18,calories:430};
  state.goals={calories:2200,protein:145,carbs:240,fat:80};
  renderMenu();document.getElementById('dayeditor').scrollIntoView({block:'start'});
 });
 await sample('dailyLog');
 assert.equal(await frame.locator('#dayeditor .bc-meal-adapt').count(),0);
 assert.equal(await frame.locator('#dayeditor .bc-fluids').count(),1);
 assert.equal(await frame.locator('#dayeditor .bc-slot-quick').count(),3);
 assert.ok(await frame.evaluate(()=>document.querySelector('.b5315-meal-item').getBoundingClientRect().bottom<=document.querySelector('.bc-meal-slots').getBoundingClientRect().top));
 await frame.evaluate(()=>{state.goals={};renderMenu()});
 await page.setViewportSize({width:340,height:620});
 await require('./review-adaptive-ui632.cjs')(frame,sample);
 await frame.evaluate(()=>{
  const breakfast=mealDayEntries(state,mealToday()).find(r=>r.mealType==='Breakfast');
  state.mealEntries[breakfast.key].status='planned';
  state.goals={protein:60};
  renderHomeDashboard();
 });
 await frame.click('#app-bottom-nav [data-app-tab=home]');
 assert.equal(await frame.locator('#home .bc-home-adjust').count(),0);
 const breakfastSlot=await frame.evaluate(()=>mealDayEntries(state,mealToday()).find(r=>r.mealType==='Breakfast').slot);
 await frame.locator('#home .b53-meal-log[data-slot="'+breakfastSlot+'"][aria-pressed=false]').click();
 assert.equal(await frame.evaluate(()=>bcActiveMeals.suggest(mealToday(),mealDayEntries(state,mealToday()))?.kind),'portion');
 const advice=frame.locator('#home .bc-home-adjust button').first();
 await advice.waitFor();
 await advice.evaluate(el=>el.scrollIntoView({block:'center'}));
 await sample('homeAdvice');
 await advice.click();
 await frame.waitForSelector('#bc-meal-adjust[open]');
 await frame.click('#bc-meal-adjust button[aria-label=Cancel]');
 assert.equal(await frame.evaluate(()=>state.mealEntries[mealDateKey(mealToday(),'extra-recipe')].protein),25);
 console.log('Logging from Home immediately surfaced an optional adjustment and cancel preserved the plan.');
 await frame.evaluate(()=>{
  const date=localDate(),exercises=['Push-ups','Squats'].map(name=>({name,reps:'10',sets:3,block:'Lift',rest:'30 sec',trackingType:'reps',completionMode:'sets',sectionExplicit:true}));
  homeOpenWorkout(date);bcOpenWorkoutImport();
  document.getElementById('bc-workout-import-text').value=JSON.stringify({date,title:'Training',exercises});
  bcImportWorkout();bcTrainStart();
 });
 await sample('training');
 await frame.evaluate(()=>{for(const el of document.querySelectorAll('#workout-exercises details'))el.open=false});
 await frame.click('#b53-workout-focus [data-next-id]');
 await frame.click('#bc632-target');
 assert.equal(await frame.inputValue('#set-log-reps'),'10');
 await sample('targets');
 await frame.fill('#set-log-reps','9');
 await frame.click('#set-log-save');
 await frame.waitForSelector('#set-log-dialog',{state:'hidden'});
 await frame.waitForSelector('#bc-active-adjust');
 await sample('workoutAdvice');
 assert.equal(await frame.locator('#bc-active-adjust').count(),1);
 assert.equal(await frame.locator('#b53-workout-focus #bc-active-adjust').count(),1);
 const card=await frame.locator('#bc-active-adjust').boundingBox();
 assert.ok(card.y>=0&&card.y+card.height<=620,JSON.stringify(card));
 await frame.click('#bc-active-adjust [data-adjust="apply"]');
 assert.equal(await frame.evaluate(()=>Number(getWorkoutLog().exercises[0].setTargets[1].reps)),9);
 await frame.click('#bc-active-adjust [data-adjust="undo"]');
 assert.equal(await frame.evaluate(()=>getWorkoutLog().exercises[0].setTargets?.[1]?.reps??null),null);
 await frame.evaluate(()=>{for(const el of document.querySelectorAll('#workout-exercises details'))el.open=true});
 await frame.locator('#workouts .exercise-handle').first().click();
 await frame.click('#bc632-down');
 assert.deepEqual(await frame.evaluate(()=>{const log=getWorkoutLog(),ex=log.exercises[1];return [ex.name,log.sets[ex.id][0].actualReps]}),['Push-ups',9]);
 assert.deepEqual(errors,[]);
 console.log('Planner navigation, settings, keyboard, form handoffs, next set, and reorder passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
