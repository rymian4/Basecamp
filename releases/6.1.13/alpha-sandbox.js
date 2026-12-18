// A pinned, network-isolated planner editor for Alpha 11.4.
const SNAPSHOT_SHA256='53c3fb243f278f6cf4884b3c28b4b1c0cca6cf1b7b020de4dccde92bd98e4f1b';
export const FRAME_PERMISSIONS='allow-scripts allow-modals allow-forms';
export const STORAGE_KEYS=Object.freeze([
 'basecamp-v6-fitness-library-v1','basecamp-v6-exercise-catalog-v1',
 'basecamp-v6-nav-order','basecamp-v6-modules','basecamp-alpha-list-order-v1',
 'basecamp-todo-tab-default-v1','basecamp-home-layout-v1','basecamp-hide-purchased'
]);
function ensure(value){if(!value)throw Error('Unavailable preview');return value}
function object(value){return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype}
function confirmedCopy(snap){
 ensure(snap?.metadata?.fromCache===false&&snap.metadata.hasPendingWrites===false&&snap.exists());
 const record=snap.data(),data=record?.data;
 ensure(object(data)&&object(data.menu)&&Array.isArray(data.groceries)&&data.groceries.every(g=>object(g)&&typeof g.name==='string'&&typeof g.id==='string'));
 for(const key of ['workoutLogs','workoutTemplates','workoutRemovedDates','mealEntries','mealLibrary','todoItems','customLists','customListEntries','goals','dailyCheckins','bodyMeasurements','alphaStorage']){
  if(data[key]!=null)ensure(object(data[key]));
 }
 // Reject ambiguous keys before any record reaches legacy object-based renderers.
 return JSON.parse(JSON.stringify(data),(key,value)=>{
  ensure(!['__proto__','prototype','constructor'].includes(key));
  return value;
 });
}
async function extractSnapshot(source){
 const start='<script>const snapshot=',end=';\n// LIVE_ENTRY_START',i=source.indexOf(start),j=source.indexOf(end,i+start.length);
 ensure(i>=0&&j>i&&source.lastIndexOf(start)===i&&source.lastIndexOf(end)===j);
 const html=JSON.parse(source.slice(i+start.length,j));
 ensure(typeof html==='string'&&html.includes('App build 6.0.0-alpha.11.4'));
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html));
 ensure([...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')===SNAPSHOT_SHA256);
 return html;
}
// Installed in the private planner script, alongside the editor's own controls.
// The host receives only a route, never search terms, field contents or chat text.
function connectEditor(send){
 const launcher=document.getElementById('alpha-intelligence'),access=document.getElementById('alpha-access');
 const indicator=document.getElementById('release-sync');
 if(indicator)indicator.onclick=()=>{
  // Sync details is a host-level modal. Close only its originating Settings
  // sheet, otherwise the sandbox correctly reports that a dialog is open and
  // blocks updates, profile navigation and other safe exits from Sync details.
  const settings=document.getElementById('v6-settings-dialog');
  if(settings?.open)toggleAppSettings();
  send({type:'sync'});
 };
 const routes={
  home:()=>showTab('home'),nutrition:()=>homeOpenMeals(),
  // Return to the active session without selecting a new date or rebuilding it.
  train:()=>workoutTimer.running?showTab('workouts'):homeOpenWorkout(),
  groceries:()=>openListGroceries(),tasks:()=>showTab('todos','upcoming'),
  habits:()=>openCustomList('builtin-habits'),life:()=>openListsOverview(),
  health:()=>a81OpenHealth('today'),goals:()=>openProgress('goals')
 };
 let opener=launcher,waiting=false;
 launcher.onclick=()=>{
  const id=document.querySelector('.tab-panel:not([hidden])')?.id;
  const section=({workouts:'fitness',meals:'nutrition',health:'health',lists:'life'})[activeSectionGroup(id)]||'home';
  let destination=section==='fitness'?'train':section;
  if(id==='groceries')destination='groceries';
  if(id==='todos'){
   const view=a76LifeSubview(id,todoListScope);
   if(view==='tasks'||view==='habits')destination=view;
  }
  if(id==='progress'&&progressView==='goals')destination='goals';
  opener=launcher;
  send({type:'intelligence',section,destination});
 };
 access.onclick=()=>{opener=access;send({type:'access'})};
 // Some drag handlers are local to individual rows. Keep their DOM intact
 // during the entire gesture, including the interval before a drag starts.
 const pointers=new Set();
 function editing(){
  return pointers.size||document.querySelector('dialog[open],#prep-editor:not(.hidden),.a610-dragging')||
   document.activeElement?.matches('input:not([type=checkbox],[type=radio],[type=button],[type=submit]),textarea,select,[contenteditable="true"]')||
   editingWorkout||b5313EditExercises||addingExerciseIn||editingGrocery||
   homeLayoutEditing||activeHomeDrag||activeExerciseDrag||activeMealDrag||activeHabitDrag||
   a94OrderDrag||v6ModuleDrag||v6NavDrag||flTemplateDrag||homeActionDrag;
 }
 function busy(){return workoutTimer.running||editing()}
 function checkIdle(){
  if(waiting)setTimeout(()=>{if(waiting&&!busy()){waiting=false;send({type:'idle'})}},0);
 }
 window.addEventListener('pointerdown',e=>pointers.add(e.pointerId),true);
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,e=>{pointers.delete(e.pointerId);checkIdle()},true);
 window.addEventListener('blur',()=>{pointers.clear();checkIdle()});
 for(const name of ['close','focusout','change','click'])document.addEventListener(name,checkIdle,true);
 function apply(data,changedKeys){
  const top=window.scrollY,left=window.scrollX;
  waiting=false;
  state={...defaultState(),...data};
  ensureWorkoutState();
  if(FITNESS_THEMES.includes(state.preferences?.theme)&&document.documentElement.dataset.theme!==state.preferences.theme)applyFitnessTheme(state.preferences.theme);
  // Library readers consult demoLocal directly. Rehydrate cached choices
  // only if changed so temporary view selections survive unrelated updates.
  function read(key){
   try{return JSON.parse(demoLocal.getItem(key))}catch{return null}
  }
  for(const key of changedKeys){
   if(key===v6NavKey){v6NavOrder=v6NormalizeNavOrder(read(key));v6ApplyNavOrder()}
   if(key===v6ModuleKey)v6ModulePrefs=read(key)||{};
   if(key===a94OrderKey)a94Orders=read(key)||{};
   if(key===todoTabDefaultKey)todoTabDefault=validListsDefault(demoLocal.getItem(key)||'overview');
   if(key===homeLayoutKey)homeLayout=normalizeHomeLayout(read(key));
   if(key==='basecamp-hide-purchased')document.getElementById('hidePurchased').checked=demoLocal.getItem(key)==='1';
  }
  window.renderPlanner();
  if(!document.getElementById('fitness-library').hidden)flRender();
  window.scrollTo({top,left,behavior:'instant'});
 }
 return {
  status(key){
   if(indicator&&['connected','busy','attention'].includes(key)){
    indicator.dataset.state=key;
    indicator.setAttribute('aria-label',key==='busy'?'Syncing changes':key==='attention'?'Check sync details':'Synced · View sync details');
   }
  },
  busy,apply,wait:()=>{waiting=true},
  focus:()=>{(opener===access&&access.closest('dialog[open]')?access:launcher).focus({preventScroll:true})},
  navigate(destination){
   if(typeof destination!=='string'||!Object.hasOwn(routes,destination)||editing())return;
   a761Intent={source:a761Route(),direct:false};
   routes[destination]();
   window.scrollTo({top:0,behavior:'instant'});
  }
 };
}
function sandboxPage(snapshot,origin){
 ensure(/^https?:\/\/[a-zA-Z0-9.:-]+$/.test(origin));
 let html=snapshot;
 function splice(start,end,insert=''){
  const i=html.indexOf(start),j=html.indexOf(end,i+start.length);
  ensure(i!==-1&&j>i);
  html=html.slice(0,i)+insert+html.slice(j);
 }
 function once(before,after){
  ensure(html.includes(before)&&html.indexOf(before)===html.lastIndexOf(before));
  html=html.replace(before,()=>after);
 }
 // Strip sample data generation, live links, update checks, import/repair and backup surfaces.
 const end="document.getElementById('planner-content').classList.remove('locked');";
 ensure(html.indexOf(end)>html.indexOf('a74Seed();'));
 html=html.slice(0,html.indexOf(end)+end.length);
 splice('<meta http-equiv="Content-Security-Policy"', '<script>const demoMemory=',`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'">`);
 html=html.replace(/<link [^>]*>/g,'').replace(/<img src="\.\/icons\/basecamp-mountain-192\.png"[^>]*>/,'');
 splice('<button type="button" id="app-sync-indicator"','<button type="button" id="a102-open"');
 once('id="a102-open"', 'id="alpha-intelligence"');
 once(' aria-expanded="false" aria-haspopup="dialog" aria-controls="a102-dialog"',' aria-haspopup="dialog"');
 html=html.replaceAll('#a102-open','#alpha-intelligence');
 splice('<div class="sync-bar">','<div class="v6-settings-groups">');
 splice('<section class="v6-settings-group"><h3>Connections','<section class="v6-settings-group"><h3>About Basecamp',
  '<section class="v6-settings-group"><h3>Intelligence</h3><button type="button" id="alpha-access" aria-haspopup="dialog">Intelligence access</button></section>');
 splice('<button type="button" id="hub-check-update"','</div></section></div></section><dialog id="v6-settings-dialog"');
 once("document.getElementById('account-details').open=false;",'');
 splice('function appConnectionState(','function b533BottomNav(');
 splice('function refreshInstallHelp()','if(window.visualViewport)');
 splice('function exportFitnessBackup()', "document.addEventListener('pointerdown',e=>{const p=document.getElementById('theme-picker')");
 splice('function openIntegrationStatus()', 'function b53HomeNext(');
 splice('// The preview parent receives','\n}\nconst KEY=');
 splice('const initialMenu=', 'const clone=x=>', 'const initialMenu={},groups={},prepSteps=[];\n');
 splice('let state;try{state=', 'const weekdays=',"let state={...defaultState(),...window.takePreviewCopy()};delete window.takePreviewCopy;");
 splice('const save=(urgent=false)=>', 'const esc=s=>', 'const save=window.connectPreviewState(()=>state);delete window.connectPreviewState;');
 // Reading a workout must leave imported sets intact. Only an explicit exercise
 // edit may change the saved prescription. Home expansion is transient unless
 // the user explicitly edits their layout via Customize.
 once(' normalizeUnloggedCardioIntervals(log,workoutDate,localDate());','');
 once('try{demoLocal.setItem(homeLayoutKey,JSON.stringify(homeLayout))}catch{}applyHomeCardCollapse(', 'applyHomeCardCollapse(');
 splice('const download=(name,content)=>', '// Date-specific nutrition records', 'const download=()=>{},copy=()=>{};\n');
 splice('function a73Seed(){','function renderMealLibrary(){');
 splice('function a74Seed(){','function b533Smart(');
 splice('const makeWorkoutTemplates=()=>', 'const flKey=', 'const makeWorkoutTemplates=()=>({});\n');
 splice('function a644CopySummary(date){','window.renderPlanner=()=>', "ensureWorkoutState();if(FITNESS_THEMES.includes(state.preferences?.theme))applyFitnessTheme(state.preferences.theme);\n");
 splice('<button type="button" onclick="toggleNutritionPaste(\'menu\')">','<button type="button" onclick="reuseLegacyMealPlan()">');
 splice('<details class="a75-history-options">','</div><div class="b533-history-filter">');
 splice('<div class="nutrition-import-toolbar no-print">','<div class="a94-grocery-options-row">');
 splice('<div class="nutrition-paste-panel hidden" id="nutrition-paste-groceries">','<div class="grocery-search-add">');
 splice('<details class="nutrition-options no-print b5316-grocery-options"><summary>Export or reset','</section>\n<section id="meal-plan"');
 splice('/* Paste or upload JSON from','function refreshGroceryCategories');
 once('<button type="button" onclick="b53162CopyPrep()">Copy prep plan</button>','');
 splice('function b53162CopyPrep()', 'function renderPrep()');
 splice('<div id="workout-paste-panel"','</details><div id="b53-workout-focus"');
 once("document.getElementById('workout-paste-panel').classList.add('hidden')",'');
 once('togglePasteWorkout(false);renderWorkouts();','renderWorkouts();');
 splice('function allowWorkoutAutoImport()', 'function removeWorkoutForDate');
 splice('function downloadWorkoutTemplate()', 'function normalizeSetTargets');
 splice('function applyImportedWorkout(data)', 'function isLoadTrackable');
 once('onclick="allowWorkoutAutoImport()"','onclick="restoreWorkoutForDate()"');
 once("function restoreWorkoutForDate(){","function restoreWorkoutForDate(){if(!confirm('Resume automatic workout delivery for this date after you save to Basecamp?'))return;");
 // Only an exact, untouched starter can be superseded by a rest day.
 once('function a610Commit(patch){',`function a610Commit(patch){
  if(patch.trainingRestDays){
   const logs=patch.workoutLogs||state.workoutLogs;
   for(const date of Object.keys(patch.trainingRestDays)){
    if(state.trainingRestDays?.[date]||!isUntouchedTemplate(logs?.[date],date,state))continue;
    patch.workoutLogs={...(patch.workoutLogs||logs)};
    delete patch.workoutLogs[date];
   }
  }`);
 html=html.replaceAll('on this device','in this preview');
 html=html.replace(/<button [^>]*onclick="(?:togglePasteWorkout|a644CopySummary|copyWorkoutSummary|allowWorkoutAutoImport|downloadWorkoutTemplate)\([^"]*\)"[^>]*>[^<]*<\/button>/g,'');
 ensure(!/window\.(?:applyCloudPlanner|cloudSave|parent\.postMessage)|getLocalPlanner|\bseedDemo\b|\ba7[34]Seed\b|\bfetch\(|\b(?:localStorage|sessionStorage|indexedDB)\b|id="(?:a101-intelligence|a102-open|a102-live|import-local|hub-check-update)"|type="file"|\bnavigator\.clipboard\b/.test(html));
 // Only the parent owns Firebase. Edits are snapshots, never instructions to write.
 once('</main><script>', '</main><script id="private-source" type="text/plain">');
 html+='\nwindow.connectAlphaControls('+connectEditor.toString()+');delete window.connectAlphaControls;\n';
 const boot=`(()=>{
  const channel=new MessageChannel(),port=channel.port1;
  let failed=false;
  const fail=()=>{if(!failed){failed=true;port.postMessage('failed')}};
  window.addEventListener('error',fail);
  window.addEventListener('unhandledrejection',fail);
  port.onmessage=e=>{
   port.onmessage=null;
   const source=document.getElementById('private-source'),script=document.createElement('script');
   const keys=${JSON.stringify(STORAGE_KEYS)};
   let original=e.data,storage=original.alphaStorage??{};
   if(typeof storage!=='object'||Array.isArray(storage))return fail();
   // Hydrate only explicitly supported preferences and libraries before the
   // app reads them. Preserve unrecognized data without activating it.
   for(const key of keys){
    if(!Object.hasOwn(storage,key))continue;
    if(typeof storage[key]!=='string')return fail();
    demoLocal.setItem(key,storage[key]);
   }
   let read,ui,ready=false,scheduled=false,applying=false,previous='',revision=0,lastApplied=0;
   const defaults=['prep','progress','workoutLogs','workoutTemplates','workoutRemovedDates'];
   function encodeState(){
     const data={...read()},stored={...storage};
     for(const key of keys){
      const value=demoLocal.getItem(key);
      if(value===null)delete stored[key];else stored[key]=value;
     }
     if(original.alphaStorage!=null||Object.keys(stored).length)data.alphaStorage=stored;
     // Initialization supplies empty defaults for legacy records. Do not
     // upgrade the user's schema as a side effect of an unrelated edit.
     for(const key of defaults){
      if(original[key]!=null||data[key]==null||Object.keys(data[key]).length)continue;
      if(Object.hasOwn(original,key))data[key]=original[key];else delete data[key];
     }
     // Match the planner's JSON round-trip for sparse per-set arrays. A
     // no-op save or repeated preference value should not flag an edit.
     return JSON.stringify(data);
   }
   function publish(type){
    if(failed)return;
    try{
     const json=encodeState();
     if(json===previous)return;
     previous=json;
     if(type==='edit')revision++;
     port.postMessage({type,data:JSON.parse(json)});
    }catch{fail()}
   }
   const changed=()=>{
    if(!ready||failed||scheduled||applying)return;
    scheduled=true;
    queueMicrotask(()=>{scheduled=false;publish('edit')});
   };
   for(const method of ['setItem','removeItem','clear']){
    const run=demoLocal[method];
    demoLocal[method]=(...args)=>{
     const result=run(...args);
     if(method==='clear'||keys.includes(String(args[0])))changed();
     return result;
    };
   }
   window.takePreviewCopy=()=>original;
   window.connectPreviewState=getter=>{read=getter;return changed};
   window.connectAlphaControls=install=>{ui=install(msg=>{if(ready&&!failed)port.postMessage(msg)})};
   script.textContent=source.textContent;source.remove();document.body.appendChild(script);script.remove();
   delete window.connectAlphaControls;
   if(failed||!read||window.takePreviewCopy||window.connectPreviewState||document.getElementById('planner-content').classList.contains('locked'))return fail();
   publish('ready');ready=!failed;
   if(!ui||!ready)return;
   port.onmessage=({data:msg})=>{
    if(failed||!msg||typeof msg!=='object'||Array.isArray(msg))return;
    const {type,id,data}=msg,n=Object.keys(msg).length;
    if(type==='guard'&&n===2&&Number.isSafeInteger(id)){
     port.postMessage({type:'can-leave',id,ok:!scheduled&&!applying&&!ui.busy()&&encodeState()===previous});return;
    }
    if(type==='status'&&n===2)return ui.status(msg.state);
    if(type==='focus'&&n===1)return ui.focus();
    if(type==='navigate'&&n===2)return ui.navigate(msg.destination);
    if(type!=='refresh'||!Number.isSafeInteger(id)||id<1)return;
    const defer=()=>port.postMessage({type:'deferred',id});
    // The host merges and validates every incoming planner. Reject stale
    // snapshots locally too, including edits made while a reply was in flight.
    if(n!==4||id<=lastApplied||scheduled||msg.revision!==revision)return defer();
    if(ui.busy()){ui.wait();return defer()}
    const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
    const prefs=data?.alphaStorage??{};
    if(!map(data)||!map(data.menu)||!Array.isArray(data.groceries)||!map(prefs)||
       keys.some(k=>Object.hasOwn(prefs,k)&&typeof prefs[k]!=='string'))return defer();
    try{
     if(encodeState()!==previous)return defer();
     applying=true;
     original=data;storage=prefs;
     const changedKeys=keys.filter(k=>demoLocal.getItem(k)!==(storage[k]??null));
     for(const key of changedKeys){
      if(Object.hasOwn(storage,key))demoLocal.setItem(key,storage[key]);
      else demoLocal.removeItem(key);
     }
     ui.apply(data,changedKeys);
     previous=encodeState();lastApplied=id;
     port.postMessage({type:'applied',id});
    }catch{fail()}finally{applying=false}
   };
  };
  window.parent.postMessage('basecamp:preview-port',${JSON.stringify(origin)},[channel.port2]);
 })();`;
 return html+'</script><script>'+boot+'</script></body></html>';
}

export {confirmedCopy,extractSnapshot,sandboxPage};
