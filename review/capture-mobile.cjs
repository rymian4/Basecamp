'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright');
const assemble=require('./test630.cjs');
(async()=>{
 const {html,empty}=await assemble();
 const js=v=>JSON.stringify(v).replaceAll('<','\\u003c');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  page.on('dialog',d=>d.accept());
  await page.route('**/*',r=>{
   if(r.request().url()!=='https://rymian4.github.io/Basecamp/workout-order-fixture.html')return r.abort();
   return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe id="fixture" sandbox="allow-scripts allow-modals allow-forms" style="position:fixed;inset:0;width:390px;height:844px;border:0"></iframe><script>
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
  const overflow=[];
  const enter=async(text,count)=>{
   const sheet=frame.locator('#bc-capture');
   await sheet.locator('textarea').fill(text);
   await sheet.locator('#bc-cap-rows label').nth(count-1).waitFor().catch(async error=>{console.error('Preview',await sheet.innerText());throw error});
   assert.equal(await sheet.locator('#bc-cap-rows label').count(),count);
   const sizes=await sheet.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const issues=[...el.querySelectorAll('*')].filter(node=>node.getBoundingClientRect().right>rect.right+1).map(n=>[n.id||n.className||n.tagName,n.clientWidth,n.getBoundingClientRect().right]).slice(0,8);
    return {vw:window.innerWidth,client:el.clientWidth,width:el.scrollWidth,issues};
   });
   console.log(text,sizes);
   assert.equal(sizes.vw,390);
   if(sizes.width>sizes.client+1||sizes.issues.length)overflow.push(sizes);
   assert.equal(await sheet.locator('h3').isVisible(),true);
  };
  await frame.locator('.bc-home-capture').click();
  await enter('I had two eggs for breakfast, call the tailor Friday at 2pm, and need to pick up dog food tomorrow',3);
  await frame.locator('#bc-cap-rows input').nth(1).uncheck();
  await frame.locator('#bc-cap-save').click();
  assert.equal(await frame.evaluate(()=>Object.values(state.todoItems||{}).length),0);
  assert.ok(await frame.evaluate(()=>state.groceries.some(r=>/dog food/i.test(r.name))));
  await frame.evaluate(()=>b5310OpenCheckin());
  await frame.locator('#b533-dialog .bc-qa-launch').click();
  await enter('Slept 7 hours, low energy, mild soreness, weighed 171.4 lb',4);
  await frame.locator('#bc-cap-save').click();
  assert.equal(await frame.evaluate(()=>state.bodyMeasurements[localDate()].weightLb),171.4);
  await frame.evaluate(()=>openTodoEditor(null,'builtin-habits'));
  await frame.locator('#todo-form .bc-qa-launch').click();
  await enter('Stretch for 10 minutes every weekday morning',1);
  await frame.locator('#bc-cap-save').click();
  assert.equal(await frame.evaluate(()=>Object.values(state.todoItems).at(-1).type),'habit');
  const blocks=['Warmup','Core','Lift','Cardio','Core','Cardio'];
  const exercises=blocks.map((block,i)=>({name:'Fixture exercise '+i,sets:i===5?2:1,reps:'10',rest:'30 sec',block,sectionExplicit:true,trackingType:'reps',completionMode:'sets'}));
  const expected=['Warm-Up & Mobility','Core','Main Workout','Main Cardio','Core','Main Cardio'];
  const date=await frame.evaluate(()=>localDate());
  const result=await frame.evaluate(({exercises,date})=>{
   homeOpenWorkout(date);bcOpenWorkoutImport();
   document.getElementById('bc-workout-import-text').value=JSON.stringify({date,title:'Ordered fixture',exercises});
   bcImportWorkout();
   return {error:document.getElementById('bc-workout-import-status').textContent,blocks:getWorkoutLog()?.exercises.map(e=>e.block),names:getWorkoutLog()?.exercises.map(e=>e.name)};
  },{exercises,date});
  assert.equal(result.error,'');assert.deepEqual(result.blocks,blocks);
  assert.deepEqual(result.names,exercises.map(e=>e.name));
  assert.deepEqual(await frame.evaluate(()=>[...document.querySelectorAll('#bc-train-preview .a644-review-section>summary')].map(el=>el.firstChild.textContent)),expected);
  const active=await frame.evaluate(()=>{
   bcTrainStart();
   const rows=[...document.querySelectorAll('#workout-exercises .workout-group')];
   return {blocks:rows.map(r=>r.dataset.block),progress:rows.map(r=>r.querySelector('[data-block-progress]').textContent),keys:rows.map(r=>r.dataset.sectionRun),next:b5313NextSet(getWorkoutLog()).ex.name};
  });
  assert.deepEqual(active.blocks,blocks);assert.equal(new Set(active.keys).size,blocks.length);
  assert.deepEqual(active.progress,['0/1 sets','0/1 sets','0/1 sets','0/1 sets','0/1 sets','0/2 sets']);
  assert.equal(active.next,exercises[0].name);
  page.setDefaultTimeout(6000);
  async function quick(value,meal=false){
   if(meal)await frame.evaluate(()=>a71OpenAdd(mealToday()));
   else await frame.locator('.workout-group[data-block="Cardio"] .section-add-icon').last().click();
   const box=frame.locator('.bc-quick:visible');
   await box.locator('input').fill(value);
   console.log(await box.innerText());
   await box.locator('button.primary').click();
  }
  await quick('I want 3 sets of 100 jump rope swings');
  assert.equal(await frame.evaluate(()=>getWorkoutLog().exercises.length),7);
  await quick('I just did 3 sets of 100 jump rope swings');
  await quick('Change jump rope to 4 sets');
  const resultLog=await frame.evaluate(()=>getWorkoutLog());
  assert.equal(resultLog.exercises.length,7);
  const rope=resultLog.exercises.at(-1);
  assert.equal(rope.name,'Jump rope');assert.equal(rope.sets,4);
  assert.deepEqual(resultLog.sets[rope.id].map(s=>s.actualReps),[100,100,100]);
  await quick('Plan a burrito for lunch',true);
  await quick('I had a burrito for lunch, 140 calories, 12g protein',true);
  const rows=await frame.evaluate(()=>mealDayEntries(state,mealToday()));
  assert.equal(rows.length,2);assert.ok(rows.some(r=>r.protein===12&&r.status==='eaten'));
  // Exercise the editors, including controls inserted after dialogs render.
  async function capture(selector,text,count=1){
   await frame.locator(selector).click();
   await enter(text,count);
   await frame.locator('#bc-cap-save').click();
   await frame.locator('#bc-capture').waitFor({state:'hidden'});
  }
  await frame.evaluate(()=>openGroceryAdd());
  await capture('#groceryadd .bc-qa-launch','A dozen eggs, two pounds of turkey sausage, spinach and Greek yogurt',4);
  assert.equal(await frame.evaluate(()=>state.groceries.length),5);
  await frame.evaluate(()=>openMealEditor(mealDayEntries(state,mealToday()).find(r=>r.protein===12).slot));
  await capture('#meal-editor .bc-qa-icon','I only ate half of this');
  assert.ok(await frame.evaluate(()=>mealDayEntries(state,mealToday()).some(r=>r.calories===70&&r.protein===6)));
  await frame.evaluate(()=>a72OpenActions(mealToday(),mealDayEntries(state,mealToday()).find(r=>r.protein===6).slot));
  await capture('#a72-action-dialog .bc-qa-launch','Add a banana and a protein shake',2);
  await frame.evaluate(()=>a71OpenAdd(mealToday()));
  await frame.locator('#a71-add-dialog .bc-quick input').fill('Egg bites for breakfast Monday through Thursday');
  await frame.locator('#a71-add-dialog .bc-quick .primary').click();
  await frame.locator('#bc-cap-rows label').first().waitFor();
  await frame.locator('#bc-cap-save').click();
  await frame.evaluate(()=>{homeOpenWorkout(localDate());bcTrainStart();toggleIndividualExercise(getWorkoutLog().exercises.at(-1).id)});
  await capture('#exercise-editor-form .bc-qa-launch','Add another set');
  assert.equal(await frame.evaluate(()=>getWorkoutLog().exercises.at(-1).sets),5);
  await frame.evaluate(()=>{
   const e=getWorkoutLog().exercises.find(x=>x.block==='Lift');
   Object.assign(e,{sets:3,trackingType:'weight_reps'});
   openSetLog(e.id,0)
  });
  await capture('#set-log-form .bc-qa-launch','50 pounds for 12, 10 and 8 reps');
  assert.deepEqual(await frame.evaluate(()=>{const l=getWorkoutLog();return l.sets[l.exercises.find(x=>x.block==='Lift').id].map(x=>x.actualReps)}),[12,10,8]);
  await frame.evaluate(()=>a83OpenBodyEditor());
  await capture('#b533-dialog .bc-qa-launch','Waist 32 inches');
  assert.equal(await frame.evaluate(()=>state.bodyMeasurements[localDate()].waistIn),32);
  assert.equal(await page.evaluate(()=>messages.includes('failed')),false);
  assert.deepEqual(errors,[]);assert.deepEqual(overflow,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
