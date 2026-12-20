import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createActionService} from './planner-actions.mjs';
import {fixture,owner} from './test-fixture.mjs';
const day='2026-12-19',path='projects/basecamp-app-beta/databases/(default)/documents/users/'+owner.uid+'/planner/main',version='2026-12-19T14:00:00.123456Z';
const enc=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(enc)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,enc(x)]))}};
const row=(id,name,qty='',checked=false)=>enc({id,name,qty,checked,category:'Other'});
const err=code=>e=>e?.code===code;
async function setup(){
 const f=fixture(),link=await f.connectExpanded('chatgpt'),grant=await f.oauth.access(link.tokens.access_token);
 const first=row('a','Apples','3',false),second=row('b','Rice','1 bag',true);second.mapValue.fields.unknown={timestampValue:'2026-01-01T00:00:00Z'};
 const raw={arrayValue:{values:[first,second]}},patches=[],gets=[];
 const task={id:'t',title:'Fixture task',type:'task',date:day,listId:'builtin-todos',priority:'normal',time:'10:00',notes:'preserve me'};
 const data={todoItems:{t:task},todoCompletions:{},habitMissed:{},recurringCompletionDays:{}};
 let failure;
 const actions=createActionService({ownerUid:owner.uid,store:f.store,getToken:async()=> 'fixture',clock:()=>Date.parse(day+'T19:00:00Z'),fetchImpl:async(url,o)=>{
  assert.equal(url.pathname,'/v1/'+path);
  if(o.method==='GET'){const mask=url.searchParams.getAll('mask.fieldPaths');gets.push(mask);return Response.json({name:path,updateTime:version,fields:{data:mask.includes('data.groceries')?{mapValue:{fields:{groceries:raw}}}:enc(data)}})}
  assert.equal(o.method,'PATCH');assert.equal(url.searchParams.get('currentDocument.updateTime'),version);patches.push({mask:url.searchParams.getAll('updateMask.fieldPaths'),body:JSON.parse(o.body)});if(failure)return new Response('',{status:failure});return Response.json({name:path,updateTime:'2026-12-19T19:00:01Z'});
 }});
 const recheck=()=>f.oauth.access(link.tokens.access_token),preview=c=>actions.preview(grant,c,recheck),confirm=(p,over={})=>actions.confirm(grant,{reviewId:p.reviewId,command:p.command,confirmed:true,...over},recheck);
 return {f,link,grant,raw,patches,gets,data,actions,recheck,preview,confirm,fail:v=>failure=v};
}
test('grocery read is explicitly scoped, bounded, filtered and omits IDs or unknown fields',async()=>{
 const s=await setup(),open=await s.actions.readGroceries(s.grant,'open',s.recheck);
 assert.deepEqual(open.items,[{name:'Apples',quantity:'3',category:'Other',checked:false}]);assert.deepEqual([open.total,open.open,open.checked],[2,1,1]);
 assert.deepEqual(s.gets,[['data.groceries']]);assert.equal(s.patches.length,0);
 await assert.rejects(s.actions.readGroceries({...s.grant,groceryScope:false},'all',s.recheck),err('insufficient_write_permission'));
 assert.equal(s.gets.length,1);
});
test('four grocery actions preserve raw neighboring Firestore values and order, and only update grocery array',async()=>{
 for(const [command,index,field,value] of [[{type:'add_grocery',name:'Milk',quantity:'2 cartons'},2,'name',{stringValue:'Milk'}],[{type:'check_grocery',name:'Apples'},0,'checked',{booleanValue:true}],[{type:'uncheck_grocery',name:'Rice'},1,'checked',{booleanValue:false}],[{type:'set_grocery_quantity',name:'Apples',quantity:'5'},0,'qty',{stringValue:'5'}]]){
  const s=await setup(),p=await s.preview(command);assert.equal(p.state,'review_required');assert.equal(s.patches.length,0);assert.doesNotMatch(JSON.stringify(p),/fixture-owner|unknown|timestampValue/);
  await s.confirm(p);const patch=s.patches[0];assert.deepEqual(patch.mask,['data.groceries','updatedAt']);
  const values=patch.body.fields.data.mapValue.fields.groceries.arrayValue.values;assert.deepEqual(values[index].mapValue.fields[field],value);
  for(let i=0;i<s.raw.arrayValue.values.length;i++)if(i!==index)assert.deepEqual(values[i],s.raw.arrayValue.values[i]);
  if(index<2){const expected=structuredClone(s.raw.arrayValue.values[index]);expected.mapValue.fields[field]=value;assert.deepEqual(values[index],expected);}
  else assert.equal(values[2].mapValue.fields.checked.booleanValue,false);
  await assert.rejects(s.confirm(p),err('review_invalid_expired_or_used'));assert.equal(s.patches.length,1);
 }
});
test('grocery rejects ambiguous, duplicate, unknown, no-op, malformed and injected commands; concurrent array edits fail',async()=>{
 const s=await setup();
 for(const c of [{type:'add_grocery',name:'APPLES'},{type:'check_grocery',name:'Rice'},{type:'check_grocery',name:'Absent'},{type:'set_grocery_quantity',name:'Rice',quantity:'1 bag'}])await assert.rejects(s.preview(c));
 await assert.rejects(s.preview({type:'add_grocery',name:'Milk',path:'other'}));assert.equal(s.patches.length,0);
 const t=await setup(),p=await t.preview({type:'check_grocery',name:'Apples'});t.raw.arrayValue.values.push(row('c','Another item'));await assert.rejects(t.confirm(p),err('planner_changed_review_again'));assert.equal(t.patches.length,0);
 const x=await setup();x.raw.arrayValue.values.push(row('c','apples'));await assert.rejects(x.preview({type:'check_grocery',name:'Apples'}),err('no_unique_grocery'));
 const malformed=await setup();malformed.raw.arrayValue.values[0].mapValue.fields.checked={stringValue:'false'};await assert.rejects(malformed.preview({type:'check_grocery',name:'Apples'}),err('unsupported_groceries'));
});
test('expanded edits change exactly one native field or completion marker; title and date exact; no unrelated changes',async()=>{
 for(const [command,mask,value] of [[{type:'rename_task',title:'Fixture task',date:day,newTitle:'New title'},'data.todoItems.`t`.title','New title'],[{type:'reschedule_task',title:'Fixture task',date:day,newDate:'2026-12-20'},'data.todoItems.`t`.date','2026-12-20'],[{type:'set_task_priority',title:'Fixture task',date:day,priority:'high'},'data.todoItems.`t`.priority','high'],[{type:'reopen_task',title:'Fixture task',date:day},'data.todoCompletions.`t|'+day+'`',null]]){
  const s=await setup();if(value===null)s.data.todoCompletions['t|'+day]=day+'T18:00:00Z';
  const p=await s.preview(command);assert.equal(s.patches.length,0);assert.ok(p.preview.previous);assert.ok(p.preview.next);
  await s.confirm(p);const patch=s.patches[0];assert.deepEqual(patch.mask,[mask,'updatedAt']);
  if(value===null)assert.deepEqual(Object.keys(patch.body.fields),['updatedAt']);
  else {const item=patch.body.fields.data.mapValue.fields.todoItems.mapValue.fields.t.mapValue.fields;assert.equal(Object.keys(item).length,1);assert.equal(Object.values(item)[0].stringValue,value)}
 }
});
test('legacy Life grant cannot expand, edited completed items and stale proof fail; revocation blocks grocery commit',async()=>{
 const s=await setup(),c={type:'rename_task',title:'Fixture task',date:day,newTitle:'New'};
 await assert.rejects(s.actions.preview({...s.grant,status:{...s.grant.status,expandedTaskActions:false}},c,s.recheck),err('insufficient_write_permission'));assert.equal(s.gets.length,0);
 const p=await s.preview(c);s.data.todoItems.t.notes='changed';await assert.rejects(s.confirm(p),err('planner_changed_review_again'));assert.equal(s.patches.length,0);
 s.data.todoCompletions['t|'+day]=day+'T18:00:00Z';await assert.rejects(s.preview(c),err('already_recorded'));
 const t=await setup(),r=await t.preview({type:'add_grocery',name:'Milk'}),grant=(await t.f.oauth.status(owner))[0];await t.f.oauth.editPermissions(owner,{provider:'chatgpt',categories:grant.categories,expectedRevision:grant.permissionRevision,approved:true,consentVersion:3,writeGroceries:false,expandedConsentVersion:1});await assert.rejects(t.confirm(r));assert.equal(t.patches.length,0);
});
