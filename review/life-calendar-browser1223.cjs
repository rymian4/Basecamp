'use strict';
// Run the actual release pages at a temporary local origin, changing only the
// fixed preview-port target to that origin. No remote auth or AI dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'basecamp-life-calendar-test-'));
let chrome,server,ws;const pending=new Map(),sleep=ms=>new Promise(r=>setTimeout(r,ms));let seq=0,frameSession=null;
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){try{const value=await fn();if(value)return value}catch{}await sleep(100)}throw Error('Timed out: '+label)}
function call(method,params={},sessionId=null){return new Promise((resolve,reject)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error(method+' timed out'))},10000);pending.set(id,{resolve:v=>{clearTimeout(t);resolve(v)},reject:e=>{clearTimeout(t);reject(e)}});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function ev(expression,contextId){const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,...(typeof contextId==='number'?{contextId}:{})},contextId==='child'?frameSession:null);if(result.exceptionDetails)throw Error(result.exceptionDetails.text+' '+result.exceptionDetails.exception?.description);return result.result.value}
async function main(){
 const root=process.cwd(),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
 server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  let data=fs.readFileSync(file);

  if(pathname==='/integrations-alpha/calendar-transport.mjs')data=`export async function createCalendarTransport(){
   let observe,loggedIn=false,delayed=false,release=null,requests=[],version='12.2.2';const ids=['a'.repeat(64),'b'.repeat(64)];
   const calendars=ids.map((id,i)=>({id,name:i?'Work':'Personal',provider:'apple'})),selected=[{id:ids[0],color:'teal'},{id:ids[1],color:'blue'}];
   const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   const today=new Date(),tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);const next=new Date(tomorrow);next.setDate(next.getDate()+1);
   const result=(p={})=>({...(p.from?{range:{from:p.from,days:p.days}}:{}),mode:'persistent-owner-alpha',revision:'3',sources:ids.map((id,i)=>({id,events:[{id:'event'+i,title:i?'Tomorrow private event':'Private today <img src=x>',allDay:true,startDay:day(i?tomorrow:today),endDay:day(i?next:tomorrow)}],warnings:{recurring:0,unsupported:0,cancelled:0,duplicate:0},expansion:'requested'}))});
   window.calendarFixture={requests:()=>requests,setVersion:v=>{version=v},delay:()=>{delayed=true},pending:()=>!!release,release:()=>{delayed=false;release?.();release=null}};
   return {auth:{observe:fn=>{observe=fn;fn(null)},google:async()=>{loggedIn=true;observe({uid:'owner',email:'owner@example.test'})},email:async()=>{loggedIn=true;observe({uid:'owner',email:'owner@example.test'})},signout:async()=>{loggedIn=false;observe(null)}},call:async p=>{if(!loggedIn)throw Error('unauthenticated');requests.push({op:p.op,revision:p.revision,timeZone:p.timeZone,from:p.from,days:p.days,hasPassword:!!p.password});if(p.op==='status')return {available:true,version,mode:'persistent-owner-alpha',provider:'apple',revision:'3',connected:true,connectionId:'private',calendars,selected,cleanupPending:false};if(p.op==='refresh'){if(delayed)return new Promise(r=>{release=()=>r(result(p))});return result(p)}throw Error('unsupported operation')}};
  }`;
  if(pathname==='/integrations-alpha/app.mjs'){
   const txt=data.toString(),needle='const html=addIntegrationSettings(await releaseEditor(await response.text()));';
   assert.ok(txt.includes(needle));data=txt.replace(needle,needle+'const localHtml=html.replace(\'"https://rymian4.github.io",[channel.port2]\',JSON.stringify(location.origin)+\',[channel.port2]\');').replace('frame.srcdoc=html;','frame.srcdoc=localHtml;');
  }
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+dir,'--window-size=420,850','about:blank'],{stdio:['ignore','ignore','pipe']});
 let stderr='';chrome.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-3000)});chrome.on('error',e=>console.error(e.message));
 let port;try{port=await until(()=>fs.existsSync(path.join(dir,'DevToolsActivePort'))&&fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0],'Chrome startup',450)}catch(error){throw Error(error.message+' / '+stderr)}
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json(),tab=tabs.find(t=>t.type==='page');ws=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
 ws.addEventListener('message',({data})=>{const msg=JSON.parse(data),entry=pending.get(msg.id);if(!entry)return;pending.delete(msg.id);msg.error?entry.reject(Error(msg.error.message)):entry.resolve(msg.result)});
 await call('Page.enable');await call('Runtime.enable');await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 const click=id=>ev('document.getElementById('+JSON.stringify(id)+').click()');
 const selector=css=>ev('document.querySelector('+JSON.stringify(css)+').click()');
 const loaded=async()=>{try{await until(()=>ev('!!document.getElementById("preview")&&!document.getElementById("preview").hidden'),'Alpha planner loaded')}catch(e){throw Error(e.message+' / '+await ev('document.getElementById("demo-status")?.textContent'))}};
 const life=expression=>ev('(()=>{const f=globalThis.document.querySelector("#cal-live-host iframe");if(!f?.contentWindow||!f.contentDocument)return null;const document=f.contentDocument,window=f.contentWindow;return ('+expression+')})()');
 const lifeClick=id=>life('document.getElementById('+JSON.stringify(id)+').click()');
 await call('Page.navigate',{url:origin+'/integrations-alpha/index.html'});await loaded();
 assert.equal(await ev('document.querySelector("#preview iframe").getAttribute("sandbox")'),'allow-scripts allow-modals allow-forms');
 assert.equal(await ev('document.querySelector("#cal-live-host iframe")===null'),true);
 await ev('sessionStorage.setItem("prod-sentinel","untouched")');
 const tree=await call('Page.getFrameTree'),child=tree.frameTree.childFrames?.[0]?.frame;let ctx;
 if(child){({executionContextId:ctx}=await call('Page.createIsolatedWorld',{frameId:child.id,worldName:'alpha-smoke'}))}
 else{const target=await until(async()=>{const r=await call('Target.getTargets');return r.targetInfos.find(x=>x.type==='iframe'&&x.url==='about:srcdoc')||r.targetInfos.find(x=>x.type==='iframe')},'sandbox iframe');frameSession=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;await call('Runtime.enable',{},frameSession);ctx='child'}
 await ev('document.querySelector("[data-app-tab=lists]").click()',ctx);
 await until(()=>ev('!document.getElementById("lists").hidden',ctx),'Life opened');
 await ev('document.getElementById("bc-alpha-calendar-open").click()',ctx);
 await until(()=>ev('document.getElementById("alpha-calendars").open'),'Life calendar opens');
 assert.equal(await ev('document.getElementById("cal-live-tab").getAttribute("aria-pressed")'),'true');
 await until(()=>life('!!window.calendarFixture&&!document.getElementById("sync-auth").hidden&&!document.getElementById("sync-google").disabled'),'embedded owner sign-in');
 assert.equal(await life('window.calendarFixture.requests().length'),0);
 assert.equal(await life('document.getElementById("sync-credentials").hidden'),true);
 await lifeClick('sync-google');await until(()=>life('document.querySelectorAll("#sync-events article").length===2'),'existing connected calendars loaded');
 assert.equal(await life('document.getElementById("sync-credentials").hidden'),true);
 assert.match(await life('document.getElementById("sync-events").textContent'),/Private today <img src=x>/);
 assert.equal(await life('document.querySelectorAll("#sync-events img").length'),0);
 assert.equal(await life('window.calendarFixture.requests().some(r=>r.hasPassword)'),false);
 assert.equal(await life('document.getElementById("sync-manage").open'),false);
 const before=await life('window.calendarFixture.requests().length');
 await life('(()=>{const x=document.getElementById("sync-range");x.value="1";x.dispatchEvent(new Event("change"))})()');
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),1);
 assert.equal(await life('window.calendarFixture.requests().length'),before);
 await life('(()=>{const x=document.getElementById("sync-range");x.value="7";x.dispatchEvent(new Event("change"))})()');
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),2);
 assert.equal(await ev('(()=>{try{window.parent.document;return false}catch{return true}})()',ctx),true);
 assert.doesNotMatch(await ev('document.body.textContent',ctx),/Private today|Tomorrow private event/);
 assert.equal(await ev('Object.values(sessionStorage).concat(Object.values(localStorage)).some(x=>x.includes("Private today")||x.includes("Tomorrow private event"))'),false);
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:600,deviceScaleFactor:1,mobile:true});
 await until(()=>ev('(()=>{const f=document.querySelector("#cal-live-host iframe"),m=f.contentDocument.getElementById("live-main");return f.getBoundingClientRect().height>=m.getBoundingClientRect().height})()'),'frame resized to actual content');
 assert.ok(await life('document.documentElement.scrollWidth<=innerWidth+1'));
 assert.ok(await ev('(()=>{const panel=document.getElementById("alpha-calendars"),head=panel.querySelector(".alpha-sheet-head"),b=panel.querySelector(".alpha-sheet-body"),before=head.getBoundingClientRect().top;b.scrollTop=200;return panel.getBoundingClientRect().right<=innerWidth+1&&before===head.getBoundingClientRect().top})()'));
 // A refresh that resolves after the calendar has closed must never redraw private data.
 await life('window.calendarFixture.delay()');await lifeClick('sync-refresh');
 await until(()=>life('window.calendarFixture.pending()'),'refresh in flight');await click('cal-done');
 await until(()=>life('document.getElementById("sync-agenda").hidden&&document.querySelectorAll("#sync-events article").length===0'),'private events cleared on close');
 await life('window.calendarFixture.release()');await sleep(100);
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),0);
 await ev('document.getElementById("bc-alpha-calendar-open").click()',ctx);
 await until(()=>life('document.querySelectorAll("#sync-events article").length===2'),'reopen refresh without Apple credentials or repeated sign-in');
 await click('cal-sample-tab');await until(()=>life('document.getElementById("sync-agenda").hidden&&document.querySelectorAll("#sync-events article").length===0'),'switch clears live calendar');
 assert.equal(await ev('document.getElementById("cal-samples").hidden'),false);
 assert.doesNotMatch(await ev('document.getElementById("cal-samples").textContent'),/Private today|Tomorrow private event/);
 await click('cal-live-tab');await until(()=>life('document.querySelectorAll("#sync-events article").length===2'),'switch back restores verified agenda');
 await click('cal-done');await until(()=>life('document.querySelectorAll("#sync-events article").length===0'),'done clears private agenda');
 // The actual command-center gallery includes a new, optional widget and shortcut.
 await ev('document.querySelector("[data-app-tab=home]").click()',ctx);
 await until(()=>ev('!document.getElementById("home").hidden',ctx),'Home opened');
 assert.equal(await ev(`!!document.querySelector('#home-dashboard [data-bc-tile="c:calendar"]')`,ctx),false);
 await ev('document.querySelector(".v6-home-customize").click()',ctx);
 await ev(`document.querySelector('[data-preview-tile="c:calendar"]').click()`,ctx);
 await ev('document.querySelector("[data-gallery-size=square]").click();document.getElementById("bc-gallery-add").click()',ctx);
 await ev(`document.querySelector('[data-add-tile="a:calendar"]').click();document.getElementById("bc-grid-save").click()`,ctx);
 const tile=`document.querySelector('[data-bc-tile="c:calendar"]')`;
 await until(()=>ev(tile+'?.dataset.bcSize==="square"',ctx),'calendar widget added');
 assert.match(await ev(tile+'.textContent',ctx),/Open Calendars/);
 assert.ok(await ev(`!!document.querySelector('[data-bc-tile="a:calendar"]')`,ctx));
 await ev(tile+'.querySelector("button.bc-grid-compact").click()',ctx);
 await until(()=>life('!document.getElementById("calendar-sharing").hidden'),'widget opens native Life calendar');
 assert.equal(await life('document.getElementById("calendar-share-home").checked'),false);
 assert.equal(await life('document.getElementById("calendar-share-intelligence").checked'),false);
 await lifeClick('calendar-share-home');await until(()=>ev(tile+'.textContent.includes("1 event today")',ctx),'Home opt-in receives counts');
 assert.match(await ev(tile+'.textContent',ctx),/2 events in 7 days/);
 await click('cal-done');await until(()=>life('document.querySelectorAll("#sync-events article").length===0'),'raw events cleared with opted-in summary');
 await ev('document.getElementById("alpha-intelligence").click()',ctx);
 await until(()=>ev('document.getElementById("demo-ai-dialog").open'),'Intelligence opened');
 await selector('[data-prompt="calendar-today"]');
 assert.match(await ev('document.getElementById("demo-answer").textContent'),/Calendar access is off/);
 await click('demo-ai-calendar');await until(()=>life('!document.getElementById("calendar-sharing").hidden'),'calendar preferences reopen');
 await lifeClick('calendar-share-intelligence');await sleep(250);await click('cal-done');
 await ev('document.getElementById("alpha-intelligence").click()',ctx);
 await until(()=>ev('document.getElementById("demo-ai-dialog").open'),'Intelligence reopened');
 await selector('[data-prompt="calendar-today"]');
 assert.match(await ev('document.getElementById("demo-answer").textContent'),/Private today <img src=x>/);
 assert.equal(await ev('document.querySelectorAll("#demo-answer img").length'),0);
 assert.doesNotMatch(await ev('document.body.textContent',ctx),/Private today|Tomorrow private event/);
 assert.equal(await ev('Object.values(sessionStorage).concat(Object.values(localStorage)).some(x=>x.includes("Private today")||x.includes("Tomorrow private event")||x.includes("nextAt"))'),false);
 await click('demo-ai-calendar');await until(()=>life('!document.getElementById("calendar-sharing").hidden'),'calendar access reopened');
 await lifeClick('calendar-share-home');await until(()=>ev(tile+'.textContent.includes("Open Calendars")',ctx),'Home revoke removes counts');
 await lifeClick('sync-clear');await click('cal-done');
 await ev('document.getElementById("alpha-intelligence").click()',ctx);await until(()=>ev('document.getElementById("demo-ai-dialog").open'),'Intelligence opens after clear');
 await selector('[data-prompt="calendar-today"]');assert.match(await ev('document.getElementById("demo-answer").textContent'),/Calendar access is off/);await click('demo-ai-done');
 await ev('document.querySelector(".v6-home-customize").click()',ctx);
 await ev(`document.querySelector('[data-tile-id="c:calendar"] .bc-grid-select-tile').click();document.querySelector("#bc-grid-sizes [data-size=wide]").click();document.getElementById("bc-grid-save").click()`,ctx);
 await until(()=>ev(tile+'?.dataset.bcSize==="wide"',ctx),'calendar widget resizes');
 // New separate week widget, full agenda display permission, and native Life module.
 await ev('document.querySelector(".v6-home-customize").click()',ctx);
 await ev(`document.querySelector('[data-preview-tile="c:calendarWeek"]').click();document.querySelector('[data-gallery-size=large]').click();document.getElementById("bc-gallery-add").click();document.getElementById("bc-grid-save").click()`,ctx);
 const weekTile=`document.querySelector('[data-bc-tile="c:calendarWeek"]')`;
 await until(()=>ev(weekTile+'?.dataset.bcSize==="large"',ctx),'week widget added');
 await ev(weekTile+'.querySelector("button.bc-grid-compact").click()',ctx);
 await until(()=>life('!document.getElementById("calendar-sharing").hidden'),'open detailed preview preferences');
 assert.equal(await life('document.getElementById("calendar-share-agenda").checked'),false);
 await lifeClick('calendar-share-agenda');await until(()=>ev(weekTile+'.querySelector("button.bc-grid-compact").querySelectorAll(".bc-cal-day").length===7',ctx),'week renders seven actual dates');
 assert.match(await ev(tile+'.textContent',ctx),/Private today <img src=x>/);
 assert.equal(await ev(tile+'.querySelectorAll("img").length',ctx),0);
 await life('document.querySelectorAll("#sync-week button")[1].click()');
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),1);
 assert.match(await life('document.getElementById("sync-events").textContent'),/Tomorrow private event/);
 await life('(()=>{const x=document.getElementById("sync-range");x.value="7";x.dispatchEvent(new Event("change"))})()');
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),2);
 await click('cal-done');await until(()=>life('document.querySelectorAll("#sync-events article").length===0'),'private frame clears raw events');
 await ev('document.querySelector("[data-app-tab=lists]").click()',ctx);
 await until(()=>ev('!document.getElementById("lists").hidden',ctx),'Life module open');
 assert.equal(await ev('document.querySelector("#v6-life-modules>#bc-alpha-calendar-card [data-bc-cal-life]").querySelectorAll(".bc-cal-day").length',ctx),7);
 await ev('document.querySelectorAll("[data-bc-cal-life] [data-bc-cal-day]")[1].click()',ctx);
 assert.match(await ev('document.querySelector("[data-bc-cal-life]").textContent',ctx),/Tomorrow private event/);
 assert.doesNotMatch(await ev('document.querySelector("[data-bc-cal-life]").textContent',ctx),/Private today/);
 assert.equal(await ev('Object.values(sessionStorage).concat(Object.values(localStorage)).some(x=>x.includes("Private today")||x.includes("Tomorrow private event")||x.includes("nextAt"))'),false);
 await ev('document.querySelector("#lists .v6-module-button").click()',ctx);
 assert.ok(await ev(`!!document.querySelector('[data-module-toggle="calendar"]')`,ctx));
 await ev('document.querySelector("#v6-module-dialog").close()',ctx);
 await ev('document.getElementById("bc-alpha-calendar-open").click()',ctx);
 await until(()=>life('!document.getElementById("calendar-sharing").hidden'),'Life reopens connected calendar');
 await lifeClick('calendar-share-agenda');await until(()=>ev('document.querySelector("[data-bc-cal-life]").textContent.includes("Not refreshed")',ctx),'revoke erases Life board');
 // Old backend renders a real month grid but marks unverified dates as unknown.
 await life('document.querySelector("[data-view=month]").click()');
 assert.equal(await life('document.querySelectorAll("#sync-month button").length'),42);
 assert.ok(await life('document.querySelectorAll("#sync-month .unknown-day").length>=35'));
 assert.equal(await life('document.getElementById("sync-load-window").hidden'),true);
 // Upgrade the fixture to the new range-capable backend; no credentials are re-entered.
 await life('window.calendarFixture.setVersion("12.2.6")');await lifeClick('sync-retry');
 await until(()=>life('document.querySelectorAll("#sync-events article").length===2'),'new backend refresh');
 await life('document.querySelector("[data-view=month]").click()');
 await until(()=>life('!document.getElementById("sync-load-window").hidden'),'month range available');
 await lifeClick('sync-load-window');await until(()=>life('document.getElementById("sync-load-window").hidden&&document.querySelectorAll("#sync-month .unknown-day").length===0'),'month loaded');
 assert.equal(await life('window.calendarFixture.requests().at(-1).days'),42);
 const countBefore=await life('window.calendarFixture.requests().length');
 await life('(()=>{const x=document.getElementById("sync-search");x.value="Tomorrow";x.dispatchEvent(new Event("input"))})()');
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),1);
 assert.match(await life('document.getElementById("sync-events").textContent'),/Tomorrow private event/);
 assert.equal(await life('window.calendarFixture.requests().length'),countBefore);
 await life('(()=>{const x=document.getElementById("sync-filter");x.selectedIndex=1;x.dispatchEvent(new Event("change"))})()');
 assert.equal(await life('document.querySelectorAll("#sync-events article").length'),0);
 await click('cal-done');
 assert.equal(await life('document.getElementById("sync-search").value'),'');
 assert.equal(await life('document.getElementById("sync-filter").options.length'),1);
 assert.doesNotMatch(await ev('document.body.textContent',ctx),/Private today|Tomorrow private event/);
 assert.equal(await ev('sessionStorage.getItem("prod-sentinel")'),'untouched');
 // Actionable Schedule: date-aware creation, exact item editor and completion.
 await ev('document.querySelector("[data-schedule-today]").click()',ctx);
 await ev('document.querySelector("[data-schedule-add=task]").click()',ctx);
 await until(()=>ev('document.getElementById("todo-editor").open',ctx),'schedule add opens task editor');
 const today=await ev('document.getElementById("todo-date").value',ctx);
 assert.match(today,/^\d{4}-\d{2}-\d{2}$/);
 await ev('(()=>{document.getElementById("todo-title").value="Calendar schedule test task";document.getElementById("todo-form").requestSubmit()})()',ctx);
 await until(()=>ev('document.querySelector("[data-bc-cal-life]").textContent.includes("Calendar schedule test task")',ctx),'new task shown on Life schedule');
 await ev('document.querySelector("[data-schedule-mode=week]").click()',ctx);
 assert.equal(await ev('document.querySelector("[data-schedule-mode=week]").getAttribute("aria-pressed")',ctx),'true');
 await ev('document.querySelector("[data-schedule-today]").click()',ctx);
 await ev('(()=>{const b=[...document.querySelectorAll("[data-schedule-index]")].find(x=>x.textContent.includes("Calendar schedule test task"));b.click()})()',ctx);
 await until(()=>ev('document.getElementById("todo-editor").open&&document.getElementById("todo-title").value==="Calendar schedule test task"',ctx),'exact task opens');
 await ev('document.getElementById("todo-editor").close()',ctx);
 await ev('document.querySelector('+JSON.stringify('[aria-label="Complete Calendar schedule test task"]')+').click()',ctx);
 await until(()=>ev('!document.querySelector("[data-bc-cal-life]").textContent.includes("Calendar schedule test task")',ctx),'completed item hidden');
 await ev('document.getElementById("bc-schedule-done").click()',ctx);
 await until(()=>ev('!!document.querySelector('+JSON.stringify('[aria-label="Undo Calendar schedule test task"]')+')',ctx),'completed filter shows exact item');
 await ev('document.querySelector('+JSON.stringify('[aria-label="Undo Calendar schedule test task"]')+').click()',ctx);
 await until(()=>ev('!!document.querySelector('+JSON.stringify('[aria-label="Complete Calendar schedule test task"]')+')',ctx),'undo restores task');
 await ev('document.querySelector('+JSON.stringify('[data-schedule-kind="To-do"]')+').click()',ctx);
 assert.doesNotMatch(await ev('document.querySelector("[data-bc-cal-life]").textContent',ctx),/Calendar schedule test task/);
 await ev('document.querySelector("[data-schedule-reset]").click()',ctx);
 assert.match(await ev('document.querySelector("[data-bc-cal-life]").textContent',ctx),/Calendar schedule test task/);
 // Add new widgets through the existing gallery and configure the Tomorrow card.
 await ev('document.querySelector("[data-app-tab=home]").click()',ctx);
 await ev('document.querySelector(".v6-home-customize").click()',ctx);
 for(const id of ['calendarTomorrow','calendarNext','calendarSchedule']){
  await ev('document.querySelector('+JSON.stringify('[data-preview-tile="c:'+id+'"]')+').click()',ctx);
  await ev('document.querySelector("[data-gallery-size=square]").click();document.getElementById("bc-gallery-add").click()',ctx);
 }
 await ev('document.querySelector('+JSON.stringify('[data-add-tile="a:calendar-month"]')+').click()',ctx);
 await ev('document.querySelector('+JSON.stringify('[data-tile-id="c:calendarTomorrow"] .bc-grid-select-tile')+').click();document.getElementById("bc-grid-card-settings").click()',ctx);
 await ev('document.querySelector('+JSON.stringify('[data-widget-pref="field"][data-pref-entry="events"]')+').click();document.getElementById("bc-grid-save").click()',ctx);
 const tomorrowTile='document.querySelector('+JSON.stringify('[data-bc-tile="c:calendarTomorrow"]')+')';
 await until(()=>ev(tomorrowTile+'?.dataset.bcSize==="square"',ctx),'new widgets appear');
 await ev(tomorrowTile+'.querySelector("button.bc-grid-compact").click()',ctx);
 await until(()=>life('document.querySelector("[data-view=day]").getAttribute("aria-pressed")==="true"&&document.querySelectorAll("#sync-events article").length===1'),'Tomorrow widget routes to exact day');
 assert.match(await life('document.getElementById("sync-events").textContent'),/Tomorrow private event/);
 await lifeClick('calendar-share-agenda');await click('cal-done');
 await until(()=>ev(tomorrowTile+'.textContent.includes("1 event tomorrow")',ctx),'Tomorrow count shown');
 assert.doesNotMatch(await ev(tomorrowTile+'.textContent',ctx),/Tomorrow private event/);
 await ev('document.querySelector('+JSON.stringify('[data-bc-tile="c:calendarSchedule"] button.bc-grid-compact')+').click()',ctx);
 await until(()=>ev('!document.getElementById("lists").hidden',ctx),'schedule widget opens Life');
 await ev('document.querySelector("[data-app-tab=home]").click()',ctx);
 await ev('document.querySelector('+JSON.stringify('[data-bc-tile="a:calendar-month"]')+').click()',ctx);
 await until(()=>life('document.querySelector("[data-view=month]").getAttribute("aria-pressed")==="true"'),'Month shortcut opens exact view');
 await click('cal-done');
 console.log('PASS: Life native calendar opens trusted private frame, verifies owner, restores persisted connection, local range selector, mobile fit, fixed header, independent calendar permissions, Home gallery/resize/shortcut, local Intelligence, detailed Today and Week widgets, Life date navigation and module, explicit title consent and revocation, no titles in storage, suspend and stale-response invalidation, sample isolation.');

}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{ws?.close();chrome?.kill();server?.close();setTimeout(()=>{try{fs.rmSync(dir,{recursive:true,force:true})}catch{}},1000)});
