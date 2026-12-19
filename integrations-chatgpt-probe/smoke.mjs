import assert from 'node:assert/strict';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
const endpoint=new URL(process.argv[2]||'http://127.0.0.1:8080/mcp');
if(endpoint.pathname!=='/mcp'||endpoint.search||endpoint.hash||endpoint.username||endpoint.password||
 !(endpoint.protocol==='https:'&&endpoint.hostname.endsWith('.run.app')||endpoint.protocol==='http:'&&endpoint.hostname==='127.0.0.1'))throw Error('Use the printed Cloud Run /mcp URL or a loopback test URL');
const health=await fetch(new URL('/healthz',endpoint),{signal:AbortSignal.timeout(10000)});
assert.ok(health.ok,'Probe health endpoint did not respond');const details=await health.json();assert.equal(details.mode,'synthetic-demo');assert.equal(details.accountLinked,false);assert.equal(details.writesEnabled,false);
for(const mode of ['auto','legacy']){
 const client=new Client({name:'basecamp-smoke',version:'12.4.0'},{versionNegotiation:{mode}});
 try{
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  const list=await client.listTools();
  assert.deepEqual(list.tools.map(t=>t.name).sort(),['basecamp_demo_connection','basecamp_demo_overview','basecamp_demo_tasks']);
  for(const t of list.tools)assert.equal(t.annotations?.readOnlyHint,true);
  const response=await client.callTool({name:'basecamp_demo_connection',arguments:{}});
  assert.equal(response.structuredContent.mode,'synthetic-demo');
  assert.equal(response.structuredContent.accountLinked,false);
  const report=await client.callTool({name:'basecamp_demo_overview',arguments:{section:'all'}});
  assert.equal(report.structuredContent.life.openTasks,2);
  const tasks=await client.callTool({name:'basecamp_demo_tasks',arguments:{state:'open'}});
  assert.equal(tasks.structuredContent.tasks.length,2);
  assert.ok(tasks.structuredContent.tasks.every(t=>t.state==='open'));
  console.log(mode+': discovered 3 read-only tools; synthetic connection, overview and filtered tasks succeeded.');
 }finally{await client.close()}
}
console.log('No account linked. No writes. No personal data.');
