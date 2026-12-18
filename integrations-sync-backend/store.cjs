'use strict';
const {GateError}=require('./guard.cjs');
const fail=(code,message)=>{throw new GateError(code,message)};
const opts={timeout:8000};
const numeric=x=>/^[1-9][0-9]{0,15}$/.test(String(x));
const idOf=name=>String(name||'').split('/').at(-1);
const destroyed=state=>state===3||state==='DESTROYED';
const conflict=()=>fail('aborted','Connection changed. Check its current status before trying again.');
function createStore({client,parent}){
 const versionName=id=>parent+'/versions/'+id;
 async function meta(){
  const [secret]=await client.getSecret({name:parent},opts);
  const aliases=secret.versionAliases||{};
  if(!secret.etag||Object.keys(aliases).some(k=>k!=='active')||(aliases.active!=null&&!numeric(aliases.active)))fail('failed-precondition','Connection storage is not configured.');
  return {etag:secret.etag,revision:aliases.active==null?'0':String(aliases.active)}
 }
 async function read(){
  const m=await meta();
  if(m.revision==='0')return {...m,record:null};
  const [result]=await client.accessSecretVersion({name:versionName(m.revision)},opts);
  const raw=result?.payload?.data;if(!raw||raw.length>65536)fail('failed-precondition','Connection storage is unavailable.');
  let record;try{record=JSON.parse(Buffer.from(raw).toString('utf8'))}catch{fail('failed-precondition','Connection storage is unavailable.')}
  return {...m,record}
 }
 async function versions(){
  // Bounded metadata only. Never fetch inactive secret payloads.
  const [items,next]=await client.listSecretVersions({parent,pageSize:1000},{...opts,autoPaginate:false});
  if(next||!Array.isArray(items)||items.length>1000)fail('resource-exhausted','Connection storage requires maintenance.');
  return items.filter(v=>!destroyed(v.state)).map(v=>idOf(v.name)).filter(numeric)
 }
 async function cleanupPending(active){return (await versions()).some(v=>v!==active)}
 async function destroyInactive(ids,active){
  let pending=false;
  for(const id of ids){
   if(id===active)continue;
   try{
    // A stale process must never destroy the active version.
    if((await meta()).revision===id){pending=true;continue}
    await client.destroySecretVersion({name:versionName(id)},opts)
   }catch{pending=true}
  }
  return pending
 }
 async function write(expected,record){
  const previous=await meta();if(previous.revision!==expected)conflict();
  const prior=await versions();
  const [added]=await client.addSecretVersion({parent,payload:{data:Buffer.from(JSON.stringify(record),'utf8')}},opts);
  const revision=idOf(added?.name);if(!numeric(revision))fail('unavailable','Connection storage is temporarily unavailable.');
  try{
   await client.updateSecret({secret:{name:parent,etag:previous.etag,versionAliases:{active:revision}},updateMask:{paths:['version_aliases']}},opts)
  }catch(error){
   // A timed-out update may actually have committed. Read the alias before deciding.
   const current=await meta();
   if(current.revision!==revision){
    // Definitive precondition failure: this staged version cannot become active.
    if(error?.code===9||error?.code===400||error?.code===10)await destroyInactive([revision],current.revision);
    conflict()
   }
  }
  const cleanupPending=await destroyInactive(prior,revision);
  return {revision,record,cleanupPending}
 }
 return {read,write,meta,cleanupPending}
}
module.exports={createStore};
