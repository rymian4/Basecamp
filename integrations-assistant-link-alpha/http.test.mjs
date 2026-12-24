import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {createHandler} from './http.mjs';
import {fixture,owner} from './test-fixture.mjs';
import {createActionService} from './planner-actions.mjs';
import {API,APP,ISSUER,RESOURCE,RESOURCE_METADATA,CALLBACKS,SCOPE,FULL_SCOPE,ALL_SCOPE,authorizationMetadata,resourceMetadata} from './oauth.mjs';
let server,base,f,patchCount=0,actionNow=Date.parse('2026-12-19T19:00:00Z');
before(async()=>{
 f=fixture();const actions=createActionService({ownerUid:owner.uid,store:f.store,getToken:async()=> 'fixture',clock:()=>actionNow,fetchImpl:async(url,opt)=>{
  const name='projects/basecamp-app-beta/databases/(default)/documents/users/'+owner.uid+'/planner/main';assert.equal(url.pathname,'/v1/'+name);
  if(opt.method==='GET')return Response.json({name,updateTime:'2026-12-19T19:00:00Z',fields:{data:{mapValue:{fields:url.searchParams.getAll('mask.fieldPaths').includes('data.groceries')?{groceries:{arrayValue:{values:[]}}}:{}}}}});
  assert.equal(opt.method,'PATCH');patchCount++;return Response.json({name,updateTime:'2026-12-19T19:00:01Z'});
 }});
 const handler=createHandler({...f,actions,reader:async(grant,category,date,endDate,exerciseName)=>({category,date,endDate,exerciseName,readOnly:true,records:{sample:'fixture'}})});
 server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
});
after(()=>new Promise(r=>server.close(r)));
test('discovery and unauthenticated MCP challenge, no records exposed without consent',async()=>{
 const md=await (await fetch(base+'/.well-known/oauth-authorization-server')).json();assert.equal(md.issuer,ISSUER);assert.deepEqual(md.code_challenge_methods_supported,['S256']);assert.deepEqual(md.token_endpoint_auth_methods_supported,['none']);
 const resource=await (await fetch(base+'/.well-known/oauth-protected-resource/mcp')).json();assert.equal(resource.resource,RESOURCE);
 const res=await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(res.status,401);assert.equal(res.headers.get('www-authenticate'),'Bearer resource_metadata="'+RESOURCE_METADATA+'", scope="'+ALL_SCOPE+'"');
 assert.deepEqual(md,authorizationMetadata());assert.deepEqual(resource,resourceMetadata());
 assert.equal(RESOURCE,API+'/mcp');assert.equal(md.authorization_endpoint,API+'/authorize');assert.equal(md.token_endpoint,API+'/token');
});
test('static issuer metadata matches the handler; no dynamic Hosting rewrites or hidden-file exclusion',()=>{
 const root=new URL('../',import.meta.url);
 const config=JSON.parse(readFileSync(new URL('firebase.assistant-link-alpha.json',root),'utf8'));
 const staticMd=JSON.parse(readFileSync(new URL('assistant-link-hosting/.well-known/oauth-authorization-server',root),'utf8'));
 assert.deepEqual(staticMd,authorizationMetadata());
 assert.equal(config.hosting.site,'basecamp-ai-link-252782198398');assert.equal(config.hosting.rewrites,undefined);
 assert.ok(!config.hosting.ignore.includes('**/.*'));assert.ok(config.hosting.headers.some(h=>h.source==='/.well-known/**'&&h.headers.some(v=>v.key==='Content-Type'&&v.value.startsWith('application/json'))));
});
test('consent browser routes require exact origin and Firebase bearer; untrusted requests fail closed',async()=>{
 const post=(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await post('/link/status',{},{})).status,403);assert.equal((await post('/link/status',{},{origin:APP})).status,401);
 assert.equal((await post('/link/status',{},{origin:'https://evil.invalid',authorization:'Bearer firebase-owner'})).status,403);
 const options=await fetch(base+'/link/status',{method:'OPTIONS',headers:{origin:APP}});assert.equal(options.status,204);assert.equal(options.headers.get('access-control-allow-origin'),APP);
 assert.equal((await post('/link/disconnect',{provider:'claude',uid:'other'},{origin:APP,authorization:'Bearer firebase-owner'})).status,400);
});
for(const [provider,mode] of [['chatgpt','auto'],['claude','legacy']]){
 test(provider+' end-to-end HTTP registration, authorization, consent, token and actual SDK MCP '+mode,async()=>{
  const register=await fetch(base+'/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[CALLBACKS[provider]],token_endpoint_auth_method:'none'})});assert.equal(register.status,201);const {client_id}=await register.json();
  const {createHash}=await import('node:crypto');const verifier='v'.repeat(64),challenge=createHash('sha256').update(verifier).digest('base64url');
  const q=new URLSearchParams({client_id,redirect_uri:CALLBACKS[provider],response_type:'code',code_challenge_method:'S256',code_challenge:challenge,state:'state',resource:RESOURCE,scope:SCOPE});
  const auth=await fetch(base+'/authorize?'+q,{redirect:'manual'});assert.equal(auth.status,302);
  const request=new URLSearchParams(new URL(auth.headers.get('location')).hash.slice(1)).get('request');
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{origin:APP,authorization:'Bearer firebase-owner','content-type':'application/json'},body:JSON.stringify(body)});
  const c=await (await post('/link/context',{request})).json();assert.equal(c.provider,provider);
  const approval=await (await post('/link/decide',{request,approved:true,categories:['life'],consentVersion:3})).json();
  const code=new URL(approval.redirect).searchParams.get('code');
  const exchange=await fetch(base+'/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id,redirect_uri:CALLBACKS[provider],grant_type:'authorization_code',code,code_verifier:verifier,resource:RESOURCE})});assert.equal(exchange.status,200);const tokens=await exchange.json();
  const client=new Client({name:provider+'-test',version:'1'},{versionNegotiation:{mode}});
  try{await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+tokens.access_token}}}));const names=(await client.listTools()).tools.map(t=>t.name);assert.deepEqual(names,['basecamp_link_status','basecamp_read_day','basecamp_read_range','basecamp_request_action_access']);const result=await client.callTool({name:'basecamp_link_status',arguments:{}});assert.equal(result.structuredContent.provider,provider);assert.equal(result.structuredContent.realDataEnabled,true);assert.equal(result.structuredContent.accountLinked,true);const allowed=await client.callTool({name:'basecamp_read_day',arguments:{category:'life',date:'2026-12-19'}});assert.equal(allowed.structuredContent.records.sample,'fixture');const denied=await client.callTool({name:'basecamp_read_day',arguments:{category:'fitness'}});assert.equal(denied.isError,true);const range=await client.callTool({name:'basecamp_read_range',arguments:{category:'life',startDate:'2026-12-13',endDate:'2026-12-19'}});assert.equal(range.structuredContent.endDate,'2026-12-19');const deniedRange=await client.callTool({name:'basecamp_read_range',arguments:{category:'fitness',startDate:'2026-12-13',endDate:'2026-12-19',exerciseName:'Sample'}});assert.equal(deniedRange.isError,true)}finally{await client.close()}
  const disconnect=await post('/link/disconnect',{provider});assert.equal(disconnect.status,200);
  const blocked=await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+tokens.access_token,'content-type':'application/json'},body:'{}'});assert.equal(blocked.status,401);assert.ok(blocked.headers.get('www-authenticate')?.includes(RESOURCE_METADATA));
 });
}
test('browser-only permission management updates real SDK read access immediately, denies injected or untrusted requests',async()=>{
 const a=await f.connect('chatgpt',undefined,['life']),b=await f.connect('claude',undefined,['wellness']);
 const headers={origin:APP,authorization:'Bearer firebase-owner','content-type':'application/json'};
 const post=(path,data,h=headers)=>fetch(base+path,{method:'POST',headers:h,body:JSON.stringify(data)});
 const initial=await (await post('/link/status',{})).json(),c=initial.connections.find(c=>c.provider==='chatgpt');
 const payload={provider:'chatgpt',categories:['fitness'],expectedRevision:c.permissionRevision,approved:true,consentVersion:3};
 assert.equal((await post('/link/permissions',payload,{...headers,origin:'https://evil.invalid'})).status,403);
 assert.equal((await post('/link/permissions',payload,{...headers,authorization:'Bearer '+a.tokens.access_token})).status,401);
 assert.equal((await post('/link/permissions',{...payload,uid:'fixture-other'})).status,400);
 assert.equal((await post('/link/permissions',{...payload,categories:['fitness','fitness']})).status,400);
 assert.equal((await fetch(base+'/link/permissions',{method:'OPTIONS',headers:{origin:APP}})).status,204);
 const client=new Client({name:'management-test',version:'1'},{versionNegotiation:{mode:'auto'}});
 try{
  await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+a.tokens.access_token}}}));
  assert.deepEqual((await client.listTools()).tools.map(t=>t.name),['basecamp_link_status','basecamp_read_day','basecamp_read_range','basecamp_request_action_access']);
  assert.equal((await client.callTool({name:'basecamp_read_day',arguments:{category:'fitness'}})).isError,true);
  const update=await post('/link/permissions',payload);assert.equal(update.status,200);assert.deepEqual((await update.json()).connection.categories,['fitness']);
  assert.equal((await client.callTool({name:'basecamp_read_day',arguments:{category:'life'}})).isError,true);
  assert.notEqual((await client.callTool({name:'basecamp_read_range',arguments:{category:'fitness',startDate:'2026-12-13',endDate:'2026-12-19'}})).isError,true);
  assert.equal((await post('/link/permissions',payload)).status,409);
  assert.deepEqual((await f.oauth.access(b.tokens.access_token)).status.selectedCategories,['wellness']);
 }finally{await client.close()}
});
for(const [provider,mode] of [['chatgpt','auto'],['claude','legacy']]){
 test(provider+' full-scope SDK preview and confirmation with separate consent, strict payloads and replay blocked',async()=>{
  const link=await f.connectWrite(provider),client=new Client({name:'confirmed-action-test',version:'1'},{versionNegotiation:{mode}});
  try{
   await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+link.tokens.access_token}}}));
   const tools=(await client.listTools()).tools;assert.deepEqual(tools.map(t=>t.name),['basecamp_link_status','basecamp_read_day','basecamp_read_range','basecamp_preview_action','basecamp_confirm_action','basecamp_request_action_access']);
   assert.equal(tools[4].annotations.destructiveHint,true);assert.equal(tools[4].annotations.readOnlyHint,false);
   const n=patchCount,command={type:'add_task',title:'Disposable SDK fixture',date:'2026-12-19'};
   const preview=await client.callTool({name:'basecamp_preview_action',arguments:{command}});assert.equal(preview.structuredContent.state,'review_required');assert.equal(patchCount,n);
   const args={reviewId:preview.structuredContent.reviewId,command,confirmed:true};
   for(const bad of [{...args,confirmed:false},{...args,command:{...command,path:'other'}},{...args,reviewId:'a'.repeat(43)}]){
    const r=await client.callTool({name:'basecamp_confirm_action',arguments:bad});assert.equal(r.isError,true);
   }
   assert.equal(patchCount,n);
   const saved=await client.callTool({name:'basecamp_confirm_action',arguments:args});assert.equal(saved.structuredContent.state,'saved');assert.equal(patchCount,n+1);
   assert.equal((await client.callTool({name:'basecamp_confirm_action',arguments:args})).isError,true);
   const next=await client.callTool({name:'basecamp_preview_action',arguments:{command}});assert.equal(next.structuredContent.state,'review_required');
   const c=(await f.oauth.status(owner)).find(c=>c.provider===provider);
   await f.oauth.editPermissions(owner,{provider,categories:['life'],expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeLife:false,writeConsentVersion:1});
   assert.equal((await client.callTool({name:'basecamp_confirm_action',arguments:{...args,reviewId:next.structuredContent.reviewId}})).isError,true);assert.equal(patchCount,n+1);
  }finally{await client.close()}
 });
}
for(const [provider,mode] of [['chatgpt','auto'],['claude','legacy']]){
 test(provider+' grocery-only grant via actual HTTP consent, MCP reads/preview/confirm and management revocation '+mode,async()=>{
  const reg=await fetch(base+'/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[CALLBACKS[provider]],token_endpoint_auth_method:'none'})});assert.equal(reg.status,201);const {client_id,scope}=await reg.json();assert.equal(scope,ALL_SCOPE);
  const {createHash}=await import('node:crypto'),verifier='v'.repeat(64);
  const q=new URLSearchParams({client_id,redirect_uri:CALLBACKS[provider],response_type:'code',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url'),state:'state',resource:RESOURCE,scope:ALL_SCOPE});
  const auth=await fetch(base+'/authorize?'+q,{redirect:'manual'});assert.equal(auth.status,302);
  const request=new URLSearchParams(new URL(auth.headers.get('location')).hash.slice(1)).get('request');
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{origin:APP,authorization:'Bearer firebase-owner','content-type':'application/json'},body:JSON.stringify(body)});
  const ctx=await (await post('/link/context',{request})).json();assert.equal(ctx.groceryOffered,true);
  const consent=await post('/link/decide',{request,approved:true,categories:['nutrition'],consentVersion:3,writeLife:false,writeConsentVersion:1,expandedTasks:false,writeGroceries:true,expandedConsentVersion:1});assert.equal(consent.status,200);
  const code=new URL((await consent.json()).redirect).searchParams.get('code'),exchange=await fetch(base+'/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id,redirect_uri:CALLBACKS[provider],grant_type:'authorization_code',code,code_verifier:verifier,resource:RESOURCE})});assert.equal(exchange.status,200);
  const tokens=await exchange.json(),client=new Client({name:'grocery-test',version:'1'},{versionNegotiation:{mode}});
  try{
   await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+tokens.access_token}}}));
   const names=(await client.listTools()).tools.map(t=>t.name);
   assert.deepEqual(names,['basecamp_link_status','basecamp_read_day','basecamp_read_range','basecamp_read_groceries','basecamp_grocery_preview_action','basecamp_grocery_confirm_action','basecamp_request_action_access']);
   const list=await client.callTool({name:'basecamp_read_groceries',arguments:{filter:'open'}});assert.equal(list.structuredContent.open,0);
   const n=patchCount,command={type:'add_grocery',name:'Fixture shopping',quantity:'2'};
   const p=await client.callTool({name:'basecamp_grocery_preview_action',arguments:{command}});assert.equal(p.structuredContent.state,'review_required');assert.equal(patchCount,n);
   const args={reviewId:p.structuredContent.reviewId,command:p.structuredContent.command,confirmed:true};
   assert.equal((await client.callTool({name:'basecamp_grocery_confirm_action',arguments:{...args,confirmed:false}})).isError,true);assert.equal(patchCount,n);
   const saved=await client.callTool({name:'basecamp_grocery_confirm_action',arguments:args});assert.equal(saved.structuredContent.state,'saved');assert.equal(patchCount,n+1);
   const status=(await (await post('/link/status',{})).json()).connections.find(c=>c.provider===provider);assert.equal(status.writeGroceries,true);assert.equal(status.writeLife,false);
   const update=await post('/link/permissions',{provider,categories:['nutrition'],expectedRevision:status.permissionRevision,approved:true,consentVersion:3,writeLife:false,writeConsentVersion:1,expandedTasks:false,writeGroceries:false,expandedConsentVersion:1});assert.equal(update.status,200);
   assert.equal((await client.callTool({name:'basecamp_read_groceries',arguments:{}})).isError,true);assert.equal((await client.callTool({name:'basecamp_grocery_preview_action',arguments:{command}})).isError,true);assert.equal(patchCount,n+1);
  }finally{await client.close()}
 });
}
for(const [provider,mode] of [['chatgpt','auto'],['claude','legacy']]){
 test(provider+' full 12.6.0 HTTP consent and MCP domain/workflow confirmation '+mode,async()=>{
  const reg=await fetch(base+'/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[CALLBACKS[provider]],token_endpoint_auth_method:'none'})});
  const {client_id}=await reg.json(),{createHash}=await import('node:crypto'),verifier='v'.repeat(64);
  const q=new URLSearchParams({client_id,redirect_uri:CALLBACKS[provider],response_type:'code',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url'),state:'state',resource:RESOURCE,scope:ALL_SCOPE});
  const auth=await fetch(base+'/authorize?'+q,{redirect:'manual'}),request=new URLSearchParams(new URL(auth.headers.get('location')).hash.slice(1)).get('request');
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{origin:APP,authorization:'Bearer firebase-owner','content-type':'application/json'},body:JSON.stringify(body)});
  const ctx=await (await post('/link/context',{request})).json();assert.equal(ctx.fitnessOffered,true);assert.equal(ctx.nutritionOffered,true);
  const consent=await post('/link/decide',{request,approved:true,categories:['life','fitness','nutrition'],consentVersion:3,writeLife:true,writeConsentVersion:1,expandedTasks:true,writeGroceries:true,expandedConsentVersion:1,writeFitness:true,writeNutrition:true,workflows:true,domainConsentVersion:1});assert.equal(consent.status,200);
  const code=new URL((await consent.json()).redirect).searchParams.get('code'),exchange=await fetch(base+'/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id,redirect_uri:CALLBACKS[provider],grant_type:'authorization_code',code,code_verifier:verifier,resource:RESOURCE})});assert.equal(exchange.status,200);
  const tokens=await exchange.json(),client=new Client({name:'full-test',version:'1'},{versionNegotiation:{mode}});
  try{
   await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+tokens.access_token}}}));
   const names=(await client.listTools()).tools.map(t=>t.name);for(const d of ['fitness','nutrition','workflow','workout_plan'])for(const a of ['preview','confirm'])assert.ok(names.includes('basecamp_'+d+'_'+a+'_action'));
   actionNow+=60000;const date='2026-12-19',fitness={type:'plan_workout',date,mode:'create',title:'Fixture',exercises:[{name:'Mobility',block:'MobilityWork',sets:1,reps:'5 min',rest:'',trackingType:'completion',completionMode:'single',superset:''}]},nutrition={type:'log_new_meal',date,name:'Fixture',mealType:'Lunch',nutrition:null};
   for(const [domain,command] of [['fitness',fitness],['workout_plan',fitness],['nutrition',nutrition],['workflow',{type:'workflow',commands:[fitness,nutrition]}]]){
    const n=patchCount,p=await client.callTool({name:'basecamp_'+domain+'_preview_action',arguments:{command}});assert.equal(p.structuredContent?.state,'review_required',JSON.stringify(p));assert.equal(patchCount,n);
    const args={reviewId:p.structuredContent.reviewId,command:p.structuredContent.command,confirmed:true};
    const saved=await client.callTool({name:'basecamp_'+domain+'_confirm_action',arguments:args});assert.equal(saved.structuredContent?.state,'saved',JSON.stringify(saved));assert.equal(patchCount,n+1);
   }
   const c=(await (await post('/link/status',{})).json()).connections.find(c=>c.provider===provider);
   const edit=await post('/link/permissions',{provider,categories:['life','fitness','nutrition'],expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeFitness:false,writeNutrition:true,workflows:false,domainConsentVersion:1});assert.equal(edit.status,200);
   assert.equal((await client.callTool({name:'basecamp_fitness_preview_action',arguments:{command:fitness}})).isError,true);
  }finally{await client.close()}
 });
}

