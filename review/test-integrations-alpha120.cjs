'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const modules=Promise.all([import('../integrations-alpha/connections.mjs'),import('../integrations-alpha/store.mjs')]);
function storage(){const values=new Map();return {get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}}
test('explicit grants use allowlisted read-only test permissions and selected profiles',async()=>{
 const [m]=await modules,s=storage(),a=m.createConnectionService({storage:s,profile:'sample-a',clock:()=>100});
 assert.equal(m.activeProfile(s),'sample-a');assert.equal(a.status('calendar').status,'disconnected');
 for(const scopes of [[],['calendar.events.write'],['calendar.events.read','calendar.events.read'],null])assert.throws(()=>a.connect('calendar',scopes));
 assert.throws(()=>a.connect('__proto__',['calendar.events.read']));assert.throws(()=>m.selectProfile(s,'real-uid'));
 assert.equal(a.connect('calendar',['calendar.events.read']).status,'connected');
 assert.deepEqual(a.connect('kroger',['products.read','stores.read']).scopes,['stores.read','products.read']);
 assert.deepEqual(a.connect('kroger',['products.read']).scopes,['products.read']);
 m.selectProfile(s,'sample-b');assert.equal(m.activeProfile(s),'sample-b');
 const b=m.createConnectionService({storage:s,profile:'sample-b'});
 assert.equal(b.status('calendar').status,'disconnected');assert.equal(b.status('kroger').status,'disconnected');
 assert.equal(a.status('calendar').status,'connected');
});
test('test checks persist only safe metadata; delayed checks never revive revoked connections',async()=>{
 const [m]=await modules,s=storage();let resolve;
 const a=m.createConnectionService({storage:s,profile:'sample-a',clock:()=>100,adapters:{calendar:{check:()=>new Promise(r=>{resolve=r})},kroger:{check:async()=>{throw Error('private test secret')}}}});
 a.connect('calendar',['calendar.events.read']);const pending=a.check('calendar');a.disconnect('calendar');a.connect('calendar',['calendar.events.read']);resolve(true);
 assert.equal((await pending).stale,true);assert.equal(a.status('calendar').check,undefined);
 a.connect('kroger',['stores.read']);assert.equal((await a.check('kroger')).status.check.status,'error');
 assert.doesNotMatch(s.getItem('basecamp.sandbox.integrations.v12:sample-a:connections'),/private test secret/);
 const again=m.createConnectionService({storage:s,profile:'sample-a',clock:()=>200});
 assert.equal((await again.check('calendar')).status.check.status,'ok');
 assert.deepEqual(again.status('calendar').check,{at:200,status:'ok'});
 assert.equal(again.disconnect('calendar').status,'disconnected');await assert.rejects(()=>again.check('calendar'));
 assert.equal(again.status('kroger').status,'connected');
});
test('fixture profiles and reset are scoped; ordinary app and demo keys remain untouched',async()=>{
 const [m,p]=await modules,s=storage();s.setItem('prod-sentinel','untouched');s.setItem('basecamp.sandbox.demo.v1:planner','demo');
 const a=p.createAlphaSession(s,'sample-a'),b=p.createAlphaSession(s,'sample-b');assert.equal(a.read(),null);
 assert.deepEqual(a.start().groceries.map(g=>g.name),['Eggs','Bananas','Oats']);assert.deepEqual(b.start().groceries.map(g=>g.name),['Milk','Apples']);
 const data=a.read();data.groceries.pop();a.save(data);assert.equal(a.read().groceries.length,2);
 m.createConnectionService({storage:s,profile:'sample-a'}).connect('calendar',['calendar.events.read']);
 m.createConnectionService({storage:s,profile:'sample-b'}).connect('kroger',['products.read']);
 a.reset();assert.equal(a.read(),null);assert.equal(b.read().groceries.length,2);
 assert.equal(m.createConnectionService({storage:s,profile:'sample-a'}).status('calendar').status,'disconnected');
 assert.equal(m.createConnectionService({storage:s,profile:'sample-b'}).status('kroger').status,'connected');
 assert.equal(s.getItem('prod-sentinel'),'untouched');assert.equal(s.getItem('basecamp.sandbox.demo.v1:planner'),'demo');
});
test('corrupt or cross-profile connection state fails closed',async()=>{
 const [m]=await modules,s=storage(),a=m.createConnectionService({storage:s,profile:'sample-a'});
 a.connect('calendar',['calendar.events.read']);
 const key='basecamp.sandbox.integrations.v12:sample-a:connections',data=JSON.parse(s.getItem(key));data.owner='sample-b';s.setItem(key,JSON.stringify(data));assert.throws(()=>a.status('calendar'));
 data.owner='sample-a';data.connections.calendar.scopes=['calendar.events.write'];s.setItem(key,JSON.stringify(data));assert.throws(()=>a.status('calendar'));
});
test('verified production planner composes alpha-only settings and sandbox bootstrap',async()=>{
 const [m]=await modules;
 globalThis.document={body:{dataset:{demo:'true',release:'6.1.10',editorHash:'11ee082381568a2134fa772bf9365f1033b0806e9eb0a4b39018f8aebb1741ff'}}};
 try{
 const {releaseEditor}=await import('../releases/6.1.10/alpha-connected.js');
 const base=await releaseEditor(fs.readFileSync('planner-6.1.10.json','utf8')),html=m.addIntegrationSettings(base);
 assert.equal((html.match(/id="bc-integrations-alpha"/g)||[]).length,1);assert.doesNotMatch(base,/bc-integrations-alpha/);
 assert.match(html,/Alpha 12\.2\.4 · 6\.1\.10 base/);assert.match(html,/send\(\{type:"integrations-open"\}\)/);
 const source=html.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(source));
 const boot=html.match(/<\/script><script>(\(\(\)=>\{\s*const channel=[\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(boot));
 const shell=fs.readFileSync('integrations-alpha/index.html','utf8');assert.match(shell,/data-demo="true"/);assert.match(shell,/connect-src 'self'/);assert.match(shell,/noindex,nofollow/);
 }finally{delete globalThis.document}
});
