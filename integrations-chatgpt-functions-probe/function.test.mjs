import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {handler} from './mcp.mjs';
import {basecampChatGPTProbe} from './index.mjs';
import {createFunctionHandler,FUNCTION_HOST,FUNCTION_PATH,MAX_BODY} from './function-http.mjs';
let server,endpoint;
before(async()=>{
 // Emulate the Functions Framework's already-consumed stream and route
 // prefix handling. Invoke the actual Firebase exported onRequest handler.
 server=createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  req.rawBody=Buffer.concat(chunks);
  // Deliberately mismatched parsed body demonstrates only rawBody is used.
  req.body={wrong:'do not use'};
  req.headers.host=req.headers['x-test-host']||FUNCTION_HOST;
  if(req.url.startsWith(FUNCTION_PATH+'/')&&req.headers['x-test-strip']==='yes')req.url=req.url.slice(FUNCTION_PATH.length);
  await basecampChatGPTProbe(req,res);
 });
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
 endpoint=new URL('http://127.0.0.1:'+server.address().port+FUNCTION_PATH+'/mcp');
});
after(async()=>{await new Promise(r=>server.close(r));await handler.close()});
for(const [mode,strip] of [['auto','yes'],['legacy','no']]){
 test(mode+' SDK connection through actual Firebase onRequest export; rawBody and route prefix',async()=>{
  const client=new Client({name:'functions-probe-test',version:'12.4.0'},{versionNegotiation:{mode}});
  try{
   const transport=new StreamableHTTPClientTransport(endpoint,{requestInit:{headers:{'x-test-strip':strip}}});await client.connect(transport);
   const list=await client.listTools();assert.deepEqual(list.tools.map(t=>t.name).sort(),['basecamp_demo_connection','basecamp_demo_overview','basecamp_demo_tasks']);
   for(const t of list.tools){assert.equal(t.annotations.readOnlyHint,true);assert.equal(t.annotations.destructiveHint,false);assert.equal(t.inputSchema.additionalProperties,false)}
   const c=await client.callTool({name:'basecamp_demo_connection',arguments:{}});assert.equal(c.structuredContent.accountLinked,false);assert.equal(c.structuredContent.writesEnabled,false);
   const o=await client.callTool({name:'basecamp_demo_overview',arguments:{section:'all'}});assert.equal(o.structuredContent.life.openTasks,2);assert.equal(o.structuredContent.sampleDate,'2030-01-15');
   const t=await client.callTool({name:'basecamp_demo_tasks',arguments:{state:'open'}});assert.equal(t.structuredContent.tasks.length,2);
   for(const [name,args] of [['basecamp_demo_tasks',{state:'open',uid:'private'}],['basecamp_demo_overview',{section:'health'}],['basecamp_create_task',{title:'not allowed'}]]){
    let rejected=false;try{const v=await client.callTool({name,arguments:args});rejected=v.isError===true}catch{rejected=true}assert.ok(rejected);
   }
  }finally{await client.close()}
 });
}
test('host, credential, origin, payload, query, long-lived streams and method guards survive Firebase wrapper',async()=>{
 const post=(headers={},body='{}',url=endpoint)=>fetch(url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},body});
 for(const host of [FUNCTION_HOST,'basecampchatgptprobe-252782198398.us-central1.run.app','basecampchatgptprobe-r7jeoiky6a-uc.a.run.app']){
  const response=await fetch(new URL('healthz',endpoint),{headers:{'x-test-host':host}});assert.equal(response.status,200);assert.equal((await response.json()).mode,'synthetic-demo');
 }
 assert.equal((await post({'x-test-host':'untrusted.example'})).status,403);
 assert.equal((await post({origin:'https://untrusted.example'})).status,403);
 assert.equal((await post({authorization:'Bearer dummy'})).status,400);
 assert.equal((await post({cookie:'dummy=1'})).status,400);
 assert.equal((await post({'content-type':'text/plain'})).status,415);
 assert.equal((await post({'content-encoding':'gzip'})).status,415);
 assert.equal((await post({},'x'.repeat(MAX_BODY+1))).status,413);
 assert.equal((await post({},'[]')).status,400);
 assert.equal((await post({},JSON.stringify({jsonrpc:'2.0',id:1,method:'events/stream'}))).status,400);
 assert.equal((await post({},'{}',new URL(endpoint.href+'?uid=sample'))).status,404);
 assert.equal((await fetch(endpoint)).status,405);
 assert.equal((await fetch(new URL('healthz',endpoint),{headers:{'x-test-strip':'yes'}})).status,200);
});
test('function has explicit isolated runtime configuration and codebase',()=>{
 const src=readFileSync(new URL('./index.mjs',import.meta.url),'utf8');
 assert.match(src,/serviceAccount:'basecamp-chatgpt-probe@basecamp-app-beta\.iam\.gserviceaccount\.com'/);
 assert.match(src,/maxInstances:1/);assert.match(src,/minInstances:0/);
 assert.match(src,/invoker:'public'/);assert.doesNotMatch(src,/initializeApp|getFirestore|firebase-admin\/|defineSecret/);
 const config=JSON.parse(readFileSync(new URL('../firebase.chatgpt-probe.json',import.meta.url),'utf8'));
 assert.equal(config.functions.length,1);assert.equal(config.functions[0].codebase,'basecamp-chatgpt-functions-probe');
});
