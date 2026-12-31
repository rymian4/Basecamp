import {validateChoices,presetChoices,selectedPreset} from './intelligence-preferences.mjs?v=6.2.0';
// No Firebase SDK or credential storage in this frame. The mounted, authenticated
// parent planner performs each bounded native request on behalf of this view.
const settingsMode=new URLSearchParams(location.search).get('view')==='permissions';
const notifyParent=type=>{if(window.parent!==window)window.parent.postMessage({type},location.origin)};
async function request(path,data){
 if(window.parent===window||typeof window.parent.basecampNativeRequest!=='function')throw Error('owner_sign_in_required');
 return window.parent.basecampNativeRequest(window,path,data);
}
const by=id=>document.getElementById(id),modules=[['life','Life & tasks'],['fitness','Fitness'],['nutrition','Nutrition'],['wellness','Health & wellness'],['profile','Profile & interests'],['goals','Goals'],['fitnessLibrary','Workout library'],['nutritionLibrary','Meal & food library'],['customLists','Custom lists'],['habits','Habits'],['checkins','Daily check-ins'],['groceries','Groceries'],['calendar','Apple Calendar']];
const analysisModules=new Set(['life','fitness','nutrition','wellness']);
let preferenceRevision=null,preferenceAvailable=false,session=null,pending=null,previousRead=null,conversation=[],busy=false,epoch=0,expiryTimer,reviewTimer;
const say=t=>by('status').textContent=t;

const prompt=by('prompt');
let waitingDraft='',savedChoices=null,protectedDraft=false;
function reportDraft(){
 const next=!!(pending||waitingDraft||prompt.value||by('refine-prompt').value);
 if(next===protectedDraft)return;
 protectedDraft=next;
 if(window.parent!==window)window.parent.postMessage({type:'basecamp:record-pending',pending:next},location.origin);
}
function syncDraft(){
 if(waitingDraft&&!busy&&!pending&&preferenceAvailable&&!prompt.value){
  prompt.value=waitingDraft;
  waitingDraft='';
 }
 by('draft-note').hidden=!waitingDraft||!preferenceAvailable;
 by('use-next').hidden=busy||!!pending||!!prompt.value;
 by('composer').hidden=settingsMode||!preferenceAvailable||!!pending||(!session&&!prompt.value);
 by('send').hidden=!session;
 by('send-note').textContent=session?'The AI provider receives your request. You review every change before saving.':'Start a session to send this request. Nothing has been sent.';
 by('calendar-tip').hidden=!prompt.value||!!document.querySelector('[data-read=calendar]:checked');
 reportDraft();
}
window.addEventListener('message',e=>{
 if(settingsMode||window.parent===window||e.origin!==location.origin||e.source!==window.parent)return;
 const data=e.data;
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||
    !Object.hasOwn(data,'type')||!Object.hasOwn(data,'text')||data.type!=='basecamp:record-draft'||
    typeof data.text!=='string'||data.text.length>800||!data.text.trim())return;
 // Keep the editor and any review intact, even while returning to a mounted tool.
 if(!waitingDraft&&prompt.value!==data.text)waitingDraft=data.text;
 syncDraft();
 if(session&&!busy&&!pending&&!waitingDraft)by('composer').scrollIntoView({block:'nearest'});
});
prompt.oninput=()=>{
 reportDraft();by('use-next').hidden=busy||!!pending||!!prompt.value;
 by('calendar-tip').hidden=!prompt.value||!!document.querySelector('[data-read=calendar]:checked');
};
by('use-next').onclick=()=>{if(!busy&&!pending&&!prompt.value)syncDraft()};
by('refine-prompt').oninput=reportDraft;
const clearReview=()=>{pending=null;clearTimeout(reviewTimer);by('review').hidden=true;by('exact').open=false;by('preview').replaceChildren();by('command').replaceChildren();by('refine-form').hidden=true;by('refine-prompt').value='';};

