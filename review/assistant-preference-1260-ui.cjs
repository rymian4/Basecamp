// Serve only checked-in assets, intercepting all network requests. No live data.
const {chromium}=require('../integrations-assistant-link-alpha/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2});
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!=='https://rymian4.github.io'||!u.pathname.startsWith('/Basecamp/'))return r.abort();
   let rel=u.pathname.slice('/Basecamp/'.length);if(rel.endsWith('/'))rel+='index.html';
   const file=path.resolve(ROOT,rel);if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:'Not found'});
   const mime={'.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html','.json':'application/json'}[path.extname(file)]||'application/octet-stream';
   return r.fulfill({contentType:mime,body:fs.readFileSync(file)});
  });
  await page.goto('https://rymian4.github.io/Basecamp/integrations-alpha/',{waitUntil:'domcontentloaded'});
  const iframe=page.frameLocator('#preview iframe');await iframe.locator('#app-settings-toggle').waitFor({timeout:45000});
  await iframe.locator('#app-settings-toggle').click();await iframe.locator('#v6-settings-dialog[open]').waitFor();
  for(const id of ['#theme-picker','#a6413-measurement-settings','#bc-integrations-alpha','#bc-assistant-settings','#bc-assistant-preference','#alpha-access','#bc-automations-settings','#bc-notices-settings'])assert.equal(await iframe.locator(id).count(),1,id);
  await iframe.locator('#a6413-measurement-settings summary').click();assert.equal(await iframe.locator('#a6411-system').isVisible(),true);
  await iframe.locator('#bc-assistant-preference').click();
  const pref=page.locator('#assistant-preference-dialog');await pref.waitFor();assert.equal(await pref.locator('[value=basecamp]').isChecked(),true);
  await pref.locator('[value=claude]').check();await page.locator('#assistant-preference-done').click();
  const intelligence=iframe.getByRole('button',{name:'Intelligence',exact:true});await intelligence.click();
  const launcher=page.locator('#assistant-launch-dialog');await launcher.waitFor();assert.equal(await launcher.locator('#assistant-launch-link').getAttribute('href'),'https://claude.ai/');
  await launcher.locator('#assistant-launch-settings').click();await pref.locator('[value=chatgpt]').check();await page.locator('#assistant-preference-done').click();
  await intelligence.click();await launcher.waitFor();assert.equal(await launcher.locator('#assistant-launch-link').getAttribute('href'),'https://chatgpt.com/');
  await launcher.locator('#assistant-launch-fallback').click();await page.locator('#demo-ai-dialog').waitFor();await page.locator('#demo-ai-done').click();
  console.log('Alpha settings and provider preference launch paths passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
