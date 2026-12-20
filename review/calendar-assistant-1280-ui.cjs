const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2}),errors=[],calls=[];
 const id='a'.repeat(64),other='b'.repeat(64);let state={available:true,version:'12.2.6',mode:'persistent-owner-alpha',connected:true,revision:'1',calendars:[{id,name:'Personal test'},{id:other,name:'Unselected'}],selected:[{id,color:'blue'}],assistantAccess:{read:false,writeCalendarId:null}};
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.exposeFunction('fixtureCalendar',async data=>{calls.push(data);if(data.op==='assistant-access'){assert.equal(data.confirmed,true);assert.equal(data.revision,state.revision);state={...state,revision:String(Number(state.revision)+1),assistantAccess:{read:data.read,writeCalendarId:data.writeCalendarId}}}return {data:state}});
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.origin==='https://rymian4.github.io'){
   const rel=p.slice('/Basecamp/'.length);if(['integrations-alpha/calendar-assistant-alpha.html','integrations-alpha/calendar-assistant-alpha.mjs','integrations-alpha/calendar-assistant-alpha.css','assistant-link-alpha.css'].includes(rel))return r.fulfill({contentType:rel.endsWith('.html')?'text/html':rel.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(ROOT,rel),'utf8')});
  }
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-app.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:'export const initializeApp=()=>({});'});
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-auth.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`const auth={currentUser:null};let cb;export const initializeAuth=()=>auth,inMemoryPersistence={},browserPopupRedirectResolver={},onAuthStateChanged=(a,fn)=>{cb=fn;fn(a.currentUser)},GoogleAuthProvider=class{},signInWithPopup=async()=>{auth.currentUser={email:'fixture@example.invalid'};cb(auth.currentUser)},signInWithEmailAndPassword=signInWithPopup,signOut=async()=>{auth.currentUser=null;cb(null)};`});
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-functions.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:'export const getFunctions=()=>({}),httpsCallable=()=>data=>window.fixtureCalendar(data);'});
  return r.abort();
 });
 await page.goto('https://rymian4.github.io/Basecamp/integrations-alpha/calendar-assistant-alpha.html');
 await page.getByRole('button',{name:'Continue with Google'}).click();await page.getByText('Assistant calendar access is off.',{exact:true}).waitFor();
 assert.equal(await page.locator('html').evaluate(e=>e.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('#allow-read').isChecked(),false);assert.equal(await page.locator('#write-calendar').isDisabled(),true);
 await page.locator('#allow-read').check();assert.equal(await page.locator('#write-calendar').isDisabled(),false);assert.equal(await page.locator('#write-calendar option').count(),2);
 await page.locator('#write-calendar').selectOption(id);await page.getByRole('button',{name:'Save calendar access'}).click();await page.getByText('Calendar access saved.',{exact:false}).waitFor();
 assert.deepEqual(calls.at(-1),{op:'assistant-access',revision:'1',read:true,writeCalendarId:id,confirmed:true});
 await page.getByRole('button',{name:'Turn off assistant access'}).click();await page.getByText('Assistant calendar access is off.',{exact:true}).waitFor();
 assert.deepEqual(calls.at(-1),{op:'assistant-access',revision:'2',read:false,writeCalendarId:null,confirmed:true});
 await page.getByRole('button',{name:'Sign out'}).click();assert.equal(await page.locator('#permissions').isVisible(),false);assert.deepEqual(errors,[]);
 console.log('Mobile Apple Calendar master permission and revocation fixture passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