function clearSession(){
 session=null;conversation=[];setPrevious(null);clearTimeout(expiryTimer);clearReview();
 by('messages').replaceChildren();by('quick').replaceChildren();by('quick-panel').hidden=true;
 by('chat').hidden=true;by('permissions').hidden=true;by('expiry').textContent='';
}
const human=k=>({allDay:'All day',start:'Starts',end:'Ends',nutrition:'Recorded nutrition',timeZone:'Time zone',readOnly:'Read only',targetTitle:'Existing event',calendarId:'Calendar ID',eventId:'Event ID'}[k]||k.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase()));
function view(value,depth=0){
 const node=document.createElement('div');node.className='data';
 if(value===null||value===undefined){node.textContent='Not recorded';return node}
 if(typeof value!=='object'){node.textContent=typeof value==='boolean'?(value?'Yes':'No'):String(value);return node}
 if(Array.isArray(value)){if(!value.length){node.textContent='None';return node}const ul=document.createElement('ul');for(const v of value){const li=document.createElement('li');li.append(view(v,depth+1));ul.append(li)}node.append(ul);return node}
 const dl=document.createElement('dl');for(const [k,v] of Object.entries(value)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=human(k);dd.append(view(v,depth+1));dl.append(dt,dd)}node.append(dl);return node;
}
function planPreview(p){
 if(!p||!['plan_workout','plan_meals','replace_planned_meals','plan_weekly_meals','plan_weekly_workouts'].includes(p.type))return view(p);
 const node=document.createElement('div');node.className='plan-preview';
 const heading=document.createElement('h3');heading.textContent=p.title||'Draft plan';node.append(heading);
 const detail=document.createElement('p');detail.textContent=p.detail||p.date||'';node.append(detail);
 if(p.rows?.length){const list=document.createElement('div');list.className='plan-notes';for(const r of p.rows){const line=document.createElement('p');line.textContent=r.label+': '+r.value;list.append(line)}node.append(list)}
 const card=(title,data)=>{const section=document.createElement('section');section.className='plan-card';const h=document.createElement('h4');h.textContent=title;section.append(h,view(data));return section};
 if(Array.isArray(p.exercises))for(const e of p.exercises){const {title,name,...rest}=e;node.append(card(title||name||'Exercise',rest))}
 else if(Array.isArray(p.days))for(const d of p.days){const section=document.createElement('section');section.className='plan-day';const title=document.createElement('h4');title.textContent=d.date+(d.title?' · '+d.title:'');section.append(title);for(const e of d.exercises??[]){const {title,name,...rest}=e;section.append(card(title||name||'Exercise',rest))}for(const m of d.meals??[])section.append(card(m.mealType+' · '+m.name,m));node.append(section)}
 else if(Array.isArray(p.meals))for(const m of p.meals)node.append(card(m.mealType+' · '+m.name,m));
 return node
}
function bubble(value,kind='assistant'){const n=document.createElement('article');n.className='bubble '+kind;if(typeof value==='string')n.textContent=value;else n.append(view(value));by('messages').append(n);n.scrollIntoView({block:'nearest',behavior:'smooth'});}
function setPrevious(ref){previousRead=ref||null;const n=by('context-indicator');n.hidden=!previousRead;if(!previousRead){n.textContent='';return}const cats=previousRead.categories??[previousRead.category];n.textContent='Follow-up context: '+cats.map(k=>modules.find(([x])=>x===k)?.[1]??k).join(' + ')+' · '+previousRead.date+(previousRead.endDate?' – '+previousRead.endDate:'');}
function rememberExchange(message,result){
 if(!session?.conversation||result.state!=='answer'||result.contextSource||result.contextual||result.retiredDraft||typeof result.text!=='string')return;
 const privateText=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|https?:\/\/|\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b|\bAIza[A-Za-z0-9_-]{30,}\b|\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b|\b(?:password|api key|access token|client secret)\s*[:=]|-----BEGIN [A-Z ]*PRIVATE KEY-----|[\x00-\x09\x0b-\x1f\x7f]/i;
 if([message,result.text].some(t=>!t.trim()||t.length>800||privateText.test(t)))return;
 conversation.push({user:message,assistant:result.text});conversation=conversation.slice(-4);
 while(new TextEncoder().encode(JSON.stringify(conversation)).length>4800)conversation.shift();
}
function planningEnabled(){return ['fitness','nutrition'].some(k=>document.querySelector('[data-read='+k+']')?.checked&&document.querySelector('[data-write='+k+']')?.checked&&document.querySelector('[data-analysis='+k+']')?.checked)}
function updatePlanning(){const c=by('context-planning'),eligible=planningEnabled();if(!eligible)c.checked=false;c.disabled=busy||!eligible}
function choicesFromUI(){
 return {version:1,read:[...document.querySelectorAll('[data-read]:checked')].map(x=>x.dataset.read),write:[...document.querySelectorAll('[data-write]:checked')].map(x=>x.dataset.write),analysis:[...document.querySelectorAll('[data-analysis]:checked')].map(x=>x.dataset.analysis),workflows:by('workflows').checked,contextPlanning:by('context-planning').checked,conversation:by('conversation').checked};
}

