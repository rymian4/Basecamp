import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {fixture,owner,other,verifier} from './test-fixture.mjs';
import {ALL_SCOPE,SCOPE,EXTENSION_SCOPES,CALLBACKS,RESOURCE} from './oauth.mjs';
import {createScopedActions,createScopedReader} from './scope-routing.mjs';
import {createHandler} from './http.mjs';
import {decodeValue} from './planner-read.mjs';
import {normalizeExtension,FITNESS_KEYS,extensionOptions} from './extended-actions.mjs';
const today='2026-12-19',now0=Date.parse(today+'T18:00:00Z'),keys=Object.keys(EXTENSION_SCOPES).filter(k=>k!=='calendar'),flags=(...on)=>Object.fromEntries(Object.keys(EXTENSION_SCOPES).map(k=>[k,on.includes(k)]));
const exercise={name:'Fixture squat',block:'Lift',sets:2,reps:'8',rest:'60 sec',trackingType:'reps',completionMode:'sets',superset:''};
const fexercise={name:'Fixture exercise',block:'Lift',muscle:'Core',equipment:'Bodyweight',defaultCompletionMode:'sets',defaultTrackingType:'reps'};
const list=(id,name,type)=>({id,name,type,icon:'list',color:'slate',view:'upcoming',archived:false});
const item=(id,listId,name)=>({id,listId,name,date:'',done:false,qty:'',category:''});
const todo=(id,listId,title,type)=>({id,listId,title,type,date:today,frequency:'days',interval:1,days:[],time:'',notes:'PRIVATE_NOTE',priority:'normal'});
const food={name:'Fixture food',brand:'Fixture brand',category:'Produce',quantity:100,unit:'g',calories:50,protein:2};
const blank=()=>({alphaStorage:{[FITNESS_KEYS.workouts]:JSON.stringify([{id:'savedworkout',name:'Fixture template',category:'Strength',notes:'PRIVATE_NOTE',favorite:false,exercises:[exercise]}]),[FITNESS_KEYS.exercises]:JSON.stringify([{...fexercise,custom:true,favorite:false,aliases:['Old alias'],notes:'PRIVATE_NOTE'}]),'other-key':'PRIVATE_STORAGE'},
 mealLibrary:{saved:{name:'Fixture meal',mealType:'Lunch',notes:'PRIVATE_NOTE'}},foodLibrary:{f:food},recipeLibrary:{},nutritionFavorites:{saved:[],food:[],recipe:[]},
 customLists:{shop:list('shop','Fixture shop','shopping'),check:list('check','Fixture checklist','checklist'),tasks:list('tasks','Fixture tasks','tasks'),hab:list('hab','Fixture routines','habits')},customListEntries:{x:item('x','check','Fixture item')},
 todoItems:{task:todo('task','tasks','Fixture task','task'),habit:todo('habit','hab','Fixture habit','habit'),old:todo('old','','Old habit','habit')},todoCompletions:{'old|2026-12-19':'2026-12-19T10:00:00Z'},habitMissed:{'habit|2026-12-19':'2026-12-19T10:00:00Z'},
 dailyCheckins:{[today]:{energy:'Normal',sleepMinutes:450,note:'PRIVATE_NOTE',updatedAt:'2026-12-19T12:00:00Z',unknown:'PRESERVE'}},unrelated:{private:'PRIVATE_NOTE'}});
