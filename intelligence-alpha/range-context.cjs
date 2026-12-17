'use strict';
const {GuardError}=require('./alpha-guard.cjs');
const {SCOPES,buildContext}=require('./awareness-provider.cjs');
const DAY=86400000,MAX_DAYS=31,MAX_ROWS=55,MAX_CHARS=16000;
function ordinal(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;
 const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/DAY:NaN;
}
function days(date,endDate,now=Date.now()){
 const a=ordinal(date),b=ordinal(endDate),today=ordinal(new Date(now).toISOString().slice(0,10));
 // One day of UTC/local calendar tolerance. Client limits are slightly narrower.
 if(!Number.isFinite(a)||!Number.isFinite(b)||a> b||b-a+1>MAX_DAYS||a<today-91||b>today+15)throw new GuardError('invalid-argument','Choose up to 31 days within the past 90 days or next two weeks.');
 return Array.from({length:b-a+1},(_,i)=>new Date((a+i)*DAY).toISOString().slice(0,10));
}
function rounded(n){return Number(n.toFixed(1));}
function rangeContext(planner,scope,date,endDate){
 if(!Object.hasOwn(SCOPES,scope))throw new GuardError('invalid-argument','Choose a supported category.');
 const dates=days(date,endDate),daily=dates.map(d=>buildContext(planner,scope,d));
 let limited=false;const rows=[],summary=[],notes=new Set(daily.flatMap(c=>c.limitations));
 function push(target,label,value){const s=String(value),max=target===rows?Math.min(650,Math.floor(11000/dates.length)):650;if(s.length>max)limited=true;target.push({label,value:s.length>max?s.slice(0,max-1)+'…':s});}
 if(dates.length===1)return {...daily[0],endDate};
 if(scope==='fitness'){
  const counts={finished:0,'in progress':0,planned:0,rest:0,activity:0,unknown:0};let checked=0,sets=0;const exercise=new Map();
  for(const c of daily){
   const workout=c.rows.find(r=>r.label==='Saved workout'),setRow=c.rows.find(r=>r.label==='Sets');
   const status=workout?.value.split(' · ').at(-1);counts[Object.hasOwn(counts,status)?status:'unknown']++;
   const pair=setRow?.value.match(/^(\d+)\/(\d+) checked$/);if(pair){checked+=Number(pair[1]);sets+=Number(pair[2]);}
   push(rows,c.date,[workout?.value||c.rows[0]?.value,setRow?.value].filter(Boolean).join(' · '));
   if(!workout)continue;
   for(const r of c.rows.slice(2)){
    // The existing single-day reducer emits actual performance for checked sets only.
    const marks=r.value.match(/set \d+: .+$/)?.[0];if(!marks)continue;
    const key=r.label;if(!exercise.has(key))exercise.set(key,{n:0,first:null,last:null});
    const e=exercise.get(key),v=c.date+' '+marks;e.n++;e.first??=v;e.last=v;
   }
  }
  push(summary,'Workout count',Object.entries(counts).map(([k,v])=>v+' '+k).join(' · '));push(summary,'Saved checkmarks',checked+'/'+sets+' checked sets (includes planned sessions in denominator)');
  const tracked=[...exercise].sort((a,b)=>b[1].n-a[1].n||a[0].localeCompare(b[0]));
  for(const [name,e] of tracked.slice(0,12))push(summary,name+' — recorded sets',e.n+' appearances · first '+e.first+(e.n>1?' · latest '+e.last:''));
  if(tracked.length>12)limited=true;
  notes.add('Progress examples compare earliest and latest available checked sets for up to 12 exercise names; they are not necessarily comparable prescriptions. Unknown dates are not missed sessions.');
 }else if(scope==='nutrition'){
  let logged=0,saved=0,loggedDays=0;const totals={};
  for(const c of daily){
   const pair=c.rows[0]?.value.match(/^(\d+) logged \/ (\d+) saved$/);if(pair){logged+=Number(pair[1]);saved+=Number(pair[2]);if(Number(pair[1]))loggedDays++;}
   const macro=c.rows.find(r=>r.label.startsWith('Logged nutrition'));
   if(macro)for(const match of macro.value.matchAll(/(\d+(?:\.\d+)?) (kcal|g protein|g carbs|g fat) \((\d+)\/(\d+) logged meals with values\)/g)){
    const t=totals[match[2]]??={sum:0,known:0};t.sum+=Number(match[1]);t.known+=Number(match[3]);
   }
   push(rows,c.date,c.rows.map(r=>r.label+': '+r.value).join(' | '));
  }
  push(summary,'Meal logging',logged+' logged / '+saved+' saved meals · '+loggedDays+' days with at least one log');
  if(Object.keys(totals).length)push(summary,'Recorded logged totals',Object.entries(totals).map(([k,v])=>rounded(v.sum)+' '+k+' from '+v.known+'/'+logged+' logged meals').join(' · '));
  notes.add('Totals sum only recorded nutrition on logged meals; plans and missing nutrition are not intake. Long daily meal lists may be shortened.');
 }else if(scope==='activity'){
  const totals={};for(const c of daily){
   const values=c.rows.slice(0,3);for(const r of values){const m=r.value.match(/^(\d+(?:\.\d+)?) (steps|min|mi)$/);if(!m)continue;const t=totals[r.label]??={sum:0,n:0,unit:m[2]};t.sum+=Number(m[1]);t.n++;}
   push(rows,c.date,values.map(r=>r.label+': '+r.value).join(' · '));
  }
  for(const [label,t] of Object.entries(totals))push(summary,label,rounded(t.sum)+' '+t.unit+' total · '+rounded(t.sum/t.n)+' average on '+t.n+'/'+dates.length+' days with readings');
  summary.push(...daily.at(-1).rows.slice(3));notes.add('Averages include only days with readings, not zeros for missing dates. Goals are current settings.');
 }else if(scope==='life'){
  const tasks=new Map();let done=0,missed=0,pending=0;
  for(const c of daily){let d=0,m=0,p=0;for(const r of c.rows){if(r.value.startsWith('Habit · ')){if(r.value.endsWith(' · done'))d++;else if(r.value.endsWith(' · missed'))m++;else p++;}else if(/^(Task|Recurring task) · /.test(r.value))tasks.set(r.label+'\0'+r.value,r);}
   done+=d;missed+=m;pending+=p;push(rows,c.date,d+' done · '+m+' marked missed · '+p+' pending habits');}
  push(summary,'Visible habit records',done+' done · '+missed+' marked missed · '+pending+' pending');
  for(const r of [...tasks.values()].sort((a,b)=>a.value.localeCompare(b.value)||a.label.localeCompare(b.label)).slice(0,20))push(summary,r.label,r.value);
  if(tasks.size>20)limited=true;
  notes.add('Task status is current, not reconstructed history. Habits not marked done or missed, including future habits, are pending—not failures. Counts include only visible records; daily detail may be limited.');
 }else if(scope==='goals'){
  summary.push(...daily[0].rows);notes.add('These are current saved goal settings, not past goal values. Compare against separate authorized activity, life or fitness data if supplied.');
 }
 let result=[...summary,...rows];if(result.length>MAX_ROWS){result=result.slice(0,MAX_ROWS);limited=true;}
 const make=()=>({schema:'basecamp-awareness-range-v1',category:SCOPES[scope].label,date,endDate,rows:result,limitations:[...notes,...(limited?['Some details were shortened to keep this date range bounded.']:[])]});
 let context=make();while(JSON.stringify(context).length>MAX_CHARS&&result.length){result=result.slice(0,-1);limited=true;context=make();}
 return context;
}
module.exports={days,rangeContext,MAX_DAYS,MAX_CHARS};