function updateSummary(){
 const c=choicesFromUI(),preset=selectedPreset(c);
 const calendarOnly=c.read.length===1&&c.read[0]==='calendar'&&!c.write.length&&!c.analysis.length&&!c.workflows&&!c.contextPlanning&&!c.conversation;
 for(const key of ['full','read','clear','calendar'])by('preset-'+key).setAttribute('aria-pressed',String(key==='calendar'?calendarOnly:key===preset));
 const names=keys=>keys.length>2?keys.length+' modules':modules.filter(([k])=>keys.includes(k)).map(([,label])=>label).join(' and ');
 const summary=[c.read.length?'Read '+names(c.read):'No record access'];
 if(c.read.length)summary.push(c.write.length?'Confirm changes to '+names(c.write):'No edits',c.analysis.length?'AI analysis of '+names(c.analysis):'No AI analysis');
 if(c.workflows)summary.push('Combined actions');
 if(c.contextPlanning)summary.push('Contextual planning');
 if(c.conversation)summary.push('Session context');
 by('access-summary').textContent=summary.join(' · ');
 by('calendar-tip').hidden=!prompt.value||c.read.includes('calendar');
 by('start').disabled=busy||!preferenceAvailable||!c.read.length;
}
function clearChoices(){for(const c of document.querySelectorAll('#scopes input,#analysis-scopes input,#workflows,#context-planning,#conversation'))c.checked=false;updatePlanning();updateSummary();by('forget').hidden=true}
function applyChoices(choice){
 if(!choice){clearChoices();return;}
 for(const c of document.querySelectorAll('[data-read]'))c.checked=choice.read.includes(c.dataset.read);
 for(const c of document.querySelectorAll('[data-write]'))c.checked=choice.write.includes(c.dataset.write);
 for(const c of document.querySelectorAll('[data-analysis]'))c.checked=choice.analysis.includes(c.dataset.analysis);
 by('workflows').checked=choice.workflows;by('context-planning').checked=choice.contextPlanning===true;updatePlanning();by('conversation').checked=choice.conversation===true;updateSummary();
}

