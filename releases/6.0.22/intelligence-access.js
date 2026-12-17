/* Device-scoped access choices. This module makes no network requests and never stores chat or planner records. */
(function(){
 'use strict';
 const options=Object.freeze({
  fitness:['Fitness','Workouts, schedules, exercises and logged sets'],
  nutrition:['Nutrition','Meals, macros and, for planning, saved meals and ingredients'],
  activity:['Activity','Steps, distance, exercise minutes and related targets'],
  life:['Life','Task and habit names, dates and completion'],
  goals:['Goals','Step, exercise, weekly workout and habit targets'],
  meal_library:['Saved meals','Saved meal names, recorded macros and ingredient names'],
  training_library:['Training library','Saved workout templates, exercise names, equipment and aliases'],
  lists:['Groceries & lists','List names, item names, quantities and checked status'],
  performance_goals:['Exercise goals','Saved exercise targets and due dates'],
  profile:['Profile & setup','Optional age, height, profile weight, self-reported gender and selected setup preferences; only when requested']
 });
 const names=Object.keys(options);
 const validId=uid=>typeof uid==='string'&&uid.length>0&&uid.length<=128;
 const key=uid=>'basecamp.intelligence.access.v1:basecamp-app-beta:'+encodeURIComponent(uid);
 const validList=v=>Array.isArray(v)&&v.length<=names.length&&v.every(n=>typeof n==='string'&&names.includes(n))&&new Set(v).size===v.length;
 const clean=scopes=>names.filter(name=>scopes.includes(name));
 function parse(raw){
  try{
   const v=JSON.parse(raw);
   if(!v||typeof v!=='object'||Object.keys(v).length!==3||v.version!==1||typeof v.enabled!=='boolean'||!validList(v.scopes)||(!v.enabled&&v.scopes.length))return null;
   return {enabled:v.enabled,scopes:clean(v.scopes)};
  }catch{return null;}
 }
 let current='',active=null;
 function raw(uid){try{return window.localStorage.getItem(key(uid));}catch{return undefined;}}
 function read(uid){
  if(!validId(uid)||uid!==current)return null;
  return parse(raw(uid));
 }
 function notify(){window.dispatchEvent(new Event('basecamp-access-change'));}
 function bind(uid){
  const next=validId(uid)?uid:'';
  if(next!==current){current=next;active?.cancel();}
  const button=document.getElementById('bc-access-open');
  if(button){
   button.hidden=!current;
   button.onclick=()=>{if(current)edit(current);};
  }
 }
 function store(uid,enabled,scopes,previous){
  if(!validId(uid)||uid!==current||typeof enabled!=='boolean'||!validList(scopes)||previous===undefined||previous!==raw(uid))return false;
  const value=JSON.stringify({version:1,enabled,scopes:enabled?clean(scopes):[]});
  try{window.localStorage.setItem(key(uid),value);if(raw(uid)!==value)return false;}catch{return false;}
  notify();return true;
 }
 function dialog(uid,missing){
  if(!validId(uid)||current!==uid||active||typeof document.createElement!=='function')return Promise.resolve('cancel');
  const previous=raw(uid),pref=parse(previous),ask=missing!==null;
  if(ask&&(previous===undefined||!validList(missing)||!missing.length||missing.some(s=>pref?.enabled&&pref.scopes.includes(s))))return Promise.resolve('cancel');
  const rows=ask?clean(missing):names;
  const modal=document.createElement('dialog');
  if(typeof modal.showModal!=='function')return Promise.resolve('cancel');
  modal.id='bc-access-dialog';modal.setAttribute('aria-labelledby','bc-access-heading');
  const fields=rows.map(n=>'<label class="bca-category"><input type="checkbox" value="'+n+'"><span><b>'+options[n][0]+'</b><small>'+options[n][1]+'</small></span></label>').join('');
  const summary=rows.map(n=>'<div class="bca-detail"><b>'+options[n][0]+'</b><small>'+options[n][1]+'</small></div>').join('');
  const name=rows.length===1?options[rows[0]][0]:'more planner';
  modal.innerHTML='<div class="bca-head"><h2 id="bc-access-heading">'+(ask?'Share '+name+' data?':'Intelligence access')+'</h2><button type="button" class="bca-dismiss" aria-label="Close" data-choice="cancel">×</button></div>'+
   '<div class="bca-body">'+(ask?'<p>Intelligence needs access to the following category to answer your question. Relevant details will be sent to OpenAI.</p>'+summary:
   '<label class="bca-master"><input type="checkbox" id="bca-enabled"><b>Remember data access</b></label>'+
   '<p>Allow OpenAI to interpret and answer messages using today’s date, recent chat and relevant details from the sections you select. You won’t need to approve each request. Memory has separate controls.</p>'+
   '<fieldset><legend>Allow automatically</legend>'+fields+'</fieldset>')+
   '<p class="bca-note">'+(ask?'“Always allow” remembers this category for your account on this device. “Allow once” applies only to this request.':'New and unchecked sections ask first. Turn off remembered access to be asked before each use. Choices apply to this account in this browser.')+' Data access does not grant permission to change your planner.</p>'+
   '<p class="bca-error" role="alert" hidden></p></div>'+
   '<div class="bca-actions"><button type="button" data-choice="cancel">Cancel</button>'+
   (ask?'<button type="button" data-choice="once">Allow once</button><button type="button" data-choice="always">Always allow</button>':'<button type="button" data-choice="save">Save</button>')+'</div>';
  const find=sel=>modal.querySelector(sel);
  const master=find('#bca-enabled'),fieldSet=find('fieldset'),inputs=[...modal.querySelectorAll('.bca-category input')];
  if(!ask){
   master.checked=pref?.enabled===true;
   for(const input of inputs)input.checked=!!pref?.scopes.includes(input.value);
   const update=()=>{fieldSet.disabled=!master.checked;};update();master.onchange=update;
  }
  return new Promise(resolve=>{
   const finish=choice=>{
    if(active?.modal!==modal)return;
    active=null;if(modal.open)modal.close();modal.remove();resolve(choice);
   };
   const error=message=>{const node=find('.bca-error');node.textContent=message;node.hidden=false;node.scrollIntoView({block:'nearest'});};
   active={modal,cancel:()=>finish('cancel')};
   modal.addEventListener('cancel',e=>{e.preventDefault();finish('cancel');});
   modal.addEventListener('close',()=>finish('cancel'));
   modal.addEventListener('click',e=>{
    const button=e.target.closest('button[data-choice]');if(!button)return;
    const choice=button.dataset.choice;
    if(choice==='cancel'||uid!==current){finish('cancel');return;}
    if(previous!==raw(uid)){error('Settings changed elsewhere. Close and reopen to review the latest choices.');return;}
    if(ask&&choice==='once'){finish('once');return;}
    if(choice!==(ask?'always':'save'))return;
    const scopes=ask?[...(pref?.enabled?pref.scopes:[]),...rows]:inputs.filter(x=>x.checked).map(x=>x.value);
    if(!store(uid,ask||master.checked,scopes,previous)){
     error('Could not save in this browser. Check site storage or keep using manual review.');return;
    }
    finish(choice);
   });
   try{document.body.appendChild(modal);modal.showModal();}catch{finish('cancel');}
  });
 }
 function edit(uid){return dialog(uid,null);}
 function request(uid,missing){return validList(missing)?dialog(uid,missing):Promise.resolve('cancel');}
 window.addEventListener('storage',event=>{
  if(!current||event.key!==null&&event.key!==key(current))return;
  active?.cancel();notify();
 });
 window.BasecampAccess=Object.freeze({read,request,bind,edit});
})();
