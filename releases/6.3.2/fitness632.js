// Fitness adds only view state. The existing set validator, workout renderer,
// history reader and movement functions own all record changes.
export function polishFitness(editor){
 const once=(source,next)=>{
  if(editor.split(source).length!==2)throw Error('Unexpected Fitness source: '+source.slice(0,95));
  editor=editor.replace(source,()=>next);
 };
 function controls(){
  // Only copy unambiguous targets. Never turn a rep range, tempo or per-side
  // instruction into a made-up result, or clear a different field already typed.
  function bc632Targets(ex,index){
   const fields=a641Fields(ex),target=getSetTarget(ex,index),out={};
   const raw=String(target?.reps??ex.reps??'').trim();
   const reps=raw.match(/^(\d{1,5})(?:\s*reps?)?$/i);
   if(fields.includes('actualReps')&&reps&&Number(reps[1])>0&&Number(reps[1])<=10000)out.actualReps=Number(reps[1]);
   if(fields.includes('weight')&&Number.isFinite(target?.weightLb)&&target.weightLb>=0&&target.weightLb<=10000)out.weight=target.weightLb;
   const time=raw.match(/^(\d{1,5})\s*(minutes?|mins?|seconds?|secs?|s)$/i);
   if(fields.includes('durationSeconds')&&time){
    const seconds=Number(time[1])*(/^m/i.test(time[2])?60:1);
    if(seconds>0&&seconds<=86400)out.durationSeconds=seconds;
   }
   return out;
  }
  function bc632UseTarget(){
   const entry=getSetLogEntry();if(!entry)return;
   const values=bc632Targets(entry.ex,entry.index);
   a641Fill(values,Object.keys(values));setLogError('');
  }
  function bc632FocusAction(next){
   if(!next)return '<button type="button" onclick="toggleFinishedWorkout()">Finish</button>';
   const e=next.ex,label=a641Tracks(e)?'Log set':'Check set';
   return '<button type="button" data-next-id="'+esc(e.id)+'" data-next-date="'+esc(workoutDate)+'" data-next-index="'+next.index+'" aria-label="'+esc(label+' '+(next.index+1)+' for '+e.name)+'" onclick="bc632LogNext(this)">'+label+'</button>';
  }
  function bc632LogNext(button){
   if(!button.isConnected||button.dataset.nextDate!==workoutDate||workoutDate>localDate()||!document.getElementById('workouts').classList.contains('bc-workout-active'))return;
   const next=b5313NextSet(getWorkoutLog());
   if(!next||next.ex.id!==button.dataset.nextId||next.index!==Number(button.dataset.nextIndex))return;
   if(a641Tracks(next.ex))openSetLog(next.ex.id,next.index);
   else updateWorkoutSet(next.ex.id,next.index,'done',true);
  }
  // A tap moves one item within the same contiguous section. A member grip
  // moves only within its superset. A group grip carries every member.
  let bc632Moving=null,bc632DragUntil=0;
  function bc632Neighbors(log,id,whole){
   const list=log.exercises;
   const run=bcSectionRunForId(log,id);if(!run)return null;
   const unit=run.units.find(u=>u.indices.some(i=>list[i].id===id));
   if(!unit||whole&&!unit.label)return null;
   const member=!!unit.label&&!whole;
   const order=member?unit.indices.map(i=>list[i]):run.units.map(u=>list[u.indices[0]]);
   const pos=member?order.findIndex(e=>e.id===id):run.units.indexOf(unit);
   const title=whole?unit.label:order[pos].name;
   const group=member?unit.label:WORKOUT_SECTION_LABELS[run.block]||run.block;
   return {title,group,pos,count:order.length,up:order[pos-1],down:order[pos+1],block:run.block};
  }
  function bc632ShowOrder(id,whole){
   if(Date.now()<bc632DragUntil)return;
   const log=bcSectionEditable(),info=log&&bc632Neighbors(log,id,whole);if(!info)return;
   bc632Moving={date:workoutDate,id,whole};
   const dialog=document.getElementById('bc632-move');
   document.getElementById('bc632-move-name').textContent=info.title;
   document.getElementById('bc632-move-position').textContent=info.group+' · '+(info.pos+1)+' of '+info.count;
   document.getElementById('bc632-up').disabled=!info.up;
   document.getElementById('bc632-down').disabled=!info.down;
   if(!dialog.open)dialog.showModal();
  }
  function bc632Step(down){
   const c=bc632Moving,log=bcSectionEditable();
   if(!c||c.date!==workoutDate||!log)return;
   const info=bc632Neighbors(log,c.id,c.whole),target=down?info?.down:info?.up;
   if(target&&moveWorkoutExerciseTo(c.id,{block:info.block,id:target.id,after:down},c.whole))bc632ShowOrder(c.id,c.whole);
  }
  function bc632CloseOrder(){
   const c=bc632Moving;bc632Moving=null;if(!c||c.date!==workoutDate)return;
   const row=[...document.querySelectorAll('#workout-exercises .workout-exercise')].find(el=>el.dataset.exerciseId===c.id);
   const grip=c.whole?row?.closest('.superset-cluster')?.querySelector('.fl-today-group-grip'):row?.querySelector('.exercise-handle');
   grip?.focus({preventScroll:true});grip?.scrollIntoView({block:'nearest'});
  }
  function bc632ScrollDrag(y){
   const viewport=bcScrollViewport(),bottom=viewport?.getBoundingClientRect().bottom??innerHeight;
   const top=Math.max(0,document.querySelector('.hub-header')?.getBoundingClientRect().bottom||0);
   const edge=Math.min(68,(bottom-top)/4);
   const speed=y<top+edge?-Math.min(15,(top+edge-y)/3):y>bottom-edge?Math.min(15,(y-bottom+edge)/3):0;
   if(speed)(viewport||window).scrollBy(0,speed);
   return !!speed;
  }
  function bc632ResetFilters(){
   document.getElementById('b53-history-search').value='';
   document.getElementById('a644-history-period').value='past';
   document.getElementById('b53-history-status').value='';
   a644ResetHistory();
  }
 }
 const source=controls.toString();
 once('function renderPerformanceSet(log,ex,i){',source.slice(source.indexOf('{')+1,source.lastIndexOf('}'))+'\nfunction renderPerformanceSet(log,ex,i){');
 once('<button type="button" id="set-log-previous"','<button type="button" id="bc632-target" class="set-log-previous" onclick="bc632UseTarget()" hidden>Use target</button><button type="button" id="set-log-previous"');
 once("refreshHistoricalSetValues(ex,index);setLogError('');dialog.showModal();",
  "const fillTarget=bc632Targets(ex,index),use=document.getElementById('bc632-target');\n use.hidden=!Object.keys(fillTarget).length;use.textContent='Use target · '+a641ActualLabel(fillTarget);\n refreshHistoricalSetValues(ex,index);setLogError('');dialog.showModal();dialog.scrollTop=0;");
 once('a641Fill(previous,a641Fields(entry.ex));','a641Fill(previous,a641Fields(entry.ex).filter(k=>hasPerformanceValue(previous[k])));');
 once('a641Fill(prior.record,a641Fields(entry.ex))','a641Fill(prior.record,a641Fields(entry.ex).filter(k=>hasPerformanceValue(prior.record[k])))');
 once("const display=done?actual:planned;", "const display=done?actual:actual?'Unchecked · '+actual:planned;");
 once("+'%</small></div><strong>'+esc(next?workoutExerciseDisplayName(next.ex):'Workout ready to finish')+'</strong>'+",
  "+'%</small></div>'+(next?'<button type=\"button\" class=\"bc632-jump\" onclick=\"b53JumpWorkout()\" aria-label=\"'+esc('Jump to '+next.ex.name)+'\"><strong>'+esc(workoutExerciseDisplayName(next.ex))+'</strong><span aria-hidden=\"true\">↓</span></button>':'<strong>Workout ready to finish</strong>')+");
 once("<div class=\"b5313-focus-actions\"><button type=\"button\" onclick=\"b53JumpWorkout()\">'+(next?'Next set ↓':'Finish ↓')+'</button>'+'</div>'",
  "<div class=\"b5313-focus-actions\">'+bc632FocusAction(next)+'</div>'");
 once('id="bc-section-order-dialog"','id="bc632-move" aria-labelledby="bc632-move-name" onclose="bc632CloseOrder()"><h3 id="bc632-move-name"></h3><p id="bc632-move-position" aria-live="polite"></p><div><button type="button" id="bc632-up" onclick="bc632Step(false)">↑ Move up</button><button type="button" id="bc632-down" onclick="bc632Step(true)">↓ Move down</button></div><button type="button" class="primary" onclick="this.closest(&quot;dialog&quot;).close()">Done</button></dialog><dialog id="bc-section-order-dialog"');
 once('onpointerdown="beginExerciseDrag(event,this.dataset.exercise)"','onclick="bc632ShowOrder(this.dataset.exercise,false)" onpointerdown="beginExerciseDrag(event,this.dataset.exercise)"');
 once('onclick="event.preventDefault();event.stopPropagation()" data-exercise=', 'onclick="event.preventDefault();event.stopPropagation();bc632ShowOrder(this.dataset.exercise,true)" data-exercise=');
 once('title="Drag to move; arrow keys also work"', 'title="Tap for move options or drag"');
 once('activeExerciseDrag=null;clearExerciseDropTarget();','activeExerciseDrag=null;if(d.started)bc632DragUntil=Date.now()+450;clearExerciseDropTarget();');
 once('const edge=70,speed=d.y<edge?-Math.min(15,(edge-d.y)/3):d.y>innerHeight-edge?Math.min(15,(d.y-innerHeight+edge)/3):0;\n if(speed){window.scrollBy(0,speed);d.target=bcSectionDragTarget(d)}','if(bc632ScrollDrag(d.y))d.target=bcSectionDragTarget(d);');
 once('const edge=65;const speed=d.y<edge?-Math.min(15,(edge-d.y)/3):d.y>innerHeight-edge?Math.min(15,(d.y-(innerHeight-edge))/3):0;\n if(speed){window.scrollBy(0,speed);d.target=chooseExerciseDropTarget(d.x,d.y,d.id,d.whole)}','if(bc632ScrollDrag(d.y))d.target=chooseExerciseDropTarget(d.x,d.y,d.id,d.whole);');
 once('<div id="workout-history"></div>','<button type="button" id="bc632-clear-history-filters" hidden onclick="bc632ResetFilters()">Clear filters</button><div id="workout-history"></div>');
 once('const rows=a644HistoryRows(state,localDate(),period,status,q),shown=',"document.getElementById('bc632-clear-history-filters').hidden=!q&&!status&&period==='past';\n const rows=a644HistoryRows(state,localDate(),period,status,q),shown=");
 once('</head>',[
  '<style id="bc632-fitness">',
  '#planner-content #workouts #b53-workout-focus .bc632-jump{display:flex;align-items:center;gap:6px;min-width:0;max-width:100%;min-height:44px;background:transparent;border:0;color:var(--accent-text);box-shadow:none;text-align:left;padding:0;margin:-5px 0}',
  '#planner-content #workouts #b53-workout-focus .bc632-jump strong{min-width:0;white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.25}',
  '#planner-content #workouts #b53-workout-focus .b5313-round{font-size:12px}',
  '#planner-content #workouts .performance-set-list .set-result{font-size:12px;line-height:1.3}',
  '#planner-content #workouts.bc-workout-editable .exercise-handle,#planner-content #workouts.bc-workout-editable .fl-today-group-grip{width:40px;min-width:40px;min-height:44px;touch-action:none}',
  '#planner-content #workouts.bc-workout-editable .superset-cluster>summary.superset-cluster-heading{grid-template-columns:40px minmax(0,1fr) auto 10px}',
  '#planner-content #set-log-dialog .set-log-previous,#planner-content #set-log-dialog .set-log-history button,#bc632-clear-history-filters{min-height:44px;white-space:normal;overflow-wrap:anywhere;font-size:14px;margin-bottom:6px}',
  '#planner-content #set-log-dialog .a6411-distance-input select{font-size:16px}',
  '#bc632-move{width:min(90vw,388px);box-sizing:border-box;background:var(--surface);color:var(--ink);padding:18px;border-radius:16px;border:1px solid var(--border);overflow-wrap:anywhere}',
  '#bc632-move>div{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}#bc632-move button{min-height:44px;width:100%}#bc632-move h3{margin-top:0}',
  '#bc632-move::backdrop{background:#0006}',
  '</style></head>'
 ].join('\n'));
 return editor;
}