function controls(){
 if(window.parent!==window)window.parent.postMessage({type:'basecamp:native-busy',busy},location.origin);
 updatePlanning();updateSummary();syncDraft();
 for(const el of document.querySelectorAll('#custom-access input,.preset'))el.disabled=busy||el.dataset.write==='wellness'||el.id==='context-planning'&&!planningEnabled();
 for(const id of ['change','end','save-preferences','forget','conversation'])by(id).disabled=busy||!preferenceAvailable;
 for(const id of ['send','new-conversation'])by(id).disabled=busy||!!pending||!session;
 prompt.disabled=busy||!!pending;
 by('confirm').disabled=busy||!pending;by('cancel').disabled=busy||!pending;
 by('refine').disabled=busy||!pending?.refinable;by('refine-prompt').disabled=busy||!pending?.refinable;
 for(const b of by('quick').querySelectorAll('button'))b.disabled=busy||!!pending;
}
function applyPreference(result){
 if(result?.state!=='preferences'||result.version!=='6.2.0'||!(result.revision===null||typeof result.revision==='string'&&/^[A-Za-z0-9_-]{43}$/.test(result.revision))||result.choices!==null&&!validateChoices(result.choices))throw Error('temporarily_unavailable');
 preferenceRevision=result.revision;preferenceAvailable=true;applyChoices(result.choices||presetChoices('clear'));

 savedChoices=result.choices;
 by('forget').hidden=!savedChoices;
 by('preset-calendar').hidden=!!savedChoices;
 by('preference-status').textContent=savedChoices?'Saved choices through '+new Date(result.expiresAt).toLocaleDateString()+'. Review before starting.':'Choose only what you need. Every change requires confirmation.';
 by('choices').open=settingsMode;
 by('account-settings').open=settingsMode;
 by('permissions').hidden=false;controls();
}
async function loadPreferences(){
 preferenceAvailable=false;controls();
 try{applyPreference(await request('preferences',{}))}
 catch(e){by('retry').hidden=false;throw e}
}
async function savePreference(choices){
 try{
  applyPreference(await request('preferences-save',{choices,expectedRevision:preferenceRevision,confirmed:true,consent:'native-preferences-v1'}));
  say(choices?'Choices saved for your Basecamp account. No session started.':'Saved choices forgotten. No session started.');
 }catch(e){if(e.message==='native_preferences_changed'){await loadPreferences();say('Choices changed on another device. Review the latest selections before saving.')}else throw e}
}
by('save-preferences').onclick=()=>run(async()=>savePreference(choicesFromUI()));
by('forget').onclick=()=>run(async()=>savePreference(null));
const readable={record_tool_busy:'A record request is still running. Let it finish and try again.',record_change_cancelled:'Permissions and draft kept.',native_conversation_permission_required:'Enable session conversation context first.',native_weekly_limit:'Choose 2–7 consecutive dates from today through the next seven days, with up to 14 recipes or 40 exercises total.',native_draft_too_large:'The draft is too large. Request fewer meals or exercises.',native_draft_not_refinable:'This review cannot be revised. Request a new preview.',native_planning_permission_required:'Enable contextual planning plus Read, Actions and AI analysis for the requested module and any history modules in Change access.',native_planning_replace_explicit:'Request an explicit replacement, one unlogged meal slot at a time, or create a new plan.',native_planning_slot_mismatch:'The generated meal draft did not match the exact selected meal types. Nothing changed.',already_exists:'A plan already exists or no selected slots are empty. Request an explicit replacement if appropriate.',unsupported_or_protected_record:'This date or record is protected, already started, prepared, logged or unavailable. No change was made.',invalid_date:'Choose a valid date from today through the next seven days for planning.',insufficient_write_permission:'This action needs additional permission.',native_analysis_permission_required:'Enable AI analysis for every requested module in Change access. Direct reads remain available.',native_followup_required:'Read or analyze a module first, or include an exact date and module in your question.',native_context_invalid:'Could not validate the saved data for analysis. Nothing was shared in the analysis call.',native_context_too_large:'Too much saved data for analysis. Try fewer modules or a shorter date range.',native_session_expired:'Session expired or access changed. Start a new session.',insufficient_scope:'This action needs a permission you have not selected.',owner_sign_in_required:'Calendar and records are unavailable for this account.',calendar_access_required:'Enable Apple Calendar access in Calendar settings. Edits also require a write calendar.',calendar_target_not_unique:'Event title and original date did not identify exactly one event. Read the calendar and try a new request.',native_model_unavailable:'Intelligence could not interpret the message. No change was made.',native_provider_not_configured:'Intelligence provider configuration needs attention. No change was made.',native_provider_auth:'The AI provider denied the request. Your direct Basecamp reads still work.',native_provider_rejected:'The AI provider rejected the request. No change was made.',native_provider_rate_limited:'The AI provider is rate limited or has reached its usage quota.',native_provider_timeout:'The AI provider took too long to respond. No change was made.',native_provider_transport:'Could not reach the AI provider. Direct Basecamp reads are still available.',native_provider_incomplete:'The AI provider did not complete the response. No change was made.',native_provider_invalid_output:'The AI provider returned an invalid response. No change was made.',invalid_request:'Request could not be validated. Please use exact names, dates and values.',action_rate_limited:'Session usage limit reached. Try again later.',review_invalid_expired_or_used:'Review expired or was already used. Request a new preview.',stale_calendar_review:'Calendar changed since review. Read the calendar again.',planner_changed_review_again:'Your planner changed since review. Request a new preview.',calendar_outcome_unknown:'Calendar outcome is unknown. Check Apple Calendar directly before trying again.',write_outcome_unknown_check_basecamp:'Write outcome is unknown. Check Basecamp before any new action.'};

