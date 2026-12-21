const names=Object.freeze({chatgpt:'ChatGPT',claude:'Claude'});
const modules=Object.freeze({
 life:['Life & tasks','Task titles, dates, habit outcomes and habit completion target'],
 fitness:['Fitness','Workout plans, recorded checked-set weight, reps, duration and distance, and workout and exercise goals'],
 nutrition:['Nutrition','Meal names, logged status, saved macros, ingredients, quantities, portions and nutrition targets (no recipe instructions)'],
 wellness:['Health & wellness','Recorded activity, sleep, heart and fitness metrics, trends and activity/sleep targets'],
 profile:['Profile & interests','Saved routine choices, workout preferences, dietary approach and interests; no private details or notes'],
 goals:['Activity & habit goals','Saved weekly workouts, habit completion, steps, movement and sleep targets; no weight or nutrition targets'],
 fitnessLibrary:['Fitness library','Saved workout templates and explicitly saved exercise catalog; no workout history'],
 nutritionLibrary:['Nutrition library','Saved meals, recipes, ingredients, foods and recorded nutrition; no notes or instructions'],
 customLists:['Custom lists','List names, checklist/shopping items and one-time custom tasks; not habit schedules'],
 habits:['Habits & routines','Saved habit schedules, habit list names and dated outcomes'],
 checkins:['Wellness check-ins','Self-reported energy, soreness, mood, sleep duration and sleep quality; no private notes'],
 calendar:['Apple Calendar','Titles and dates from explicitly selected calendars; requires separate Calendar access opt-in.']
});
const extensionLabels=Object.freeze({
 fitnessLibrary:['Fitness library actions','Create, rename, update and favorite saved workouts and exercise catalog records.'],
 nutritionLibrary:['Nutrition library actions','Save meals and foods, edit food references and meal nutrition, build recipes from saved foods, rename and favorite items.'],
 customLists:['Custom list actions','Create, rename, archive or restore lists; add or update items and dated tasks.'],
 habits:['Habit actions','Create and rename habits, edit unstarted schedules, and record done, missed or pending outcomes.'],
 checkins:['Wellness check-in actions','Record or update explicitly provided structured check-in values; never private notes.'],
 calendar:['Apple Calendar actions','Create, edit or cancel one simple event on the chosen write calendar. Recurring events and invitations stay read-only.']
});
const extensionKeys=Object.keys(extensionLabels);
const extensionState=scope=>Object.fromEntries(extensionKeys.map(k=>[k,scope.querySelector('[data-extension="'+k+'"]')?.checked===true]));
const extensionFlags=v=>v&&typeof v==='object'&&extensionKeys.every(k=>typeof v[k]==='boolean');
const el=id=>document.getElementById(id),status=t=>el('status').textContent=t;
let busy=false,context=null,sequence=0;
const node=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
const button=(text,cls,run)=>{const b=node('button',cls,text);b.type='button';b.onclick=run;return b};
const selected=scope=>[...scope.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value).filter(k=>Object.hasOwn(modules,k));
const writeSelected=scope=>scope.querySelector('[data-write]')?.checked===true;
const expandedSelected=scope=>scope.querySelector('[data-expanded]')?.checked===true;
const grocerySelected=scope=>scope.querySelector('[data-grocery]')?.checked===true;
const domainSelected=(scope,key)=>scope.querySelector('[data-'+key+']')?.checked===true;
const domainState=scope=>({writeFitness:domainSelected(scope,'fitness'),writeNutrition:domainSelected(scope,'nutrition'),writeProfile:domainSelected(scope,'profile'),writeGoals:domainSelected(scope,'goals'),workflows:domainSelected(scope,'workflow'),extensionWrites:extensionState(scope)});
const sameDomains=(a,b)=>['writeFitness','writeNutrition','writeProfile','writeGoals','workflows'].every(k=>a[k]===b[k])&&extensionKeys.every(k=>a.extensionWrites?.[k]===b.extensionWrites?.[k]);
const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
function syncControls(){
 for(const x of document.querySelectorAll('button,input[type=checkbox],#calendar-zone'))x.disabled=busy||x.dataset.locked==='true';
 for(const scope of document.querySelectorAll('#consent,.permission-editor')){
  const w=scope.querySelector('[data-write]'),ex=scope.querySelector('[data-expanded]'),gr=scope.querySelector('[data-grocery]');
  if(w){const allowed=selected(scope).includes('life')&&(scope.id!=='consent'||context?.writeOffered===true);w.disabled=busy||!allowed;if(!allowed)w.checked=false;}
  if(ex){const allowed=writeSelected(scope);ex.disabled=busy||!allowed;if(!allowed)ex.checked=false;}
  if(gr){const allowed=selected(scope).includes('nutrition')&&(scope.id!=='consent'||context?.groceryOffered===true);gr.disabled=busy||!allowed;if(!allowed)gr.checked=false;}
  for(const k of ['fitness','nutrition','profile','goals','workflow']){const x=scope.querySelector('[data-'+k+']');if(!x)continue;const allowed=k==='workflow'?[writeSelected(scope),grocerySelected(scope),domainSelected(scope,'fitness'),domainSelected(scope,'nutrition')].filter(Boolean).length>=2:selected(scope).includes(k)&&(scope.id!=='consent'||context?.[k+'Offered']===true);x.disabled=busy||!allowed;if(!allowed)x.checked=false;}

  for(const k of extensionKeys){const x=scope.querySelector('[data-extension="'+k+'"]');if(!x)continue;const allowed=selected(scope).includes(k)&&(scope.id!=='consent'||context?.extensionOffered?.[k]===true);x.disabled=busy||!allowed;if(!allowed)x.checked=false;}
 }
 for(const editor of document.querySelectorAll('.permission-editor')){
  const save=editor.querySelector('button[data-save]');if(save)save.disabled=busy||!selected(editor).length||(same(selected(editor),JSON.parse(editor.dataset.original||'[]'))&&writeSelected(editor)===(editor.dataset.originalWrite==='true')&&expandedSelected(editor)===(editor.dataset.originalExpanded==='true')&&grocerySelected(editor)===(editor.dataset.originalGrocery==='true')&&sameDomains(domainState(editor),JSON.parse(editor.dataset.originalDomains||'{}')));
 }
}
const setBusy=b=>{busy=b;syncControls()};
async function call(path,data){
 if(window.parent===window||typeof window.parent.basecampAssistantRequest!=='function')throw Error('Open Connected assistants from Basecamp Settings.');
 try{return await window.parent.basecampAssistantRequest(window,path.replace(/^\/link\//,''),data)}catch(e){if(e?.httpStatus===401){el('verify-card').hidden=false;el('connections').hidden=true;el('setup').hidden=true;}throw e}
}
function validConnection(c){
 return c&&extensionFlags(c.extensionEligible)&&extensionFlags(c.extensionWrites)&&extensionKeys.every(k=>!c.extensionWrites[k]||c.extensionEligible[k]&&c.categories?.includes(k))&&['fitnessEligible','nutritionEligible','profileEligible','goalsEligible','writeFitness','writeNutrition','writeProfile','writeGoals','workflows'].every(k=>typeof c[k]==='boolean')&&(!c.writeFitness||c.fitnessEligible&&c.categories?.includes('fitness'))&&(!c.writeNutrition||c.nutritionEligible&&c.categories?.includes('nutrition'))&&(!c.writeProfile||c.profileEligible&&c.categories?.includes('profile'))&&(!c.writeGoals||c.goalsEligible&&c.categories?.includes('goals'))&&(!c.workflows||[c.writeLife,c.writeGroceries,c.writeFitness,c.writeNutrition].filter(Boolean).length>=2)&&typeof c.writeEligible==='boolean'&&typeof c.writeLife==='boolean'&&typeof c.expandedTasks==='boolean'&&typeof c.groceryEligible==='boolean'&&typeof c.writeGroceries==='boolean'&&(!c.expandedTasks||c.writeLife)&&(!c.writeGroceries||c.groceryEligible&&c.categories?.includes('nutrition'))&&(!c.writeLife||(c.writeEligible&&c.categories?.includes('life')))&&Object.hasOwn(names,c.provider)&&typeof c.linked==='boolean'&&Array.isArray(c.categories)&&new Set(c.categories).size===c.categories.length&&c.categories.every(k=>Object.hasOwn(modules,k))&&(c.linked?c.categories.length>0&&Number.isSafeInteger(c.expiresAt)&&/^[A-Za-z0-9_-]{43}$/.test(c.permissionRevision):c.categories.length===0)
}

// Presets only change visible, eligible checkboxes. Authorization/save remains
// an explicit review; unavailable OAuth scopes are never synthesized.
function addAccessPresets(scope,missing,accountMode){
 const old=scope.querySelector('.access-presets');if(old)old.remove();
 const box=node('section','access-presets'),buttons=node('div','provider-actions');
 const apply=full=>{
  if(busy)return;
  const inputs=[...scope.querySelectorAll('input[type="checkbox"]')].filter(x=>!x.closest('[hidden]'));
  for(const x of inputs)if(Object.hasOwn(modules,x.value))x.checked=true;
  syncControls();
  for(const x of inputs)if(!Object.hasOwn(modules,x.value)&&!x.hasAttribute('data-workflow'))x.checked=full&&!x.disabled;
  // Dependencies (expanded Life, combined workflows) follow the domain checks.
  syncControls();
  for(const x of inputs)if(x.hasAttribute('data-expanded')||x.hasAttribute('data-workflow'))x.checked=full&&!x.disabled;
  syncControls();
 };
 if(accountMode!=='read-only')buttons.append(button('Full available access','secondary',()=>apply(true)));
 buttons.append(button('Read only','secondary',()=>apply(false)));
 box.append(buttons,node('p','small','Choose a preset or customize below. Every change still requires review and confirmation.'));
 if(missing.length&&accountMode!=='read-only')box.append(node('p','scope-warning','Not offered by this connection: '+missing.join(', ')+'. Reauthorize in the assistant to request these actions. If they are still missing, recreate the connector with the current server URL.'));
 if(scope.id==='consent')scope.querySelector('fieldset').before(box);else scope.prepend(box);
}
function missingActions(offered,accountMode){
 if(accountMode==='read-only')return [];
 const missing=[];
 for(const [key,label] of [['write','Life'],['grocery','Groceries'],['fitness','Fitness'],['nutrition','Nutrition'],['profile','Profile'],['goals','Goals']])if(!offered[key])missing.push(label);
 for(const k of extensionKeys)if((k!=='calendar'||accountMode==='owner')&&!offered.extensions?.[k])missing.push(extensionLabels[k][0].replace(/ actions$/,''));
 return missing;
}

function renderConnection(c){
 const card=node('article','provider'),head=node('div','provider-head'),title=node('h3','provider-name',names[c.provider]),badge=node('span',c.linked?'connection-state connected':'connection-state',c.linked?'Connected':'Not connected');
 const logo=document.createElement('img');logo.src='./assistant-assets/'+c.provider+'.svg';logo.alt='';logo.width=26;logo.height=26;title.prepend(logo);
 head.append(title,badge);card.append(head);
 if(!c.linked){card.append(node('p','small','Connect from '+names[c.provider]+' using the server URL below.'));return card}
 const expires=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(c.expiresAt));
 card.append(node('p','small',(c.writeLife||c.writeGroceries||c.writeFitness||c.writeNutrition||c.writeProfile||c.writeGoals||Object.values(c.extensionWrites).some(Boolean)?'Actions with confirmation':'Read-only')+' · Expires '+expires));
 if(c.timeZone)card.append(node('p','small','Calendar timezone: '+c.timeZone));
 const chips=node('div','permission-chips');for(const k of c.categories)chips.append(node('span','permission-chip',modules[k][0]));card.append(chips);if(c.expandedTasks||c.writeGroceries||c.writeFitness||c.writeNutrition||c.writeProfile||c.writeGoals||c.workflows||Object.values(c.extensionWrites).some(Boolean))card.append(node('p','small',[c.expandedTasks?'Expanded tasks':null,c.writeGroceries?'Groceries':null,c.writeFitness?'Fitness actions':null,c.writeNutrition?'Nutrition actions':null,c.writeProfile?'Profile actions':null,c.writeGoals?'Goal actions':null,c.workflows?'Combined workflows':null,...extensionKeys.filter(k=>c.extensionWrites[k]).map(k=>extensionLabels[k][0])].filter(Boolean).join(' · ')+' enabled'));
 const actions=node('div','provider-actions'),editor=node('div','permission-editor');editor.hidden=true;editor.dataset.original=JSON.stringify(c.categories);editor.dataset.originalWrite=String(c.writeLife);editor.dataset.originalExpanded=String(c.expandedTasks);editor.dataset.originalGrocery=String(c.writeGroceries);editor.dataset.originalDomains=JSON.stringify({writeFitness:c.writeFitness,writeNutrition:c.writeNutrition,writeProfile:c.writeProfile,writeGoals:c.writeGoals,workflows:c.workflows,extensionWrites:c.extensionWrites});
 const manage=button('Manage permissions','secondary',()=>{
  for(const other of document.querySelectorAll('.permission-editor'))if(other!==editor){other.hidden=true;other.parentElement.querySelector('[data-manage]').setAttribute('aria-expanded','false')}
  const open=editor.hidden;editor.hidden=!open;manage.setAttribute('aria-expanded',String(open));if(open){for(const x of editor.querySelectorAll('input'))x.checked=x.dataset.write==='true'?c.writeLife:x.dataset.expanded==='true'?c.expandedTasks:x.dataset.grocery==='true'?c.writeGroceries:x.dataset.fitness==='true'?c.writeFitness:x.dataset.nutrition==='true'?c.writeNutrition:x.dataset.profile==='true'?c.writeProfile:x.dataset.goals==='true'?c.writeGoals:x.dataset.workflow==='true'?c.workflows:x.dataset.extension?c.extensionWrites[x.dataset.extension]:c.categories.includes(x.value);syncControls()}
 });
 manage.dataset.manage='true';manage.setAttribute('aria-expanded','false');
 const disconnect=button('Disconnect','danger',async()=>{
  if(busy||!confirm('Disconnect '+names[c.provider]+' from Basecamp? Access stops without affecting the other assistant.'))return;
  setBusy(true);try{await call('/link/disconnect',{provider:c.provider});await load();status(names[c.provider]+' disconnected.')}catch(e){status(e.message)}finally{setBusy(false)}
 });
 actions.append(manage,disconnect);card.append(actions);
 const fieldset=node('fieldset','permission-fields'),legend=node('legend','', 'Modules shared with '+names[c.provider]);fieldset.append(legend);
 for(const [key,[name,description]] of Object.entries(modules)){if(key==='calendar'&&c.accountMode!=='owner')continue;
  const label=node('label','module-choice'),input=node('input');input.type='checkbox';input.value=key;input.checked=c.categories.includes(key);input.onchange=syncControls;
  const copy=node('span','module-copy');copy.append(node('strong','',name),node('span','',description));label.append(input,copy);fieldset.append(label)
 }
 editor.append(fieldset,node('p','small','Select at least one module. Access covers the last 90 days through 7 days ahead; no private notes, demographics or body measurements. To remove all access, disconnect.'));
 const actionBox=(key,checked,title,description)=>{
  const label=node('label','module-choice'),input=node('input'),copy=node('span','module-copy');
  input.type='checkbox';input.dataset[key]='true';input.checked=checked;input.onchange=syncControls;copy.append(node('strong','',title),node('span','',description));label.append(input,copy);return label;
 };
 if(c.writeEligible){
  const section=node('section','action-permission');section.append(actionBox('write',c.writeLife,'Allow Life actions with confirmation','Add dated to-dos, complete to-dos and check off due habits. The server cannot independently verify the conversation.'),actionBox('expanded',c.expandedTasks,'Allow expanded task management','Rename, reschedule, set priority or reopen a completed to-do with confirmation.'));editor.append(section);
 }
 if(c.groceryEligible){const section=node('section','action-permission');section.append(actionBox('grocery',c.writeGroceries,'Allow grocery access and confirmed actions','Read groceries, add items, change quantities, check or uncheck items. Requires Nutrition. No purchases.'));editor.append(section)}
 
 const domainSection=node('section','action-permission');
 if(c.fitnessEligible)domainSection.append(actionBox('fitness',c.writeFitness,'Allow Fitness actions with confirmation','Plan workouts, log sets, edit exercises and finish or reopen sessions.'));
 if(c.nutritionEligible)domainSection.append(actionBox('nutrition',c.writeNutrition,'Allow Nutrition actions with confirmation','Plan empty meal slots and log or unlog meals.'));
 if(c.profileEligible)domainSection.append(actionBox('profile',c.writeProfile,'Allow profile updates with confirmation','Change one routine preference at a time. No private details or account settings.'));
 if(c.goalsEligible)domainSection.append(actionBox('goals',c.writeGoals,'Allow goal updates with confirmation','Change one explicitly chosen activity, sleep or habit target.'));
 domainSection.append(actionBox('workflow',c.workflows,'Allow combined workflows','Confirm independent actions together; all save or none do. Requires at least two of Life, Groceries, Fitness or Nutrition actions.'));if(c.accountMode!=='read-only')editor.append(domainSection);
 const extra=node('section','action-permission');extra.append(node('h3','','Libraries & routines'));
 for(const k of extensionKeys){if(k==='calendar'&&c.accountMode!=='owner')continue;if(c.extensionEligible[k]){const [label,description]=extensionLabels[k],box=actionBox('extension',c.extensionWrites[k],label+' with confirmation',description);box.querySelector('input').dataset.extension=k;extra.append(box)}}
 if(extra.querySelector('input'))editor.append(extra);
 addAccessPresets(editor,missingActions({write:c.writeEligible,grocery:c.groceryEligible,fitness:c.fitnessEligible,nutrition:c.nutritionEligible,profile:c.profileEligible,goals:c.goalsEligible,extensions:c.extensionEligible},c.accountMode),c.accountMode);
 const row=node('div','provider-actions'),cancel=button('Cancel','secondary',()=>{editor.hidden=true;manage.setAttribute('aria-expanded','false')}),save=button('Save permissions','',async()=>{
  if(busy)return;const categories=selected(editor),writeLife=writeSelected(editor),expandedTasks=expandedSelected(editor),writeGroceries=grocerySelected(editor),domains=domainState(editor);if(!categories.length||(same(categories,c.categories)&&writeLife===c.writeLife&&expandedTasks===c.expandedTasks&&writeGroceries===c.writeGroceries&&sameDomains(domains,c)))return;
  const added=categories.filter(k=>!c.categories.includes(k)),newActions=[writeLife&&!c.writeLife?'confirmed Life actions':null,expandedTasks&&!c.expandedTasks?'expanded task management':null,writeGroceries&&!c.writeGroceries?'read and confirmed grocery actions':null,domains.writeFitness&&!c.writeFitness?'Fitness actions':null,domains.writeNutrition&&!c.writeNutrition?'Nutrition actions':null,domains.writeProfile&&!c.writeProfile?'profile updates':null,domains.writeGoals&&!c.writeGoals?'goal updates':null,domains.workflows&&!c.workflows?'combined workflows':null,...extensionKeys.filter(k=>domains.extensionWrites[k]&&!c.extensionWrites[k]).map(k=>extensionLabels[k][0])].filter(Boolean);
  if((added.length||newActions.length)&&!confirm('Allow '+names[c.provider]+' '+[added.length?'to read '+added.map(k=>modules[k][0]).join(', '):null,newActions.length?'to use '+newActions.join(', '):null].filter(Boolean).join(' and ')+' in your real Basecamp account?'))return;
  setBusy(true);
  try{
   const result=await call('/link/permissions',{provider:c.provider,categories,expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeLife,writeConsentVersion:1,expandedTasks,writeGroceries,expandedConsentVersion:1,...domains,extensionConsentVersion:1,setupConsentVersion:1,domainConsentVersion:1});
   if(!validConnection(result.connection)||result.connection.provider!==c.provider||!same(result.connection.categories,categories)||result.connection.writeLife!==writeLife||result.connection.expandedTasks!==expandedTasks||result.connection.writeGroceries!==writeGroceries||!sameDomains(result.connection,domains))throw Error('Permissions could not be verified. Refresh the connection.');
   card.replaceWith(renderConnection(result.connection));status(names[c.provider]+' permissions updated.');
  }catch(e){if(e.httpStatus===409){await load();status(e.message)}else status(e.message)}finally{setBusy(false)}
 });save.dataset.save='true';save.disabled=true;row.append(cancel,save);editor.append(row);card.append(editor);return card
}

async function load(){
 const epoch=++sequence;
 el('connections').hidden=true;el('setup').hidden=true;el('verify-card').hidden=true;el('list').replaceChildren();status('Checking connections…');
 try{
  const {connections}=await call('/link/status',{});if(epoch!==sequence)return;
  if(!Array.isArray(connections)||connections.length!==2||new Set(connections.map(c=>c?.provider)).size!==2||connections.some(c=>!validConnection(c)))throw Error('Could not verify assistant connections.');
  for(const c of connections)el('list').append(renderConnection(c));
  el('connections').hidden=false;el('setup').hidden=false;status('');
 }catch(e){if(epoch===sequence)status(e.message)}finally{syncControls()}
}
el('verify').onclick=async()=>{if(busy)return;setBusy(true);try{await call('/link/verify',{});await load()}catch(e){status(e.message)}finally{setBusy(false)}};
el('refresh').onclick=async()=>{if(busy)return;setBusy(true);try{await load()}finally{setBusy(false)}};
el('copy-url').onclick=async()=>{try{await navigator.clipboard.writeText(el('server-url').value);status('MCP server URL copied.')}catch{el('server-url').focus();el('server-url').select();status('Select and copy the server URL.')}};
if(window.parent!==window)window.parent.postMessage({type:'basecamp:intelligence-ready'},location.origin);
void load();
