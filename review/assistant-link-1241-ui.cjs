// Fully intercepted browser fixture. Never sends real auth or consent.
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let consent,permissionWrite,disconnectWrite;
 const extKeys=["fitnessLibrary","nutritionLibrary","customLists","habits","checkins","calendar"],ext=(...on)=>Object.fromEntries(extKeys.map(k=>[k,on.includes(k)])),allExt=ext(...extKeys);
 const linked=[{provider:"chatgpt",linked:true,categories:["fitness"],expiresAt:Date.parse("2030-01-01T00:00:00Z"),permissionRevision:"a".repeat(43),writeEligible:true,writeLife:false,groceryEligible:true,writeGroceries:false,expandedTasks:false,fitnessEligible:true,nutritionEligible:true,writeFitness:false,writeNutrition:false,workflows:false,profileEligible:true,goalsEligible:true,writeProfile:false,writeGoals:false,extensionEligible:allExt,extensionWrites:ext()},{provider:"claude",linked:true,categories:["life"],expiresAt:Date.parse("2030-01-01T00:00:00Z"),permissionRevision:"b".repeat(43),writeEligible:false,writeLife:false,groceryEligible:false,writeGroceries:false,expandedTasks:false,fitnessEligible:false,nutritionEligible:false,writeFitness:false,writeNutrition:false,workflows:false,profileEligible:true,goalsEligible:true,writeProfile:false,writeGoals:false,extensionEligible:allExt,extensionWrites:ext()}];
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.origin==='https://rymian4.github.io'&&p.startsWith('/Basecamp/assistant-assets/')){const filename=p.split('/').pop();if(['chatgpt.svg','claude.svg'].includes(filename))return r.fulfill({contentType:'image/svg+xml',body:fs.readFileSync(path.join(ROOT,'assistant-assets',filename))});}
  if(u.origin==='https://rymian4.github.io'&&p.startsWith('/Basecamp/assistant-link-alpha.')){
   const filename=p.split('/').pop();return r.fulfill({contentType:filename.endsWith('.html')?'text/html':filename.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(ROOT,filename),'utf8')})
  }
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-app.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:'export const initializeApp=()=>({});'});
  if(u.hostname==='www.gstatic.com'&&p.endsWith('firebase-auth.js'))return r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`const a={currentUser:null};let cb;export const getAuth=()=>a,inMemoryPersistence={},setPersistence=async()=>{},onAuthStateChanged=(auth,c)=>{cb=c;c(null)},GoogleAuthProvider=class{setCustomParameters(){}},signInWithPopup=async()=>{a.currentUser={email:'fixture@example.invalid',getIdToken:async()=> 'fixture'};await cb(a.currentUser)},signOut=async()=>{a.currentUser=null;cb(null)};`});
  if(u.origin==='https://us-central1-basecamp-app-beta.cloudfunctions.net'&&p.startsWith('/basecampAssistantLink/link/')){
   const headers={'access-control-allow-origin':'https://rymian4.github.io','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   let body={provider:'claude',account:'fixture@example.invalid',categories:['life','fitness','nutrition','wellness'],scope:'basecamp:read',accountMode:'confirmed',timeZone:'America/Denver',realDataEnabled:true,consentVersion:3,writeOffered:true,writeConsentVersion:1,groceryOffered:true,expandedConsentVersion:1,fitnessOffered:true,nutritionOffered:true,profileOffered:true,goalsOffered:true,extensionOffered:{...allExt,calendar:false},extensionConsentVersion:1,setupConsentVersion:1,domainConsentVersion:1};
   if(p==='/basecampAssistantLink/link/decide'){consent=r.request().postDataJSON();body={redirect:'https://claude.ai/api/mcp/auth_callback?code=example&state=fixture&iss=https%3A%2F%2Fbasecamp-ai-link-252782198398.web.app'}}
   if(p==='/basecampAssistantLink/link/status')body={connections:linked};
   if(p==='/basecampAssistantLink/link/permissions'){permissionWrite=r.request().postDataJSON();const i=linked.findIndex(c=>c.provider===permissionWrite.provider);linked[i]={...linked[i],categories:permissionWrite.categories,writeLife:permissionWrite.writeLife,expandedTasks:permissionWrite.expandedTasks,writeGroceries:permissionWrite.writeGroceries,writeFitness:permissionWrite.writeFitness,writeNutrition:permissionWrite.writeNutrition,writeProfile:permissionWrite.writeProfile,writeGoals:permissionWrite.writeGoals,extensionWrites:permissionWrite.extensionWrites,workflows:permissionWrite.workflows,permissionRevision:'c'.repeat(43)};body={connection:linked[i]}}
   if(p==='/basecampAssistantLink/link/disconnect'){disconnectWrite=r.request().postDataJSON();const i=linked.findIndex(c=>c.provider===disconnectWrite.provider);linked[i]={provider:disconnectWrite.provider,linked:false,categories:[],writeEligible:false,writeLife:false,groceryEligible:false,writeGroceries:false,expandedTasks:false,fitnessEligible:false,nutritionEligible:false,writeFitness:false,writeNutrition:false,workflows:false,profileEligible:true,goalsEligible:true,writeProfile:false,writeGoals:false,extensionEligible:allExt,extensionWrites:ext()};body={revoked:true,provider:disconnectWrite.provider}}
   return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(body)})
  }
  if(u.hostname==='claude.ai')return r.fulfill({contentType:'text/html',body:'<p>Fixture callback</p>'});
  return r.abort();
 });
 await page.goto('https://rymian4.github.io/Basecamp/assistant-link-alpha.html#request=fixture');
 await page.getByRole('button',{name:'Continue with Google'}).click();
 await page.getByRole('heading',{name:'Connect Claude'}).waitFor({timeout:5000});
 assert.equal(await page.locator('html').evaluate(e=>e.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('fieldset input:checked').count(),0);assert.equal(await page.locator('#write-consent').isChecked(),false);assert.equal(await page.locator('#write-consent').isDisabled(),true);
 await page.getByRole('button',{name:'Full available access'}).click();
 assert.equal(await page.locator('#write-consent').isChecked(),true);
 assert.equal(await page.locator('#expanded-consent').isChecked(),true);
 assert.equal(await page.locator('#fitness-consent').isChecked(),true);
 assert.equal(await page.locator('#workflow-consent').isChecked(),true);
 assert.equal(await page.locator('#calendar-read-choice input').isChecked(),false);
 assert.equal(consent,undefined);
 await page.getByRole('button',{name:'Read only'}).click();
 assert.equal(await page.locator('#write-consent').isChecked(),false);
 assert.equal(await page.locator('#fitness-consent').isChecked(),false);
 while(await page.locator('#consent fieldset input:checked').count())await page.locator('#consent fieldset input:checked').first().uncheck();
 await page.getByRole('button',{name:'Authorize access'}).click();
 await page.getByText('Select at least one module to authorize.').waitFor();assert.equal(consent,undefined);
 await page.locator('#calendar-zone').fill('America/New_York');await page.getByLabel('Life & tasks',{exact:false}).check();assert.equal(await page.locator('#write-consent').isDisabled(),false);await page.locator('#write-consent').check();await page.locator('#expanded-consent').check();assert.equal(await page.locator('#grocery-consent').isDisabled(),true);await page.locator('input[value=nutrition]').check();await page.locator('#grocery-consent').check();await page.locator('#nutrition-consent').check();await page.locator('#workflow-consent').check();await page.getByLabel('Health & wellness',{exact:false}).check();
 assert.equal(await page.locator('#profile-consent').isDisabled(),true);await page.locator('input[value=profile]').check();await page.locator('#profile-consent').check();assert.equal(await page.locator('#goals-consent').isDisabled(),true);
 assert.equal(await page.locator('#extension-checkins-consent').isDisabled(),true);await page.locator('input[value=checkins]').check();assert.equal(await page.locator('#extension-checkins-consent').isChecked(),false);await page.locator('#extension-checkins-consent').check();
 await page.getByRole('button',{name:'Authorize access'}).click();
 await page.waitForURL(url=>url.origin==='https://claude.ai'&&url.pathname==='/api/mcp/auth_callback',{timeout:10000});
 assert.deepEqual(consent,{request:'fixture',approved:true,categories:['life','nutrition','wellness','profile','checkins'],consentVersion:3,writeLife:true,writeConsentVersion:1,expandedTasks:true,writeGroceries:true,expandedConsentVersion:1,writeFitness:false,writeNutrition:true,writeProfile:true,writeGoals:false,workflows:true,extensionWrites:ext('checkins'),extensionConsentVersion:1,setupConsentVersion:1,domainConsentVersion:1,timeZone:'America/New_York'});
 assert.deepEqual(errors,[]);
 console.log('Mobile consent UI fixture passed.');
 // Separate trusted management view, no auth or planner state from sandbox.
 await page.goto('https://rymian4.github.io/Basecamp/assistant-link-alpha.html?from=integrations');
 await page.getByRole('button',{name:'Continue with Google'}).click();
 await page.getByRole('heading',{name:'Your connections'}).waitFor({timeout:5000});
 assert.equal(await page.locator('html').evaluate(e=>e.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('#return-link').getAttribute('href'),'./integrations-alpha/#connections');
 const card=page.locator('.provider').filter({has:page.getByRole('heading',{name:'ChatGPT',exact:true})});
 await card.getByRole('button',{name:'Manage permissions'}).click();
 assert.equal(await card.locator('input:checked').count(),1);
 assert.equal(await card.getByRole('button',{name:'Save permissions'}).isDisabled(),true);
 await card.locator('input[value=fitness]').uncheck();
 assert.equal(await card.getByRole('button',{name:'Save permissions'}).isDisabled(),true);
 await card.getByLabel('Life & tasks',{exact:false}).check();
 await card.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.equal(permissionWrite,undefined);
 await card.getByRole('button',{name:'Manage permissions'}).click();
 assert.equal(await card.locator('input[value=fitness]').isChecked(),true);
 await card.getByLabel('Life & tasks',{exact:false}).check();
 await card.getByRole('checkbox',{name:/^Allow Life actions/}).check();await card.getByRole('checkbox',{name:/^Allow expanded task/}).check();assert.equal(await card.getByRole('checkbox',{name:/^Allow grocery access/}).isDisabled(),true);await card.locator('input[value=nutrition]').check();await card.getByRole('checkbox',{name:/^Allow grocery access/}).check();await card.locator('[data-fitness]').check();await card.locator('[data-nutrition]').check();await card.locator('[data-workflow]').check();
 await card.locator('input[value=goals]').check();await card.locator('[data-goals]').check();assert.equal(await card.locator('[data-profile]').isDisabled(),true);
 await card.locator('input[value=fitnessLibrary]').check();await card.locator('[data-extension=fitnessLibrary]').check();await card.locator('input[value=fitnessLibrary]').uncheck();assert.equal(await card.locator('[data-extension=fitnessLibrary]').isChecked(),false);await card.locator('input[value=fitnessLibrary]').check();await card.locator('[data-extension=fitnessLibrary]').check();assert.equal(await card.locator('[data-extension=nutritionLibrary]').isDisabled(),true);
 page.once('dialog',d=>d.accept());
 await card.getByRole('button',{name:'Save permissions'}).click();
 await page.getByText('ChatGPT permissions updated.').waitFor();
 assert.deepEqual(permissionWrite,{provider:'chatgpt',categories:['life','fitness','nutrition','goals','fitnessLibrary'],expectedRevision:'a'.repeat(43),approved:true,consentVersion:3,writeLife:true,writeConsentVersion:1,expandedTasks:true,writeGroceries:true,expandedConsentVersion:1,writeFitness:true,writeNutrition:true,writeProfile:false,writeGoals:true,workflows:true,extensionWrites:ext('fitnessLibrary'),extensionConsentVersion:1,setupConsentVersion:1,domainConsentVersion:1});
 assert.equal(await card.locator('.permission-chip').count(),5);await card.getByText(/Actions with confirmation · Expires/).waitFor();
 const claude=page.locator('.provider').filter({has:page.getByRole('heading',{name:'Claude',exact:true})});
 assert.equal(await claude.locator('.permission-chip').textContent(),'Life & tasks');
 page.once('dialog',d=>d.accept());
 await claude.getByRole('button',{name:'Disconnect'}).click();
 await page.getByText('Claude disconnected.').waitFor();
 assert.deepEqual(disconnectWrite,{provider:'claude'});
 assert.equal(await claude.locator('.connection-state').textContent(),'Not connected');
 assert.equal(await card.locator('.permission-chip').count(),5);
 await page.getByRole('button',{name:'Sign out'}).click();
 await page.getByRole('heading',{name:'Sign in to Basecamp'}).waitFor();
 assert.equal(await page.locator('#connections').isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('Mobile assistant management fixture passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
