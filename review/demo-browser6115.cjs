'use strict';
// Run the actual release pages at a temporary local origin, changing only the
// fixed preview-port target to that origin. No remote auth or AI dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'basecamp-demo-test-'));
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
  if(pathname.endsWith('/demo-app.js')){
   const txt=data.toString(),needle='const html=await releaseEditor(await response.text());';
   // Fixture is injected only into this temporary demo's test HTML, not the release.
   const reviewFixture='<script>document.addEventListener("bc-test-review-history",()=>{state.mealEntries={...(state.mealEntries||{})};for(const n of [1,8,28]){const d=new Date(localDate()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-n);state.mealEntries[d.toISOString().slice(0,10)+"|Lunch"]={name:"Fixture logged meal",status:"eaten"}}renderHomeDashboard()});document.addEventListener("bc-test-home-stress",()=>{const item=state.todoItems["bc-test-today"];state.todoItems["bc-stress-task"]={...item,id:"bc-stress-task",title:"Renew the reservation and share the confirmation — ReferenceABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890",date:mealShift(localDate(),-7)};state.healthSnapshot={exportedAt:new Date().toISOString(),series:{}};renderHomeDashboard()});document.addEventListener("bc-test-task-polish",()=>{const item=state.todoItems["bc-test-today"];for(let n=1;n<=4;n++){const id="bc-polish-"+n;state.todoItems[id]={...item,id,title:"Polish overdue fixture "+n,date:mealShift(localDate(),-n-5)}}renderHomeDashboard()});</script>';

   assert.ok(txt.includes(needle));data=txt.replace(needle,needle+'const localHtml=html.replace(\'"https://rymian4.github.io",[channel.port2]\',JSON.stringify(location.origin)+\',[channel.port2]\');').replace('frame.srcdoc=html;','frame.srcdoc=localHtml.replace("</body>",'+JSON.stringify(reviewFixture+'</body>')+');').replace("if(msg.type==='sync'){", "if(msg.type==='can-leave'){window.guardProbeResult=msg;return;}if(msg.type==='sync'){").replace('function syncNotices(){','window.guardProbe=()=>{window.guardProbeResult=null;post({type:"guard",id:1})};function syncNotices(){');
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
 await call('Page.navigate',{url:origin+'/demo.html'});
 await until(()=>ev('!!document.getElementById("login")?.onclick'),'demo welcome');
 await ev('document.getElementById("login").click();document.getElementById("ack").click();document.getElementById("activate").click()');
 assert.equal(await ev('document.getElementById("finish").hidden'),false);
 await ev('sessionStorage.setItem("real-account-sentinel","must stay");document.getElementById("open").click()');
 await until(()=>ev('!document.getElementById("wizard")?.hidden&&!!document.getElementById("next")?.onclick'),'actual setup wizard');
 assert.equal(await ev('document.querySelectorAll(".setup-theme-choice").length'),6);
 await ev('document.querySelector("[data-theme-choice=clay]").click()');
 assert.equal(await ev('document.querySelector("meta[name=theme-color]").content'),'#623a36');
 assert.equal(await ev('document.querySelector("[data-theme-choice=clay]").getAttribute("aria-pressed")'),'true');
 await ev('[...document.querySelectorAll("#fields label.choice")].find(n=>n.textContent.includes("Nutrition")).querySelector("input").click();document.getElementById("next").click()');
 assert.equal(await ev('document.getElementById("heading").textContent'),'Nutrition');
 await ev('document.getElementById("next").click()');assert.equal(await ev('document.getElementById("heading").textContent'),'Review & finish');
 await ev('document.getElementById("next").click()');await until(()=>ev('!document.getElementById("saved")?.hidden'),'local setup save');
 assert.equal(await ev('JSON.parse(sessionStorage.getItem("basecamp.sandbox.demo.v1:planner")).preferences.basecampSetup.choices.focus.join(",")'),'nutrition');
 assert.deepEqual(await ev('Array.from(document.querySelectorAll("#setup-start a"),a=>a.getAttribute("href"))'),['./demo-app.html?bc-open=nutrition']);
 assert.equal(await ev('JSON.parse(sessionStorage.getItem("basecamp.sandbox.demo.v1:planner")).preferences.theme'),'clay');
 await ev('document.querySelector("#saved a.primary").click()');
 try{await until(()=>ev('document.getElementById("preview")&&!document.getElementById("preview").hidden'),'private planner loaded')}catch(error){throw Error(error.message+' / '+await ev('document.getElementById("demo-status")?.textContent'))}
 assert.equal(await ev('sessionStorage.getItem("real-account-sentinel")'),'must stay');
 assert.equal(await ev('document.querySelector("#preview iframe").getAttribute("sandbox")'),'allow-scripts allow-modals allow-forms');
 const tree=await call('Page.getFrameTree'),child=tree.frameTree.childFrames?.[0]?.frame;
 let executionContextId;
 if(child){({executionContextId}=await call('Page.createIsolatedWorld',{frameId:child.id,worldName:'demo-smoke'}))}
 else{
  // An opaque sandbox can receive a separate renderer/DevTools target.
  const target=await until(async()=>{const r=await call('Target.getTargets');return r.targetInfos.find(x=>x.type==='iframe'&&x.url==='about:srcdoc')||r.targetInfos.find(x=>x.type==='iframe')},'sandboxed iframe target');
  frameSession=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
  await call('Runtime.enable',{},frameSession);executionContextId='child';
 }
 await until(()=>ev('!!document.getElementById("bc-guide-dialog")?.open',executionContextId),'guided walkthrough opens');
 assert.match(await ev('document.getElementById("bc-guide-dialog").textContent',executionContextId),/Your dashboard/);
 await ev('document.getElementById("bc-guide-dialog").close()',executionContextId);
 assert.equal(await ev('document.documentElement.dataset.theme',executionContextId),'clay');
 assert.equal(await ev('document.querySelector("meta[name=theme-color]").content'),'#623a36');
 // Use the real Settings appearance picker, ensure the outer shell updates with the inner app.
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("theme-picker").open=true;document.querySelector("[data-theme-choice=forest]").click();document.getElementById("v6-settings-done").click()',executionContextId);
 await until(()=>ev('document.querySelector("meta[name=theme-color]").content==="#183f34"'),'themed parent shell');
 assert.equal(await ev('getComputedStyle(document.getElementById("bc-top-edge")).backgroundColor'),'rgb(24, 63, 52)');
 assert.equal(await ev('getComputedStyle(document.querySelector("#bc-mobile-scroll>.hub-header")).backgroundColor',executionContextId),'rgb(24, 63, 52)');
 // Sync details must not strand the native Settings dialog behind the host.
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("release-sync").click()',executionContextId);
 await until(()=>ev('document.getElementById("activity-dialog").open'),'settings opens sync details');
 assert.equal(await ev('document.getElementById("v6-settings-dialog").open',executionContextId),false);
 await ev('window.guardProbe()');
 await until(()=>ev('window.guardProbeResult!==null'),'sync details received real editor update guard');
 assert.equal(await ev('window.guardProbeResult.ok'),true);
 await ev('document.getElementById("demo-done").click()');
 await ev('window.guardProbe()');
 await until(()=>ev('window.guardProbeResult!==null'),'home update guard');
 assert.equal(await ev('window.guardProbeResult.ok'),true);
 // The iPhone now uses native scrolling for header and main together.
 // Chromium cannot reproduce the iOS rubber-band, but can prove a single
 // shared scroll boundary, sticky header, unchanged nav and the theme canvas.
 const geometry=await ev(`(()=>{const v=document.getElementById('bc-mobile-scroll'),h=v.querySelector('.hub-header'),m=v.querySelector('main.wrap'),n=document.getElementById('app-bottom-nav');
 v.scrollTop=0;const start={h:h.getBoundingClientRect().top,m:m.getBoundingClientRect().top,n:n.getBoundingClientRect().top};
 const original=m.style.minHeight;m.style.minHeight='calc(100% + 300px)';v.scrollTop=120;
 const result={shared:h.parentElement===v&&m.parentElement===v,separate:n.parentElement===document.body,scroll:v.scrollTop,header:h.getBoundingClientRect().top-start.h,main:m.getBoundingClientRect().top-start.m,nav:n.getBoundingClientRect().top-start.n,color:getComputedStyle(v).backgroundColor,overscroll:getComputedStyle(v).overscrollBehaviorY};
 v.scrollTop=0;m.style.minHeight=original;result.shortScrollable=v.scrollHeight>v.clientHeight;return result})()`,executionContextId);
 assert.equal(geometry.shared,true);assert.equal(geometry.separate,true);assert.equal(geometry.scroll,120);
 assert.ok(Math.abs(geometry.header)<1);assert.ok(Math.abs(geometry.main+120)<1);assert.ok(Math.abs(geometry.nav)<1);
 assert.equal(geometry.color,'rgb(24, 63, 52)');assert.equal(geometry.overscroll,'contain');assert.equal(geometry.shortScrollable,true);


 assert.equal(await ev('document.getElementById("bc-first-use").querySelector("button.primary")?.textContent',executionContextId),'Add a meal');
 await ev('document.getElementById("bc-first-use").querySelector("button.primary").click()',executionContextId);
 await until(()=>ev('!!document.querySelector("dialog[open]")',executionContextId),'native meal editor opens');
 await ev('document.getElementById("a72-manual-choice").click()',executionContextId);
 await until(()=>ev('document.getElementById("meal-editor").open',executionContextId),'manual meal editor');
 await ev('window.guardProbe()');
 await until(()=>ev('window.guardProbeResult!==null'),'actual edit guard');
 assert.equal(await ev('window.guardProbeResult.ok'),false);

 await ev('const type=document.getElementById("meal-editor-type");type.selectedIndex=[...type.options].findIndex(x=>x.textContent.toLowerCase()==="lunch");type.dispatchEvent(new Event("change",{bubbles:true}));document.getElementById("meal-editor-value").value="Demo lunch";document.getElementById("a71-save-meal").click()',executionContextId);
 await until(()=>ev('sessionStorage.getItem("basecamp.sandbox.demo.v1:planner").includes("Demo lunch")'),'native edit saved to isolated session');
 assert.equal(await ev('sessionStorage.getItem("real-account-sentinel")'),'must stay');
 // The Intelligence label and notification bell are distinct visible controls.
 assert.equal(await ev('(()=>{const s=document.querySelector("#alpha-intelligence span");return getComputedStyle(s).display!=="none"&&s.getBoundingClientRect().width>0})()',executionContextId),true);
 assert.equal(await ev('document.querySelector("#alpha-intelligence span").textContent',executionContextId),'Intelligence');
 await ev('document.getElementById("alpha-intelligence").click()',executionContextId);
 await until(()=>ev('document.getElementById("demo-ai-dialog").open'),'Intelligence opens independently');
 assert.equal(await ev('document.getElementById("bc-inbox-dialog").open',executionContextId),false);
 await ev('document.getElementById("demo-ai-done").click()');
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("bc-automations-settings").click()',executionContextId);
 await until(()=>ev('document.getElementById("demo-automations-dialog").open'),'direct Personal automations opens');
 assert.match(await ev('document.getElementById("demo-automations-dialog").textContent'),/Workout drafts.*Meal plan drafts/s);
 await ev('document.getElementById("demo-automations-done").click()');
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("bc-guide-settings").click()',executionContextId);
 await ev('(()=>{const picker=document.querySelector("#bc-guide-dialog select");picker.value="automations";picker.dispatchEvent(new Event("change"))})()',executionContextId);
 assert.match(await ev('document.getElementById("bc-guide-dialog").textContent',executionContextId),/Let Basecamp plan ahead/);
 await ev('document.querySelector("#bc-guide-dialog .bc-guide-items button").click()',executionContextId);
 await until(()=>ev('document.getElementById("demo-automations-dialog").open'),'guide links to Personal automations');
 await ev('document.getElementById("demo-automations-done").click()');
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("bc-guide-settings").click()',executionContextId);
 await ev('(()=>{const picker=document.querySelector("#bc-guide-dialog select");picker.value="settings";picker.dispatchEvent(new Event("change"))})()',executionContextId);
 assert.match(await ev('document.getElementById("bc-guide-dialog").textContent',executionContextId),/Profile & interests/);
 await ev('document.getElementById("bc-guide-dialog").close()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-release-notes-dialog").open'),false);
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("bc-release-notes").click()',executionContextId);
 await until(()=>ev('document.getElementById("bc-release-notes-dialog").open'),'release history opens from Settings');
 assert.match(await ev('document.getElementById("bc-release-notes-dialog").textContent'),/Your Home, your way/);
 await ev('document.querySelector("#bc-release-notes-dialog .bc-rn-tour").click()');
 await until(()=>ev('!document.getElementById("bc-release-notes-dialog").open'),'release history closes');
 await until(()=>ev('document.getElementById("bc-home-grid-dialog")?.open',executionContextId),'new Home walkthrough opens');
 assert.match(await ev('document.getElementById("bc-grid-tour-text").textContent',executionContextId),/Add a widget/);
 const startGrid=await ev('Array.from(document.querySelectorAll("#bc-grid-preview [data-tile-id]"),e=>e.dataset.tileId)',executionContextId);
 assert.ok(startGrid.length>0);
 // Exercise live pointer rearrangement, ghost/placeholder and rollback before saving.
 const dragProbe=await ev('(()=>{const p=document.getElementById("bc-grid-preview"),tiles=[...p.querySelectorAll(":scope > [data-tile-id]")];if(tiles.length<2)return null;const g=tiles[0].querySelector(".bc-grid-grip"),a=g.getBoundingClientRect(),b=tiles[1].getBoundingClientRect(),fire=(node,type,x,y)=>node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:77,isPrimary:true,button:0,clientX:x,clientY:y}));const ids=()=>[...p.querySelectorAll(":scope > [data-tile-id]")].map(n=>n.dataset.tileId);const before=ids();fire(g,"pointerdown",a.left+a.width/2,a.top+a.height/2);fire(p,"pointermove",b.left+b.width*.75,b.top+b.height/2);const moving=ids(),ghost=!!document.querySelector(".bc-grid-ghost"),placeholder=tiles[0].classList.contains("bc-grid-placeholder"),sameNode=tiles[0].isConnected;fire(p,"pointercancel",b.left+b.width*.75,b.top+b.height/2);const rollback=ids();return {before,moving,ghost,placeholder,sameNode,rollback,clean:!document.querySelector(".bc-grid-ghost")}})()',executionContextId);
 assert.ok(dragProbe);assert.notDeepEqual(dragProbe.moving,dragProbe.before);assert.deepEqual(dragProbe.rollback,dragProbe.before);
 assert.ok(dragProbe.ghost&&dragProbe.placeholder&&dragProbe.sameNode&&dragProbe.clean);
 // Wait for the rollback animation before another gesture.
 await sleep(250);
 const dragResult=await ev('(()=>{const p=document.getElementById("bc-grid-preview"),tiles=[...p.querySelectorAll(":scope > [data-tile-id]")];const g=tiles[0].querySelector(".bc-grid-grip"),a=g.getBoundingClientRect(),b=tiles[1].getBoundingClientRect(),fire=(node,type,x,y)=>node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:78,isPrimary:true,button:0,clientX:x,clientY:y}));const first=tiles[0].dataset.tileId;fire(g,"pointerdown",a.left+a.width/2,a.top+a.height/2);fire(p,"pointermove",b.left+b.width*.75,b.top+b.height/2);const live=p.firstElementChild.dataset.tileId!==first;fire(p,"pointerup",b.left+b.width*.75,b.top+b.height/2);return live&&p.firstElementChild.dataset.tileId!==first&&!document.querySelector(".bc-grid-ghost")})()',executionContextId);
 assert.equal(dragResult,true);

 const add=await ev('Array.from(document.querySelectorAll("#bc-grid-gallery [data-add-tile]"),e=>e.dataset.addTile).find(k=>k.startsWith("c:")&&!["c:briefing","c:pinned"].includes(k))',executionContextId);
 assert.ok(add);
 const sel=(attr,suffix='')=>'document.querySelector('+JSON.stringify('['+attr+'="'+add+'"]'+suffix)+')';
 await ev(sel('data-add-tile')+'.click()',executionContextId);
 assert.match(await ev('document.getElementById("bc-grid-tour-text").textContent',executionContextId),/try a size/);
 await ev('document.querySelector("#bc-grid-sizes [data-size=wide]").click();document.getElementById("bc-grid-prev").click()',executionContextId);
 assert.match(await ev('document.getElementById("bc-grid-tour-text").textContent',executionContextId),/Save/);
 await ev('document.getElementById("bc-grid-save").click()',executionContextId);
 await until(()=>ev('(()=>{const p=JSON.parse(sessionStorage.getItem("basecamp.sandbox.demo.v1:planner"));const l=JSON.parse(p.alphaStorage["basecamp-home-layout-v1"]);return l.grid?.some(t=>t.id==='+JSON.stringify(add)+'&&t.size==="wide")})()'),'grid preferences saved independently in demo');
 assert.equal(await ev(sel('data-bc-tile')+'.dataset.bcSize',executionContextId),'wide');
 await ev(sel('data-bc-tile',' .bc-grid-compact')+'.click()',executionContextId);
 assert.equal(await ev(sel('data-bc-tile')+'.dataset.bcSize',executionContextId),'wide');
 assert.equal(await ev('document.getElementById("bc-widget-detail").open',executionContextId),true);
 await ev('document.getElementById("bc-widget-detail-done").click();document.querySelector(".v6-home-customize").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-home-grid-dialog").open',executionContextId),true);
 await ev(sel('data-tile-id')+'.click();document.getElementById("bc-grid-remove").click();document.getElementById("bc-grid-cancel").click()',executionContextId);
 assert.equal(await ev('!!'+sel('data-bc-tile'),executionContextId),true);
 // Fill the preview with widgets, then hold a single pointer at the pane edge:
 // scrolling must continue without additional pointermove events. Cancel all of
 // these draft edits afterwards so they never enter the demo's saved record.
 await ev('document.querySelector(".v6-home-customize").click();(()=>{for(const id of [...document.querySelectorAll("#bc-grid-gallery [data-add-tile]")].map(b=>b.dataset.addTile).filter(id=>id.startsWith("c:"))){document.querySelector("[data-add-tile="+JSON.stringify(id)+"]")?.click();document.querySelector("#bc-grid-sizes [data-size=full]")?.click()}document.getElementById("bc-grid-editor-body").scrollTop=0})()',executionContextId);
 await sleep(100);
 const scrollProbe=await ev('(()=>{const p=document.getElementById("bc-grid-preview"),pane=document.getElementById("bc-grid-editor-body"),g=p.querySelector(".bc-grid-grip"),a=g.getBoundingClientRect(),bounds=pane.getBoundingClientRect(),fire=(node,type,x,y)=>node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:79,isPrimary:true,button:0,clientX:x,clientY:y}));fire(g,"pointerdown",a.left+a.width/2,a.top+a.height/2);fire(p,"pointermove",bounds.left+bounds.width/2,bounds.bottom-5);return {top:pane.scrollTop,overflow:p.scrollHeight>pane.clientHeight}})()',executionContextId);
 assert.equal(scrollProbe.overflow,true);
 await until(()=>ev('document.getElementById("bc-grid-editor-body").scrollTop>'+Number(scrollProbe.top+12),executionContextId),'continuous drag edge scrolling');
 await ev('document.getElementById("bc-grid-preview").dispatchEvent(new PointerEvent("pointercancel",{bubbles:true,pointerId:79}));document.getElementById("bc-grid-cancel").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-home-grid-dialog").open',executionContextId),false);



 await sleep(100);
 // Real mixed cell sizing: square shortcut plus smaller neighbors, then
 // resize other actions and a data widget, save, and execute the native action.
 await ev('document.querySelector(".v6-home-customize").click()',executionContextId);
 await until(()=>ev('document.getElementById("bc-home-grid-dialog").open&&document.querySelectorAll("#bc-grid-preview [data-tile-id]").length>0',executionContextId),'editor reopened with its saved tiles');
 const mixed=await ev(`(()=>{
  const p=document.getElementById('bc-grid-preview'),nodes=()=>[...p.querySelectorAll(':scope > [data-tile-id]')],find=id=>nodes().find(n=>n.dataset.tileId===id),
    add=id=>document.querySelector('[data-add-tile='+JSON.stringify(id)+']')?.click(),
    select=id=>{const n=find(id);if(!n)throw Error('Missing editor tile '+id+'; current: '+nodes().map(x=>x.dataset.tileId).join(','));n.querySelector('.bc-grid-select-tile').click()},
    size=s=>document.querySelector('#bc-grid-sizes [data-size='+s+']').click(),
    moveTo=(id,i)=>{select(id);for(let n=0;n<100&&nodes().findIndex(x=>x.dataset.tileId===id)>i;n++)document.getElementById('bc-grid-prev').click()};
  if(!find('a:add-meal'))add('a:add-meal');
  for(const id of [...document.querySelectorAll('#bc-grid-gallery [data-add-tile]')].map(e=>e.dataset.addTile).filter(id=>id.startsWith('a:'))){if(nodes().filter(n=>n.dataset.tileId.startsWith('a:')).length>=5)break;add(id)}
  const ids=['a:add-meal',...nodes().filter(n=>n.dataset.tileId.startsWith('a:')&&n.dataset.tileId!=='a:add-meal').map(n=>n.dataset.tileId)].slice(0,5);
  ids.forEach((id,i)=>{moveTo(id,i);size(i===0?'square':'action')});
  const slots=ids.map(id=>{const n=find(id);return [Number(n.dataset.slotRow),Number(n.dataset.slotColumn),Number(n.dataset.slotRows),Number(n.dataset.slotColumns)]});
  const visibleSizes=[...document.querySelectorAll('#bc-grid-sizes button:not([hidden])')].map(n=>n.dataset.size);
  return {ids,slots,visibleSizes}
 })()`,executionContextId);
 assert.equal(mixed.ids.length,5);
 assert.deepEqual(mixed.slots,[[1,1,2,2],[1,3,1,1],[1,4,1,1],[2,3,1,1],[2,4,1,1]]);
 assert.deepEqual(mixed.visibleSizes,['action','half','square','wide']);
 await sleep(250);
 const physical=await ev(`(()=>{const ids=${JSON.stringify(mixed.ids)},get=id=>document.querySelector('[data-tile-id='+JSON.stringify(id)+']').getBoundingClientRect(),a=get(ids[0]),b=get(ids[1]),d=get(ids[3]);return {sameTop:Math.abs(a.top-b.top)<1,below:d.top>b.bottom-1,alongside:a.right<=d.left+1,sameBottom:Math.abs(a.bottom-d.bottom)<1}})()`,executionContextId);
 assert.deepEqual(physical,{sameTop:true,below:true,alongside:true,sameBottom:true});
 await ev(`(()=>{const set=(id,size)=>{document.querySelector('[data-tile-id='+JSON.stringify(id)+'] .bc-grid-select-tile').click();document.querySelector('#bc-grid-sizes [data-size='+size+']').click()};set(${JSON.stringify(mixed.ids[3])},'half');set(${JSON.stringify(mixed.ids[4])},'wide');set(${JSON.stringify(add)},'large');document.getElementById('bc-grid-save').click()})()`,executionContextId);
 await until(()=>ev(`(()=>{const l=JSON.parse(JSON.parse(sessionStorage.getItem('basecamp.sandbox.demo.v1:planner')).alphaStorage['basecamp-home-layout-v1']);return l.grid.some(t=>t.id==='a:add-meal'&&t.size==='square')&&l.grid.some(t=>t.id===${JSON.stringify(add)}&&t.size==='large')})()`),'mixed-size layout is saved');
 const actual=await ev(`(()=>{const get=id=>document.querySelector('[data-bc-tile='+JSON.stringify(id)+']'),a=get('a:add-meal'),b=get(${JSON.stringify(mixed.ids[3])}),c=get(${JSON.stringify(mixed.ids[4])}),d=get(${JSON.stringify(add)}),r=a.getBoundingClientRect();return {sizes:[a,b,c,d].map(n=>n.dataset.bcSize),span:a.dataset.slotRows,largeSpan:d.dataset.slotRows,button:r.width>=44&&r.height>=44,overflow:document.getElementById('home-dashboard').scrollWidth>document.getElementById('home-dashboard').clientWidth+1}})()`,executionContextId);
 assert.deepEqual(actual,{sizes:['square','half','wide','large'],span:'2',largeSpan:'2',button:true,overflow:false});
 await ev(`document.querySelector('[data-bc-tile="a:add-meal"]').click()`,executionContextId);
 await until(()=>ev('!!document.getElementById("a72-manual-choice")?.closest("dialog")?.open',executionContextId),'resized shortcut retains original meal action');
 await ev('document.getElementById("a72-manual-choice").closest("dialog").close()',executionContextId);
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("bc-daily-intelligence-settings").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-inbox-title").textContent',executionContextId),'Daily Intelligence');
 assert.equal(await ev('document.getElementById("bc-daily-ai-prefs").hidden',executionContextId),false);
 assert.equal(await ev('document.getElementById("bc-notice-reminder-prefs").hidden',executionContextId),true);
 await ev('document.getElementById("bc-inbox-done").click();document.getElementById("bc-notification-bell").click();document.getElementById("bc-inbox-pref-toggle").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-inbox-title").textContent',executionContextId),'Notifications');
 assert.equal(await ev('document.getElementById("bc-daily-ai-prefs").hidden',executionContextId),true);
 assert.equal(await ev('document.getElementById("bc-notice-reminder-prefs").hidden',executionContextId),false);
 // The top bar is outside the scrolling pane; even long preferences cannot slide behind it.
 const sheetGeometry=await ev('(()=>{const d=document.getElementById("bc-inbox-dialog"),head=d.querySelector(".bc-inbox-head"),p=document.getElementById("bc-inbox-prefs"),before=head.getBoundingClientRect().top;p.scrollTop=p.scrollHeight;return {headerStable:Math.abs(head.getBoundingClientRect().top-before)<1,dialogOverflow:getComputedStyle(d).overflowY,bodyOverflow:getComputedStyle(p).overflowY,headerAbove:head.getBoundingClientRect().bottom<=p.getBoundingClientRect().top+1}})()',executionContextId);
 assert.deepEqual(sheetGeometry,{headerStable:true,dialogOverflow:'hidden',bodyOverflow:'auto',headerAbove:true});
 await ev('document.getElementById("bc-inbox-done").click()',executionContextId);
 await ev(`document.querySelector('#app-bottom-nav [data-app-tab="home"]').click()`,executionContextId);
 // All theme palettes and card elevation apply without moving native cells.
 const surfaces=await ev(`(()=>{const root=document.documentElement,prior=root.dataset.theme,style=document.getElementById('bc-surface-contrast'),polish=document.getElementById('bc-visual-polish'),grid=document.getElementById('home-dashboard'),tiles=[...grid.querySelectorAll(':scope>.bc-grid-item')];
 if(!style||!polish||!tiles.length||tiles[0].getBoundingClientRect().width===0)throw Error('Missing contrast style or Home widgets');
 const inspect=()=>{const css=getComputedStyle(root),main=getComputedStyle(document.querySelector('main.wrap'));return {page:css.getPropertyValue('--page').trim(),border:css.getPropertyValue('--border').trim(),main:main.backgroundColor,shadow:getComputedStyle(tiles[0]).boxShadow,rects:tiles.map(n=>{const r=n.getBoundingClientRect();return [r.width,r.height]})}};
 const results=['slate','ocean','indigo','clay','forest','midnight'].map(theme=>{root.dataset.theme=theme;style.sheet.disabled=true;polish.sheet.disabled=true;const before=inspect();style.sheet.disabled=false;polish.sheet.disabled=false;const after=inspect();return {theme,before,after}});
 root.dataset.theme=prior;return results})()`,executionContextId);
 for(const {theme,before,after} of surfaces){assert.notEqual(after.page,before.page,theme);assert.notEqual(after.border,before.border,theme);assert.notEqual(after.shadow,'none',theme);assert.notEqual(after.main,before.main,theme);assert.deepEqual(after.rects,before.rects,theme+' widget geometry');}
 console.log('Six theme palettes and elevation verified on live demo Home.');
 // Use CSS-pixel emulation with DPR 1: the out-of-process sandbox may otherwise
 // receive a second DPR transform when CDP changes device dimensions.
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:true});
 try{await until(()=>ev('innerWidth>=312&&innerWidth<=320',executionContextId),'320px sandbox viewport')}catch(e){console.error('viewport',await ev('innerWidth',executionContextId),await ev('({width:innerWidth,frame:document.querySelector("#preview iframe").getBoundingClientRect().width})'));throw e;}
 assert.equal(await ev('(()=>{const s=document.querySelector("#alpha-intelligence span");return getComputedStyle(s).display!=="none"&&s.getBoundingClientRect().width>0})()',executionContextId),true);
 try{await until(()=>ev('(()=>{const a=document.querySelector(".hub-brand").getBoundingClientRect(),b=document.getElementById("alpha-intelligence").getBoundingClientRect(),c=document.getElementById("app-settings-toggle").getBoundingClientRect();return a.right<=b.left+1&&c.right<=innerWidth+1})()',executionContextId),'narrow header controls fit')}catch(err){console.error(await ev('(()=>({innerWidth,scrollX,viewport:document.getElementById("bc-mobile-scroll").scrollLeft,rects:[".hub-header",".hub-brand",".hub-header-actions","#alpha-intelligence","#bc-notification-bell","#app-settings-toggle"].map(q=>({q,left:document.querySelector(q).getBoundingClientRect().left,right:document.querySelector(q).getBoundingClientRect().right,width:document.querySelector(q).getBoundingClientRect().width}))}))()',executionContextId));throw err;}
 assert.equal(await ev('(()=>{const g=document.getElementById("home-dashboard");return g.scrollWidth<=g.clientWidth+1})()',executionContextId),true);
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await until(()=>ev('innerWidth>=380',executionContextId),'regular phone sandbox viewport');
 // The notification center is in the persistent header, not the Home layout.
 await ev('document.querySelector(\'#app-bottom-nav [data-app-tab="meals"]\').click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-notification-bell").getBoundingClientRect().width',executionContextId),44);
 await ev('document.getElementById("bc-notification-bell").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-inbox-dialog").open',executionContextId),true);
 await ev('document.getElementById("bc-inbox-done").click()',executionContextId);
 await ev('document.querySelector(\'#app-bottom-nav [data-app-tab="lists"]\').click();document.querySelector(\'#v6-life-subtabs [data-v6-view="tasks"]\').click();document.getElementById("todo-new-button").click()',executionContextId);
 await until(()=>ev('document.getElementById("todo-editor").open',executionContextId),'native task editor');
 await ev('document.getElementById("todo-title").value="Demo notification task";document.getElementById("todo-form").requestSubmit()',executionContextId);
 await until(()=>ev('sessionStorage.getItem("basecamp.sandbox.demo.v1:planner").includes("Demo notification task")'),'native task persisted');
 assert.equal(await ev('document.getElementById("bc-notification-count").textContent',executionContextId),'1');
 await ev('document.getElementById("bc-notification-bell").click()',executionContextId);
 assert.match(await ev('document.getElementById("bc-inbox-list").textContent',executionContextId),/Demo notification task/);
 await ev('document.querySelector(\'[aria-label="Reschedule: Demo notification task"]\').click()',executionContextId);
 assert.equal(await ev('document.getElementById("todo-editor").open',executionContextId),true);
 assert.equal(await ev('document.getElementById("todo-title").value',executionContextId),'Demo notification task');
 await ev('document.getElementById("todo-editor").close();document.getElementById("bc-notification-bell").click()',executionContextId);
 await ev('document.querySelector(\'[aria-label="Complete: Demo notification task"]\').click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-notification-count").hidden',executionContextId),true);
 assert.equal(await ev('document.getElementById("bc-inbox-list").textContent.includes("Demo notification task")',executionContextId),false);
 // Review built from a synthetic dated history, on the real sandboxed Home card.
 await ev('document.getElementById("bc-inbox-done").click();document.querySelector(\'#app-bottom-nav [data-app-tab="home"]\').click();document.dispatchEvent(new Event("bc-test-review-history"))',executionContextId);
 await until(()=>ev('!!document.querySelector(".bc-long-review")',executionContextId),'four-week review exists');
 await ev('(()=>{const b=document.querySelector(\'[data-home-collapse="briefing"]\');if(b?.getAttribute("aria-expanded")==="false")b.click()})()',executionContextId);
 assert.equal(await ev('document.querySelector(".bc-long-review").open',executionContextId),false);
 await ev('document.querySelector(".bc-long-review>summary").click()',executionContextId);
 assert.equal(await ev('document.querySelector(".bc-long-review").open',executionContextId),true);
 assert.deepEqual(await ev('Array.from(document.querySelectorAll(".bc-review-bar span"),v=>v.textContent)',executionContextId),['1','0','1','1']);
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:true});
 await until(()=>ev('innerWidth<=320',executionContextId),'narrow review viewport');
 assert.equal(await ev('(()=>{const r=document.querySelector(".bc-review-body").getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1})()',executionContextId),true);
 await ev('document.querySelector(".bc-review-row button").click()',executionContextId);
 await until(()=>ev('document.querySelector(\'#app-bottom-nav [data-app-tab="meals"]\').getAttribute("aria-current")==="page"',executionContextId),'review drill-down opens meal log');

 // Cold launch with the same mixed layout as a returning user's phone.
 // Reopen the actual saved demo planner without an explicit Home navigation;
 // verify dimensions before switching tabs and after a viewport change.
 await ev(`(()=>{const key='basecamp.sandbox.demo.v1:planner',p=JSON.parse(sessionStorage.getItem(key)),old=JSON.parse(p.alphaStorage['basecamp-home-layout-v1']),actions=['add-meal','add-todo','add-grocery','habits'],cards=['briefing','overview','week','todos','meals','training','upcomingTraining','habits','pinned','upcoming','health','checkin','recovery','goaltracker','consistency'];const task=Object.values(p.todoItems).find(x=>x.title==='Demo notification task'),y=new Date();y.setDate(y.getDate()-1);const prior=[y.getFullYear(),String(y.getMonth()+1).padStart(2,'0'),String(y.getDate()).padStart(2,'0')].join('-');p.todoItems['bc-test-overdue']={...task,id:'bc-test-overdue',title:'Overdue widget test',date:prior};
 const fmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),today=fmt(new Date()),shift=n=>{const d=new Date();d.setDate(d.getDate()+n);return fmt(d)},ex={id:'widget-test-ex',name:'Dumbbell press',sets:3,reps:'8',rest:'60 sec',block:'Lift'};
 p.workoutLogs={...p.workoutLogs,[today]:{title:'Widget test workout',status:'planned',exercises:[ex],sets:{},importSource:'manual'},[shift(1)]:{title:'Widget test pull',status:'planned',exercises:[{...ex,id:'widget-test-next',name:'Cable row'}],sets:{},importSource:'manual'}};
 p.trainingRestDays={...p.trainingRestDays,[shift(2)]:{date:shift(2)}};
 p.todoItems['bc-test-today']={...task,id:'bc-test-today',title:'Widget test task',date:today};
 p.todoItems['bc-test-future']={...task,id:'bc-test-future',title:'Widget future task',date:shift(1)};
 p.todoItems['bc-test-habit']={...task,id:'bc-test-habit',title:'Widget test habit',type:'habit',date:today,frequency:'days',interval:1,listId:'builtin-habits',time:''};
 p.groceries=[{id:'widget-grocery',name:'Widget grocery',checked:false,category:'Other',qty:'1'}];
 p.healthSnapshot={exportedAt:new Date().toISOString(),series:{steps:[{date:today,value:1234}],restingHR:[{date:prior,value:62}],hrv:[{date:prior,value:42}]}};
 p.dailyCheckins={...p.dailyCheckins,[today]:{energy:'Normal',mood:'Good',sleepMinutes:420}};
 p.bodyMeasurements={...p.bodyMeasurements,[today]:{weightLb:170}};
 p.mealEntries=Object.fromEntries(Object.entries(p.mealEntries).filter(([k])=>!k.startsWith(today+'|')));
 Object.assign(p.mealEntries,{[today+'|widget-breakfast']:{name:'Widget test breakfast',mealType:'Breakfast',status:'eaten',calories:400,protein:25},[today+'|widget-lunch']:{name:'Widget test lunch',mealType:'Lunch',status:'eaten'},[today+'|widget-dinner']:{name:'Widget test dinner',mealType:'Dinner',status:'planned',calories:900,protein:40}});
 p.alphaStorage['basecamp-home-layout-v1']=JSON.stringify({...old,actions,order:[...cards,...old.order.filter(k=>!cards.includes(k))],hidden:old.order.filter(k=>!cards.includes(k)),collapsed:['briefing'],todoView:'today',todoHabits:'hide',pinnedLists:['groceries'],cardSettings:{...old.cardSettings,health:{metrics:['steps','sleepMinutes','restingHR','hrv','weightLb','exerciseMinutes'],density:'detailed'}},grid:[...actions.map(a=>({id:'a:'+a,size:'action'})),{id:'c:briefing',size:'wide'},{id:'c:overview',size:'square'},{id:'c:week',size:'square'},{id:'c:todos',size:'wide'},{id:'c:meals',size:'wide'},{id:'c:training',size:'large'},{id:'c:upcomingTraining',size:'large'},...['habits','pinned','upcoming','health','checkin','recovery','goaltracker','consistency'].map(k=>({id:'c:'+k,size:'large'}))]});sessionStorage.setItem(key,JSON.stringify(p))})()`);
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await call('Page.navigate',{url:origin+'/demo-app.html'});
 await until(()=>ev('document.getElementById("preview")&&!document.getElementById("preview").hidden'),'cold returning planner opened');
 frameSession=null;
 const coldTree=await call('Page.getFrameTree'),coldFrame=coldTree.frameTree.childFrames?.[0]?.frame;
 if(coldFrame){({executionContextId}=await call('Page.createIsolatedWorld',{frameId:coldFrame.id,worldName:'cold-home-smoke'}))}
 else {
  const target=await until(async()=>{const r=await call('Target.getTargets');return r.targetInfos.find(x=>x.type==='iframe'&&x.url==='about:srcdoc')||r.targetInfos.find(x=>x.type==='iframe')},'returning sandboxed frame');
  frameSession=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
  await call('Runtime.enable',{},frameSession);executionContextId='child';
 }
 const coldDimensions=`(()=>{const g=document.getElementById('home-dashboard'),a=g.querySelector('[data-bc-tile="c:overview"]').getBoundingClientRect(),b=g.querySelector('[data-bc-tile="c:week"]').getBoundingClientRect(),c=g.querySelector('[data-bc-tile="a:add-meal"]').getBoundingClientRect(),d=g.querySelector('[data-bc-tile="c:todos"]').getBoundingClientRect();return {squareWidth:a.width,squareHeight:a.height,weekHeight:b.height,actionHeight:c.height,wideHeight:d.height,tracks:g.style.gridTemplateRows,fit:g.scrollWidth<=g.clientWidth+1}})()`;
 await until(()=>ev(`!!document.querySelector('[data-bc-tile="c:overview"]')&&document.querySelector('[data-bc-tile="c:overview"]').getBoundingClientRect().height>0`,executionContextId),'first Home square visible');
 const before=await ev(coldDimensions,executionContextId);
 const verify=d=>{assert.ok(Math.abs(d.squareWidth-d.squareHeight)<=8,JSON.stringify(d));assert.ok(Math.abs(d.weekHeight-d.squareHeight)<1);assert.ok(Math.abs(d.wideHeight-d.actionHeight)<1);assert.ok(d.tracks.includes('var(--bc-grid-unit)'));assert.ok(d.fit)};
 verify(before);
 await ev(`document.querySelector('#app-bottom-nav [data-app-tab="meals"]').click();document.querySelector('#app-bottom-nav [data-app-tab="home"]').click()`,executionContextId);
 verify(await ev(coldDimensions,executionContextId));
 const after=await ev(coldDimensions,executionContextId);assert.ok(Math.abs(before.squareHeight-after.squareHeight)<1);
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:true});
 await until(()=>ev('innerWidth>=312&&innerWidth<=320',executionContextId),'cold Home at narrow viewport');
 verify(await ev(coldDimensions,executionContextId));

 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:overview"] .bc-dashboard-widget')?.dataset.widgetKind`,executionContextId),'overview');
 assert.equal(await ev(`document.querySelectorAll('[data-bc-tile="c:week"] .bc-dash-day').length`,executionContextId),7);
 assert.match(await ev(`document.querySelector('[data-bc-intel-widget]').textContent`,executionContextId),/Overdue widget test/);
 // The actual customizer can choose all new sizes. Compact cells keep their
 // dimensions and content/control geometry at the narrow iPhone width.
 for(const size of ['half','square','wide','large']){
  await ev(`(()=>{document.querySelector('.v6-home-customize').click();for(const id of ['c:briefing','c:overview','c:week']){document.querySelector('[data-tile-id='+JSON.stringify(id)+'] .bc-grid-select-tile').click();document.querySelector('#bc-grid-sizes [data-size='+JSON.stringify(${JSON.stringify(size)})+']').click()}document.getElementById('bc-grid-save').click()})()`,executionContextId);
  const result=await ev(`(()=>{const nodes=['c:briefing','c:overview','c:week'].map(id=>document.querySelector('[data-bc-tile='+JSON.stringify(id)+']')),fit=n=>{const outer=n.getBoundingClientRect();return [...n.querySelectorAll('.bc-dash-head,.bc-dash-stat,.bc-dash-calendar,.bc-intel-open,.bc-intel-actions,.bc-intel-context')].every(x=>{const r=x.getBoundingClientRect();return r.width===0||r.height===0||r.top>=outer.top-1&&r.bottom<=outer.bottom+2&&r.left>=outer.left-1&&r.right<=outer.right+2})};return {sizes:nodes.map(n=>n.dataset.bcSize),fits:nodes.map(fit),primary:!!nodes[0].querySelector('.bc-intel-primary')}})()`,executionContextId);
  assert.deepEqual(result.sizes,[size,size,size]);assert.deepEqual(result.fits,[true,true,true],JSON.stringify(result));assert.equal(result.primary,size!=='half');
 }
 // Large widget supports reschedule without marking complete, then the exact
 // one-tap action changes the real saved demo occurrence.
 await ev(`document.querySelector('[aria-label="Reschedule: Overdue widget test"]').click()`,executionContextId);
 assert.equal(await ev('document.getElementById("todo-editor").open',executionContextId),true);
 assert.equal(await ev('document.getElementById("todo-title").value',executionContextId),'Overdue widget test');
 await ev('document.getElementById("todo-editor").close()',executionContextId);
 await ev(`document.querySelector('[aria-label="Complete: Overdue widget test"]').click()`,executionContextId);
 await until(()=>ev(`!document.querySelector('[data-bc-intel-widget]').textContent.includes('Overdue widget test')`,executionContextId),'completed priority disappears immediately');
 await until(()=>ev(`Object.keys(JSON.parse(sessionStorage.getItem('basecamp.sandbox.demo.v1:planner')).todoCompletions).some(k=>k.startsWith('bc-test-overdue|'))`),'widget completes exact native task');
 // Expand an Intelligence widget into the full native briefing, then return.
 await ev(`document.querySelector('[data-bc-intel-open]').click()`,executionContextId);
 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:briefing"]').dataset.bcSize`,executionContextId),'large');
 assert.equal(await ev('document.getElementById("bc-widget-detail").open',executionContextId),true);
 assert.equal(await ev(`document.querySelector('#bc-widget-detail .bc-brief-card').hidden`,executionContextId),false);
 await ev(`document.querySelector('#bc-widget-detail-done').click()`,executionContextId);
 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:briefing"]').dataset.bcSize`,executionContextId),'large');

 // Fitness and nutrition widgets each offer all four compact sizes. Check
 // real visible layouts and touch targets with rich fixture data at 320px.
 for(const size of ['half','square','wide','large']){
  await ev(`(()=>{document.querySelector('.v6-home-customize').click();for(const id of ['c:training','c:upcomingTraining','c:meals']){document.querySelector('[data-tile-id='+JSON.stringify(id)+'] .bc-grid-select-tile').click();document.querySelector('#bc-grid-sizes [data-size='+JSON.stringify(${JSON.stringify(size)})+']').click()}document.getElementById('bc-grid-save').click()})()`,executionContextId);
  const result=await ev(`(()=>{const nodes=['c:training','c:upcomingTraining','c:meals'].map(id=>document.querySelector('[data-bc-tile='+JSON.stringify(id)+']')),fit=n=>{const outer=n.getBoundingClientRect();return [...n.querySelectorAll('.bc-module-head,.bc-module-content,.bc-module-action,.bc-module-side,.bc-nutrition-facts')].every(x=>{const r=x.getBoundingClientRect();return r.width===0||r.height===0||r.top>=outer.top-1&&r.bottom<=outer.bottom+2&&r.left>=outer.left-1&&r.right<=outer.right+2})};return {sizes:nodes.map(n=>n.dataset.bcSize),fits:nodes.map(fit),actions:nodes.map(n=>{const b=n.querySelector('.bc-module-action');return b?b.getBoundingClientRect().height>=44:false})}})()`,executionContextId);
  assert.deepEqual(result.sizes,[size,size,size]);assert.deepEqual(result.fits,[true,true,true],JSON.stringify(result));assert.deepEqual(result.actions,Array(3).fill(size!=='half'));
 }
 assert.match(await ev(`document.querySelector('[data-module-widget="training"]').textContent`,executionContextId),/Widget test workout/);
 assert.match(await ev(`document.querySelector('[data-module-widget="upcomingTraining"]').textContent`,executionContextId),/Widget test pull/);
 assert.match(await ev(`document.querySelector('[data-module-widget="upcomingTraining"]').textContent`,executionContextId),/Rest day/);
 assert.match(await ev(`document.querySelector('[data-module-widget="meals"]').textContent`,executionContextId),/2\/3logged/);
 assert.match(await ev(`document.querySelector('.bc-nutrition-side').textContent`,executionContextId),/partial/);
 assert.match(await ev(`document.querySelector('.bc-nutrition-side').textContent`,executionContextId),/400/);
 assert.doesNotMatch(await ev(`document.querySelector('.bc-nutrition-side').textContent`,executionContextId),/900|1300|1,300/);
 // A detached stale button must not toggle an already logged native meal.
 await ev(`(()=>{const b=document.querySelector('[aria-label="Log as eaten: Widget test dinner"]');b.click();b.click()})()`,executionContextId);
 await until(()=>ev(`Object.values(JSON.parse(sessionStorage.getItem('basecamp.sandbox.demo.v1:planner')).mealEntries).some(m=>m.name==='Widget test dinner'&&m.status==='eaten')`),'widget meal action saves exactly the native record');
 assert.match(await ev(`document.querySelector('[data-module-widget="meals"]').textContent`,executionContextId),/3\/3logged/);
 assert.match(await ev(`document.querySelector('.bc-nutrition-side').textContent`,executionContextId),/1,300/);
 await ev(`document.querySelector('[data-module-widget="meals"] .bc-module-action').click()`,executionContextId);
 await until(()=>ev('!!document.getElementById("a72-manual-choice")?.closest("dialog")?.open',executionContextId),'widget add opens native meal flow');
 await ev('document.getElementById("a72-manual-choice").closest("dialog").close()',executionContextId);
 await ev(`document.querySelector('[data-module-widget="training"] .bc-module-action').click()`,executionContextId);
 assert.equal(await ev('document.getElementById("workouts").hidden',executionContextId),false);
 assert.match(await ev('document.getElementById("bc-train-preview").textContent',executionContextId),/Start workout/);
 // Check the exact on-screen preview headings that previously blended with
 // the canvas, using actual computed foregrounds and fills on every theme.
 const headingPalettes=await ev(`(()=>{const root=document.documentElement,prior=root.dataset.theme,preview=document.querySelector('#bc-train-preview .a644-review-section>summary'),goals=document.querySelector('.v6-goals-link');
 if(!preview||!preview.getBoundingClientRect().width||!preview.querySelector('small')||!goals)throw Error('Missing workout preview or goals control');
 const rgb=c=>c.startsWith('#')?c.slice(1).match(/../g).map(v=>parseInt(v,16)):c.match(/[\\d.]+/g).slice(0,3).map(Number);
 const lum=c=>rgb(c).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const result=['slate','ocean','indigo','clay','forest','midnight'].map(theme=>{
 root.dataset.theme=theme;
 const tokens=getComputedStyle(root),css=getComputedStyle(preview),meta=getComputedStyle(preview.querySelector('small')),fill=css.backgroundColor,expected=tokens.getPropertyValue('--bc-section-fill').trim(),body=getComputedStyle(preview.parentElement).backgroundColor;
 const goalStyle=getComputedStyle(goals),native=[...document.querySelectorAll('#workouts .workout-group:not([data-complete=true])>summary')];
 return {theme,fill,expected:rgb(expected).join(','),actual:rgb(fill).join(','),page:ratio(fill,tokens.getPropertyValue('--page').trim()),card:ratio(fill,body),text:ratio(fill,css.color),meta:ratio(fill,meta.color),goals:rgb(goalStyle.backgroundColor).join(',')===rgb(tokens.getPropertyValue('--surface').trim()).join(','),native:native.every(n=>rgb(getComputedStyle(n).backgroundColor).join(',')===rgb(n.parentElement.querySelector('.b53142-skipped')?tokens.getPropertyValue('--bc-section-skipped').trim():expected).join(','))};
 });
 root.dataset.theme=prior;return result})()`,executionContextId);
 for(const h of headingPalettes)assert.ok(h.actual===h.expected&&h.page>=1.2&&h.card>=1.35&&h.text>=4.5&&h.meta>=4.5&&h.goals&&h.native,JSON.stringify(h));
 console.log('PASS: actual workout preview section fill, text, counts, native group fills and goals button on all six themes.');
 // Exercise status colors from the native DOM, including a resolved but
 // skipped group. Temporarily clone the actual native group; no state or saves.
 const resolvedColors=await ev(`(()=>{const n=document.querySelector('#workouts .workout-group'),copy=n?.cloneNode(true),parent=n?.parentElement;if(!copy)return null;
 copy.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));copy.removeAttribute('id');copy.querySelectorAll('.b53142-skipped').forEach(e=>e.classList.remove('b53142-skipped'));
 copy.dataset.complete='true';parent.append(copy);const summary=copy.querySelector('summary'),exercise=copy.querySelector('.workout-exercise'),root=getComputedStyle(document.documentElement);
 if(!exercise){copy.remove();return null}const done=getComputedStyle(summary).backgroundColor;exercise.classList.add('b53142-skipped');const skipped=getComputedStyle(summary).backgroundColor;copy.remove();
 const rgb=h=>'rgb('+h.trim().slice(1).match(/../g).map(v=>parseInt(v,16)).join(', ')+')';
 return {done,skipped,expectedDone:rgb(root.getPropertyValue('--bc-section-done')),expectedSkipped:rgb(root.getPropertyValue('--bc-section-skipped'))}})()`,executionContextId);
 assert.ok(resolvedColors&&resolvedColors.done===resolvedColors.expectedDone&&resolvedColors.skipped===resolvedColors.expectedSkipped,JSON.stringify(resolvedColors));


 await ev(`document.querySelector('#app-bottom-nav [data-app-tab="home"]').click();document.querySelector('[data-module-widget="upcomingTraining"] .bc-module-action').click()`,executionContextId);
 assert.equal(await ev('document.getElementById("training-plan").hidden',executionContextId),false);
 await ev(`document.querySelector('#app-bottom-nav [data-app-tab="home"]').click();document.querySelector('[data-module-widget="meals"] .bc-module-open').click()`,executionContextId);
 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:meals"]').dataset.bcSize`,executionContextId),'large');
 assert.equal(await ev('document.getElementById("bc-widget-detail").open',executionContextId),true);
 await ev(`document.querySelector('#bc-widget-detail-done').click()`,executionContextId);
 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:meals"]').dataset.bcSize`,executionContextId),'large');
 // Resize every Life and Wellness card through the real editor. Test the
 // fixed-cell shell, direct action targets, today's readings, and missing data.
 const life=['todos','habits','pinned','upcoming','health','checkin','recovery','goaltracker','consistency'];
 for(const size of ['half','square','wide','large']){
  await ev(`(()=>{document.querySelector('.v6-home-customize').click();for(const k of ${JSON.stringify(life)}){const id='c:'+k;document.querySelector('[data-tile-id='+JSON.stringify(id)+'] .bc-grid-select-tile').click();document.querySelector('#bc-grid-sizes [data-size='+JSON.stringify(${JSON.stringify(size)})+']').click()}document.getElementById('bc-grid-save').click()})()`,executionContextId);
  const result=await ev(`(()=>{const keys=${JSON.stringify(life)};return keys.map(k=>{const n=document.querySelector('[data-bc-tile='+JSON.stringify('c:'+k)+']'),outer=n.getBoundingClientRect(),b=n.querySelector('.bc-module-action');return {k,size:n.dataset.bcSize,designed:!!n.querySelector('.bc-life-widget'),fit:[...n.querySelectorAll('.bc-module-head,.bc-module-content,.bc-module-action,.bc-module-side,.bc-life-metrics')].every(x=>{const r=x.getBoundingClientRect();return r.width===0||r.height===0||r.top>=outer.top-1&&r.bottom<=outer.bottom+2&&r.left>=outer.left-1&&r.right<=outer.right+2}),touch:b?b.getBoundingClientRect().height>=44:null}})})()`,executionContextId);
  for(const r of result){assert.equal(r.size,size);assert.ok(r.designed&&r.fit,JSON.stringify(r));if(r.touch!==null)assert.ok(r.touch,JSON.stringify(r));}
 }

 assert.match(await ev(`document.querySelector('[data-module-widget="habits"]').textContent`,executionContextId),/Widget test habit/);
 assert.match(await ev(`document.querySelector('[data-module-widget="pinned"]').textContent`,executionContextId),/Widget grocery/);
 assert.match(await ev(`document.querySelector('[data-module-widget="upcoming"]').textContent`,executionContextId),/Widget future task/);
 assert.match(await ev(`document.querySelector('[data-module-widget="health"]').textContent`,executionContextId),/1,234/);
 assert.match(await ev(`document.querySelector('[data-module-widget="health"] [data-metric="exerciseMinutes"]').textContent`,executionContextId),/—/);
 assert.match(await ev(`document.querySelector('[data-module-widget="recovery"] [data-metric="restingHR"]').textContent`,executionContextId),/Last/);
 assert.match(await ev(`document.querySelector('[data-module-widget="checkin"]').textContent`,executionContextId),/Normal/);

 // Compact task and habit widgets never perform an ambiguous check-off.
 assert.equal(await ev(`!!document.querySelector('[data-module-widget="todos"] .bc-module-action, [data-module-widget="habits"] .bc-module-action')`,executionContextId),false);
 const beforeDetail=await ev(`(()=>{const t=document.querySelector('[data-bc-tile="c:todos"]');t.scrollIntoView({block:"center",behavior:"instant"});const r=t.getBoundingClientRect();return {top:document.getElementById("bc-mobile-scroll").scrollTop,h:r.height,w:r.width,row:t.dataset.slotRow,size:t.dataset.bcSize}})()`,executionContextId);
 await ev(`document.querySelector('[data-module-widget="todos"] .bc-module-open').click()`,executionContextId);
 const sheet=await ev(`(()=>{const t=document.querySelector('[data-bc-tile="c:todos"]'),r=t.getBoundingClientRect(),d=document.getElementById("bc-widget-detail"),b=d.getBoundingClientRect(),head=d.querySelector("header"),body=document.getElementById("bc-widget-detail-body");return {open:d.open,top:document.getElementById("bc-mobile-scroll").scrollTop,h:r.height,w:r.width,row:t.dataset.slotRow,size:t.dataset.bcSize,bottom:Math.abs(b.bottom-innerHeight),bodyFit:body.scrollWidth<=body.clientWidth+1,header:head.getBoundingClientRect().bottom<=body.getBoundingClientRect().top+1}})()`,executionContextId);
 assert.ok(sheet.open&&sheet.bodyFit&&sheet.header,JSON.stringify(sheet));
 assert.equal(sheet.h,beforeDetail.h);assert.equal(sheet.w,beforeDetail.w);assert.equal(sheet.row,beforeDetail.row);assert.equal(sheet.size,beforeDetail.size);assert.ok(Math.abs(sheet.top-beforeDetail.top)<=1);
 await sleep(220);
 assert.ok(await ev('Math.abs(document.getElementById("bc-widget-detail").getBoundingClientRect().bottom-innerHeight)<=2',executionContextId),'mobile sheet is bottom aligned');
 assert.match(await ev(`document.querySelector('#bc-widget-detail [data-todo-id="bc-test-today"]').closest(".todo-row").textContent`,executionContextId),/Widget test task/);
 await ev(`(()=>{const b=document.querySelector('#bc-widget-detail [data-todo-id="bc-test-today"]');b.click();b.click()})()`,executionContextId);
 await until(()=>ev('Object.keys(JSON.parse(sessionStorage.getItem("basecamp.sandbox.demo.v1:planner")).todoCompletions).some(k=>k.startsWith("bc-test-today|"))'),'sheet completes exact named task');
 assert.equal(await ev('document.getElementById("bc-widget-detail").open',executionContextId),true);
 await ev('document.getElementById("bc-widget-detail-done").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-widget-detail").open',executionContextId),false);
 assert.ok(await ev('Math.abs(document.getElementById("bc-mobile-scroll").scrollTop-'+beforeDetail.top+')<=1',executionContextId),'Home scroll restored');
 await ev(`document.querySelector('[data-module-widget="habits"] .bc-module-open').click()`,executionContextId);
 assert.match(await ev(`document.querySelector('#bc-widget-detail [data-todo-id="bc-test-habit"]').closest(".todo-row").textContent`,executionContextId),/Widget test habit/);
 await ev(`(()=>{const b=document.querySelector('#bc-widget-detail [data-todo-id="bc-test-habit"]');b.click();b.click()})()`,executionContextId);
 await until(()=>ev('Object.keys(JSON.parse(sessionStorage.getItem("basecamp.sandbox.demo.v1:planner")).todoCompletions).some(k=>k.startsWith("bc-test-habit|"))'),'sheet saves exact habit');
 await ev('document.getElementById("bc-widget-detail-done").click()',executionContextId);
 assert.match(await ev(`document.querySelector('[data-module-widget="habits"]').textContent`,executionContextId),/1\/1 done/);
 await ev(`document.querySelector('[data-module-widget="checkin"] .bc-module-action').click()`,executionContextId);
 assert.equal(await ev(`document.getElementById('b533-dialog').open`,executionContextId),true);
 assert.equal(await ev(`document.querySelector('#b5310-checkin-form [name="energy"]').value`,executionContextId),'Normal');
 await ev(`document.getElementById('b533-dialog').close();document.querySelector('[data-module-widget="pinned"] .bc-module-open').click()`,executionContextId);
 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:pinned"]').dataset.bcSize`,executionContextId),'large');
 assert.equal(await ev('document.getElementById("bc-widget-detail").open',executionContextId),true);
 assert.match(await ev(`document.querySelector('#bc-widget-detail .home-pinned-body').textContent`,executionContextId),/Widget grocery/);
 await ev(`document.querySelector('#bc-widget-detail-done').click()`,executionContextId);
 assert.equal(await ev(`document.querySelector('[data-bc-tile="c:pinned"]').dataset.bcSize`,executionContextId),'large');
 // Edit preferences after resizing inside one transaction. Cancel must
 // leave both geometry and saved account-scoped settings untouched.
 const layoutState=()=>ev("JSON.parse(sessionStorage.getItem('basecamp.sandbox.demo.v1:planner')).alphaStorage['basecamp-home-layout-v1']");
 const originalLayout=await layoutState();
 const choose=k=>'document.querySelector('+JSON.stringify('[data-tile-id="'+k+'"] .bc-grid-select-tile')+').click()';
 const pref=(name,entry)=>JSON.stringify('[data-widget-pref="'+name+'"]'+(entry===undefined?'':'[data-pref-entry="'+entry+'"]'));
 const selectPref=(name,v)=>'(()=>{const el=document.querySelector('+pref(name)+');el.value='+JSON.stringify(String(v))+';el.dispatchEvent(new Event("change",{bubbles:true}))})()';
 const clickPref=(name,entry)=>'document.querySelector('+pref(name,entry)+').click()';
 await ev('document.querySelector(".v6-home-customize").click();'+choose('c:health')+';document.querySelector("#bc-grid-sizes [data-size=half]").click();document.getElementById("bc-grid-card-settings").click()',executionContextId);
 assert.equal(await ev('document.getElementById("bc-grid-prefs").hidden',executionContextId),false);
 assert.equal(await ev('document.getElementById("home-customize-dialog").open',executionContextId),false);
 await ev(selectPref('primary','hrv')+';'+selectPref('tone','light'),executionContextId);
 assert.equal(await ev('document.querySelector(\'[data-tile-id="c:health"]\').dataset.tone',executionContextId),'light');
 assert.equal(await ev('document.querySelector(\'[data-bc-tile="c:health"]\').dataset.bcSize',executionContextId),'large');
 assert.equal(await layoutState(),originalLayout);
 await ev('document.getElementById("bc-grid-cancel").click()',executionContextId);
 assert.equal(await layoutState(),originalLayout);

 // Apply a mixture of legacy content preferences, new compact settings and
 // shortcut appearance while preserving the actual data and all other cards.
 await ev('document.querySelector(".v6-home-customize").click();'+choose('c:health')+';document.querySelector("#bc-grid-sizes [data-size=half]").click();document.getElementById("bc-grid-card-settings").click();'+selectPref('primary','hrv')+';'+selectPref('tone','light'),executionContextId);
 await ev(choose('c:meals')+';'+clickPref('field','calories')+';'+clickPref('field','carbs')+';'+clickPref('field','fat')+';'+clickPref('actions')+';'+clickPref('progress'),executionContextId);
 await ev(choose('c:upcomingTraining')+';'+selectPref('days',3)+';'+clickPref('field','rest'),executionContextId);
 await ev(choose('c:upcoming')+';'+clickPref('field','tasks')+';'+clickPref('field','meals'),executionContextId);
 await ev(choose('c:checkin')+';'+selectPref('primary','mood'),executionContextId);
 await ev(choose('c:overview')+';'+selectPref('primary','habits')+';'+selectPref('density','compact'),executionContextId);
 await ev(choose('c:todos')+';'+selectPref('todoView','upcoming'),executionContextId);
 await ev(choose('c:briefing')+';'+selectPref('tone','light')+';'+clickPref('actions')+';'+clickPref('context'),executionContextId);
 await ev(choose('a:add-meal')+';'+selectPref('tone','dark'),executionContextId);
 await ev(choose('c:pinned')+';'+clickPref('pin','groceries'),executionContextId);
 const prefGeometry=await ev('(()=>{const p=document.getElementById("bc-grid-prefs");return {fit:p.scrollWidth<=p.clientWidth+1,checks:[...p.querySelectorAll(".bc-pref-check")].every(x=>x.getBoundingClientRect().height>=44)}})()',executionContextId);
 assert.ok(prefGeometry.fit&&prefGeometry.checks,JSON.stringify(prefGeometry));
 assert.equal(await layoutState(),originalLayout);
 await ev('document.getElementById("bc-grid-save").click()',executionContextId);
 await until(async()=>JSON.parse(await layoutState()).widgetPrefs?.['c:health']?.primary==='hrv','widget preferences saved');
 let saved=JSON.parse(await layoutState());
 assert.equal(saved.grid.find(t=>t.id==='c:health').size,'half');
 assert.equal(saved.tones.health,'light');assert.equal(saved.tones.briefing,'light');
 assert.deepEqual(saved.widgetPrefs['c:meals'],{fields:['protein'],actions:false,progress:false});
 assert.equal(saved.widgetPrefs['a:add-meal'].tone,'dark');assert.deepEqual(saved.pinnedLists,[]);
 assert.equal(saved.todoView,'upcoming');assert.equal(saved.cardSettings.overview.density,'compact');
 assert.equal(await ev('document.querySelector(\'[data-bc-tile="c:health"] [data-metric]\').dataset.metric',executionContextId),'hrv');
 assert.match(await ev('document.querySelector(\'[data-bc-tile="c:health"]\').textContent',executionContextId),/42 ms/);
 assert.equal(await ev('document.querySelector(\'[data-bc-tile="c:health"]\').dataset.widgetTone',executionContextId),'light');
 assert.equal(await ev('document.querySelector(\'[data-bc-tile="a:add-meal"]\').dataset.widgetTone',executionContextId),'dark');
 assert.match(await ev('document.querySelector(".bc-nutrition-facts").textContent',executionContextId),/Protein/);
 assert.doesNotMatch(await ev('document.querySelector(".bc-nutrition-facts").textContent',executionContextId),/Calories|Carbs|Fat/);
 assert.equal(await ev('!!document.querySelector(\'[data-module-widget="meals"] .bc-module-action\')',executionContextId),false);
 assert.equal(await ev('!!document.querySelector(\'[data-module-widget="meals"] .bc-module-bar\')',executionContextId),false);
 assert.doesNotMatch(await ev('document.querySelector(\'[data-module-widget="upcomingTraining"]\').textContent',executionContextId),/Rest day/);
 assert.doesNotMatch(await ev('document.querySelector(\'[data-module-widget="upcoming"]\').textContent',executionContextId),/Widget future task/);
 assert.match(await ev('document.querySelector(\'[data-module-widget="checkin"] .bc-module-main-value\').textContent',executionContextId),/Good/);
 assert.match(await ev('document.querySelector(\'[data-bc-tile="c:pinned"]\').textContent',executionContextId),/No pins/);
 assert.equal(await ev('!!document.querySelector("[data-bc-intel-widget] .bc-intel-actions")',executionContextId),false);
 assert.equal(await ev('!!document.querySelector("[data-bc-intel-widget] .bc-intel-context")',executionContextId),false);
 // Reset only the selected widget's preferences; other settings and the
 // chosen geometry must not change. Re-pin groceries in the same draft.
 await ev('document.querySelector(".v6-home-customize").click();'+choose('c:meals')+';document.getElementById("bc-grid-card-settings").click();document.getElementById("bc-grid-prefs-reset").click();'+choose('c:pinned')+';'+clickPref('pin','groceries')+';document.getElementById("bc-grid-save").click()',executionContextId);
 await until(async()=>JSON.parse(await layoutState()).pinnedLists.includes('groceries'),'repinned list saved');
 saved=JSON.parse(await layoutState());assert.ok(!saved.widgetPrefs['c:meals']);assert.equal(saved.widgetPrefs['c:health'].primary,'hrv');assert.equal(saved.grid.find(t=>t.id==='c:health').size,'half');assert.equal(saved.widgetPrefs['a:add-meal'].tone,'dark');
 assert.ok(await ev('!!document.querySelector(\'[data-module-widget="meals"] .bc-module-action\')',executionContextId));
 // Fresh load rebuilds from the actual persisted demo preferences after
 // completing unrelated native actions. No private account records are used.
 await call('Page.navigate',{url:origin+'/demo-app.html'});
 await until(()=>ev('document.getElementById("preview")&&!document.getElementById("preview").hidden'),'saved preference cold reload');
 frameSession=null;
 const prefTree=await call('Page.getFrameTree'),prefFrame=prefTree.frameTree.childFrames?.[0]?.frame;
 if(prefFrame){({executionContextId}=await call('Page.createIsolatedWorld',{frameId:prefFrame.id,worldName:'home-pref-reload'}))}
 else{const target=await until(async()=>{const r=await call('Target.getTargets');return r.targetInfos.find(x=>x.type==='iframe'&&x.url==='about:srcdoc')||r.targetInfos.find(x=>x.type==='iframe')},'preferences sandboxed frame');frameSession=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;await call('Runtime.enable',{},frameSession);executionContextId='child'}
 await until(()=>ev('!!document.querySelector(\'[data-bc-tile="c:health"] [data-metric="hrv"]\')',executionContextId),'primary metric retained after reload');
 assert.equal(await ev('document.querySelector(\'[data-bc-tile="a:add-meal"]\').dataset.widgetTone',executionContextId),'dark');
 assert.equal(await ev('document.querySelector(\'[data-bc-tile="c:health"]\').dataset.bcSize',executionContextId),'half');
 // Gallery browses unplaced items, searches descriptive metadata, and uses the
 // actual demo account's data without leaving a live completion control behind.
 const galleryBefore=await layoutState();
 await ev('document.querySelector(".v6-home-customize").click();'+choose('c:health')+';document.getElementById("bc-grid-remove").click();document.getElementById("bc-grid-add-jump").click()',executionContextId);
 const galleryInput=(id,value,event)=>'(()=>{const el=document.getElementById('+JSON.stringify(id)+');el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event('+JSON.stringify(event)+',{bubbles:true}))})()';
 await ev(galleryInput('bc-grid-search','sleep','input'),executionContextId);
 assert.deepEqual(await ev('[...document.querySelectorAll("[data-preview-tile]")].map(e=>e.dataset.previewTile)',executionContextId),['c:health']);
 await ev(galleryInput('bc-grid-category','Fitness','change'),executionContextId);
 assert.match(await ev('document.getElementById("bc-grid-gallery").textContent',executionContextId),/No matching/);
 await ev(galleryInput('bc-grid-category','Health & Wellness','change'),executionContextId);
 await ev('document.querySelector(\'[data-preview-tile="c:health"]\').click();document.querySelector("[data-gallery-size=half]").click()',executionContextId);
 assert.equal(await ev('document.querySelector(\'[data-preview-tile="c:health"]\').getAttribute("aria-expanded")',executionContextId),'true');
 const sample=await ev('(()=>{const p=document.querySelector("#bc-gallery-surface"),s=p.querySelector(".bc-widget-sample");return {label:p.getAttribute("aria-label"),inert:s.inert,metric:s.querySelector("[data-metric]").dataset.metric,value:s.textContent,ids:s.querySelectorAll("[id],[onclick],[data-bc-intel-widget]").length,fit:s.getBoundingClientRect().width<=p.getBoundingClientRect().width,defined:s.getBoundingClientRect().height>=44}})()',executionContextId);
 assert.ok(sample.inert&&sample.fit&&sample.defined&&sample.ids===0,JSON.stringify(sample));
 assert.equal(sample.metric,'hrv');assert.match(sample.value,/42 ms/);assert.match(sample.label,/42 ms/);
 await ev('document.querySelector("[data-gallery-size=full]").click()',executionContextId);
 assert.match(await ev('document.querySelector("#bc-gallery-surface .bc-widget-full-hint").textContent',executionContextId),/Summary preview/);
 await ev('document.querySelector("[data-gallery-size=half]").click();document.getElementById("bc-gallery-add").click()',executionContextId);
 assert.equal(await ev('document.querySelector(\'[data-tile-id="c:health"]\').dataset.size',executionContextId),'half');
 assert.equal(await ev('!!document.querySelector(\'[data-add-tile="c:health"]\')',executionContextId),false);
 assert.equal(await ev('document.querySelector("#bc-selected-surface .bc-widget-sample [data-metric]").dataset.metric',executionContextId),'hrv');
 assert.equal(await layoutState(),galleryBefore);
 await ev('document.getElementById("bc-grid-cancel").click()',executionContextId);
 await until(()=>ev('!document.querySelector("#bc-selected-surface .bc-widget-sample")',executionContextId),'preview cleared after closing');
 assert.equal(await layoutState(),galleryBefore);
 // Hold the normal navigation surface, not a live action. Movement and a
 // short tap must not open editing. A held click is consumed before a shortcut.
 const shortcut='[data-bc-tile="a:add-meal"]';
 const press=(selector,kind,x=50,y=50)=>'document.querySelector('+JSON.stringify(selector)+').dispatchEvent(new PointerEvent('+JSON.stringify(kind)+',{bubbles:true,pointerId:91,pointerType:"touch",isPrimary:true,button:0,clientX:'+x+',clientY:'+y+'}))';
 const editing=()=>ev('!!document.querySelector("#bc-home-grid-dialog[open]")',executionContextId);
 await ev(press(shortcut,'pointerdown')+';'+press(shortcut,'pointermove',50,80),executionContextId);await sleep(610);assert.equal(await editing(),false);
 await ev(press(shortcut,'pointerup')+';'+press(shortcut,'pointerdown')+';'+press(shortcut,'pointerup'),executionContextId);await sleep(610);assert.equal(await editing(),false);
 await ev(press(shortcut,'pointerdown'),executionContextId);
 await until(editing,'hold opened shortcut editor');
 assert.equal(await ev('document.getElementById("bc-grid-selected-name").textContent',executionContextId),'Add meal');
 await ev(press(shortcut,'pointerup')+';document.querySelector('+JSON.stringify(shortcut)+').click()',executionContextId);
 assert.equal(await editing(),true);
 assert.deepEqual(await ev('[...document.querySelectorAll("dialog[open]")].map(x=>x.id)',executionContextId),['bc-home-grid-dialog']);
 assert.equal(await layoutState(),galleryBefore);
 await ev('document.getElementById("bc-grid-cancel").click()',executionContextId);
 await sleep(500);
 const healthOpen='[data-bc-tile="c:health"] .bc-module-open';
 await ev('document.querySelector('+JSON.stringify(healthOpen)+').dispatchEvent(new KeyboardEvent("keydown",{key:"F10",shiftKey:true,bubbles:true,cancelable:true}))',executionContextId);
 assert.equal(await editing(),true);
 assert.match(await ev('document.getElementById("bc-grid-selected-name").textContent',executionContextId),/Health/);
 await ev('document.getElementById("bc-grid-cancel").click()',executionContextId);
 const mealAction='[data-bc-tile="c:meals"] .bc-module-action';
 await ev(press(mealAction,'pointerdown'),executionContextId);await sleep(610);assert.equal(await editing(),false);
 await ev(press(mealAction,'pointercancel'),executionContextId);
 assert.equal(await layoutState(),galleryBefore);

 // On Home and in selected-tile preview, the shortcut retains its module
 // color even with non-default widget tone; preview contains no action hook.
 await ev('document.querySelector(".v6-home-customize").click();'+choose('a:add-meal'),executionContextId);
 const fidelity=await ev(`(()=>{const actual=document.querySelector('[data-bc-tile="a:add-meal"] .home-action-icon'),s=document.querySelector('#bc-selected-surface .bc-widget-sample'),preview=s.querySelector(".home-action-icon");return {actual:getComputedStyle(actual).backgroundColor,preview:getComputedStyle(preview).backgroundColor,family:s.querySelector(".bc-grid-shortcut").dataset.widgetFamily,inert:s.inert,action:s.querySelector("[data-home-action]")!==null}})()`,executionContextId);
 assert.equal(fidelity.actual,fidelity.preview);assert.equal(fidelity.family,'nutrition');assert.ok(fidelity.inert&&!fidelity.action,JSON.stringify(fidelity));
 await ev('document.getElementById("bc-grid-cancel").click()',executionContextId);
 assert.equal(await layoutState(),galleryBefore);
 // Test real responsive geometry, using all previously placed widgets.
 for(const width of [320,375,390,430]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
  await until(()=>ev('innerWidth>='+Number(width-10)+'&&innerWidth<='+width,executionContextId),'responsive Home '+width);
  const geometry=await ev(`(()=>{const g=document.getElementById('home-dashboard'),bounds=g.getBoundingClientRect(),tiles=[...g.querySelectorAll(':scope > [data-bc-tile]')].map(n=>{const r=n.getBoundingClientRect();return {id:n.dataset.bcTile,l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}});return {count:tiles.length,width:innerWidth,fit:tiles.every(x=>x.l>=bounds.left-1&&x.r<=bounds.right+1&&x.w>=44&&x.h>=44),overlap:tiles.some((a,i)=>tiles.slice(i+1).some(b=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>1&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>1))}})()`,executionContextId);
  assert.ok(geometry.count>=19&&geometry.fit&&!geometry.overlap,JSON.stringify(geometry));assert.equal(await layoutState(),galleryBefore);
 }
 // Long task titles and missing readings remain honest and readable, with
 // named native rows in the sheet and no overflow into adjacent widgets.
 await ev('document.dispatchEvent(new Event("bc-test-home-stress"))',executionContextId);
 assert.match(await ev(`document.querySelector('[data-bc-tile="c:health"] [data-metric="hrv"]').textContent`,executionContextId),/—/);
 assert.match(await ev(`document.querySelector('[data-bc-tile="c:todos"] .bc-module-open').getAttribute("aria-label")`,executionContextId),/Renew the reservation/);
 await ev(`document.querySelector('[data-bc-tile="c:todos"] .bc-module-open').click()`,executionContextId);
 const longRow=await ev(`(()=>{const row=document.querySelector('#bc-widget-detail [data-todo-id="bc-stress-task"]').closest(".todo-row"),name=row.querySelector(".todo-edit b"),r=name.getBoundingClientRect(),body=document.getElementById("bc-widget-detail-body");return {text:name.textContent,fit:name.scrollWidth<=name.clientWidth+1&&body.scrollWidth<=body.clientWidth+1,wrap:r.height>20}})()`,executionContextId);
 assert.match(longRow.text,/ReferenceABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890/);assert.ok(longRow.fit&&longRow.wrap,JSON.stringify(longRow));
 await ev('document.getElementById("bc-widget-detail-done").click()',executionContextId);
 assert.equal(await layoutState(),galleryBefore);


 // Earlier native-action tests intentionally completed the first overdue item.
 // Seed four distinct overdue occurrences in this disposable demo only.
 await ev('document.dispatchEvent(new Event("bc-test-task-polish"))',executionContextId);
 const taskSummary=await ev(`(()=>{const widget=document.querySelector('[data-module-widget="todos"]'),next=widget.querySelector('.bc-life-next strong'),rows=[...widget.querySelectorAll('.bc-life-row strong')],due=widget.querySelector('.bc-life-next[data-due-status="overdue"] small');const expected=getComputedStyle(widget).getPropertyValue('--bc-overdue-text').trim();return {featured:next?.textContent,others:rows.map(r=>r.textContent),overdue:!!due,color:due&&getComputedStyle(due).color,expected,fit:widget.scrollWidth<=widget.clientWidth+1}})()`,executionContextId);
 assert.match(taskSummary.featured,/Polish overdue fixture/);
 assert.equal(taskSummary.others.length,3);
 assert.ok(!taskSummary.others.includes(taskSummary.featured)&&new Set(taskSummary.others).size===3,JSON.stringify(taskSummary));
 const expectedRgb='rgb('+taskSummary.expected.slice(1).match(/../g).map(c=>parseInt(c,16)).join(', ')+')';
 assert.ok(taskSummary.overdue&&taskSummary.fit&&taskSummary.color===expectedRgb,JSON.stringify(taskSummary));
 console.log('PASS: large task widget displays distinct pending items and an explicit overdue treatment.');
 // All module entry points remain usable at small and regular iPhone widths.
 for(const width of [320,390]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
  await until(()=>ev('innerWidth>='+Number(width-10)+'&&innerWidth<='+width,executionContextId),'module viewport '+width);
  for(const [tab,panel] of [['home','home'],['workouts','workouts'],['meals','menu'],['lists','lists'],['health','progress']]){
   await ev(`document.querySelector('#app-bottom-nav [data-app-tab='+JSON.stringify(${JSON.stringify(tab)})+']').click()`,executionContextId);
   await until(()=>ev(`!document.getElementById(${JSON.stringify(panel)}).hidden`,executionContextId),'open '+tab);
   const fit=await ev(`(()=>{const n=document.getElementById(${JSON.stringify(panel)}),v=document.getElementById('bc-mobile-scroll'),r=n.getBoundingClientRect();return {fit:n.scrollWidth<=n.clientWidth+2&&v.scrollWidth<=v.clientWidth+2,left:r.left,right:r.right,screen:innerWidth}})()`,executionContextId);
   assert.ok(fit.fit&&fit.left>=-1&&fit.right<=fit.screen+1,JSON.stringify({width,tab,fit}));
   if(tab==='health')assert.equal(await ev(`(()=>{const nav=document.getElementById('a81-health-views'),head=document.querySelector('#progress .a76-progress-head');return !nav.hidden&&nav.getBoundingClientRect().bottom<=head.getBoundingClientRect().top+1})()`,executionContextId),true);

  }
 }
 await ev(`document.querySelector('#app-bottom-nav [data-app-tab="home"]').click();document.getElementById('app-settings-toggle').click()`,executionContextId);
 const settings=await ev(`(()=>{const form=document.getElementById('cloud-panel'),group=form.querySelector('.v6-settings-group');return {open:document.getElementById('v6-settings-dialog').open,page:getComputedStyle(form).backgroundColor,card:getComputedStyle(group).backgroundColor,shadow:getComputedStyle(group).boxShadow}})()`,executionContextId);
 assert.ok(settings.open&&settings.page!==settings.card&&settings.shadow!=='none',JSON.stringify(settings));
 await ev('document.getElementById("v6-settings-done").click()',executionContextId);
 assert.equal(await layoutState(),galleryBefore);
 console.log('PASS: all five module entry points at 320 and 390px and grouped Settings surfaces.');
 console.log('PASS: preview module colors, responsive mixed grid at 320/375/390/430px, long native task names, honest missing readings, and unchanged saved layout.');
 console.log('PASS: searchable grouped gallery, live inert size previews, no duplicate tiles, transactional Cancel, hold-to-edit, scroll cancellation, keyboard editing and protected direct actions.');
 console.log('PASS: transactional widget preferences, Cancel, legacy content, primary metric, tone, actions, range, pins, per-tile reset and persistence on fresh mobile launch.');
 console.log('PASS: Life and Wellness widgets, all four sizes, named task/habit completion in fixed-header bottom sheets, preserved grid and Home scroll, dated readings, check-in editor and pinned-list drilldown.');
 console.log('PASS: Settings update guard, Home update guard, genuine editor remains protected, shared native scroll surface, real welcome, focus-based setup, local save, sandboxed planner, guided walkthrough and first meal save, persistent notification bell, native task completion and four-week review drill-down on mobile viewport.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{ws?.close();chrome?.kill();server?.close();setTimeout(()=>{try{fs.rmSync(dir,{recursive:true,force:true})}catch{}},1000)});
