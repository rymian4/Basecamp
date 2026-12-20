import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Alpha settings exposes a fixed trusted assistant route and separate synthetic demo',()=>{
 const index=read('integrations-alpha/index.html'),app=read('integrations-alpha/app.mjs'),settings=read('integrations-alpha/connections.mjs'),manager=read('assistant-link-alpha.html');
 assert.match(index,/Alpha 12\.6\.0/);
 assert.match(index,/href="\.\.\/assistant-link-alpha\.html\?from=integrations">Manage connected assistants/);
 assert.match(index,/href="\.\/chatgpt-probe\.html"/);
 assert.match(settings,/id="bc-assistant-settings">Connected assistants/);
 assert.match(settings,/send\(\{type:"assistant-settings-open"\}\)/);
 assert.ok(app.includes("if(msg.type==='assistant-settings-open'&&Object.keys(msg).length===1){location.assign('../assistant-link-alpha.html?from=integrations');return}"));
 assert.ok(app.includes("if(location.hash==='#connections'){history.replaceState(null,'',location.pathname+location.search);integrations.open();}"));
 assert.match(manager,/href="\.\/integrations-alpha\/#connections"/);
 assert.doesNotMatch(index,/basecampAssistantLink\/link\//); // no account metadata in sandbox
 assert.match(index,/connect-src 'self'/);
});

test('preferred assistant has fixed destinations and a built-in fallback; no prompt automatically sent',()=>{
 const index=read('integrations-alpha/index.html'),app=read('integrations-alpha/app.mjs'),settings=read('integrations-alpha/connections.mjs');
 assert.match(settings,/id="bc-assistant-preference"/);
 assert.match(settings,/polishSettings\(html\)/);
 assert.match(app,/url:'https:\/\/chatgpt\.com\/'/);
 assert.match(app,/url:'https:\/\/claude\.ai\/'/);
 assert.match(app,/if\(key==='basecamp'\)\{by\('demo-ai-dialog'\)\.showModal\(\)/);
 assert.match(index,/id="assistant-launch-link" target="_blank" rel="noopener noreferrer"/);
 for(const id of ['chatgpt','claude'])assert.match(read('assistant-assets/'+id+'.svg'),/^<svg /);
});