const encode=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
const parts=s=>[...s.matchAll(/(?:^|\.)(?:`([^`]+)`|([^.`]+))/g)].map(m=>m[1]??m[2]);
const at=(v,path)=>path.reduce((a,k)=>a&&Object.hasOwn(a,k)?a[k]:undefined,v);
function assign(v,path,value){let obj=v;for(const k of path.slice(0,-1)){if(!obj[k])obj[k]={};obj=obj[k]}if(value===undefined)delete obj[path.at(-1)];else obj[path.at(-1)]=structuredClone(value)}
async function link(f,provider='chatgpt',who=owner,categories=keys,writes=flags(...keys),scope=ALL_SCOPE,consent=1){
 const start=f.start(provider,f.register(provider),{scope});
 const result=await f.oauth.decide(start.request,who,true,categories,3,false,undefined,false,false,undefined,false,false,false,undefined,'America/Denver',false,false,undefined,writes,consent);
 const tokens=await f.oauth.token({grant_type:'authorization_code',client_id:start.id,code:new URL(result.redirect).searchParams.get('code'),redirect_uri:CALLBACKS[provider],resource:RESOURCE,code_verifier:verifier});
 const recheck=()=>f.oauth.access(tokens.access_token);return {tokens,recheck,grant:await recheck()}
}
async function setup(){
 const f=fixture(),a=await link(f),b=await link(f,'claude',other),db={[owner.uid]:blank(),[other.uid]:blank()},reads=[],patches=[];let clock=now0;
 const versions=Object.fromEntries(Object.keys(db).map(uid=>[uid,'2026-12-19T17:00:00.000001Z']));
 const options={store:f.store,clock:()=>clock,getToken:async()=> 'fixture',fetchImpl:async(url,opt)=>{
  const uid=/\/users\/([^/]+)\/planner\/main$/.exec(url.pathname)?.[1],name=url.pathname.slice(4);assert.ok(Object.hasOwn(db,uid));assert.equal(url.origin,'https://firestore.googleapis.com');
  if(opt.method==='GET'){const mask=url.searchParams.getAll('mask.fieldPaths'),d={};reads.push({uid,mask});for(const m of mask){const path=parts(m).slice(1),v=at(db[uid],path);if(v!==undefined)assign(d,path,v)}return Response.json({name,updateTime:versions[uid],fields:encode({data:d}).mapValue.fields})}
  assert.equal(opt.method,'PATCH');assert.equal(url.searchParams.get('currentDocument.updateTime'),versions[uid]);const mask=url.searchParams.getAll('updateMask.fieldPaths'),body=JSON.parse(opt.body);assert.equal(body.name,name);
  const fields=decodeValue({mapValue:{fields:body.fields}});for(const m of mask.filter(m=>m!=='updatedAt')){const path=parts(m);assert.equal(path[0],'data');assign(db[uid],path.slice(1),at(fields,path))}
  patches.push({uid,mask,body});versions[uid]=new Date(clock+patches.length).toISOString();return Response.json({name,updateTime:versions[uid]})
 }};
 const actions=createScopedActions(options),reader=createScopedReader(options);
 const run=async(c,who=a)=>{clock+=60000;const r=await actions.preview(await who.recheck(),c,who.recheck);assert.equal(r.state,'review_required');const before=patches.length;assert.doesNotMatch(JSON.stringify(r.preview),/PRIVATE_NOTE|PRIVATE_STORAGE/);const saved=await actions.confirm(await who.recheck(),{reviewId:r.reviewId,command:r.command,confirmed:true},who.recheck);assert.equal(saved.state,'saved');assert.equal(patches.length,before+1);return {r,p:patches.at(-1)}};
 return {f,a,b,db,reads,patches,actions,reader,run}
}
test('independent new scopes require explicit selected category, consent version, and account mode; old connector retained',async()=>{
 const f=fixture(),old=await link(f,'chatgpt',owner,['habits'],flags(),SCOPE);
 assert.equal(old.grant.status.writesEnabled,false);assert.equal(old.grant.status.extensionActions.habits,false);
 await assert.rejects(link(f,'claude',owner,['habits'],flags('habits'),SCOPE));
 await assert.rejects(link(f,'claude',owner,['profile'],flags('habits')));
 await assert.rejects(link(f,'claude',owner,['habits'],flags('habits'),ALL_SCOPE,0));
 await assert.rejects(link(f,'claude',owner,['habits'],{habits:true,unknown:true}));
 const only=await link(f,'claude',owner,['habits','checkins'],flags('habits'));assert.equal(only.tokens.scope,SCOPE+' '+EXTENSION_SCOPES.habits);assert.equal(only.grant.status.extensionActions.checkins,false);
 assert.deepEqual(only.grant.status.selectedWriteCategories,['habits']);assert.equal(only.grant.status.workflowActions,false);
 const c=(await f.oauth.status(owner)).find(x=>x.provider==='claude'),change={provider:'claude',categories:['habits','checkins'],expectedRevision:c.permissionRevision,approved:true,consentVersion:3,extensionConsentVersion:1};
 await assert.rejects(f.oauth.editPermissions(owner,{...change,extensionWrites:flags('checkins')}),e=>e.code==='write_reauthorization_required');
 await f.oauth.editPermissions(owner,{...change,extensionWrites:flags()});
 assert.equal((await only.recheck()).status.extensionActions.habits,false)
});
test('each read uses native masks, query filters and no unrelated records, notes, raw IDs or history',async()=>{
 const s=await setup();
 for(const d of keys){const v=await s.reader(s.a.grant,d,today);assert.equal(v.category,d);assert.doesNotMatch(JSON.stringify(v),/PRIVATE_NOTE|PRIVATE_STORAGE|savedworkout|"shop"|"habit"\s*:/);assert.equal(v.readOnly,true)}
 assert.deepEqual(s.reads[0].mask,[...Object.values(FITNESS_KEYS).map(k=>'data.alphaStorage.`'+k+'`')]);
 assert.equal((await s.reader(s.a.grant,'fitnessLibrary',today,undefined,'fixture template')).workouts.length,1);
 assert.equal((await s.reader(s.a.grant,'fitnessLibrary',today,undefined,'not present')).workouts.length,0);
 assert.equal((await s.reader(s.a.grant,'checkins',today)).checkin.sleepMinutes,450);
 assert.equal((await s.reader(s.a.grant,'habits',today)).habits.find(h=>h.title==='Fixture habit').outcome,'missed');
 const reads=s.reads.length;await assert.rejects(s.reader({...s.a.grant,status:{...s.a.grant.status,selectedCategories:[]}},'fitnessLibrary'));assert.equal(s.reads.length,reads);
 assert.equal(s.patches.length,0)
});
test('workout and exercise libraries preserve JSON storage siblings, notes, aliases and workout history',async()=>{
 const s=await setup(),d=s.db[owner.uid],key=FITNESS_KEYS.workouts;
 let result=await s.run({type:'create_workout_template',name:'New fixture',category:'Strength',exercises:[exercise]});
 assert.deepEqual(result.p.mask,['data.alphaStorage.`'+key+'`','updatedAt']);assert.equal(JSON.parse(d.alphaStorage[key]).length,2);
 await s.run({type:'rename_workout_template',name:'New fixture',newName:'Renamed fixture'});
 await s.run({type:'replace_workout_template_exercises',name:'Renamed fixture',exercises:[{...exercise,sets:3}]});
 await s.run({type:'set_workout_template_favorite',name:'Renamed fixture',favorite:true});
 const rows=JSON.parse(d.alphaStorage[key]);assert.equal(rows[0].notes,'PRIVATE_NOTE');assert.equal(rows[1].exercises[0].sets,3);assert.equal(rows[1].favorite,true);
 await s.run({type:'create_catalog_exercise',...fexercise,name:'New catalog entry'});
 await s.run({type:'edit_catalog_exercise',...fexercise,equipment:'Resistance band'});
 await s.run({type:'set_catalog_exercise_favorite',name:fexercise.name,favorite:true});
 const ex=JSON.parse(d.alphaStorage[FITNESS_KEYS.exercises]);assert.deepEqual(ex[0].aliases,['Old alias']);assert.equal(ex[0].notes,'PRIVATE_NOTE');assert.equal(ex[0].equipment,'Resistance band');assert.equal(ex[0].favorite,true);assert.equal(d.alphaStorage['other-key'],'PRIVATE_STORAGE')
});
test('native food, recipe, saved meal and favorite writes preserve unknown nutrition and existing records',async()=>{
 const s=await setup(),d=s.db[owner.uid];
 await s.run({type:'create_library_food',name:'New food',brand:'',category:'Produce',quantity:50,unit:'g',nutrition:null});
 const {p}=await s.run({type:'create_library_recipe',name:'New recipe',mealType:'Lunch',servings:2,foods:[{name:'Fixture food',amount:200}]});
 assert.equal(p.mask.length,2);const rec=Object.values(d.recipeLibrary)[0];assert.equal(rec.calories,50);assert.equal(rec.protein,2);assert.equal('fat' in rec,false);assert.deepEqual(rec.recipe.ingredients,[{name:'Fixture food',quantity:200,unit:'g',category:'Produce'}]);assert.equal(rec.components[0].record.quantity,100);
 await s.run({type:'create_saved_meal',name:'New meal',mealType:'Dinner',recipe:null,nutrition:null});
 const saved=Object.values(d.mealLibrary).find(r=>r.name==='New meal');assert.ok(saved);assert.equal('calories' in saved,false);
 await s.run({type:'rename_nutrition_library_item',kind:'saved',name:'Fixture meal',newName:'Renamed meal'});
 await s.run({type:'set_nutrition_library_favorite',kind:'saved',name:'Renamed meal',favorite:true});
 assert.deepEqual(d.nutritionFavorites.saved,['saved']);assert.equal(d.mealLibrary.saved.notes,'PRIVATE_NOTE')
});
test('custom lists create, rename, archive, restore; simple item and task changes stay native',async()=>{
 const s=await setup(),d=s.db[owner.uid];await s.run({type:'create_custom_list',name:'New shopping',listType:'shopping'});
 await s.run({type:'rename_custom_list',name:'New shopping',newName:'Renamed shopping'});
 await s.run({type:'add_custom_list_item',list:'Renamed shopping',name:'Fixture product',date:'',quantity:'2',category:'Other'});
 await s.run({type:'edit_custom_list_item',list:'Renamed shopping',name:'Fixture product',newName:'Updated product',date:'',quantity:'3',category:'Other'});
 await s.run({type:'set_custom_list_item_done',list:'Renamed shopping',name:'Updated product',done:true});
 const entry=Object.values(d.customListEntries).find(r=>r.name==='Updated product');assert.equal(entry.qty,'3');assert.equal(entry.done,true);
 await s.run({type:'set_custom_list_archived',name:'Renamed shopping',archived:true});assert.equal(d.customListEntries[entry.id].done,true);
 await s.run({type:'set_custom_list_archived',name:'Renamed shopping',archived:false});
 await s.run({type:'add_custom_list_task',list:'Fixture tasks',title:'New task',date:today,priority:'high'});
 await s.run({type:'set_custom_list_task_done',list:'Fixture tasks',title:'New task',date:today,done:true});
 const t=Object.values(d.todoItems).find(r=>r.title==='New task');assert.ok(d.todoCompletions[t.id+'|'+today]);
 await s.run({type:'set_custom_list_task_done',list:'Fixture tasks',title:'New task',date:today,done:false});
 assert.equal(d.todoCompletions[t.id+'|'+today],undefined);assert.equal(d.todoItems.task.notes,'PRIVATE_NOTE')
});
test('habits and structured wellness preserve recorded history, notes and side fields',async()=>{
 const s=await setup(),d=s.db[owner.uid];
 await s.run({type:'create_habit',title:'New habit',list:'Fixture routines',startDate:today,schedule:{frequency:'weeks',interval:1,days:[5]}});
 await s.run({type:'edit_unstarted_habit_schedule',title:'New habit',list:'Fixture routines',startDate:today,schedule:{frequency:'days',interval:1,days:[]}});
 await s.run({type:'rename_habit',title:'New habit',newTitle:'Renamed habit',list:'Fixture routines'});
 const mark='habit|'+today;
 await s.run({type:'set_habit_outcome',title:'Fixture habit',list:'Fixture routines',date:today,outcome:'done'});
 assert.ok(d.todoCompletions[mark]);assert.equal(d.habitMissed[mark],undefined);
 await s.run({type:'set_habit_outcome',title:'Fixture habit',list:'Fixture routines',date:today,outcome:'missed'});
 assert.equal(d.todoCompletions[mark],undefined);assert.ok(d.habitMissed[mark]);
 await s.run({type:'set_habit_outcome',title:'Fixture habit',list:'Fixture routines',date:today,outcome:'pending'});
 assert.equal(d.habitMissed[mark],undefined);assert.ok(d.todoCompletions['old|'+today]);
 const r=await s.run({type:'set_daily_checkin',date:today,changes:{energy:'High',sleepMinutes:480}});
 assert.deepEqual(r.p.mask,['data.dailyCheckins.`'+today+'`.energy','data.dailyCheckins.`'+today+'`.sleepMinutes','data.dailyCheckins.`'+today+'`.updatedAt','updatedAt']);
 assert.equal(d.dailyCheckins[today].note,'PRIVATE_NOTE');assert.equal(d.dailyCheckins[today].unknown,'PRESERVE');
 await s.run({type:'set_daily_checkin',date:today,changes:{energy:null}});assert.equal('energy' in d.dailyCheckins[today],false);assert.equal(d.dailyCheckins[today].sleepMinutes,480)
});
test('wrong scopes, dates, hidden fields, malformed storage, ambiguous names, history changes, stale and cross-user reviews fail closed',async()=>{
 const s=await setup(),c={type:'set_daily_checkin',date:today,changes:{energy:'High'}};
 for(const bad of [{...c,changes:{note:'secret'}},{...c,date:'2026-12-20'},{...c,changes:{}},{type:'create_habit',title:'Fixture',list:'',startDate:today,schedule:{frequency:'weeks',interval:1,days:[]}},{type:'create_workout_template',name:'Fixture',category:'Strength',exercises:[{...exercise,actuals:1}]},{type:'create_library_food',name:'Fixture',brand:'',category:'Produce',unit:'g',quantity:10,nutrition:{calories:-1}}])assert.throws(()=>normalizeExtension(bad,today));
 for(const grant of [{...s.a.grant,extensionScopes:flags()},{...s.a.grant,status:{...s.a.grant.status,extensionActions:flags()}},{...s.a.grant,status:{...s.a.grant.status,accountMode:'read-only'}}])await assert.rejects(s.actions.preview(grant,c,s.a.recheck));
 assert.equal(s.reads.length,0);
 const review=await s.actions.preview(s.a.grant,c,s.a.recheck),args={reviewId:review.reviewId,command:review.command,confirmed:true};
 await assert.rejects(s.actions.confirm(s.b.grant,args,s.b.recheck));
 s.db[owner.uid].dailyCheckins[today].energy='Low';await assert.rejects(s.actions.confirm(s.a.grant,args,s.a.recheck),e=>e.code==='planner_changed_review_again');
 await assert.rejects(s.actions.preview(s.a.grant,{type:'edit_unstarted_habit_schedule',title:'Old habit',list:'',startDate:today,schedule:{frequency:'days',interval:2,days:[]}},s.a.recheck),e=>e.code==='habit_history_protected');
 s.db[owner.uid].alphaStorage[FITNESS_KEYS.workouts]='bad JSON';await assert.rejects(s.actions.preview(s.a.grant,{type:'create_workout_template',name:'Unique',category:'Strength',exercises:[exercise]},s.a.recheck));
 assert.equal(s.patches.length,0)
});
test('both real MCP clients discover the new tools and independently preview and confirm with owner isolation',async()=>{
 const s=await setup(),handler=createHandler({oauth:s.f.oauth,identity:s.f.identity,reader:s.reader,actions:s.actions}),server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try{for(const [who,mode] of [[s.a,'auto'],[s.b,'legacy']]){
  const client=new Client({name:'extension-fixture',version:'1.0.0'});
  try{
   await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{protocolVersion:mode==='legacy'?'2025-03-26':undefined,requestInit:{headers:{authorization:'Bearer '+who.tokens.access_token}}}));
   const names=(await client.listTools()).tools.map(t=>t.name);for(const n of ['fitness_library','nutrition_library','custom_lists','habits','checkins'])for(const tool of ['basecamp_read_'+n,'basecamp_'+n+'_preview_action','basecamp_'+n+'_confirm_action'])assert.ok(names.includes(tool),tool);
   const read=await client.callTool({name:'basecamp_read_fitness_library',arguments:{query:'Fixture template'}});assert.equal(read.structuredContent.workouts[0].name,'Fixture template');
   const r=await client.callTool({name:'basecamp_checkins_preview_action',arguments:{command:{type:'set_daily_checkin',date:today,changes:{energy:'High'}}}});assert.equal(r.structuredContent.state,'review_required',JSON.stringify(r));
   const saved=await client.callTool({name:'basecamp_checkins_confirm_action',arguments:{command:r.structuredContent.command,reviewId:r.structuredContent.reviewId,confirmed:true}});assert.equal(saved.structuredContent.state,'saved',JSON.stringify(saved));
  }finally{await client.close()}
 }}finally{await new Promise(r=>server.close(r))}
 assert.deepEqual(s.patches.map(p=>p.uid),[owner.uid,other.uid])
});
test('food and custom task edits preserve snapshots, notes and exact IDs; saved meal nutrition respects component protection',async()=>{
 const s=await setup(),d=s.db[owner.uid];
 await s.run({type:'create_library_recipe',name:'Snapshot recipe',mealType:'Lunch',servings:1,foods:[{name:'Fixture food',amount:100}]});
 const prior=JSON.stringify(d.recipeLibrary);
 await s.run({type:'edit_library_food',name:'Fixture food',brand:'Updated brand',quantity:50,unit:'g',category:'Produce',nutrition:{calories:25}});
 assert.equal(d.foodLibrary.f.calories,25);assert.equal('protein' in d.foodLibrary.f,false);assert.equal(JSON.stringify(d.recipeLibrary),prior);
 await s.run({type:'set_saved_meal_nutrition',name:'Fixture meal',nutrition:{protein:10}});
 assert.equal(d.mealLibrary.saved.protein,10);assert.equal(d.mealLibrary.saved.notes,'PRIVATE_NOTE');
 d.mealLibrary.saved.components=[{kind:'food',record:food,amount:100}];
 await assert.rejects(s.actions.preview(s.a.grant,{type:'set_saved_meal_nutrition',name:'Fixture meal',nutrition:{protein:8}},s.a.recheck),e=>e.code==='component_nutrition_protected');
 await s.run({type:'edit_custom_list_task',list:'Fixture tasks',title:'Fixture task',date:today,newTitle:'Updated task',newDate:today,priority:'high'});
 assert.equal(d.todoItems.task.title,'Updated task');assert.equal(d.todoItems.task.notes,'PRIVATE_NOTE');assert.equal(d.todoItems.task.priority,'high');
 await s.run({type:'set_custom_list_task_done',list:'Fixture tasks',title:'Updated task',date:today,done:true});
 await assert.rejects(s.actions.preview(s.a.grant,{type:'edit_custom_list_task',list:'Fixture tasks',title:'Updated task',date:today,newTitle:'Updated task',newDate:'2026-12-20',priority:'high'},s.a.recheck),e=>e.code==='task_history_protected');
});
test('actual browser consent route accepts precise new permissions and rejects read-only or tampered requests',async()=>{
 const f=fixture(),handler=createHandler({oauth:f.oauth,identity:f.identity,reader:async()=>({})}),server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const post=(path,body)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',origin:'https://rymian4.github.io',authorization:'Bearer firebase-owner'},body:JSON.stringify(body)});
 try{
  const s=f.start('chatgpt',f.register('chatgpt'),{scope:ALL_SCOPE}),ctx=await post('/link/context',{request:s.request});assert.equal(ctx.status,200);assert.deepEqual((await ctx.json()).extensionOffered,flags(...keys,"calendar"));
  const body={request:s.request,approved:true,categories:['habits','checkins'],consentVersion:3,timeZone:'America/Denver',extensionWrites:flags('habits'),extensionConsentVersion:1};
  assert.equal((await post('/link/decide',{...body,extensionWrites:flags('fitnessLibrary')})).status,400);
  assert.equal((await post('/link/decide',{...body,extensionConsentVersion:0})).status,400);
  const result=await post('/link/decide',body);assert.equal(result.status,200);
  const r=await result.json(),tokens=await f.oauth.token({grant_type:'authorization_code',client_id:s.id,code:new URL(r.redirect).searchParams.get('code'),redirect_uri:CALLBACKS.chatgpt,resource:RESOURCE,code_verifier:verifier});
  const status=(await f.oauth.status(owner)).find(c=>c.provider==='chatgpt');
  const perms={provider:'chatgpt',categories:['habits','checkins'],expectedRevision:status.permissionRevision,approved:true,consentVersion:3,extensionWrites:flags(),extensionConsentVersion:1};
  assert.equal((await post('/link/permissions',perms)).status,200);
  assert.equal((await f.oauth.access(tokens.access_token)).status.extensionActions.habits,false);
  const readOnly={...other,accountMode:'read-only',enrollment:'a'.repeat(43)},readStart=f.start('claude',f.register('claude'),{scope:ALL_SCOPE});
  await assert.rejects(f.oauth.decide(readStart.request,readOnly,true,['checkins'],3,false,undefined,false,false,undefined,false,false,false,undefined,'America/Denver',false,false,undefined,flags('checkins'),1))
 }finally{await new Promise(r=>server.close(r))}
});
