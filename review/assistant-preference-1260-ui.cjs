// Alpha 12.6.1 browser regression: all requests served from checked-in assets.
// No live data, auth, AI, or provider calls.
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2});
  const appUrl='https://rymian4.github.io/Basecamp/integrations-alpha/';
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!=='https://rymian4.github.io'||!u.pathname.startsWith('/Basecamp/'))return r.abort();
   let rel=u.pathname.slice('/Basecamp/'.length);if(rel.endsWith('/'))rel+='index.html';
   const file=path.resolve(ROOT,rel);if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:'Not found'});
   const mime={'.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html','.json':'application/json','.png':'image/png'}[path.extname(file)]||'application/octet-stream';
   return r.fulfill({contentType:mime,body:fs.readFileSync(file)});
  });
  await page.goto(appUrl,{waitUntil:'domcontentloaded'});
  const iframe=page.frameLocator('#preview iframe'),settings=iframe.locator('#v6-settings-dialog');
  const openSettings=async()=>{if(!await settings.isVisible())await iframe.locator('#app-settings-toggle').click();await settings.waitFor()};
  await iframe.locator('#app-settings-toggle').waitFor({timeout:45000});await openSettings();
  for(const id of ['#bc-appearance-settings','#bc-measurement-settings','#bc-integrations-alpha','#bc-assistant-settings','#alpha-access','#bc-automations-settings','#bc-notices-settings','#bc-personalize'])assert.equal(await settings.locator(id).count(),1,id);
  assert.equal(await settings.locator('#bc-assistant-preference').count(),0);
  await settings.locator('#bc-appearance-settings').click();const appearance=iframe.locator('#bc-appearance-settings-dialog');await appearance.waitFor();assert.equal(await appearance.locator('.theme-option').count(),6);await appearance.getByRole('button',{name:'Done'}).click();await settings.waitFor();
  await settings.locator('#bc-measurement-settings').click();const measure=iframe.locator('#bc-measurement-settings-dialog');await measure.waitFor();assert.equal(await measure.locator('#a6411-system').isVisible(),true);await measure.locator('#a6411-system').selectOption('metric');await measure.getByRole('button',{name:'Done'}).click();await settings.waitFor();
  await settings.getByRole('button',{name:'Navigation order'}).click();const nav=iframe.locator('#v6-nav-dialog');await nav.waitFor();assert.equal(await nav.locator('.v6-nav-row').count(),5);await nav.getByRole('button',{name:'Close'}).click();await settings.waitFor();
  await settings.locator('#bc-notices-settings').click();const inbox=iframe.locator('#bc-inbox-dialog');await inbox.waitFor();assert.equal(await inbox.locator('#bc-notice-reminder-prefs').isVisible(),true);await inbox.locator('#bc-inbox-done').click();await settings.waitFor();
  await settings.locator('#bc-daily-intelligence-settings').click();await inbox.waitFor();assert.equal(await inbox.locator('#bc-daily-ai-prefs').isVisible(),true);await inbox.locator('#bc-inbox-done').click();await settings.waitFor();
  await settings.locator('#bc-automations-settings').click();await page.locator('#demo-automations-dialog').waitFor();await page.locator('#demo-automations-done').click();await settings.waitFor();
  await settings.locator('#alpha-access').click();const access=page.locator('#demo-access-dialog');await access.waitFor();assert.equal(await access.locator('.settings-check-row').count(),6);await access.locator('input[value=fitness]').check();await page.locator('#demo-access-save').click();await settings.waitFor();
  await settings.locator('#bc-personalize').click();await page.waitForURL('**/integrations-alpha/profile.html');await page.locator('#wizard').waitFor();
  assert.equal(await page.locator('#alpha-integrations').count(),0);
  await page.getByLabel('Fitness',{exact:true}).check();
  await page.locator('#next').click();await page.getByRole('heading',{name:'Fitness',exact:true}).waitFor();
  await page.getByLabel('Strength',{exact:true}).check();await page.locator('#next').click();
  await page.getByRole('heading',{name:'Review & finish',exact:true}).waitFor();
  await page.locator('#applyLayout').uncheck();await page.locator('#next').click();await page.locator('#saved').waitFor();
  await page.getByRole('link',{name:'Return to settings',exact:true}).click();await page.waitForURL('**/integrations-alpha/**');await settings.waitFor({timeout:45000});
  // Saved profile settings remain tied to the active sample, and returning
  // from this screen opens Settings, not Integrations.
  await settings.locator('#bc-personalize').click();await page.locator('#wizard').waitFor();assert.equal(await page.getByLabel('Fitness',{exact:true}).isChecked(),true);
  await page.getByRole('link',{name:'Settings',exact:true}).click();await settings.waitFor({timeout:45000});
  await settings.locator('#v6-settings-done').click();
  await iframe.getByRole('button',{name:'Intelligence',exact:true}).click();await page.locator('#demo-ai-dialog').waitFor();await page.locator('#demo-ai-done').click();
  console.log('Alpha settings subviews, profile save and native Intelligence passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