test('limited grant can request reauthorization without expanding or writing anything',async()=>{
 const link=await f.connect('chatgpt',undefined,['fitness']),client=new Client({name:'scope-recovery',version:'1'},{versionNegotiation:{mode:'auto'}});
 try{
  await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+link.tokens.access_token}}}));
  const tools=(await client.listTools()).tools,request=tools.find(t=>t.name==='basecamp_request_action_access');
  assert.deepEqual(request._meta.securitySchemes[0].scopes,ALL_SCOPE.split(' '));
  assert.ok(!tools.some(t=>t.name==='basecamp_fitness_preview_action'));assert.ok(!tools.some(t=>t.name==='basecamp_workout_plan_preview_action'));
  const before=await f.oauth.access(link.tokens.access_token),n=patchCount;
  const result=await client.callTool({name:request.name,arguments:{}});
  assert.equal(result.isError,true);
  assert.ok(result.structuredContent.missing.includes('basecamp:write:fitness'));
  assert.ok(result._meta['mcp/www_authenticate'][0].includes('error="insufficient_scope"'));
  assert.ok(result._meta['mcp/www_authenticate'][0].includes(RESOURCE_METADATA));
  assert.ok(result._meta['mcp/www_authenticate'][0].includes('basecamp:write:fitness'));
  assert.deepEqual(await f.oauth.access(link.tokens.access_token),before);
  assert.equal(patchCount,n);
 }finally{await client.close()}
});
