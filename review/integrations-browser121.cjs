'use strict';
// Run the actual release pages at a temporary local origin, changing only the
// fixed preview-port target to that origin. No remote auth or AI dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'basecamp-integrations-test-'));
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

  if(pathname==='/integrations-alpha/calendar-transport.mjs')data='export async function createCalendarTransport(){throw Error("No remote auth in mock test")}';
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
 const open=async()=>{await click('alpha-open');await until(()=>ev('document.getElementById("alpha-integrations")?.open'),'Connections sheet')};
 const switchTo=async(profile)=>{
  await ev('(()=>{const p=document.getElementById("alpha-profile");p.value='+JSON.stringify(profile)+';p.dispatchEvent(new Event("change"));document.getElementById("alpha-switch").click()})()');
  await until(()=>ev('document.readyState==="complete"&&document.getElementById("alpha-profile")?.value==='+JSON.stringify(profile)+'&&!document.getElementById("alpha-integrations").open&&!document.getElementById("preview").hidden'),'new test profile loaded');await open();
 };
 await call('Page.navigate',{url:origin+'/integrations-alpha/index.html'});await loaded();
 assert.equal(await ev('document.querySelector("#preview iframe").getAttribute("sandbox")'),'allow-scripts allow-modals allow-forms');
 await ev('sessionStorage.setItem("prod-sentinel","untouched");sessionStorage.setItem("basecamp.sandbox.demo.v1:planner","untouched")');
 await open();assert.equal(await ev('document.querySelectorAll("[data-connect]").length'),2);
 await selector('[data-connect=calendar]');assert.equal(await ev('document.getElementById("alpha-authorize").disabled'),true);
 await selector('#alpha-scope-choices input');await click('alpha-authorize');
 assert.equal(await ev('!!document.querySelector("[data-check=calendar]")'),true);await selector('[data-check=calendar]');
 await until(()=>ev('document.getElementById("alpha-feedback").textContent.includes("passed")'),'mock check passed');
 await switchTo('sample-b');assert.equal(await ev('document.querySelectorAll("[data-connect]").length'),2);
 await selector('[data-connect=kroger]');await selector('input[value="stores.read"]');await click('alpha-authorize');
 assert.equal(await ev('document.querySelector(".alpha-grants").textContent'),'Find stores');
 await selector('[data-permissions=kroger]');await selector('input[value="products.read"]');await click('alpha-authorize');
 assert.equal(await ev('document.querySelector(".alpha-grants").textContent'),'Find stores · Browse products');
 await switchTo('sample-a');assert.equal(await ev('!!document.querySelector("[data-check=calendar]")&&!!document.querySelector("[data-connect=kroger]")'),true);
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:600,deviceScaleFactor:1,mobile:true});
 const geo=await ev(`(()=>{const panel=document.getElementById("alpha-integrations"),head=panel.querySelector(".alpha-sheet-head"),body=panel.querySelector(".alpha-sheet-body"),rect=panel.getBoundingClientRect(),before=head.getBoundingClientRect().top;body.scrollTop=100;return{left:rect.left,right:rect.right,bottom:rect.bottom,width:innerWidth,height:innerHeight,headerDelta:head.getBoundingClientRect().top-before,minButton:Math.min(...[...panel.querySelectorAll("button")].filter(b=>b.getBoundingClientRect().height).map(b=>b.getBoundingClientRect().height))}})()`);
 assert.ok(geo.left>=-1&&geo.right<=geo.width+1&&Math.abs(geo.bottom-geo.height)<=1,JSON.stringify(geo));assert.equal(geo.headerDelta,0);assert.ok(geo.minButton>=44,JSON.stringify(geo));
 await click('alpha-done');await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const tree=await call('Page.getFrameTree'),child=tree.frameTree.childFrames?.[0]?.frame;let ctx;
 if(child){({executionContextId:ctx}=await call('Page.createIsolatedWorld',{frameId:child.id,worldName:'alpha-smoke'}))}
 else{const target=await until(async()=>{const r=await call('Target.getTargets');return r.targetInfos.find(x=>x.type==='iframe'&&x.url==='about:srcdoc')||r.targetInfos.find(x=>x.type==='iframe')},'sandbox iframe');frameSession=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;await call('Runtime.enable',{},frameSession);ctx='child'}
 await ev('document.getElementById("app-settings-toggle").click();document.getElementById("bc-integrations-alpha").click()',ctx);
 await until(()=>ev('document.getElementById("alpha-integrations").open'),'native settings opened connections');
 assert.equal(await ev('document.getElementById("v6-settings-dialog").open',ctx),false);
 // The calendar catalog lists future candidates but never enables them.
 assert.match(await ev('document.getElementById("alpha-providers").textContent'),/Google Calendar.*Microsoft Outlook/);
 assert.match(await ev('document.getElementById("alpha-providers").textContent'),/Walmart.*Albertsons/);
 assert.equal(await ev('!!document.querySelector("[data-connect=google]")'),false);
 await click('alpha-done');
 await ev('document.querySelector("[data-app-tab=lists]").click()',ctx);
 await until(()=>ev('!document.getElementById("lists").hidden',ctx),'Life opened');
 await ev('document.getElementById("bc-alpha-calendar-open").click()',ctx);
 await until(()=>ev('document.getElementById("alpha-calendars").open'),'Life calendar opens');
 await click('cal-sample-tab');
 assert.equal(await ev('document.querySelectorAll("#cal-sources input").length'),3);
 const before=await ev('document.querySelectorAll("#cal-events article").length');assert.ok(before>=3);
 await selector('#cal-sources input');assert.ok(await ev('document.querySelectorAll("#cal-events article").length')<before);
 await click('cal-import-open');
 const date=await ev('(()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("")})()');
 const file=path.join(dir,'example.ics');fs.writeFileSync(file,['BEGIN:VCALENDAR','VERSION:2.0','X-WR-CALNAME:Imported personal','BEGIN:VEVENT','UID:test-import','DTSTART;VALUE=DATE:'+date,'SUMMARY:Private test event <img src=x>','END:VEVENT','END:VCALENDAR',''].join('\r\n'));
 await call('DOM.enable');const dom=await call('DOM.getDocument');const input=await call('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#cal-file'});await call('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[file]});
 await until(()=>ev('!document.getElementById("cal-import-confirm").disabled'),'snapshot preview');assert.match(await ev('document.getElementById("cal-preview").textContent'),/1 supported events/);
 // Import requires explicit confirmation. Rendering is text, not interpreted HTML.
 assert.equal(await ev('document.querySelectorAll("#cal-sources input").length'),3);
 await click('cal-import-confirm');assert.equal(await ev('document.querySelectorAll("#cal-sources input").length'),4);
 assert.match(await ev('document.getElementById("cal-events").textContent'),/Private test event <img src=x>/);
 assert.equal(await ev('document.querySelectorAll("#cal-events img").length'),0);
 assert.equal(await ev('Object.values(sessionStorage).some(v=>v.includes("Private test event"))'),false);
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:600,deviceScaleFactor:1,mobile:true});
 const sheet=await ev(`(()=>{const panel=document.getElementById("alpha-calendars"),h=panel.querySelector(".alpha-sheet-head"),b=panel.querySelector(".alpha-sheet-body"),r=panel.getBoundingClientRect(),t=h.getBoundingClientRect().top;b.scrollTop=120;return{left:r.left,right:r.right,bottom:r.bottom,width:innerWidth,height:innerHeight,delta:h.getBoundingClientRect().top-t}})()`);
 assert.ok(sheet.left>=-1&&sheet.right<=sheet.width+1&&Math.abs(sheet.bottom-sheet.height)<=1,JSON.stringify(sheet));assert.equal(sheet.delta,0);
 await selector('[data-remove-source]');assert.equal(await ev('document.querySelectorAll("#cal-sources input").length'),3);
 await click('cal-connect');await until(()=>ev('document.getElementById("alpha-integrations").open'),'switch to provider settings');
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await selector('[data-disconnect=calendar]');assert.equal(await ev('!!document.querySelector("[data-connect=calendar]")'),true);
 await switchTo('sample-b');assert.equal(await ev('!!document.querySelector("[data-check=kroger]")'),true);
 assert.equal(await ev('sessionStorage.getItem("prod-sentinel")'),'untouched');assert.equal(await ev('sessionStorage.getItem("basecamp.sandbox.demo.v1:planner")'),'untouched');
 console.log('PASS: Alpha 12.1 provider catalog, Life calendar, independent source selection, local private .ics confirmation/import/removal, text-only rendering, 320px calendar sheet, mobile Alpha planner, native settings, explicit mock permission grants, health check, profile switching and persistence, disconnect, fixed sheet header, 44px targets, production/demo storage isolation.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{ws?.close();chrome?.kill();server?.close();setTimeout(()=>{try{fs.rmSync(dir,{recursive:true,force:true})}catch{}},1000)});
