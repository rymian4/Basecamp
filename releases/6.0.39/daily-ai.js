// Home briefings use exactly the existing reviewed-context callable contract.
// No raw client planner records, chat history, or arbitrary questions are accepted here.
const DAILY=['fitness','nutrition','activity','life','goals'];
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function homeBriefingPlan(access,day){
 if(access?.enabled!==true||!Array.isArray(access.scopes)||!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!Number.isFinite(Date.parse(day+'T00:00:00Z')))return null;
 const scopes=DAILY.filter(s=>access.scopes.includes(s));if(!scopes.length)return null;
 if(scopes.includes('fitness')&&access.scopes.includes('performance_goals'))scopes.push('performance_goals');
 if(scopes.some(s=>s!=='goals')&&access.scopes.includes('profile'))scopes.push('profile');
 const question='Write my short Basecamp briefing for '+day+' in 35–65 words, plain text. Based only on reviewed records, mention one supported recent win (if any), today’s most useful priority and a brief encouraging next step. Prioritize explicitly dated or overdue commitments and respect intentional rest; distinguish planned work from recorded progress. Use actual configured goals only when relevant. Do not recommend extra exercise, meal restriction, or completing every item at once. Never invent data.'+(scopes.includes('profile')?' Use relevant setup preferences, not private body statistics.':'')+' No medical or restrictive dieting advice. No changes, no action claims.';
 return {scopes,date:shift(day,-6),endDate:day,...(scopes.some(s=>s==='profile'||s==='performance_goals')?{lookup:question}:{}),question};
}
export async function generateHomeBriefing(plan,calls,guard){
 if(!guard())return null;
 const {question,...selection}=plan,first=await calls.preview({...selection,review:true});
 if(!guard())return null;
 const data=first?.data,contexts=data?.contexts;
 if(data?.mode!=='context-review-only'||data.date!==plan.date||data.endDate!==plan.endDate||!Array.isArray(contexts)||contexts.length!==plan.scopes.length||contexts.some((v,i)=>v?.scope!==plan.scopes[i]||v.context?.date!==plan.date||v.context?.endDate!==plan.endDate||!Array.isArray(v.context.rows)||!Array.isArray(v.context.limitations)||!/^[a-f0-9]{64}$/.test(v.digest)))throw Error('Briefing context unavailable');
 const digests=Object.fromEntries(contexts.map(c=>[c.scope,c.digest]));
 const result=await calls.context({...selection,digests,consent:'context-chat-v1',messages:[{role:'user',text:question}]});
 if(!guard())return null;
 if(result?.data?.mode!=='live-contextual'||typeof result.data.text!=='string'||!result.data.text.trim())throw Error('Briefing unavailable');
 const text=result.data.text.trim().replace(/\s+/g,' ');
 return text.length<=600?text:text.slice(0,597).trimEnd()+'…';
}
export function createHomeAI({current,access,loadCalls,storage,now=()=>new Date(),post,openAccess}){
 const sessions=new WeakMap();
 const key=r=>'basecamp.home-ai.v1:'+encodeURIComponent(r.uid);
 const enabled=r=>r.base?.preferences?.basecampNotifications?.morningAI===true&&r.desired?.preferences?.basecampNotifications?.morningAI!==false;
 const valid=r=>!!r?.ready&&!r.broken&&current(r);
 const meta=r=>{const t=now(),date=dayKey(t),plan=homeBriefingPlan(access(r.uid),date);return {date,plan,signature:plan?.scopes.join('|')||'',morning:t.getHours()<12}};
 const get=r=>{let s=sessions.get(r);if(!s){s={date:'',signature:'',status:'available',text:'',epoch:0,inFlight:false,source:''};sessions.set(r,s)}return s};
 function erase(r){try{storage.removeItem(key(r))}catch{}}
 function read(r,m){
  try{const raw=storage.getItem(key(r));if(!raw)return null;const v=JSON.parse(raw);
   if(v?.date!==m.date||v.signature!==m.signature||!['attempted','ready'].includes(v.status)||v.status==='ready'&&(typeof v.text!=='string'||!v.text||v.text.length>600)){erase(r);return null}
   return v;
  }catch{return null}
 }
 function store(r,m,status,text=''){try{const data=JSON.stringify({date:m.date,signature:m.signature,status,...(status==='ready'?{text}:{})});storage.setItem(key(r),data);return storage.getItem(key(r))===data}catch{return false}}
 function emit(r,s){if(valid(r))post(r,{type:'ai-briefing-state',date:s.date,status:s.status,text:s.status==='ready'?s.text:''})}
 function reconcile(r){const s=get(r),m=meta(r);
  if(s.date!==m.date||s.signature!==m.signature||s.source==='auto'&&!enabled(r)){
   s.epoch++;s.date=m.date;s.signature=m.signature;s.status=m.plan?'available':'access';s.text='';s.source='';
  }
  if(!enabled(r)||!m.plan)erase(r);
  else if(s.status==='available'){const cached=read(r,m);if(cached?.status==='ready'){s.status='ready';s.text=cached.text;s.source='auto'}}
  return {s,m};
 }
 async function run(r,manual){
  if(!valid(r))return;const {s,m}=reconcile(r);
  if(!m.plan){emit(r,s);if(manual)await openAccess(r);return}
  if(s.inFlight||s.status==='ready'){emit(r,s);return}
  if(!manual){
   if(!enabled(r)||!m.morning||read(r,m)||!store(r,m,'attempted')){emit(r,s);return}
  }
  s.inFlight=true;s.status='loading';s.source=manual?'manual':'auto';s.text='';const epoch=s.epoch;
  const guard=()=>valid(r)&&s.epoch===epoch&&meta(r).date===m.date&&meta(r).signature===m.signature&&(manual||enabled(r));
  emit(r,s);
  try{
   const calls=await loadCalls();if(!guard())return;
   const text=await generateHomeBriefing(m.plan,calls,guard);
   if(!text||!guard())return;
   s.status='ready';s.text=text;if(enabled(r))store(r,m,'ready',text);
  }catch{if(guard()){s.status='error';s.text=''}}
  finally{
   s.inFlight=false;
   if(valid(r)){if(!guard()){s.epoch++;s.date='';reconcile(r)}emit(r,s)}
  }
 }
 function sync(r){if(!valid(r))return;const {s,m}=reconcile(r);if(enabled(r)&&m.morning&&s.status==='available'&&!s.inFlight)void run(r,false);else emit(r,s)}
 function invalidate(r){if(!valid(r))return;const s=get(r),m=meta(r);if(s.signature===m.signature&&s.date===m.date){sync(r);return}s.epoch++;s.date='';s.text='';erase(r);reconcile(r);emit(r,s)}
 return {sync,request:r=>run(r,true),invalidate,forget:r=>{if(r){const s=get(r);s.epoch++;erase(r)}}};
}
