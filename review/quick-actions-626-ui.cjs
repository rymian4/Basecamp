'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright');
const path='releases/6.2.5/',read=p=>fs.readFileSync(p,'utf8');
(async()=>{
 const raw=read('planner-6.1.15.json'),hash=crypto.createHash('sha256').update(JSON.parse(raw).editor).digest('hex');
 const source=read('releases/6.2.6/alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const libs=['briefing.js','guide.js','home-grid.js','surface-contrast.js','visual-polish.js','workout-order.js','workout-editing.js','../6.2.6/quick-actions.js'].map(p=>read(path+p).replaceAll('export ','')).join('\n');
 const transform=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:hash,release:'6.2.6'}}},crypto.webcrypto);
 const html=await transform(raw);
 const empty=new Function(read(path+'demo-store.js').replaceAll('export ','')+';return emptyDemoPlanner()')();
 const js=v=>JSON.stringify(v).replaceAll('<','\\u003c');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.route('**/*',r=>{
   if(r.request().url()!=='https://rymian4.github.io/Basecamp/workout-order-fixture.html')return r.abort();
   return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe id="fixture" sandbox="allow-scripts allow-modals allow-forms" style="width:100%;height:95vh"></iframe><script>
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
  await quick('Plan two eggs for breakfast',true);
  await quick('I had two eggs for breakfast, 140 calories, 12g protein',true);
  const rows=await frame.evaluate(()=>mealDayEntries(state,mealToday()));
  assert.equal(rows.length,1);assert.equal(rows[0].protein,12);assert.equal(rows[0].status,'eaten');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
