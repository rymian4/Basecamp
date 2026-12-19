// Fully intercepted browser fixture. Never sends real auth or consent.
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let consent;
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.origin==='https://rymian4.github.io'&&p.startsWith('/Basecamp/assistant-link-alpha.')){
   const filename=p.split('/').pop();return r.fulfill({contentType:filename.endsWith('.html')?'text/html':filename.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(ROOT,filename),'utf8')})
  }
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-app.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:'export const initializeApp=()=>({});'});
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-auth.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`const a={currentUser:null};let cb;export const getAuth=()=>a,inMemoryPersistence={},setPersistence=async()=>{},onAuthStateChanged=(auth,c)=>{cb=c;c(null)},GoogleAuthProvider=class{setCustomParameters(){}},signInWithPopup=async()=>{a.currentUser={email:'fixture@example.invalid',getIdToken:async()=> 'fixture'};await cb(a.currentUser)},signOut=async()=>{a.currentUser=null;cb(null)};`});
  if(u.origin==='https://us-central1-basecamp-app-beta.cloudfunctions.net'&&p.startsWith('/basecampAssistantLink/link/')){
   const headers={'access-control-allow-origin':'https://rymian4.github.io','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   let body={provider:'claude',account:'fixture@example.invalid',categories:['life','fitness','nutrition','wellness'],scope:'basecamp:read',realDataEnabled:true,consentVersion:2};
   if(p==='/basecampAssistantLink/link/decide'){consent=r.request().postDataJSON();body={redirect:'https://claude.ai/api/mcp/auth_callback?code=example&state=fixture&iss=https%3A%2F%2Fbasecamp-ai-link-252782198398.web.app'}}
   return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(body)})
  }
  if(u.hostname==='claude.ai')return r.fulfill({contentType:'text/html',body:'<p>Fixture callback</p>'});
  return r.abort();
 });
 await page.goto('https://rymian4.github.io/Basecamp/assistant-link-alpha.html#request=fixture');
 await page.getByRole('button',{name:'Continue with Google'}).click();
 await page.getByRole('heading',{name:'Connect Claude'}).waitFor({timeout:5000});
 assert.equal(await page.locator('html').evaluate(e=>e.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('fieldset input:checked').count(),0);
 await page.getByRole('button',{name:'Authorize read access'}).click();
 await page.getByText('Select at least one module to authorize.').waitFor();assert.equal(consent,undefined);
 await page.getByLabel('Life & tasks',{exact:false}).check();await page.getByLabel('Health & wellness',{exact:false}).check();
 await page.getByRole('button',{name:'Authorize read access'}).click();
 await page.waitForURL(url=>url.origin==='https://claude.ai'&&url.pathname==='/api/mcp/auth_callback',{timeout:10000});
 assert.deepEqual(consent,{request:'fixture',approved:true,categories:['life','wellness'],consentVersion:2});
 assert.deepEqual(errors,[]);
 console.log('Mobile consent UI fixture passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
