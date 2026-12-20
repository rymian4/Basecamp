import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Alpha settings exposes fixed trusted routes and separate synthetic profile',()=>{
 const index=read('integrations-alpha/index.html'),app=read('integrations-alpha/app.mjs'),settings=read('integrations-alpha/connections.mjs'),manager=read('assistant-link-alpha.html'),profile=read('integrations-alpha/profile.mjs');
 assert.match(index,/Alpha 12\.7\.0/);
 assert.match(index,/href="\.\.\/assistant-link-alpha\.html\?from=integrations">Manage connected assistants/);
 assert.match(index,/href="\.\/chatgpt-probe\.html"/);
 assert.match(settings,/id="bc-assistant-settings">Connected assistants/);
 assert.match(settings,/send\(\{type:"assistant-settings-open"\}\)/);
 assert.ok(app.includes("if(msg.type==='assistant-settings-open'&&Object.keys(msg).length===1){location.assign('../assistant-link-alpha.html?from=settings');return}"));
 assert.ok(app.includes("if(msg.type==='personalize'&&Object.keys(msg).length===1){openProfile();return}"));
 assert.match(app,/function openProfile\(\)\{location.assign\('\.\/profile\.html'\)\}/);
 assert.match(profile,/createAlphaSession\(sessionStorage,uid\)/);
 assert.match(manager,/href="\.\/integrations-alpha\/#connections"/);
 assert.doesNotMatch(index,/basecampAssistantLink\/link\//);
 assert.match(index,/connect-src 'self'/);
 assert.match(read('integrations-alpha/profile.html'),/connect-src 'none'/);
});
test('Intelligence is native regardless of former preferred provider; connector logos remain',()=>{
 const index=read('integrations-alpha/index.html'),app=read('integrations-alpha/app.mjs'),settings=read('integrations-alpha/connections.mjs');
 assert.doesNotMatch(settings,/bc-assistant-preference/);
 assert.doesNotMatch(index,/assistant-launch-dialog|assistant-preference-dialog/);
 assert.match(app,/function openIntelligence\(\)\{by\('demo-ai-dialog'\)\.showModal\(\)\}/);
 assert.match(app,/demo.device.removeItem\('preferred-assistant'\)/);
 assert.match(settings,/polishSettings\(html\)/);
 for(const id of ['chatgpt','claude'])assert.match(read('assistant-assets/'+id+'.svg'),/^<svg /);
});
