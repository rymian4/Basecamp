import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createActionService} from './planner-actions.mjs';
import {fixture,owner} from './test-fixture.mjs';
const day='2026-12-19',path='projects/basecamp-app-beta/databases/(default)/documents/users/'+owner.uid+'/planner/main',version='2026-12-19T14:00:00.123456Z';
const encode=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
const item=(id,title,type='task',date=day)=>({id,title,type,date,listId:type==='task'?'builtin-todos':'builtin-habits',frequency:'days',interval:1,days:[],notes:'private fixture'});
const error=code=>e=>e?.code===code;
async function setup(){
 const f=fixture(),link=await f.connectWrite('chatgpt'),g=await f.oauth.access(link.tokens.access_token);let now=Date.parse(day+'T19:00:00Z'),fail,readCount=0,patches=[];
 const data={todoItems:{t:item('t','Fixture task'),h:item('h','Fixture habit','habit')},todoCompletions:{'neighbor|2026-12-18':'old'},habitMissed:{},recurringCompletionDays:{}};
 const service=createActionService({ownerUid:owner.uid,store:f.store,getToken:async()=> 'fixture-token',clock:()=>now,fetchImpl:async(url,opt)=>{
  assert.equal(url.origin,'https://firestore.googleapis.com');assert.equal(url.pathname,'/v1/'+path);assert.equal(opt.headers.Authorization,'Bearer fixture-token');assert.equal(opt.redirect,'error');
  if(opt.method==='GET'){readCount++;assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays']);return Response.json({name:path,updateTime:version,fields:{data:encode(data)}})}
  assert.equal(opt.method,'PATCH');assert.equal(url.searchParams.get('currentDocument.updateTime'),version);assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),['updatedAt']);const body=JSON.parse(opt.body);assert.equal(body.name,path);assert.deepEqual(Object.keys(body.fields),['data','updatedAt']);
  patches.push({mask:url.searchParams.getAll('updateMask.fieldPaths'),body});if(fail==='network')throw Error('fixture');if(fail)return new Response('',{status:fail});return Response.json({name:path,updateTime:'2026-12-19T19:00:01Z'})
 }});
 const recheck=()=>f.oauth.access(link.tokens.access_token),preview=(c,grant=g)=>service.preview(grant,c,recheck),confirm=(r,override={},grant=g)=>service.confirm(grant,{reviewId:r.reviewId,command:r.command,confirmed:true,...override},recheck);
 return {f,g,data,link,service,preview,confirm,patches,reads:()=>readCount,advance:ms=>now+=ms,fail:v=>fail=v}
}
test('each of three actions previews with no write, then sets exact native leaf and timestamp only',async()=>{
 for(const [command,mask] of [[{type:'add_task',title:'Disposable fixture',date:day},'data.todoItems.'],[{type:'complete_task',title:'Fixture task'},'data.todoCompletions.`t|'+day+'`'],[{type:'complete_habit',title:'Fixture habit'},'data.todoCompletions.`h|'+day+'`']]){
  const s=await setup(),r=await s.preview(command);assert.equal(r.state,'review_required');assert.equal(r.preview.date,day);assert.equal(s.patches.length,0);assert.doesNotMatch(JSON.stringify(r),/private fixture|fixture-owner/);
  const result=await s.confirm(r);assert.equal(result.state,'saved');assert.equal(s.patches.length,1);
  const p=s.patches[0];assert.ok(p.mask[0].startsWith(mask));assert.equal(p.mask.length,2);assert.equal(p.mask[1],'updatedAt');
  const record=p.body.fields.data.mapValue.fields;assert.deepEqual(Object.keys(record),[command.type==='add_task'?'todoItems':'todoCompletions']);
  const leaf=Object.values(record)[0].mapValue.fields;assert.equal(Object.keys(leaf).length,1);
  if(command.type==='add_task'){const v=Object.values(leaf)[0].mapValue.fields;assert.equal(v.title.stringValue,command.title);assert.equal(v.listId.stringValue,'builtin-todos');assert.equal(v.date.stringValue,day);assert.equal(v.notes.stringValue,'');}
  else assert.equal(Object.values(leaf)[0].stringValue,day+'T19:00:00.000Z');
  await assert.rejects(s.confirm(r),error('review_invalid_expired_or_used'));
 }
});
test('permissions, owner/provider/revision, invalid title/date and exact command enforced',async()=>{
 const s=await setup(),c={type:'complete_task',title:'Fixture task'};
 for(const grant of [{...s.g,uid:'other'},{...s.g,writeScope:false},{...s.g,status:{...s.g.status,writesEnabled:false}}])await assert.rejects(s.preview(c,grant),error('insufficient_write_permission'));
 assert.equal(s.reads(),0);
 for(const cmd of [{...c,uid:'other'},{...c,date:'2026-12-20'},{type:'add_task',title:'new',date:'2026-12-18'},{type:'add_task',title:'new',date:'2027-12-19'},{type:'complete_habit',title:'Fixture habit',date:'2026-12-18'}])await assert.rejects(s.preview(cmd));
 const r=await s.preview(c);
 await assert.rejects(s.confirm(r,{confirmed:false}),error('confirmation_required'));
 await assert.rejects(s.confirm(r,{command:{...c,title:'Other'}}),error('review_invalid_expired_or_used'));
 await assert.rejects(s.confirm(r,{}, {...s.g,status:{...s.g.status,provider:'claude'}}),error('review_invalid_expired_or_used'));
 await assert.rejects(s.confirm(r,{}, {...s.g,grantRevision:'a'.repeat(43)}),error('review_invalid_expired_or_used'));
 assert.equal(s.patches.length,0);
});
test('expired, stale and revoked reviews fail without planner mutation; time uses Denver',async()=>{
 for(const scenario of ['expired','changed','revoked','permission','midnight']){
  const s=await setup();if(scenario==='midnight')s.advance(11*3600000+58*60000);
  const r=await s.preview({type:'complete_task',title:'Fixture task'});
  if(scenario==='expired')s.advance(5*60000);
  if(scenario==='changed')s.data.todoItems.t.notes='concurrent edit';
  if(scenario==='revoked')await s.f.oauth.disconnect(owner,'chatgpt');
  if(scenario==='permission'){const x=(await s.f.oauth.status(owner))[0];await s.f.oauth.editPermissions(owner,{provider:'chatgpt',categories:['life'],expectedRevision:x.permissionRevision,approved:true,consentVersion:3,writeLife:false,writeConsentVersion:1})}
  if(scenario==='midnight')s.advance(3*60000);
  await assert.rejects(s.confirm(r));assert.equal(s.patches.length,0,scenario);
 }
});
test('ambiguous, already logged, missing, archived, custom, recurring and not-due records cannot be changed',async()=>{
 for(const change of [d=>d.todoItems.duplicate=item('duplicate','Fixture task'),d=>d.todoCompletions['t|'+day]='done',d=>d.habitMissed['h|'+day]='missed',d=>d.todoItems.h.date='2026-12-20',d=>d.todoItems.t.archived=true,d=>d.todoItems.t.listId='custom',d=>d.todoItems.t.type='recurring',d=>delete d.todoItems.t]){
  const s=await setup();change(s.data);const habit=!!s.data.habitMissed['h|'+day]||s.data.todoItems.h.date!==day;
  await assert.rejects(s.preview({type:habit?'complete_habit':'complete_task',title:habit?'Fixture habit':'Fixture task'}));assert.equal(s.patches.length,0);
 }
});
test('concurrent use claims once, update precondition rejects competing changes, unknown outcomes never retry',async()=>{
 for(const fail of [undefined,412,'network']){
  const s=await setup(),r=await s.preview({type:'complete_task',title:'Fixture task'});s.fail(fail);
  const results=await Promise.allSettled([s.confirm(r),s.confirm(r)]);
  assert.equal(s.patches.length,1);assert.equal(results.filter(x=>x.status==='fulfilled').length,fail?0:1);
  if(fail)assert.ok(results.some(x=>x.reason?.code===(fail===412?'planner_changed_review_again':'write_outcome_unknown_check_basecamp')));
  await assert.rejects(s.confirm(r),error('review_invalid_expired_or_used'));assert.equal(s.patches.length,1);
 }
});

test('native owner review uses the same exact planner patch and cannot consume a connector review',async()=>{
 const s=await setup(),g={...s.g,grantRevision:'n'.repeat(43),status:{...s.g.status,provider:'native',accountMode:'owner'}};
 const recheck=async()=>g,c={type:'add_task',title:'Native fixture',date:day};
 const p=await s.service.preview(g,c,recheck);assert.equal(s.patches.length,0);
 await assert.rejects(s.confirm(p),error('review_invalid_expired_or_used'));
 await assert.rejects(s.service.preview({...g,status:{...g.status,accountMode:'confirmed'}},c,recheck),error('insufficient_write_permission'));
 assert.equal((await s.service.confirm(g,{reviewId:p.reviewId,command:p.command,confirmed:true},recheck)).state,'saved');
 assert.equal(s.patches.length,1);assert.ok(s.patches[0].mask[0].startsWith('data.todoItems.'));
});
