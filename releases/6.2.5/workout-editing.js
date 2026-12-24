// Local, always-available workout controls. An entire section run moves as a
// unit, preserving the exercise objects and all set records keyed by ID.
export function addWorkoutEditing(editor){
 const once=(from,to)=>{
  if(editor.split(from).length!==2)throw Error('Unexpected workout edit source: '+from.slice(0,100));
  editor=editor.replace(from,()=>to);
 };
 const pencil='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 3 5 5L8 21H3v-5L16 3Z"/><path d="m13.5 5.5 5 5"/></svg>';
 const grip='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.6"/><circle cx="15" cy="5" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="19" r="1.6"/><circle cx="15" cy="19" r="1.6"/></svg>';
 once("panel.classList.toggle('bc-train-edit-only',mode==='edit');","panel.classList.toggle('bc-train-edit-only',mode==='edit');panel.classList.toggle('bc-workout-editable',mode==='active'||mode==='edit');panel.classList.toggle('bc-workout-active',mode==='active');");
 // Keep the existing editor and its validation, including locked logged sets.
 once('aria-label="Exercise options for ${esc(ex.name)}" onclick="toggleIndividualExercise(this.dataset.exercise)">⋯</button>','aria-label="Edit ${esc(ex.name)}" title="Edit exercise" onclick="toggleIndividualExercise(this.dataset.exercise)">'+pencil+'</button>');
 once('<div class="a633-secondary"><button type="button" id="b53142-skip"','<div class="a633-secondary"><button type="button" class="bc-remove-in-editor" onclick="bcRemoveFromExerciseEditor()">Remove exercise</button><button type="button" id="b53142-skip"');
 once('function removeWorkoutExercise(id){',`function bcRemoveFromExerciseEditor(){
 const c=exerciseEditorContext;if(!c||c.date!==workoutDate||homeWorkoutStats(getWorkoutLog()).status==='finished')return;
 if(removeWorkoutExercise(c.id))closeExerciseEditor()
}
function removeWorkoutExercise(id){`);
 once('delete log.sets?.[id];save();renderWorkouts();renderWorkoutHistory();','delete log.sets?.[id];save();renderWorkouts();renderWorkoutHistory();renderHomeDashboard();return true;');
 // Use the same compact pencil on the read-only workout preview.
 once("+'</span>':'')+'</div>'+(prescription?","+'</span>':'')+'<button type=\"button\" class=\"bc-preview-pencil no-print\" aria-label=\"Edit '+esc(title)+'\" title=\"Edit exercise\" data-exercise=\"'+esc(ex.id)+'\" onclick=\"toggleIndividualExercise(this.dataset.exercise)\">"+pencil+"</button></div>'+(prescription?");
 // Whole section drag target uses the run key, not the section classification.
 once('<summary><span>${WORKOUT_SECTION_LABELS[block]||block}</span><small data-block-progress="${key}">','<summary><span>${WORKOUT_SECTION_LABELS[block]||block}</span>${exs.length?\'<button type="button" class="bc-section-grip no-print" data-run="\'+key+\'" aria-label="Move \'+esc(WORKOUT_SECTION_LABELS[block]||block)+\' section" title="Drag to reorder or tap for options" onpointerdown="bcStartSectionDrag(event,this.dataset.run)" onclick="event.preventDefault();event.stopPropagation();bcSectionGripClick(this.dataset.run)" onkeydown="bcSectionGripKey(event,this.dataset.run)">'+grip+'</button>\':\'\'}<small data-block-progress="${key}">');
 once('function insertExerciseAtBlockEnd(log,ex,block,key){',`let bcSectionDrag=null,bcSuppressSectionClick=0,bcSectionMenuDate=null,bcSectionMenuId=null;
function bcWorkoutSectionMove(list,sectionOf,key,target,after){
 const runs=bcWorkoutRuns(list,sectionOf),from=runs.findIndex(r=>r.key===key),to=runs.findIndex(r=>r.key===target);
 if(from<0||to<0||from===to)return false;
 const ordered=runs.slice(),[moved]=ordered.splice(from,1);
 const anchor=ordered.indexOf(runs[to]);ordered.splice(anchor+(after?1:0),0,moved);
 const next=ordered.flatMap(r=>bcWorkoutRunExercises(list,r));
 if(next.every((e,i)=>e===list[i]))return false;
 list.splice(0,list.length,...next);return true
}
function bcSectionRunForId(log,id){return bcWorkoutRuns(log.exercises,workoutSection).find(r=>bcWorkoutRunExercises(log.exercises,r).some(e=>e.id===id))}
function bcSectionEditable(){const log=getWorkoutLog();return log&&!isNonWorkoutDay(log)&&homeWorkoutStats(log).status!=='finished'?log:null}
function bcCommitSectionMove(key,target,after){
 const log=bcSectionEditable();if(!log)return false;
 const run=bcWorkoutRuns(log.exercises,workoutSection).find(r=>r.key===key),first=run&&bcWorkoutRunExercises(log.exercises,run)[0];if(!first)return false;
 if(!bcWorkoutSectionMove(log.exercises,workoutSection,key,target,after))return false;
 save(true);renderWorkouts();renderWorkoutHistory();renderHomeDashboard();
 const row=[...document.querySelectorAll('#workout-exercises .workout-exercise')].find(e=>e.dataset.exerciseId===first.id);
 if(!document.getElementById('bc-section-order-dialog').open){
  const header=row?.closest('.workout-group')?.querySelector('.bc-section-grip');
  header?.focus({preventScroll:true});header?.scrollIntoView({block:'nearest'});
 }
 return true
}
function bcSectionGripKey(e,key){
 if(!['ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();e.stopPropagation();
 const log=bcSectionEditable();if(!log)return;
 const runs=bcWorkoutRuns(log.exercises,workoutSection),i=runs.findIndex(r=>r.key===key),delta=e.key==='ArrowUp'?-1:1,other=runs[i+delta];
 if(i>=0&&other)bcCommitSectionMove(key,other.key,delta>0)
}
function bcSectionGripClick(key){
 if(Date.now()<bcSuppressSectionClick)return;
 const log=bcSectionEditable();if(!log)return;
 const run=bcWorkoutRuns(log.exercises,workoutSection).find(r=>r.key===key);
 if(!run)return;
 bcSectionMenuDate=workoutDate;bcSectionMenuId=bcWorkoutRunExercises(log.exercises,run)[0]?.id;
 bcRefreshSectionMenu();document.getElementById('bc-section-order-dialog').showModal()
}
function bcRefreshSectionMenu(){
 const log=bcSectionEditable();if(!log||workoutDate!==bcSectionMenuDate)return;
 const run=bcSectionRunForId(log,bcSectionMenuId),runs=bcWorkoutRuns(log.exercises,workoutSection),i=runs.findIndex(r=>r.key===run?.key);
 document.getElementById('bc-section-order-name').textContent=i<0?'Section unavailable':WORKOUT_SECTION_LABELS[run.block]||run.block;
 document.getElementById('bc-section-order-position').textContent=i<0?'':(i+1)+' of '+runs.length+' sections';
 document.getElementById('bc-section-order-up').disabled=i<=0;
 document.getElementById('bc-section-order-down').disabled=i<0||i===runs.length-1;
}
function bcSectionMenuMove(delta){
 const log=bcSectionEditable();if(!log||workoutDate!==bcSectionMenuDate)return;
 const run=bcSectionRunForId(log,bcSectionMenuId),runs=bcWorkoutRuns(log.exercises,workoutSection),i=runs.findIndex(r=>r.key===run?.key);
 if(i<0||!runs[i+delta])return;
 bcCommitSectionMove(run.key,runs[i+delta].key,delta>0);bcRefreshSectionMenu()
}
function bcStartSectionDrag(e,key){
 if(e.button!==undefined&&e.button!==0||bcSectionDrag||activeExerciseDrag)return;
 const log=bcSectionEditable(),handle=e.currentTarget,source=handle.closest('.workout-group');if(!log||!source)return;
 e.stopPropagation();
 bcSectionDrag={key,source,handle,pointer:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,date:workoutDate,signature:JSON.stringify(log.exercises.map(e=>e.id)),started:false,target:null,raf:0};
 try{handle.setPointerCapture(e.pointerId)}catch{}
 window.addEventListener('pointermove',bcSectionDragMove,{passive:false});window.addEventListener('pointerup',bcSectionDragEnd);window.addEventListener('pointercancel',bcSectionDragCancel)
}
function bcSectionDragTarget(d){
 document.querySelectorAll('.bc-section-drop-before,.bc-section-drop-after').forEach(el=>el.classList.remove('bc-section-drop-before','bc-section-drop-after'));
 const under=document.elementFromPoint(d.x,d.y)?.closest('#workout-exercises .workout-group[data-section-run]');
 if(!under||under===d.source||!under.querySelector('.bc-section-grip'))return null;
 const rect=under.getBoundingClientRect(),after=d.y>rect.top+rect.height/2;
 under.classList.add(after?'bc-section-drop-after':'bc-section-drop-before');return {key:under.dataset.sectionRun,after}
}
function bcSectionDragMove(e){
 const d=bcSectionDrag;if(!d||d.pointer!==e.pointerId)return;
 d.x=e.clientX;d.y=e.clientY;
 if(!d.started&&Math.hypot(d.x-d.x0,d.y-d.y0)>7){
  d.started=true;d.source.classList.add('is-drag-source');d.ghost=document.createElement('div');
  d.ghost.className='exercise-drag-ghost';d.ghost.textContent='⠿ '+(d.source.querySelector('summary>span')?.textContent||'Section');document.body.append(d.ghost);d.raf=requestAnimationFrame(bcSectionAutoScroll)
 }
 if(!d.started)return;
 e.preventDefault();d.ghost.style.left=Math.max(8,Math.min(innerWidth-260,d.x+12))+'px';d.ghost.style.top=Math.max(6,Math.min(innerHeight-70,d.y-30))+'px';
 d.target=bcSectionDragTarget(d)
}
function bcSectionAutoScroll(){
 const d=bcSectionDrag;if(!d?.started)return;
 const edge=70,speed=d.y<edge?-Math.min(15,(edge-d.y)/3):d.y>innerHeight-edge?Math.min(15,(d.y-innerHeight+edge)/3):0;
 if(speed){window.scrollBy(0,speed);d.target=bcSectionDragTarget(d)}
 d.raf=requestAnimationFrame(bcSectionAutoScroll)
}
function bcSectionDragFinish(commit){
 const d=bcSectionDrag;if(!d)return;
 window.removeEventListener('pointermove',bcSectionDragMove);window.removeEventListener('pointerup',bcSectionDragEnd);window.removeEventListener('pointercancel',bcSectionDragCancel);
 if(d.raf)cancelAnimationFrame(d.raf);
 try{if(d.handle.hasPointerCapture(d.pointer))d.handle.releasePointerCapture(d.pointer)}catch{}
 d.source.classList.remove('is-drag-source');d.ghost?.remove();
 document.querySelectorAll('.bc-section-drop-before,.bc-section-drop-after').forEach(el=>el.classList.remove('bc-section-drop-before','bc-section-drop-after'));
 bcSectionDrag=null;if(d.started)bcSuppressSectionClick=Date.now()+450;
 const log=bcSectionEditable();
 if(commit&&d.started&&d.target&&log&&workoutDate===d.date&&JSON.stringify(log.exercises.map(e=>e.id))===d.signature)bcCommitSectionMove(d.key,d.target.key,d.target.after)
}
function bcSectionDragEnd(e){if(bcSectionDrag?.pointer===e.pointerId)bcSectionDragFinish(true)}
function bcSectionDragCancel(e){if(bcSectionDrag?.pointer===e.pointerId)bcSectionDragFinish(false)}
function insertExerciseAtBlockEnd(log,ex,block,key){`);
 once('homeLayoutEditing||activeHomeDrag||activeExerciseDrag||','homeLayoutEditing||activeHomeDrag||activeExerciseDrag||bcSectionDrag||');
 once(" }).join('');\n document.getElementById('workout-notes').value=log.notes||'';"," }).join('')+'<button type=\"button\" class=\"bc-add-section no-print\" onclick=\"toggleEmptyWorkoutSections()\">'+(showEmptyWorkoutSections?'− Hide empty sections':'+ Add section')+'</button>';\n document.getElementById('workout-notes').value=log.notes||'';");

 once('<dialog id="exercise-editor-dialog" aria-labelledby="exercise-editor-title">',`<dialog id="bc-section-order-dialog" aria-labelledby="bc-section-order-title"><div class="todo-editor-head"><h3 id="bc-section-order-title">Move section</h3><button type="button" aria-label="Close" onclick="this.closest('dialog').close()">×</button></div><p><strong id="bc-section-order-name"></strong> <small id="bc-section-order-position"></small></p><div class="bc-section-order-buttons"><button id="bc-section-order-up" type="button" onclick="bcSectionMenuMove(-1)">↑ Move up</button><button id="bc-section-order-down" type="button" onclick="bcSectionMenuMove(1)">↓ Move down</button></div><div class="todo-editor-actions"><button class="primary" type="button" onclick="this.closest('dialog').close()">Done</button></div></dialog><dialog id="exercise-editor-dialog" aria-labelledby="exercise-editor-title">`);
 once('</head>',`<style id="bc-workout-editing-style">
#planner-content #workouts.bc-workout-active #b5313-edit-exercises{display:none!important}
#planner-content #workouts.bc-workout-active .b533-train-tools{position:static;box-shadow:none;padding:0}
#planner-content #workouts.bc-workout-editable .exercise-handle{display:inline-flex!important;width:28px;min-width:28px;height:44px;color:var(--muted)}
#planner-content #workouts.bc-workout-editable :is(.exercise-edit-button,.exercise-remove){display:none!important}
#planner-content #workouts.bc-workout-editable .fl-today-group-grip{display:grid!important}
#planner-content #workouts.bc-workout-editable .superset-cluster>summary.superset-cluster-heading{grid-template-columns:28px minmax(0,1fr) auto 10px}
#planner-content #workouts.bc-workout-editable .b53142-exercise-action,#planner-content #workouts .bc-preview-pencil{display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 auto;width:44px;min-width:44px;height:44px;padding:0;border:1px solid var(--accent-border);border-radius:10px;background:var(--surface);color:var(--accent-text)}
#planner-content #workouts.bc-workout-editable .workout-group>summary .section-add-icon{display:inline-flex;width:44px;height:44px;min-width:44px;margin:0}
#planner-content #workouts :is(.bc-section-grip,.bc-add-section){display:none}
#planner-content #workouts.bc-workout-editable .bc-add-section{display:block;width:100%;min-height:44px;margin:8px 0;border:1px dashed var(--accent-border);background:transparent;color:var(--accent-text)}
#planner-content #workouts.bc-workout-editable .bc-section-grip{order:-1;display:grid;place-items:center;min-width:32px;width:32px;height:44px;flex:0 0 32px;padding:0;background:transparent;border:0;color:inherit;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
#planner-content #workouts.bc-workout-editable .workout-group>summary>span:first-child{min-width:0;overflow-wrap:anywhere}
#planner-content #workouts.bc-workout-editable .workout-group>summary small{white-space:nowrap;margin-left:auto}
#planner-content #workouts .workout-group.bc-section-drop-before{box-shadow:0 -4px 0 var(--accent)!important}
#planner-content #workouts .workout-group.bc-section-drop-after{box-shadow:0 4px 0 var(--accent)!important}
#planner-content #workouts #bc-train-preview .a644-review-ex-head{align-items:center}
#bc-section-order-dialog{width:min(90vw,400px);padding:16px;border:1px solid var(--border);border-radius:16px}
#bc-section-order-dialog .bc-section-order-buttons{display:flex;gap:8px}
#bc-section-order-dialog .bc-section-order-buttons button{flex:1;min-height:44px}
#exercise-editor-dialog .bc-remove-in-editor{color:var(--danger,#a42836);border-color:var(--border)}
@media(max-width:400px){#planner-content #workouts.bc-workout-editable .workout-group>summary{gap:4px;padding:5px 8px}#planner-content #workouts.bc-workout-editable .bc-section-grip{width:30px;min-width:30px;flex-basis:30px}}
@media print{.bc-section-grip,.bc-preview-pencil,.b53142-exercise-action{display:none!important}}
</style></head>`);
 return editor;
}
