// A pinned, network-isolated planner editor for Alpha 11.2.
const SNAPSHOT_SHA256='2583537b694f30122696b0058b0520e5757b6a30a0b7fe8fff8dab12e95b9125';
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
 ensure(typeof html==='string'&&html.includes('App build 6.0.0-alpha.11.2'));
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html));
 ensure([...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')===SNAPSHOT_SHA256);
 return html;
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
 splice('<button type="button" id="app-sync-indicator"','<button type="button" id="app-settings-toggle"');
 splice('<div class="sync-bar">','<div class="v6-settings-groups">');
 splice('<section class="v6-settings-group"><h3>Connections','<section class="v6-settings-group"><h3>About Basecamp');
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
 // Only the parent owns Firebase. The frame accepts a single decoded planner
 // over its private port. Edits are snapshots, never instructions to write.
 once('</main><script>', '</main><script id="private-source" type="text/plain">');
 const boot=`(()=>{
  const channel=new MessageChannel(),port=channel.port1;
  let failed=false;
  const fail=()=>{if(!failed){failed=true;port.postMessage('failed')}};
  window.addEventListener('error',fail);
  window.addEventListener('unhandledrejection',fail);
  port.onmessage=e=>{
   port.onmessage=null;
   const source=document.getElementById('private-source'),script=document.createElement('script');
   const original=e.data,storage=original.alphaStorage??{},keys=${JSON.stringify(STORAGE_KEYS)};
   if(typeof storage!=='object'||Array.isArray(storage))return fail();
   // Hydrate only explicitly supported preferences and libraries before the
   // app reads them. Preserve unrecognized data without activating it.
   for(const key of keys){
    if(!Object.hasOwn(storage,key))continue;
    if(typeof storage[key]!=='string')return fail();
    demoLocal.setItem(key,storage[key]);
   }
   let read,ready=false,scheduled=false,previous='';
   const defaults=['prep','progress','workoutLogs','workoutTemplates','workoutRemovedDates'];
   function publish(type){
    if(failed)return;
    try{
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
     const json=JSON.stringify(data);
     if(json===previous)return;
     previous=json;
     port.postMessage({type,data:JSON.parse(json)});
    }catch{fail()}
   }
   const changed=()=>{
    if(!ready||failed||scheduled)return;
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
   script.textContent=source.textContent;source.remove();document.body.appendChild(script);script.remove();
   if(failed||!read||window.takePreviewCopy||window.connectPreviewState||document.getElementById('planner-content').classList.contains('locked'))return fail();
   publish('ready');ready=!failed;
  };
  window.parent.postMessage('basecamp:preview-port',${JSON.stringify(origin)},[channel.port2]);
 })();`;
 return html+'</script><script>'+boot+'</script></body></html>';
}

export {confirmedCopy,extractSnapshot,sandboxPage};
