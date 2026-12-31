// This runs after polishFitness. A suggestion is temporary UI state. An accepted
// change uses the existing per-set targets on this dated workout only.
export function adaptFitness(editor){
 const once=(before,after)=>{
  if(editor.split(before).length!==2)throw Error('Unexpected active workout source near '+before.slice(0,70));
  editor=editor.replace(before,()=>after);
 };
 function adaptiveControls(){
  let bcAdaptive632=null;
  function bcAdaptivePrescription(ex,index){
   const fields=a641Fields(ex),target=getSetTarget(ex,index);
   const text=String(target?.reps??ex.reps??'').trim();
   const reps=fields.includes('actualReps')&&text.match(/^(\d{1,5})(?:\s*[-–—]\s*(\d{1,5}))?(?:\s*reps?)?$/i);
   const duration=fields.includes('durationSeconds')&&bc632Targets(ex,index).durationSeconds;
   const weight=fields.includes('weight')&&Number.isFinite(target?.weightLb)?target.weightLb:null;
   if(duration)return {metric:'durationSeconds',min:duration,max:duration,weight};
   if(!reps||+reps[1]<1||+(reps[2]||reps[1])<+reps[1]||+(reps[2]||reps[1])>10000)return null;
   return {metric:'actualReps',min:+reps[1],max:+(reps[2]||reps[1]),weight};
  }
  function bcAdaptiveText(p){
   const value=p.metric==='durationSeconds'?a641Duration(p.min):(p.min===p.max?p.min:p.min+'–'+p.max)+(p.max===1?' rep':' reps');
   return (p.weight==null?'':a6411WeightLabel(p.weight)+' × ')+value;
  }
  function bcAdaptivePlan(log,ex,index){
   const n=Number(ex?.sets);
   if(!log||log.finishedAt||log.status==='finished'||log.dayType||!ex||ex.skipped||!ex.id||
      !Number.isInteger(n)||n<2||n>100||!Number.isInteger(index)||index<0||index>=n-1||
      !Array.isArray(log.exercises)||log.exercises.filter(e=>e?.id===ex.id).length!==1)return null;
   const rows=log.sets?.[ex.id],record=rows?.[index];
   if(record?.done!==true)return null;
   try{normalizeSetTargets(ex.setTargets,n)}catch{return null}
   const planned=bcAdaptivePrescription(ex,index);
   if(!planned)return null;
   const actual=record[planned.metric];
   if(actual!=null&&(!Number.isInteger(actual)||actual<=0||actual>(planned.metric==='durationSeconds'?86400:10000)))return null;
   const load=record.weight,hasLoad=planned.weight!=null&&Number.isFinite(load)&&load>0&&load<=10000;
   if(!hasLoad&&actual==null)return null;
   // Respect ramps, drop sets, saved but unchecked actuals and any other partial
   // records. A later logged set makes this a correction, not a live suggestion.
   const indices=[];
   for(let i=index+1;i<n;i++){
    if(rows?.[i]?.done)return null;
    if(b53142HasActual([rows?.[i]])||JSON.stringify(bcAdaptivePrescription(ex,i))!==JSON.stringify(planned))break;
    indices.push(i);
   }
   if(!indices.length)return null;
   const less=actual!=null&&actual<planned.min;
   const lighter=hasLoad&&load<planned.weight-0.005&&a6411WeightLabel(load)!==a6411WeightLabel(planned.weight);
   // Lowering an assistance setting can make a movement harder.
   const reduceWeight=lighter&&!/assist|counterweight|counterbalance/i.test(ex.name||'');
   const adjust=less||reduceWeight;
   const next={...planned};
   if(less)next.min=next.max=actual;
   if(reduceWeight)next.weight=load;
   const label=indices.length===1?'Set '+(indices[0]+1):'Sets '+(indices[0]+1)+'–'+(indices.at(-1)+1);
   const facts=[];
   if(actual!=null){
    const value=planned.metric==='durationSeconds'?a641Duration(actual):String(actual);
    const goal=bcAdaptiveText({...planned,weight:null});
    facts.push(value+' of '+goal);
   }
   if(hasLoad&&a6411WeightLabel(load)!==a6411WeightLabel(planned.weight))facts.push(a6411WeightLabel(load)+' vs '+a6411WeightLabel(planned.weight));
   if(!facts.length)return null;
   const reason='Set '+(index+1)+' · '+facts.join(' · ');
   if(!adjust)return {reason,detail:label+' stay'+(indices.length===1?'s':'')+' at '+bcAdaptiveText(planned)+'.'};
   const targets=Array.from({length:n},(_,i)=>ex.setTargets?.[i]??null);
   for(const i of indices){
    const target={...targets[i]};
    if(less)target.reps=planned.metric==='durationSeconds'?actual+' sec':actual;
    if(reduceWeight)target.weightLb=load;
    targets[i]={weightLb:null,reps:null,...target};
   }
   normalizeSetTargets(targets,n);
   return {reason,detail:label+' → '+bcAdaptiveText(next),targets};
  }
  function bcAdaptiveObserve(date,id,index){
   bcAdaptive632=null;
   if(date!==workoutDate||date!==localDate()||(!bcTrainActiveDates.has(date)&&!workoutTimer.running))return;
   const log=getWorkoutLog(),ex=log?.exercises.find(e=>e.id===id);
   const proposal=bcAdaptivePlan(log,ex,index);
   // Only surface a decision. On-target and above-target sets stay quiet.
   if(!proposal?.targets)return;
   const offer={date,id,proposal,signature:JSON.stringify([ex,log.sets[id]])};
   bcAdaptive632=offer;
   requestAnimationFrame(()=>{
    if(bcAdaptive632!==offer||offer.applied||document.getElementById('workouts').hidden||document.getElementById('set-log-dialog')?.open)return;
    const card=document.getElementById('bc-active-adjust');
    if(!card||!card.getClientRects().length)return;
    // Usually already sticky. An open timer or a compact phone can push the
    // row below the scroll pane. Reveal it without centering a different set.
    const focus=document.getElementById('b53-workout-focus');
    const bottom=bcScrollViewport()?.getBoundingClientRect().bottom??innerHeight;
    const top=document.querySelector('.hub-header')?.getBoundingClientRect().bottom||0;
    if(card.getBoundingClientRect().bottom>bottom-6||focus.getBoundingClientRect().top<top-1)
     focus.scrollIntoView({block:'nearest',behavior:'instant'});
   });
  }
  function bcAdaptiveCurrent(log,ex){
   const c=bcAdaptive632;
   if(!c||!ex||c.id!==ex.id)return false;
   if(c.date!==workoutDate||c.date!==localDate()||!log||log.status==='finished'||log.finishedAt||log.dayType||
      ex.skipped||log.exercises.filter(e=>e.id===c.id).length!==1||c.signature!==JSON.stringify([ex,log.sets?.[c.id]])){
    bcAdaptive632=null;return false;
   }
   return true;
  }
  function bcAdaptiveFocus(log,next){
   const c=bcAdaptive632;
   if(!c)return '';
   const ex=log?.exercises?.find(e=>e.id===c.id);
   if(!next||!ex){bcAdaptive632=null;return ''}
   // After a superset rotates, make it explicit which exercise would change.
   return bcAdaptiveCard(log,ex,next.ex.id!==ex.id);
  }
  function bcAdaptiveCard(log,ex,rotated=false){
   if(!bcAdaptiveCurrent(log,ex))return '';
   const c=bcAdaptive632,p=c.proposal;
   const button=(label,action,primary=false)=>'<button type="button" class="'+(primary?'primary':'')+'" data-adjust="'+action+'" onclick="bcAdaptiveChoose(this)">'+label+'</button>';
   const buttons=c.applied?button('Undo','undo'):button('Keep plan','keep')+button('Apply','apply',true);
   const subject=rotated?'<strong>'+esc(ex.name)+'</strong>':'';
   return '<aside id="bc-active-adjust" class="no-print" aria-label="Workout targets"><div aria-live="polite">'+
    subject+'<small>'+(c.applied?'Updated for today':esc(p.reason))+'</small>'+
    '<div>'+esc(p.detail)+'</div></div><div class="bc-adjust-actions">'+buttons+'</div></aside>';
  }
  function bcAdaptiveChoose(button){
   const c=bcAdaptive632;
   if(!c||!button.isConnected||!document.getElementById('workouts').classList.contains('bc-workout-active'))return;
   const log=getWorkoutLog(),ex=log?.exercises.find(e=>e.id===c.id);
   if(!bcAdaptiveCurrent(log,ex)){bcAdaptive632=null;renderWorkouts();return}
   const action=button.dataset.adjust;
   if(action==='keep'){bcAdaptive632=null;button.closest('aside').remove();return}
   if(action==='apply'&&!c.applied&&c.proposal.targets){
    c.hadTargets=Object.hasOwn(ex,'setTargets');c.original=ex.setTargets;
    ex.setTargets=c.proposal.targets;c.applied=true;
    c.signature=JSON.stringify([ex,log.sets[ex.id]]);
   }else if(action==='undo'&&c.applied){
    if(c.hadTargets)ex.setTargets=c.original;else delete ex.setTargets;
    bcAdaptive632=null;
   }else return;
   save(true);renderWorkouts();renderWorkoutHistory();
  }
  // Show the actual series after accepting a change instead of a stale "3 × 10".
  function bcAdaptiveSeries(ex){
   if(!Array.isArray(ex.setTargets)||!ex.setTargets.some(t=>t?.reps!=null&&String(t.reps)!==String(ex.reps)))return '';
   const values=ex.setTargets.map(t=>String(t?.reps??ex.reps??'').trim());
   return values.length<=6&&values.every(v=>/^\d+(?:\s*[-–]\s*\d+)?$/.test(v))?
    values.join(' / ')+' reps':ex.sets+' sets · individual targets';
  }
 }
 const controls=adaptiveControls.toString();
 once('function renderPerformanceSet(log,ex,i){',controls.slice(controls.indexOf('{')+1,controls.lastIndexOf('}'))+'\nfunction renderPerformanceSet(log,ex,i){');
 once('record.done=true;log.sets[ex.id][index]=record;\n save();closeSetLog();','record.done=true;log.sets[ex.id][index]=record;\n save();closeSetLog();if(!wasDone)bcAdaptiveObserve(workoutDate,ex.id,index);');
 once('b5313AfterSet(wasFocus&&!wasDone);','if(!bcAdaptive632)b5313AfterSet(wasFocus&&!wasDone);');
 once("log.sets[id][index][field]=value;if(field==='done'&&value===false)", "if(field==='done'&&value===true)bcAdaptive632=null;log.sets[id][index][field]=value;if(field==='done'&&value===false)");
 once('slots.forEach((i,j)=>next[i]=rows[j]);\n  }}];','slots.forEach((i,j)=>next[i]=rows[j]);\n  },after(){bcAdaptiveObserve(date,ex.id,slots.at(-1))}}];');
 once('for(const i of slots)arr[i]=seconds?{done:true,durationSeconds:seconds}:{done:true,actualReps:amount};\n   }}];','for(const i of slots)arr[i]=seconds?{done:true,durationSeconds:seconds}:{done:true,actualReps:amount};\n   },after(){bcAdaptiveObserve(date,existing.id,slots.at(-1))}}];');
 once('if(!sameDate){manuallyExpandedExercises.clear();','if(!sameDate){bcAdaptive632=null;manuallyExpandedExercises.clear();');
 once("'+bc632FocusAction(next)+'</div>'","'+bc632FocusAction(next)+'</div>'+bcAdaptiveFocus(log,next)");
 once('${singleCompletion?esc(displayReps):`${ex.sets} × ${esc(displayReps)}`}', '${singleCompletion?esc(displayReps):esc(bcAdaptiveSeries(ex)||ex.sets+" × "+displayReps)}');
 once("const prescription=(single?'':count+' '+(count===1?'set':'sets')+(reps?' × ':''))+reps;", "const prescription=bcAdaptiveSeries(ex)||(single?'':count+' '+(count===1?'set':'sets')+(reps?' × ':''))+reps;");
 once("const target=ex.reps?('Target: '+(single?'':n+' × ')+ex.reps):'';", "const target=ex.reps?('Target: '+(bcAdaptiveSeries(ex)||(single?'':n+' × ')+ex.reps)):'';");
 once('</head>',`<style id="bc-active-fitness">
#planner-content #workouts:not(.bc-workout-active) #bc-active-adjust{display:none}
#planner-content #workouts #b53-workout-focus:not([hidden]):has(>#bc-active-adjust){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 8px;scroll-margin-block:6px}
#planner-content #workouts #bc-active-adjust{grid-column:1/-1;min-width:0;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin:0;padding:7px 8px;background:var(--accent-soft);border:1px solid var(--accent-border);border-radius:10px;color:var(--ink);font-size:14px;font-weight:650;line-height:1.3;overflow-wrap:anywhere}
#planner-content #workouts #bc-active-adjust>div:first-child{min-width:0;flex:1 1 160px}
#planner-content #workouts #bc-active-adjust small,#planner-content #workouts #bc-active-adjust strong{display:block;font-size:12px;font-weight:550;color:var(--accent-text);margin-bottom:2px}
#planner-content #workouts #bc-active-adjust strong{font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #workouts #bc-active-adjust .bc-adjust-actions{display:flex;gap:6px;flex:1 1 175px;min-width:0}
#planner-content #workouts #bc-active-adjust .bc-adjust-actions:has(>button:only-child){flex:0 1 72px}
#planner-content #workouts #bc-active-adjust button{min-height:44px;min-width:0;flex:1;padding:7px 9px;line-height:1.2;font-size:14px;white-space:nowrap;margin:0;border:1px solid var(--accent-border);box-shadow:none;background:var(--surface);color:var(--accent-text)}
#planner-content #workouts #bc-active-adjust button.primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
@media(max-height:500px){#planner-content #workouts #b53-workout-focus:not([hidden]):has(>#bc-active-adjust){position:relative;top:auto;scroll-margin-top:calc(var(--p521-sticky-top,0px) + 6px)}}
</style></head>`);
 return editor;
}
