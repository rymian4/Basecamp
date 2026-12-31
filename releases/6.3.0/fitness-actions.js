// Executes inside the planner. Reuse the same workout, tracking and scheduling
// rules as the editors. Parsing never saves the draft or touches the DOM.
export function bcFitness(api){
 const today=api.date;
 const need=(ok,msg)=>{if(!ok)throw Error(msg)};
 const unit=u=>/^k/i.test(u)?'kg':'lb';
 const changed='Your workout changed. Review the new plan first.';
 function logAt(date){
  const log=homeWorkoutFor(state,date);
  need(log&&!isNonWorkoutDay(log),'Open or plan a workout for '+date+' first.');
  need(homeWorkoutStats(log).status!=='finished','Reopen the finished workout to edit it.');
  return log;
 }
 function exerciseAt(date,id){
  const log=logAt(date),ex=log.exercises.find(e=>e.id===id);
  need(ex&&!ex.skipped,'Select an active exercise first.');
  return {log,ex};
 }
 function resize(ex,n,records){
  need(n>=1&&n<=20&&Number.isInteger(n),'Use 1–20 sets.');
  need(!Object.entries(records||{}).some(([i,r])=>Number(i)>=n&&b53142HasActual([r])),'A recorded set would be hidden. Keep all logged sets.');
  const result={...ex,sets:n,completionMode:'sets'};
  if(Array.isArray(ex.setTargets))result.setTargets=Array.from({length:n},(_,i)=>ex.setTargets[i]??null);
  return result;
 }
 function sameName(ex,identity){
  const key=a643IdentityKey(ex.name,identity);
  return e=>a643IdentityKey(e.name,identity)===key;
 }
 function progress(text,ex,log,date){
  const m=text.match(/^(?:next time )?(?:add|increase|raise|bump(?: up)?)\s+(?:(?:the |my )?(?:load|weight)\s+)?(?:by )?(\d+(?:\.\d+)?)\s*(pounds?|lbs?|kgs?|kilograms?)(?: (?:next time|next session|next workout))?$/i);
  if(!m)return null;
  need(a641Fields(ex).includes('weight'),'Choose an exercise that tracks weight.');
  const amount=a6411WeightToLb(Number(m[1]),unit(m[2]));
  need(amount>0&&amount<=10000,'Choose a positive weight increase.');
  const match=sameName(ex,a643IdentityIndex()),after=/\bnext\b/i.test(text);
  let target=ex,targetDay=date;
  if(after){
   target=null;
   for(const d of Object.keys(state.workoutLogs||{}).sort()){
    if(d<=date||d<today())continue;
    const entry=homeWorkoutFor(state,d);
    if(!entry||homeWorkoutStats(entry).status!=='planned')continue;
    const hits=entry.exercises.filter(match);
    if(!hits.length)continue;
    need(hits.length===1&&a641Fields(hits[0]).includes('weight'),'Choose the specific exercise in the next workout.');
    targetDay=d;target=hits[0];break;
   }
  }
  const n=Number(target?.sets||ex.sets),records=log.sets?.[ex.id]||[];
  const weights=Array.from({length:ex.sets},(_,i)=>records[i]?.weight??getSetTarget(ex,i)?.weightLb);
  const fallback=weights.filter(Number.isFinite).at(-1);
  let count=0;
  const next=Array.from({length:n},(_,i)=>{
   const current=getSetTarget(target||ex,i);
   if(!after&&b53142HasActual([records[i]]))return current||null;
   const base=weights[i]??current?.weightLb??fallback;
   need(Number.isFinite(base)&&base+amount<=10000,'Log a weight or set a target first.');
   count++;
   return {reps:current?.reps??null,weightLb:base+amount};
  });
  need(count,'All sets are logged. Try “Increase by 5 lb next time”.');
  const loads=next.map(t=>t?.weightLb!=null?a6411WeightLabel(t.weightLb):'—').join(', ');
  if(!target){
   // A visible session note doubles as a hint in the next matching set logger.
   const note='Next session · '+ex.name+' · '+loads;
   need(!String(log.notes||'').includes(note),'That next-session note already exists.');
   return [{label:'Next session · '+ex.name,detail:'No matching workout scheduled. Save a target note for your next set logger · '+loads,apply(){
    const entry=exerciseAt(date,ex.id);
    entry.log.notes=[entry.log.notes,note].filter(Boolean).join('\n');
   }}];
  }
  return [{label:'Update targets · '+target.name+' · '+targetDay,detail:loads,apply(){
   const current=exerciseAt(targetDay,target.id);
   need(current.ex.sets===n&&(!after||homeWorkoutStats(current.log).status==='planned'),changed);
   current.ex.setTargets=normalizeSetTargets(next,n);
  }}];
 }
 function nextHint(){
  if(!setLogContext)return;
  const {id,date}=setLogContext,ex=homeWorkoutFor(state,date)?.exercises.find(e=>e.id===id);
  if(!ex||getSetTarget(ex,setLogContext.index)?.weightLb!=null)return;
  const match=sameName(ex,a643IdentityIndex());
  for(const d of Object.keys(state.workoutLogs||{}).sort().reverse()){
   if(d>=date)continue;
   const log=homeWorkoutFor(state,d),prev=log?.exercises.find(match);
   if(!prev)continue;
   const prefix='Next session · '+prev.name+' · ';
   const line=String(log.notes||'').split('\n').reverse().find(l=>l.startsWith(prefix));
   if(line){
    const el=document.getElementById('set-log-target');
    if(!el.textContent.includes('Suggested from '+d))el.textContent+=' · Suggested from '+d+' · '+line.slice(prefix.length);
   }
   break;
  }
 }
 function swap(text,log,ex,date){
  const m=text.match(/^(?:swap|replace|switch) (?:this(?: exercise)? |it )?(?:for |with |to )?(?:a |an )?(.+)$/i);
  if(!m)return null;
  need(flSwapAllowed(log,ex),'Keep recorded sets. Add the alternative as a new exercise instead.');
  const source=b53142ExerciseKey(ex.name);
  let name=m[1],tracking='';
  if(/^(?:dumbbell|db)(?:s| alternative| version| variation| option)?$/i.test(name)){
   const alt=[
    [/incline.*(?:press|fly)/,'Incline dumbbell bench press'],[/bench press|chest press|push[ -]?ups?/,'Dumbbell bench press'],
    [/overhead press|shoulder press|military press/,'Dumbbell shoulder press'],[/tricep|pushdown|skull crush/,'Dumbbell triceps extension'],
    [/row\b|pull[ -]?ups?|pulldown/,'One-arm dumbbell row'],[/lateral raise/,'Dumbbell lateral raise'],
    [/leg curl|deadlift|good morning/,'Dumbbell Romanian deadlift'],[/curl/,'Dumbbell curl'],
    [/lunge|split squat/,'Dumbbell reverse lunge'],[/squat|leg press/,'Dumbbell goblet squat'],
    [/fly|flies/,'Dumbbell fly'],[/shrug/,'Dumbbell shrug'],[/calf raise/,'Dumbbell calf raise']
   ].find(([re])=>re.test(source));
   need(alt,'Name the specific dumbbell exercise for this swap.');
   name=alt[1];tracking='weight_reps';
  }
  const identity=a643IdentityIndex(flExCatalog());
  name=a643CanonicalName(name,identity);
  need(name.length&&name.length<=120&&!sameName(ex,identity)({name}),'Choose a different exercise.');
  tracking=tracking||a642LibraryType(a643CatalogMatch(name,identity)||{name,block:workoutSection(ex)});
  need(a643TrackingFamily(tracking)===a643TrackingFamily(a64TrackingType(ex)),'Use Swap Exercise to choose a new tracking method.');
  return [{label:ex.name+' → '+name,detail:date+' · '+ex.sets+' × '+ex.reps+' · reset load targets',apply(){
   const current=exerciseAt(date,ex.id);
   need(flSwapAllowed(current.log,current.ex),changed);
   current.log.exercises[current.log.exercises.indexOf(current.ex)]={id:demoUUID(),name,block:workoutSection(ex),sectionExplicit:true,superset:a6427Label(ex),trackingType:tracking,completionMode:a6422Mode(ex),sets:ex.sets,reps:ex.reps,rest:ex.rest};
   delete current.log.sets?.[ex.id];
  }}];
 }
 function actuals(text,date,ex,log,index){
  need(date<=today(),'Only planned changes can be made to future workouts.');
  const fields=a641Fields(ex),records=log.sets?.[ex.id]||[];
  const clean=text.replace(/^(?:i )?(?:just )?(?:did|completed|log|lifted|finished) /i,'').replace(/,?\s+and\s+/gi,', ').replace(/\s+reps?$/i,'');
  const weighted=clean.match(/^(\d+(?:\.\d+)?)\s*(pounds?|lbs?|kg|kgs|kilograms?)\s*(?:for|x|×|at|,|:)\s*(.+)$/i);
  const load=weighted?{weightUnit:unit(weighted[2]),weight:a6411WeightToLb(Number(weighted[1]),unit(weighted[2]))}:{};
  if(weighted)need(fields.includes('weight')&&load.weight<=10000,'Check the load or tracking type for this exercise.');
  let values=(weighted?.[3]||clean);
  const same=values.match(/^(\d+)\s*(?:sets? of|x|×)\s*(\d+)$/i);
  if(same&&Number(same[1])>0&&Number(same[1])<=20)values=Array(Number(same[1])).fill(same[2]).join(',');
  const timed=values.match(/^(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|sec(?:ond)?s?)$/i);
  let rows;
  if(timed&&fields.includes('durationSeconds')){
   const seconds=Math.round(Number(timed[1])*(/^m/i.test(timed[2])?60:1));
   need(seconds>0&&seconds<=86400,'Enter a time of up to 24 hours.');
   rows=[{done:true,...load,durationSeconds:seconds}];
  }else{
   need(fields.includes('actualReps')&&/^\d+(?:\s*[,/]\s*\d+)*$/.test(values),'Try “50 lb for 12, 10 and 8 reps” or “Add another set”.');
   rows=values.split(/[,/]/).map(Number).map(reps=>{
    need(reps>0&&reps<=10000,'Enter positive whole reps for each set.');
    return {done:true,...load,actualReps:reps};
   });
  }
  const available=Array.from({length:ex.sets},(_,i)=>i).filter(i=>i>=(index??0)&&!b53142HasActual([records[i]]));
  need(available.length>=rows.length,'Only '+available.length+' unlogged sets remain here. Add a set first or edit actuals manually.');
  const slots=available.slice(0,rows.length);
  return [{label:'Log '+ex.name+' · '+date,detail:rows.map((row,i)=>'Set '+(slots[i]+1)+' · '+a641ActualLabel(row)).join(' / '),apply(){
   const current=exerciseAt(date,ex.id);
   current.log.sets??={};
   const next=current.log.sets[ex.id]??=[];
   need(slots.every(i=>i<current.ex.sets&&!b53142HasActual([next[i]])),changed);
   slots.forEach((i,j)=>next[i]=rows[j]);
  }}];
 }
 function exercise(text,ctx){
  const {date,id,index}=ctx,{ex,log}=exerciseAt(date,id),records=log.sets?.[id]||[];
  const add=text.match(/^(?:add|give me) (?:an? |another |one |one more |(\d+) (?:more )?)?sets?$/i);
  const set=text.match(/^(?:change|set|make|update)(?: this| it)?(?: to)? (\d+) sets?$/i);
  if(add||set){
   const n=set?Number(set[1]):Number(ex.sets)+Number(add[1]||1);
   resize(ex,n,records);
   return [{label:ex.name+' · '+ex.sets+' → '+n+' sets',detail:date+' · retain all recorded sets',apply(){
    const current=exerciseAt(date,id);
    need(current.ex.sets===ex.sets,changed);
    Object.assign(current.ex,resize(current.ex,n,current.log.sets?.[id]));
   }}];
  }
  return progress(text,ex,log,date)||swap(text,log,ex,date)||actuals(text,date,ex,log,index);
 }
 function rest(date){
  const reason=a610Protected(state,date,today(),workoutTimer.running);
  need(!reason,reason);
  need(!a610Occupied(state,date),'This day already has a plan. Move the workout first.');
  state.trainingRestDays={...state.trainingRestDays,[date]:{createdAt:new Date().toISOString()}};
  if(isUntouchedTemplate(state.workoutLogs?.[date],date,state))delete state.workoutLogs[date];
 }
 function schedule(from,to,withRest=false){
  const check=()=>{
   const patch=a610MovePatch(state,from,to,today(),workoutTimer.running);
   need(!withRest||!patch.workoutLogs[from],'There is a workout on '+to+'. Choose an open day or ask for a swap.');
   return patch;
  };
  const result=check(),a=a610Slot(state,from),b=a610Slot(state,to);
  const leftRest=withRest||!!result.trainingRestDays[from];
  const signature=JSON.stringify([a,b]);
  return {label:a610SlotTitle(a)+' · '+from+' → '+to,detail:result.workoutLogs[from]?'Swap with '+a610SlotTitle(b):leftRest?'Planned rest on '+from:'Leave '+from+' open',apply(){
   need(JSON.stringify([a610Slot(state,from),a610Slot(state,to)])===signature,changed);
   const next=check();
   Object.assign(state,next);
   if(withRest&&!next.trainingRestDays[from])rest(from);
  },after(){bcTrainResetDate(from);bcTrainResetDate(to)}};
 }
 function travel(start,end){
  const out=[];
  if(workoutTimer.running||!a610DateAllowed(start,today())||!a610DateAllowed(end,today())||end<start)return out;
  let dest=end;
  for(let d=start;d<=end;d=mealShift(d,1)){
   const {reason,slot}=a610FindMovable(state,d,today(),false);
   if(reason)continue;
   if(slot.status==='empty')out.push({label:'Planned rest · '+d,detail:'No workout scheduled',apply:()=>rest(d)});
   if(slot.status!=='planned')continue;
   do{dest=mealShift(dest,1)}while(a610DateAllowed(dest,today())&&a610Occupied(state,dest));
   if(a610DateAllowed(dest,today()))out.push(schedule(d,dest,true));
  }
  return out;
 }
 function shorten(date,mins){
  need(mins>=5&&mins<=180,'Choose a time between 5 and 180 minutes.');
  const log=logAt(date),reason=a610Protected(state,date,today(),workoutTimer.running);
  need(!reason,reason);
  const original=JSON.stringify(log.exercises),list=log.exercises.map(e=>({...e})),limit=mins*60;
  // Count timed work, estimate 40 seconds for an untimed set, rest between
  // sets and a 15-second transition between exercises. Keep groups together.
  const span=s=>{const m=String(s||'').match(/^(\d+)(?:[-–](\d+))?\s*(minutes?|mins?|m|seconds?|secs?|s)\b/i);return m?Number(m[2]||m[1])*(/^m/i.test(m[3])?60:1):0};
  const total=()=>list.reduce((sum,e)=>e.sets?sum+(span(e.reps)||40)*e.sets+(span(e.rest)||0)*(e.sets-1)+15:sum,0);
  need(total()>limit,'The current workout already fits that estimate.');
  const units=a6427Units(list,workoutSection),warm=u=>['Warmup','Activation','MobilityWork','Cooldown'].includes(u.block);
  const order=units.slice().reverse().sort((a,b)=>Number(warm(a))-Number(warm(b)));
  for(let floor=2;floor>=1;floor--){
   for(let step=0;step<20;step++){
    let reduced=false;
    for(const unit of order){
     if(total()<=limit)break;
     const group=unit.indices.map(i=>list[i]);
     if(!group.every(e=>e.sets>floor))continue;
     group.forEach(e=>Object.assign(e,resize(e,e.sets-1)));
     reduced=true;
    }
    if(!reduced)break;
   }
   for(const u of order)for(const i of u.indices){
    const e=list[i],elapsed=span(e.reps),min=warm(u)?180:120;
    if(total()<=limit||elapsed<=min||!/^\d+(?:[-–]\d+)?\s*(?:minutes?|mins?|m)$/i.test(e.reps))continue;
    e.reps=Math.max(min/60,Math.floor((elapsed-(total()-limit)/e.sets)/60))+' min';
   }
  }
  const dropped=[];
  for(const u of order){
   if(total()<=limit)break;
   if(warm(u)||units.filter(g=>!warm(g)&&list[g.indices[0]].sets).length<=1)continue;
   for(const i of u.indices){dropped.push(list[i].name);list[i].sets=0}
  }
  need(total()<=limit,'That is too short to keep the warm-up and a main movement. Try a longer session.');
  const kept=list.filter(e=>e.sets);
  const changes=list.flatMap((e,i)=>e.sets&&(e.sets!==log.exercises[i].sets||e.reps!==log.exercises[i].reps)?[e.name+' '+e.sets+' × '+e.reps]:[]);
  return [{label:'Shorten '+date+' · about '+Math.ceil(total()/60)+' min',detail:[changes.join(', '),dropped.length?'Remove '+dropped.join(', '):'', 'Estimated with 40 sec per untimed set.'].filter(Boolean).join(' · '),apply(){
   const active=logAt(date);
   need(!a610Protected(state,date,today(),workoutTimer.running)&&JSON.stringify(active.exercises)===original,changed);
   active.exercises=kept;
  }}];
 }
 function namedExercise(text,date,ctx){
  const m=text.match(/^(?:i )?(?:just )?(did|completed|finished|log|want|add|plan) (?:to do )?(?:(\d+)\s*(?:sets? of|x|×)\s*)?(\d+)\s*(minutes?|mins?|seconds?|secs?|reps?)?\s+(?:of )?(.+)$/i);
  if(!m)return null;
  const raw=m[5].replace(/^jump[ -]?rope(?: swings?| jumps?)?$/i,'Jump rope');
  const known=/\b(?:jump rope|push[ -]?ups?|pull[ -]?ups?|crunches|leg raises|bike|cycling|running|treadmill|planks?|squats?|curls?|press|burpees?|lunges?|sit[ -]?ups?|elliptical|rowing|deadlifts?)\b/i.test(raw);
  if(!known&&!m[2]&&ctx.kind==='home')return null;
  need(raw.length<=120&&!/\d|\b(?:and|with|at|miles?|lbs?|kg)\b/i.test(raw),'Enter one exercise at a time.');
  const name=raw[0].toUpperCase()+raw.slice(1),done=/^(?:did|completed|finished|log)$/i.test(m[1]),n=Number(m[2]||1),amount=Number(m[3]);
  need((!done||date<=today())&&n>=1&&n<=20&&amount>0&&amount<=10000,'Check the date, number of sets and reps.');
  const seconds=/^(?:min|sec)/i.test(m[4])?amount*(/^m/i.test(m[4])?60:1):0;
  need(seconds<=86400,'Enter at most 24 hours.');
  const log=logAt(date),matches=log.exercises.filter(sameName({name},a643IdentityIndex()));
  need(matches.length<=1,'Open the specific exercise to log these sets.');
  const existing=matches[0];
  const block=existing?workoutSection(existing):/jump rope|treadmill|bike|cycling|running|elliptical|rowing/i.test(name)?'Cardio':/plank|leg raise|crunch/i.test(name)?'Core':'Lift';
  const reps=seconds?amount+(/^m/i.test(m[4])?' min':' sec'):String(amount);
  if(existing&&done){
   const fields=a641Fields(existing);
   need(!existing.skipped&&fields.includes(seconds?'durationSeconds':'actualReps'),'Verify this exercise’s tracking method first.');
   const rows=log.sets?.[existing.id]||[],slots=Array.from({length:existing.sets},(_,i)=>i).filter(i=>!b53142HasActual([rows[i]])).slice(0,n);
   need(slots.length===n,'Add more sets to this exercise before logging them.');
   return [{label:'Log '+name+' · '+date,detail:n+' × '+reps+' · sets '+slots.map(i=>i+1).join(', '),apply(){
    const entry=exerciseAt(date,existing.id);
    entry.log.sets??={};const arr=entry.log.sets[existing.id]??=[];
    need(slots.every(i=>i<entry.ex.sets&&!b53142HasActual([arr[i]])),changed);
    for(const i of slots)arr[i]=seconds?{done:true,durationSeconds:seconds}:{done:true,actualReps:amount};
   }}];
  }
  need(!existing,'This exercise is already planned. Edit it using the pencil.');
  return [{label:(done?'Log ':'Add ')+name+' · '+date,detail:WORKOUT_SECTION_LABELS[block]+' · '+n+' × '+reps,apply(){
   const current=logAt(date);
   need(!current.exercises.some(sameName({name},a643IdentityIndex())),changed);
   const ex={id:demoUUID(),name,block,sets:n,reps,rest:WORKOUT_ADD_DEFAULTS[block]?.rest||'—',sectionExplicit:true,completionMode:'sets'};
   ex.trackingType=seconds?'duration':a642Default(ex)==='weight_reps'?'weight_reps':'reps';
   insertExerciseAtBlockEnd(current,ex,block);
   if(done){current.sets??={};current.sets[ex.id]=Array.from({length:n},()=>seconds?{done:true,durationSeconds:seconds}:{done:true,actualReps:amount})}
  }}];
 }
 function parse(text,ctx){
  if(!['exercise','training','home'].includes(ctx.kind))return null;
  text=text.replace(/’/g,"'").replace(/[.!]$/,'').trim().replace(/\s+/g,' ');
  if(ctx.kind==='exercise')return exercise(text,ctx);
  const relevant=ctx.kind==='training'||/\b(?:workout|gym|training|rest day|session)\b/i.test(text);
  const normalized=text.replace(/'s\b/g,'');
  const resolve=(value,fallback)=>api.day(value,api.stripDay(value)!==value.trim()?today():fallback);
  const move=normalized.match(/^(?:move|shift|reschedule|swap) (.+?) (?:to|with|onto|for) (.+?)(?:,? and (?:make|leave|plan) (.+))?$/i);
  if(relevant&&move){
   const from=resolve(move[1],ctx.date||today());
   need(api.stripDay(move[2]).trim()===''&&api.stripDay(move[1]).replace(/\b(?:my|this|the|a|from|workout|session|training|rest|day)\b/gi,'').trim()==='','Choose the workout day and destination.');
   const dest=api.day(move[2],today());
   if(move[3])need(/\brest\b/i.test(move[3])&&resolve(move[3],from)===from,'Specify rest on the original workout day.');
   return [schedule(from,dest,!!move[3])];
  }
  if(!relevant&&!/^(?:i )?(?:just )?(?:did|completed|finished|log|want|add|plan) (?:to do )?\d/i.test(text))return null;
  const date=resolve(normalized,ctx.date||today());
  if(relevant&&/\brest day\b/i.test(normalized)&&/^(make|plan|schedule|add|set)\b/i.test(normalized)){
   const reason=a610Protected(state,date,today(),workoutTimer.running);
   need(!reason,reason);
   need(!a610Occupied(state,date),'Move the existing session before planning rest.');
   return [{label:'Plan a rest day · '+date,apply(){rest(date)}}];
  }
  const duration=normalized.match(/\b(\d+)\s*(?:minutes?|mins?)\b/i);
  if(relevant&&duration&&!/\b(?:not|don't|never|skip|avoid)\b/i.test(normalized)&&/\b(?:shorten|trim|cut|condense|only have|only got|fit|reduce|limit)\b/i.test(normalized))return shorten(date,Number(duration[1]));
  return namedExercise(api.stripDay(normalized).trim(),date,ctx);
 }
 function mount(){
  const el=s=>document.querySelector(s);
  function trackDirty(selector){
   const form=el(selector);
   let dirty=false;
   form?.addEventListener('input',e=>{if(e.target.matches('input,select,textarea'))dirty=true});
   form?.closest('dialog')?.addEventListener('close',()=>{dirty=false});
   return ()=>dirty;
  }
  const edited=trackDirty('#exercise-editor-form'),logged=trackDirty('#set-log-form');
  api.attach(el('#exercise-editor-form .exercise-editor-fields'),()=>({kind:'exercise',date:exerciseEditorContext?.date,id:exerciseEditorContext?.id,dirty:edited(),close:closeExerciseEditor}),'Add another set or swap for dumbbells');
  api.attach(el('#set-log-target'),()=>({kind:'exercise',date:setLogContext?.date,id:setLogContext?.id,index:setLogContext?.index,dirty:logged(),close:closeSetLog}),'50 lb for 12, 10 and 8 reps');
  api.attach(el('#a610-plan-content'),()=>({kind:'training'}),'Move tomorrow’s workout to Saturday');
  api.attach(el('#a610-today-meta'),()=>({kind:'training',date:workoutDate,dirty:[...document.querySelectorAll('.workout-add-area:not([hidden]) .add-exercise-name,.workout-add-area:not([hidden]) .bc-quick input')].some(input=>input.value.trim())}),'Shorten this workout to 25 minutes');
  const dialog=el('#set-log-dialog');
  if(dialog)new MutationObserver(()=>{if(dialog.open)nextHint()}).observe(dialog,{attributes:true,attributeFilter:['open']});
 }
 return {parse,mount,travel};
}