function error(e,confirming=false){
 const code=e?.message||'';
 const msg=readable[code]||(confirming?'Could not verify the outcome. Check the actual record before attempting another action.':'Could not connect. Try again when ready.');
 say(msg);
 if(code==='native_session_expired'&&session){expire();return}
 if(session)bubble(msg,'error');
}
async function run(fn,{confirming=false}={}){
 if(busy)return;
 busy=true;controls();const stamp=epoch;
 try{await fn(()=>stamp===epoch)}catch(e){if(stamp===epoch)error(e,confirming)}
 finally{if(stamp===epoch){busy=false;controls()}}
}
function expire(){
 const inFlight=busy;
 epoch++;busy=false;clearSession();preferenceAvailable=false;
 // A tool may remain mounted behind the sheet. Never reload a hidden account.
 if(window.frameElement&&!window.frameElement.getClientRects().length){
  controls();say('Session expired. Reconnect to review your permissions.');by('retry').hidden=false;
  return;
 }
 run(async()=>{
  await loadPreferences();
  say(inFlight?'Access expired during a request. Check the record before trying again.':'Session expired. Review access to start again.');
 });
}
for(const [key,name] of modules){const row=document.createElement('div');row.className='scope-row';const text=document.createElement('span');text.textContent=name;const read=document.createElement('input');read.type='checkbox';read.setAttribute('aria-label','Read '+name);read.dataset.read=key;row.append(text,read);const w=document.createElement('input');w.type='checkbox';w.setAttribute('aria-label','Actions '+name);w.dataset.write=key;w.disabled=key==='wellness';w.hidden=key==='wellness';row.append(w);let analysis=null;if(analysisModules.has(key)){const label=document.createElement('label');label.className='analysis-choice';analysis=document.createElement('input');analysis.type='checkbox';analysis.dataset.analysis=key;analysis.setAttribute('aria-label','Analyze '+name);label.append(analysis,document.createTextNode(name));analysis.onchange=()=>{if(analysis.checked)read.checked=true;updatePlanning()};by('analysis-scopes').append(label)}read.onchange=()=>{if(!read.checked){w.checked=false;if(analysis)analysis.checked=false}updatePlanning()};w.onchange=()=>{if(w.checked)read.checked=true;updatePlanning()};by('scopes').append(row)}
for(const key of ['full','read','clear'])by('preset-'+key).onclick=()=>{if(!busy){applyChoices(presetChoices(key));by('custom-access').open=false}};
by('custom-access').addEventListener('change',()=>{updatePlanning();updateSummary()});

by('preset-calendar').onclick=()=>{
 if(busy||savedChoices||!preferenceAvailable)return;
 applyChoices({...presetChoices('clear'),read:['calendar']});
 by('choices').open=false;
};
by('start').onclick=()=>run(async current=>{
 const read=[...document.querySelectorAll('[data-read]:checked')].map(x=>x.dataset.read),write=[...document.querySelectorAll('[data-write]:checked')].map(x=>x.dataset.write);
 if(!preferenceAvailable||!read.length||settingsMode||session)return;
 const analysis=[...document.querySelectorAll('[data-analysis]:checked')].map(x=>x.dataset.analysis),workflows=by('workflows').checked,contextPlanning=by('context-planning').checked,conversationEnabled=by('conversation').checked;
 const result=await request('session',{read,write,analysis,contextPlanning,conversation:conversationEnabled,...(conversationEnabled?{conversationConsent:'native-conversation-v1'}:{}),...(contextPlanning?{planningConsent:'native-planning-v1'}:{}),...(analysis.length?{analysisConsent:'native-context-v1'}:{}),workflows,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,confirmed:true,consent:'native-session-v1'});
 if(!current())return;

 session=result;conversation=[];
 by('memory-indicator').textContent=result.conversation?'Session context on':'Session context off';
 by('permissions').hidden=true;by('chat').hidden=false;
 by('expiry').textContent='Until '+new Date(result.expiresAt).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
 expiryTimer=setTimeout(expire,Math.max(0,result.expiresAt-Date.now()));
 by('quick-panel').hidden=!read.length;
 const available=modules.filter(([k])=>read.includes(k)).sort(([a],[b])=>Number(b==='calendar')-Number(a==='calendar'));
 for(const [k,label] of available){
  const b=document.createElement('button');b.textContent=label;b.type='button';
  b.onclick=()=>{if(session&&!pending)run(async valid=>{
   say('Reading '+label+'…');
   const data=await request('read',{session:session.session,request:{kind:'read',category:k}});
   if(valid()){setPrevious(data.followUp);bubble(data.result);say('Saved data · read only')}
  })};
  by('quick').append(b);
 }
 say(read.length?'Tap a quick read or enter a request.':'No record access. Choose Change access to read your records.');
 window.scrollTo(0,0);
});
async function end(edit){
 if(pending&&!window.confirm('End this session and discard your unsaved review?'))return;
 const old=session;
 if(old)await request('revoke',{session:old.session});
 clearSession();await loadPreferences();
 by('choices').open=edit;
 say('Session ended.');window.scrollTo(0,0);
}
by('end').onclick=()=>run(()=>end(false));by('change').onclick=()=>run(()=>end(true));
async function initialize(){
 by('start').hidden=settingsMode;
 if(settingsMode)by('permissions-heading').textContent='Record permissions';
 busy=true;controls();by('retry').hidden=true;say('Connecting to your account…');
 try{await loadPreferences();say('')}
 catch(e){say(readable[e.message]||'Could not load your permissions. Try again when connected.')}
 finally{busy=false;controls();notifyParent('basecamp:intelligence-ready')}
}
by('retry').onclick=()=>{if(!busy)void initialize()};
function present(result){if(result.state==='answer'){if(result.contextSource){setPrevious(result.followUp);bubble(result.text);say('AI analysis of saved records · read only');return}setPrevious(null);bubble(result.text);say(result.contextual?'Planner-based clarification · no change':result.retiredDraft?'Previous draft retired. Request a new plan.':'Request complete.');return}if(result.state==='read'){setPrevious(result.followUp);bubble(result.result);say('Saved data · read only');return}if(result.state!=='review_required'||!result.reviewId||!result.command||!result.preview||!Number.isFinite(result.expiresAt))throw Error('invalid_request');setPrevious(null);pending=result;by('review').hidden=false;by('refine-form').hidden=!result.refinable;by('review-expiry').textContent=(result.contextDraft?'AI-generated draft. Verify prescriptions or ingredients before saving. ':'')+'Nothing changed. Review all values. Expires '+new Date(result.expiresAt).toLocaleTimeString();by('preview').append(planPreview(result.preview));by('command').append(view(result.command));reviewTimer=setTimeout(()=>{clearReview();controls();say('Review expired. Request a new preview.')},Math.max(0,result.expiresAt-Date.now()));by('review').scrollIntoView({block:'nearest',behavior:'smooth'});say('Waiting for your confirmation.');}

