// The exercise array is the workout sequence. Section names classify exercises,
// not their position. Only adjacent exercises can share a section or superset.
export function preserveWorkoutOrder(editor){
 const once=(from,to)=>{
  if(editor.split(from).length!==2)throw Error('Unexpected workout order source: '+from.slice(0,100));
  editor=editor.replace(from,()=>to);
 };
 const between=(start,end,replacement)=>{
  const i=editor.indexOf(start),j=editor.indexOf(end,i+start.length);
  if(i<0||j<0||editor.indexOf(start,i+1)>=0)throw Error('Unexpected workout order function '+start);
  editor=editor.slice(0,i)+replacement+'\n'+editor.slice(j);
 };
 between('function a6427Units(list,sectionOf){','function a6427SetLabel',`function a6427Units(list,sectionOf){
 const units=[];
 list.forEach((e,i)=>{
  const block=sectionOf(e),label=a6427Label(e),last=units.at(-1);
  if(label&&last?.block===block&&last.label===label){last.indices.push(i);return}
  units.push({block,id:label,label,indices:[i],letter:label.match(/ ([A-Z]+)$/)?.[1]||''});
 });
 return units;
}
// Older callers prepare the same array; never canonically order the sections.
function a6427Reorder(list,sectionOf){return list}
function bcWorkoutSectionRuns(units){
 const runs=[],counts=new Map();
 for(const unit of units){
  const last=runs.at(-1);
  if(last?.block===unit.block){last.units.push(unit);continue}
  const n=counts.get(unit.block)||0;
  counts.set(unit.block,n+1);
  runs.push({block:unit.block,key:unit.block+'-'+n,units:[unit]});
 }
 return runs
}
function bcWorkoutRuns(list,sectionOf,includeEmpty=false){
 const runs=bcWorkoutSectionRuns(a6427Units(list,sectionOf));
 if(includeEmpty)for(const block of WORKOUT_BLOCKS)if(!runs.some(r=>r.block===block))runs.push({block,key:block+'-0',units:[]});
 return runs
}
function bcWorkoutRunExercises(list,run){return run.units.flatMap(u=>u.indices.map(i=>list[i]))}
`);
 // Existing section-label edits no longer send an exercise to a different
 // position. Explicit superset assignment may join a group within its own run.
 between('function a6427InsertAtSectionEnd','function a6426SelectGroup',`function a6427Assign(list,x,block,label,sectionOf,previousBlock=sectionOf(x),previousLabel=a6427Label(x)){
 const oldIndex=list.indexOf(x);if(oldIndex<0||previousBlock===block&&previousLabel===label)return;
 x.block=block;x.sectionExplicit=true;a6427SetLabel(x,label);
 if(!label)return;
 const run=bcWorkoutRuns(list,sectionOf).find(r=>r.units.some(u=>u.indices.includes(oldIndex)));
 const matches=run?.units.flatMap(u=>u.indices).filter(i=>i!==oldIndex&&a6427Label(list[i])===label)||[];
 if(!matches.length)return;
 // An explicit group choice may move this exercise next to matching members,
 // but must not cross the boundary of another workout section.
 const last=list[matches.at(-1)];
 list.splice(oldIndex,1);list.splice(list.indexOf(last)+1,0,x);
}`);
 once("root.innerHTML=[...WORKOUT_BLOCKS,''].map(block=>{\n  const items=units.filter(u=>u.block===block);if(!items.length)return '';","root.innerHTML=bcWorkoutSectionRuns(units).map(({block,units:items})=>{");
 // Keep the empty-section picker but put new sections at the end rather than
 // introducing a fixed position. Use the specific section instance for add.
 between('function insertExerciseAtBlockEnd(log,ex,block){','function addWorkoutExercise(',`function insertExerciseAtBlockEnd(log,ex,block,key){
 const run=key?bcWorkoutRuns(log.exercises,workoutSection,true).find(r=>r.key===key):bcWorkoutRuns(log.exercises,workoutSection).filter(r=>r.block===block).at(-1);
 const last=run?.units.at(-1)?.indices.at(-1);
 log.exercises.splice(last===undefined?log.exercises.length:last+1,0,ex);
}
function toggleAddWorkoutExercise(block,key=block+'-0'){
 if(!WORKOUT_BLOCKS.includes(block)||!getWorkoutLog())return;
 addingExerciseIn=addingExerciseIn===key?null:key;
 renderWorkouts();
 if(addingExerciseIn)document.querySelector('.workout-group[data-section-run="'+key+'"] .add-exercise-name')?.focus();
}`);
 once("function addWorkoutExercise(block='Lift'){","function addWorkoutExercise(block='Lift',key=block+'-0'){");
 once("const group=document.querySelector('.workout-group[data-block=\"'+block+'\"]');","const group=document.querySelector('.workout-group[data-section-run=\"'+key+'\"]');");
 once("a642Default(ex)),block);if(groupLabel)","a642Default(ex)),block,key);if(groupLabel)");
 once("const previousBlocks=new Map(existingGroups.map(g=>[g.dataset.block,","const previousBlocks=new Map(existingGroups.map(g=>[g.dataset.sectionRun,");
 once("document.getElementById('workout-exercises').innerHTML=WORKOUT_BLOCKS.map(block=>{\n  const exs=template.exercises.filter(e=>workoutSection(e)===block);if(!exs.length&&!showEmptyWorkoutSections&&addingExerciseIn!==block)return '';","document.getElementById('workout-exercises').innerHTML=bcWorkoutRuns(template.exercises,workoutSection,showEmptyWorkoutSections||!!addingExerciseIn).map(({block,key,units})=>{\n  const exs=units.flatMap(u=>u.indices.map(i=>template.exercises[i]));if(!exs.length&&!showEmptyWorkoutSections&&addingExerciseIn!==key)return '';");
 once("const oldBlock=previousBlocks.get(block);","const oldBlock=previousBlocks.get(key);");
 once("||addingExerciseIn===block);","||addingExerciseIn===key);");
 once("const clusters=a6427Units(template.exercises,workoutSection).filter(u=>u.block===block).map","const clusters=units.map");
 // Modify exactly the active group markup, including its scoped add form.
 const marker='return `<details class="workout-group" data-block="${block}"';
 const begin=editor.indexOf(marker),end=editor.indexOf('</details>`;',begin);
 if(begin<0||end<0)throw Error('Workout group markup missing');
 let markup=editor.slice(begin,end);
 markup=markup.replace('data-block="${block}"','data-block="${block}" data-section-run="${key}"')
  .replace('data-block-progress="${block}"','data-block-progress="${key}"')
  .replaceAll("addingExerciseIn===block","addingExerciseIn===key")
  .replaceAll("toggleAddWorkoutExercise('${block}')","toggleAddWorkoutExercise('${block}','${key}')")
  .replaceAll("addWorkoutExercise('${block}')","addWorkoutExercise('${block}','${key}')")
  .replace('a6427GroupOptions(template.exercises,block','a6427GroupOptions(exs,block');
 editor=editor.slice(0,begin)+markup+editor.slice(end);
 once("const group=byBlock[el.dataset.blockProgress]||{done:0,total:0};","const run=bcWorkoutRuns(log.exercises,workoutSection,true).find(r=>r.key===el.dataset.blockProgress);const group=run?b5313ClusterStats(log,bcWorkoutRunExercises(log.exercises,run)):{done:0,total:0};");
 // Dropping on a repeated section's header means that instance, not the last
 // occurrence of its section type; row drops already have an exact anchor.
 once("return {block:group.dataset.block};","const rows=[...group.querySelectorAll('.workout-exercise[data-exercise-id]')];return {block:group.dataset.block,id:rows.at(-1)?.dataset.exerciseId,after:true};");
 once("section.classList.add('fl-drop-section');return {index:null,block,after:true}","section.classList.add('fl-drop-section');const rows=[...section.querySelectorAll('[data-index]')];return {index:rows.length?Number(rows.at(-1).dataset.index):null,block,after:true}");
 // Render all read-only views in the same ordered runs.
 once("WORKOUT_BLOCKS.map(block=>{const units=a6427Units(exercises,workoutSection).filter(u=>u.block===block);","bcWorkoutRuns(exercises,workoutSection).map(({block,units})=>{");
 // Session breakdown and production workout preview use the same shape.
 const review="WORKOUT_BLOCKS.map(block=>{\n  const group=units.filter(u=>u.block===block);if(!group.length)return '';";
 if(editor.split(review).length!==3)throw Error('Unexpected preview and history source');
 editor=editor.replaceAll(review,"bcWorkoutSectionRuns(units).map(({block,units:group})=>{");
 return editor;
}
