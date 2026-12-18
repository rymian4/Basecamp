'use strict';
// Run the actual release pages at a temporary local origin, changing only the
// fixed preview-port target to that origin. No remote auth or AI dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'basecamp-apple-test-'));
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


  if(pathname==='/integrations-alpha/apple-probe-app.mjs')data=`import {mountAppleProbe} from './apple-probe-ui.mjs';
   let observer,online=false,requests=[],loggedIn=false;
   const ids=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64),'d'.repeat(64)];
   const calendars=ids.map((id,i)=>({id,name:['Personal','Birthdays','Work','Shared'][i],provider:'apple'}));
   const d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   const mock=mountAppleProbe({doc:document,auth:{observe:fn=>{observer=fn;fn(null)},google:async()=>{loggedIn=true;observer({uid:'owner',email:'owner@example.test'})},email:async()=>{loggedIn=true;observer({uid:'owner',email:'owner@example.test'})},signout:async()=>{loggedIn=false;observer(null)}},call:async p=>{requests.push({op:p.op,hasPassword:typeof p.password==='string',ids:p.calendarIds,consent:p.consent});if(!loggedIn||!online)throw Error('offline');if(p.op==='availability')return {available:true,version:'12.2',mode:'one-time-read'};if(p.op==='discover')return {calendars,mode:'one-time-read'};return {mode:'one-time-read',sources:p.calendarIds.map((id,i)=>({id,events:[{id:'evt'+i,allDay:true,title:'Private event <img src=x>',startDay:day,endDay:new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10)}],warnings:{recurring:1}}))}}});
   window.runProbeTest={enable:()=>{online=true},requests:()=>requests,leave:mock.leave,restore:mock.restore};
  `;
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


 await call('Page.navigate',{url:origin+'/integrations-alpha/apple-probe.html'});
 await until(()=>ev('!!window.runProbeTest'),'probe test UI mounted');
 const click=id=>ev('document.getElementById('+JSON.stringify(id)+').click()');
 assert.equal(await ev('document.getElementById("probe-credentials").hidden'),true);
 assert.equal(await ev('document.getElementById("probe-apple-password").disabled'),true);
 await click('probe-google');await until(()=>ev('document.getElementById("probe-status").textContent.includes("did not respond")'),'offline endpoint');
 assert.equal(await ev('document.getElementById("probe-credentials").hidden'),true);
 await ev('window.runProbeTest.enable()');await click('probe-retry');await until(()=>ev('!document.getElementById("probe-credentials").hidden'),'verified private endpoint');
 const fill=()=>ev('(()=>{document.getElementById("probe-apple-email").value="apple@example.test";document.getElementById("probe-apple-password").value="abcd-efgh-ijkl-mnop";document.getElementById("probe-consent").click()})()');
 await fill();await click('probe-submit');await until(()=>ev('document.querySelectorAll("#probe-sources input").length===4'),'calendar discovery');
 assert.equal(await ev('document.getElementById("probe-apple-password").value'),'');assert.equal(await ev('document.getElementById("probe-consent").checked'),false);
 assert.equal(await ev('document.getElementById("probe-submit").disabled'),true);
 await ev('[...document.querySelectorAll("#probe-sources input")].forEach(x=>x.click())');await fill();assert.equal(await ev('document.getElementById("probe-submit").disabled'),true);
 await ev('document.querySelector("#probe-sources input:last-of-type").click()');
 assert.equal(await ev('document.getElementById("probe-submit").disabled'),false);await click('probe-submit');await until(()=>ev('!document.getElementById("probe-results").hidden'),'only selected events loaded');
 assert.equal(await ev('document.getElementById("probe-apple-password").value'),'');assert.equal(await ev('document.querySelectorAll("#probe-events article").length'),3);
 assert.match(await ev('document.getElementById("probe-events").textContent'),/Private event <img src=x>/);assert.equal(await ev('document.querySelectorAll("#probe-events img").length'),0);
 assert.equal(await ev('window.runProbeTest.requests().at(-1).ids.length'),3);
 assert.equal(await ev('Object.values(sessionStorage).concat(Object.values(localStorage)).some(v=>v.includes("Private event")||v.includes("abcd-efgh"))'),false);
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:600,deviceScaleFactor:1,mobile:true});
 assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'));
 await ev('window.runProbeTest.leave()');assert.equal(await ev('document.querySelectorAll("#probe-events article").length'),0);assert.equal(await ev('document.getElementById("probe-credentials").hidden'),true);
 await ev('window.runProbeTest.restore()');await until(()=>ev('!document.getElementById("probe-credentials").hidden'),'page restored with fresh verification');await click('probe-signout');await until(()=>ev('!document.getElementById("probe-auth").hidden'),'signout');assert.equal(await ev('document.getElementById("probe-credentials").hidden'),true);
 console.log('PASS: private Apple probe blocks credentials before verified endpoint, authenticates, discovers, requires explicit consent and selection, clears secrets and results, handles unavailable backend, preserves 320px layout and does not persist private data.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{ws?.close();chrome?.kill();server?.close();setTimeout(()=>{try{fs.rmSync(dir,{recursive:true,force:true})}catch{}},1000)});
