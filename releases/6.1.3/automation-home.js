// Read-only, reduced status for the authenticated user's Home briefing.
// The existing automation callable returns private drafts; never persist or
// send their content to the editor. Only enabled kinds and validated dates.
const KINDS=['workout','meals','focus'];
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const iso=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function reduceAutomationSnapshot(v){
 if(v?.mode!=='automations-v1'||!Number.isSafeInteger(v.revision)||v.revision<0||!v.config||!v.runs||KINDS.some(k=>typeof v.config[k]?.enabled!=='boolean'))return null;
 const enabled=KINDS.filter(k=>v.config[k].enabled),ready=[];
 for(const kind of enabled){
  const run=v.runs[kind];if(run?.status!=='ready'||!iso(run.key))continue;
  if(kind==='focus'){if(Array.isArray(run.items)&&run.items.length)ready.push({kind,date:run.key,end:run.key});continue}
  const c=run.command;if(!c||!iso(c.date))continue;
  if(kind==='workout'&&c.type==='plan_workout'&&c.mode==='create'&&c.date===run.key)ready.push({kind,date:c.date,end:c.date});
  if(kind==='meals'&&c.type==='plan_meals'&&c.date===run.key)ready.push({kind,date:c.date,end:c.date});
  if(kind==='meals'&&c.type==='plan_weekly_meals'&&c.mode==='fill'&&c.date===shift(run.key,1)&&c.end===shift(c.date,6))ready.push({kind,date:c.date,end:c.end});
 }
 return validAutomationSummary({revision:v.revision,enabled,ready});
}
export function validAutomationSummary(v){
 if(!exact(v,['revision','enabled','ready'])||!Number.isSafeInteger(v.revision)||v.revision<0||!Array.isArray(v.enabled)||v.enabled.length>3||new Set(v.enabled).size!==v.enabled.length||v.enabled.some(k=>!KINDS.includes(k))||!Array.isArray(v.ready)||v.ready.length>3||new Set(v.ready.map(r=>r?.kind)).size!==v.ready.length)return null;
 if(v.revision===0&&(v.enabled.length||v.ready.length))return null;
 for(const r of v.ready)if(!exact(r,['kind','date','end'])||!v.enabled.includes(r.kind)||!iso(r.date)||!iso(r.end)||!(r.end===r.date||r.kind==='meals'&&r.end===shift(r.date,6)))return null;
 return {revision:v.revision,enabled:KINDS.filter(k=>v.enabled.includes(k)),ready:KINDS.flatMap(k=>v.ready.filter(r=>r.kind===k).map(r=>({kind:k,date:r.date,end:r.end})))};
}
const dayKey=t=>{const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const MIN_INTERVAL=2*3600000,EMPTY_INTERVAL=7*86400000,MAX_DAILY=2;
const empty=()=>({version:1,day:'',attempts:0,attemptAt:0,checkedAt:0,summary:null,dismissed:false});
export function createHomeAutomation({current,storage,loadCall,post,now=()=>Date.now()}){
 const sessions=new WeakMap(),key=r=>'basecamp.home-automations.v1:'+encodeURIComponent(r.uid);
 const live=r=>!!r?.ready&&!r.broken&&current(r);
 const get=r=>{let s=sessions.get(r);if(!s){s={epoch:0,inFlight:false,last:'',memory:null};sessions.set(r,s)}return s};
 function load(r){
  const s=get(r),time=now();
  try{const v=JSON.parse(storage.getItem(key(r))||'null');
   if(v?.version===1&&typeof v.day==='string'&&(!v.day||iso(v.day))&&Number.isInteger(v.attempts)&&v.attempts>=0&&v.attempts<=MAX_DAILY&&Number.isFinite(v.attemptAt)&&v.attemptAt>=0&&v.attemptAt<=time&&Number.isFinite(v.checkedAt)&&v.checkedAt>=0&&v.checkedAt<=time&&typeof v.dismissed==='boolean'){
    const summary=validAutomationSummary(v.summary);
    return {...empty(),day:v.day,attempts:v.attempts,attemptAt:v.attemptAt,checkedAt:summary?v.checkedAt:0,summary,dismissed:v.dismissed};
   }
  }catch{}
  return s.memory||empty();
 }
 function save(r,v){get(r).memory=v;try{const raw=JSON.stringify(v);storage.setItem(key(r),raw);return storage.getItem(key(r))===raw}catch{return false}}
 function emit(r,v){
  if(!live(r))return;
  const summary=v.checkedAt&&now()-v.checkedAt<EMPTY_INTERVAL?v.summary:null;
  const msg={type:'automation-home-state',checkedAt:summary?v.checkedAt:0,summary,dismissed:v.dismissed};
  const sig=JSON.stringify(msg),s=get(r);if(s.last!==sig){s.last=sig;post(r,msg)}
 }
 async function sync(r){
  if(!live(r))return;
  const s=get(r),v=load(r),time=now(),day=dayKey(time);emit(r,v);
  if(r.offline||s.inFlight||v.attemptAt&&time-v.attemptAt<MIN_INTERVAL||v.summary&&!v.summary.enabled.length&&time-v.checkedAt<EMPTY_INTERVAL)return;
  const attempts=v.day===day?v.attempts:0;
  if(attempts>=MAX_DAILY)return;
  const reserved={...v,day,attempts:attempts+1,attemptAt:time};
  // Refuse automatic requests without a durable reservation; closing and
  // reopening an app must not consume the shared review quota repeatedly.
  if(!save(r,reserved))return;
  s.inFlight=true;const epoch=s.epoch;
  try{
   const call=await loadCall();if(!live(r)||s.epoch!==epoch)return;
   const response=await call({op:'get'});if(!live(r)||s.epoch!==epoch)return;
   const summary=validAutomationSummary(reduceAutomationSnapshot(response?.data));
   if(!summary)throw Error('Unavailable');
   accept(r,summary);
  }catch{if(live(r)&&s.epoch===epoch){const latest=load(r),next={...latest,checkedAt:0,summary:null};save(r,next);emit(r,next)}}
  finally{s.inFlight=false}
 }
 function accept(r,value){
  if(!live(r))return false;
  const summary=validAutomationSummary(value);if(!summary)return false;
  const v=load(r);if(v.summary&&summary.revision<v.summary.revision)return false;
  const s=get(r);s.epoch++;
  const next={...v,checkedAt:now(),summary};save(r,next);emit(r,next);return true;
 }
 function dismiss(r){if(!live(r))return;const next={...load(r),dismissed:true};save(r,next);emit(r,next)}
 function forget(r){if(!r)return;const s=get(r);s.epoch++;s.last='';s.memory=null;try{storage.removeItem(key(r))}catch{}}
 return {sync,accept,dismiss,forget};
}
