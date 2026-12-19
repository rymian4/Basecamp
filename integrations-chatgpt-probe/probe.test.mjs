import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {request} from 'node:http';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {handler} from './mcp.mjs';
import {createProbeServer,MAX_BODY} from './http.mjs';
let server,endpoint,host;
before(async()=>{
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 host='127.0.0.1:'+port;server=createProbeServer({handler,host});
 await new Promise((r,j)=>{server.once('error',j);server.listen(port,'127.0.0.1',r)});
 endpoint=new URL('http://'+host+'/mcp');
});
after(async()=>{await new Promise(r=>server.close(r));await handler.close()});
async function clientTest(mode,fn){
 const client=new Client({name:'basecamp-regression',version:'12.4.0'},{versionNegotiation:{mode}});
 try{await client.connect(new StreamableHTTPClientTransport(endpoint));await fn(client)}finally{await client.close()}
}
async function rejectCall(client,name,args){
 let failed=false;
 try{const result=await client.callTool({name,arguments:args});failed=result.isError===true}catch{failed=true}
 assert.ok(failed,'invalid or unavailable tool unexpectedly succeeded: '+name);
}
for(const mode of ['auto','legacy'])test(mode+' MCP handshake, bounded tools, metadata and isolated result',()=>clientTest(mode,async(client)=>{
 const list=await client.listTools();assert.deepEqual(list.tools.map(t=>t.name).sort(),['basecamp_demo_connection','basecamp_demo_overview','basecamp_demo_tasks']);
 for(const t of list.tools){assert.equal(t.annotations.readOnlyHint,true);assert.equal(t.annotations.destructiveHint,false);assert.equal(t.annotations.openWorldHint,false);assert.equal(t.inputSchema.additionalProperties,false)}
 const c=await client.callTool({name:'basecamp_demo_connection',arguments:{}});assert.equal(c.structuredContent.mode,'synthetic-demo');assert.equal(c.structuredContent.accountLinked,false);
 const overview=await client.callTool({name:'basecamp_demo_overview',arguments:{section:'fitness'}});assert.deepEqual(overview.structuredContent.fitness,{title:'Sample mobility and strength session',plannedExercises:4,checkedExercises:2});assert.equal(overview.structuredContent.life,undefined);
 const tasks=await client.callTool({name:'basecamp_demo_tasks',arguments:{state:'open'}});assert.equal(tasks.structuredContent.tasks.length,2);assert.ok(tasks.structuredContent.tasks.every(t=>t.state==='open'));
 for(const [name,args] of [['basecamp_demo_tasks',{state:'open',uid:'unauthorized'}],['basecamp_demo_tasks',{state:'secret'}],['basecamp_demo_overview',{section:'health'}],['basecamp_demo_overview',{}],['basecamp_demo_connection',{token:'test'}],['basecamp_create_task',{title:'not allowed'}]])await rejectCall(client,name,args);
 const again=await client.callTool({name:'basecamp_demo_tasks',arguments:{state:'all'}});assert.equal(again.structuredContent.tasks.length,3);
}));
test('endpoint denies wrong host/origin, credentials, methods, query, compression and oversized requests',async()=>{
 const post=(headers={},body='{}',url=endpoint)=>fetch(url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},body});
 assert.equal(await new Promise((resolve,reject)=>{const req=request(endpoint,{method:'POST',headers:{host:'untrusted.example','content-type':'application/json'}},res=>{res.resume();resolve(res.statusCode)});req.on('error',reject);req.end('{}')}),403);
 assert.equal((await post({origin:'https://untrusted.example'})).status,403);
 assert.equal((await post({authorization:'Bearer dummy'})).status,400);
 assert.equal((await post({cookie:'dummy=1'})).status,400);
 assert.equal((await post({'content-type':'text/plain'})).status,415);
 assert.equal((await post({'content-encoding':'gzip'})).status,415);
 assert.equal((await post({},'x'.repeat(MAX_BODY+1))).status,413);
 assert.equal((await post({},JSON.stringify({jsonrpc:'2.0',id:7,method:'subscriptions/listen'}))).status,400);
 assert.equal((await post({},'[]')).status,400);
 assert.equal((await post({},'{}',new URL('/mcp?person=x',endpoint))).status,404);
 assert.equal((await fetch(endpoint)).status,405);
 assert.equal((await fetch(endpoint,{method:'DELETE'})).status,405);
 assert.equal((await fetch(new URL('/unknown',endpoint))).status,404);
 const health=await fetch(new URL('/healthz',endpoint));assert.equal(health.status,200);assert.equal(health.headers.get('cache-control'),'no-store');assert.equal((await health.json()).writesEnabled,false);
});
