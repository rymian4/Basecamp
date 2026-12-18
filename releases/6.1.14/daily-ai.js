// Home briefings use exactly the existing reviewed-context callable contract.
// No raw client planner records, chat history, or arbitrary questions are accepted here.
const DAILY=['fitness','nutrition','activity','life','goals'];
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const homeBriefingPhase=hour=>hour<12?'morning':hour<18?'midday':'evening';
const PHASES=['morning','midday','evening'];
export function homeBriefingPlan(access,day,phase='morning'){
 if(!PHASES.includes(phase))return null;
 if(access?.enabled!==true||!Array.isArray(access.scopes)||!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)return null;
 const scopes=DAILY.filter(s=>access.scopes.includes(s));if(!scopes.length)return null;
 if(scopes.includes('fitness')&&access.scopes.includes('performance_goals'))scopes.push('performance_goals');
 if(scopes.some(s=>s!=='goals')&&access.scopes.includes('profile'))scopes.push('profile');
 const prompt={morning:'mention one supported recent win (if any), today’s most useful priority and a brief encouraging next step.',midday:'give a midday check-in: acknowledge one recorded accomplishment if present, and suggest one realistic next step based on today’s remaining scheduled commitments. Do not assume missing records imply failure.',evening:'give an evening recap: acknowledge actual recorded progress today, respect intentional rest, and suggest one calm way to close the day. Do not infer tomorrow’s schedule from these records.'}[phase];
 const question='Write my short Basecamp '+(phase==='morning'?'briefing':phase+' briefing')+' for '+day+' in 35–65 words, plain text. Based only on reviewed records, '+prompt+' Prioritize explicitly dated or overdue commitments and respect intentional rest; distinguish planned work from recorded progress. Use actual configured goals only when relevant. Offer one concrete, optional next step tied to an actual record, or a simple way to get started if records are sparse. Do not repeat a list of reminders. Do not recommend extra exercise, meal restriction, or completing every item at once. Never invent data.'+(scopes.includes('profile')?' Use relevant setup preferences, not private body statistics.':'')+' No medical or restrictive dieting advice. No changes, no action claims.';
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
 const key=(r,phase)=>'basecamp.home-ai.v1:'+encodeURIComponent(r.uid)+(phase==='morning'?'':':'+phase);
 const enabled=(r,phase)=>r.base?.preferences?.basecampNotifications?.[phase+'AI']===true&&r.desired?.preferences?.basecampNotifications?.[phase+'AI']!==false;
 const valid=r=>!!r?.ready&&!r.broken&&current(r);
 const minute=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
 function autoTime(r,t){
  const p=r.base?.preferences?.basecampNotifications||{},v=r.desired?.preferences?.basecampNotifications||p;
  const m=t.getHours()*60+t.getMinutes(),start=minute(v.dailyStart)??0,a=minute(v.quietStart)??1320,b=minute(v.quietEnd)??360;
  return m>=start&&!(v.quiet===true&&a!==b&&(a<b?m>=a&&m<b:m>=a||m<b));
 }
 const meta=r=>{const t=now(),date=dayKey(t),phase=homeBriefingPhase(t.getHours()),plan=homeBriefingPlan(access(r.uid),date,phase);return {date,phase,plan,signature:plan?.scopes.join('|')||'',autoTime:autoTime(r,t)}};
 const get=r=>{let s=sessions.get(r);if(!s){s={date:'',phase:'',signature:'',status:'available',text:'',epoch:0,inFlight:false,source:'',last:''};sessions.set(r,s)}return s};
 function erase(r,phase){try{storage.removeItem(key(r,phase))}catch{}}
 function read(r,m,phase=m.phase){
  try{const raw=storage.getItem(key(r,phase));if(!raw)return null;const v=JSON.parse(raw);
   if(v?.date!==m.date||v.signature!==m.signature||!['attempted','ready'].includes(v.status)||v.status==='ready'&&(typeof v.text!=='string'||!v.text||v.text.length>600)){erase(r,phase);return null}
   return v;
  }catch{return null}
 }
 function store(r,m,status,text=''){try{const data=JSON.stringify({date:m.date,signature:m.signature,status,...(status==='ready'?{text}:{})});storage.setItem(key(r,m.phase),data);return storage.getItem(key(r,m.phase))===data}catch{return false}}
 function emit(r,s){if(!valid(r))return;const msg={type:'ai-briefing-state',date:s.date,phase:s.phase,status:s.status,text:s.status==='ready'?s.text:''},signature=JSON.stringify(msg);if(s.last!==signature){s.last=signature;post(r,msg)}}
 function reconcile(r){const s=get(r),m=meta(r);
  if(s.date!==m.date||s.phase!==m.phase||s.signature!==m.signature||s.source==='auto'&&!enabled(r,m.phase)){
   s.epoch++;s.date=m.date;s.phase=m.phase;s.signature=m.signature;s.status=m.plan?'available':'access';s.text='';s.source='';
  }
  for(const phase of PHASES){if(!enabled(r,phase)||!m.plan)erase(r,phase);else read(r,m,phase)}
  if(enabled(r,m.phase)&&m.plan&&s.status==='available'){const cached=read(r,m);if(cached?.status==='ready'){s.status='ready';s.text=cached.text;s.source='auto'}}
  return {s,m};
 }
 async function run(r,manual,refresh=false){
  if(!valid(r))return;const {s,m}=reconcile(r);
  if(!m.plan){emit(r,s);if(manual)await openAccess(r);return}
  if(r.offline){if(s.status!=='ready'&&!s.inFlight){s.status='offline';s.text=''}emit(r,s);return}
  if(s.status==='offline')s.status='available';
  if(s.inFlight||s.status==='ready'&&!refresh||refresh&&s.status!=='ready'){emit(r,s);return}
  if(!manual){
   if(!enabled(r,m.phase)||!m.autoTime||read(r,m)||!store(r,m,'attempted')){emit(r,s);return}
  }
  s.inFlight=true;s.status='loading';s.source=manual?'manual':'auto';s.text='';const epoch=s.epoch;
  const guard=()=>{if(!valid(r)||r.offline||s.epoch!==epoch)return false;const live=meta(r);return live.date===m.date&&live.phase===m.phase&&live.signature===m.signature&&(manual||enabled(r,m.phase)&&live.autoTime)};
  emit(r,s);
  try{
   const calls=await loadCalls();if(!guard())return;
   const text=await generateHomeBriefing(m.plan,calls,guard);
   if(!text||!guard())return;
   s.status='ready';s.text=text;if(enabled(r,m.phase))store(r,m,'ready',text);
  }catch{if(guard()){s.status='error';s.text=''}}
  finally{
   s.inFlight=false;
   if(valid(r)){if(!guard()){s.epoch++;s.date='';reconcile(r);if(r.offline&&s.status==='available')s.status='offline'}emit(r,s)}
  }
 }
 function sync(r){if(!valid(r))return;const {s,m}=reconcile(r);if(r.offline){if(m.plan&&!s.inFlight&&s.status!=='ready'){s.status='offline';s.text=''}emit(r,s);return}if(s.status==='offline')s.status='available';if(enabled(r,m.phase)&&m.autoTime&&s.status==='available'&&!s.inFlight)void run(r,false);else emit(r,s)}
 function invalidate(r){if(!valid(r))return;const s=get(r),m=meta(r);if(s.signature===m.signature&&s.date===m.date&&s.phase===m.phase){sync(r);return}s.epoch++;s.date='';s.text='';reconcile(r);emit(r,s);sync(r)}
 return {sync,request:r=>run(r,true),refresh:r=>run(r,true,true),invalidate,forget:r=>{if(r){const s=get(r);s.epoch++;s.date='';s.text='';s.last='';for(const phase of PHASES)erase(r,phase)}}};
}