by('composer').onsubmit=e=>{
 e.preventDefault();if(!session||busy||pending)return;
 const message=prompt.value.trim();if(!message||message.length>800)return;
 run(async valid=>{
  bubble(message,'user');say('Checking…');
  const result=await request('ask',{session:session.session,message,...(previousRead?{previousRead}:{}),...(session.conversation&&conversation.length?{conversation}:{}),consent:'native-prompt-v1'});
  if(valid()){rememberExchange(message,result);present(result);prompt.value=''}
 });
};
prompt.onkeydown=e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229&&session){
  e.preventDefault();if(!e.repeat)by('composer').requestSubmit();
 }
};
by('cancel').onclick=()=>{if(!pending||busy)return;const review=pending;clearReview();if(!review.refinable){controls();say('Review cancelled. Nothing changed.');return}run(async valid=>{await request('discard',{session:session.session,reviewId:review.reviewId,command:review.command});if(valid())say('Draft cancelled. Nothing changed.')})};
by('refine-form').onsubmit=e=>{e.preventDefault();if(!pending?.refinable||!session||busy)return;const message=by('refine-prompt').value.trim();if(!message)return;const review=pending;clearReview();run(async valid=>{bubble(message,'user');say('Revising draft…');const result=await request('revise',{session:session.session,reviewId:review.reviewId,command:review.command,message,consent:'native-revision-v1'});if(valid())present(result)})};

by('new-conversation').onclick=()=>{
 if(!session||busy||pending)return;
 conversation=[];setPrevious(null);by('messages').replaceChildren();
 say('Results and follow-up context cleared. Your access is unchanged.');prompt.focus();
};
by('confirm').onclick=()=>{if(!pending||!session||busy)return;const review=pending;clearReview();run(async valid=>{say('Saving reviewed change…');const result=await request('confirm',{session:session.session,reviewId:review.reviewId,command:review.command,confirmed:true});if(!valid())return;if(result.state!=='saved')throw Error('temporarily_unavailable');bubble('Saved exact reviewed change.');bubble(result.action);say('Saved. Refresh Basecamp or Apple Calendar to verify.');},{confirming:true})};

window.addEventListener('pagehide',()=>{epoch++;prompt.value='';waitingDraft='';clearSession()});
void initialize();
