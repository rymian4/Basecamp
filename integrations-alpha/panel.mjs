import {PROVIDERS,PROFILES} from './connections.mjs';
import {groups,supportedProviders} from './providers.mjs';
export function mountIntegrationPanel({doc,service,profile,onSwitch,onCalendar=()=>{},onClose=()=>{}}){
 const by=id=>doc.getElementById(id),dialog=by('alpha-integrations'),overview=by('alpha-overview'),consent=by('alpha-consent'),root=by('alpha-providers'),feedback=by('alpha-feedback');
 const state={provider:null,busy:new Set(),view:0};
 const elem=(tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
 function button(label,click,cls=''){const b=elem('button',cls,label);b.type='button';b.onclick=click;return b}
 function tell(message=''){feedback.textContent=message}
 function summary(id){
  const r=service.status(id),def=PROVIDERS[id],connected=r.status==='connected';
  const card=elem('article','alpha-provider'),heading=elem('div','alpha-provider-head'),identity=elem('div','alpha-identity');
  identity.append(elem('small','alpha-module',def.module),elem('h3','',def.name));
  heading.append(identity,elem('span',connected?'alpha-state connected':'alpha-state',connected?'Test connected':'Not connected'));
  card.append(heading,elem('p','alpha-description',def.summary));
  if(connected){
   const permissions=def.scopes.filter(s=>r.scopes.includes(s.id)).map(s=>s.label);
   card.append(elem('p','alpha-grants',permissions.join(' · ')));
   if(r.check){const when=new Date(r.check.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});card.append(elem('small','alpha-check',r.check.status==='ok'?'Mock check passed · '+when:'Mock check failed · '+when))}
  }
  const actions=elem('div','alpha-provider-actions');
  if(!connected){const action=button('Connect test provider',()=>showConsent(id),'alpha-primary');action.dataset.connect=id;actions.append(action)}
  else{
   const check=button(state.busy.has(id)?'Checking…':'Check connection',async()=>{
    const version=state.view;state.busy.add(id);render();
    try{
     const result=await service.check(id);
     if(!result.stale&&version===state.view)tell(result.status.check.status==='ok'?'Test provider check passed. No external service was contacted.':'Mock check failed. Try again.');
    }catch{if(version===state.view)tell('Unable to check this test connection.')}
    finally{state.busy.delete(id);if(version===state.view)render()}
   });check.dataset.check=id;check.disabled=state.busy.has(id);
   const manage=button('Permissions',()=>showConsent(id));manage.dataset.permissions=id;
   const disconnect=button('Disconnect',()=>{try{service.disconnect(id);tell(def.name+' test connection removed.');render()}catch{tell('Unable to remove the test connection.')}});disconnect.dataset.disconnect=id;disconnect.className='alpha-disconnect';
   actions.append(check,manage,disconnect)
  }
  if(def.kind==='calendar'){const calendars=button('Manage calendars',()=>{dialog.close();onCalendar('samples')});calendars.dataset.calendars=id;actions.append(calendars)}
  card.append(actions);
  if(id==='calendar'){const live=button('Open connected calendars',()=>{dialog.close();onCalendar('live')},'alpha-live-calendar');live.dataset.liveCalendar='true';card.append(live)}
  if(id==='kroger'){const live=button('Open live Kroger catalog',()=>doc.defaultView.location.assign('./kroger-catalog.html'),'alpha-live-calendar');live.dataset.liveKroger='true';card.append(live)}
  return card
 }
 function render(){
  if(state.provider)return;
  root.replaceChildren();
  try{for(const group of groups){
   const section=elem('section','alpha-provider-group');section.append(elem('h3','alpha-group-title',group.label));
   for(const p of supportedProviders(group.kind))section.append(summary(p.id));
   const planned=Object.values(PROVIDERS).filter(p=>p.kind===group.kind&&p.availability==='planned');
   if(planned.length)section.append(elem('p','alpha-planned','Future candidates: '+planned.map(p=>p.name).join(' · ')));
   root.append(section)
  }}
  catch{root.append(elem('p','alpha-notice','The test connection state could not be read. Reset this test profile in Alpha test details.'))}
 }
 function updateAuthorize(){by('alpha-authorize').disabled=!by('alpha-scope-choices').querySelector('input:checked')}
 function showConsent(id){
  try{
   const def=PROVIDERS[id],r=service.status(id);
   state.view++;state.provider=id;overview.hidden=true;consent.hidden=false;tell();
   by('alpha-consent-title').textContent=def.name;
   by('alpha-consent-copy').textContent='Choose which mock permissions to grant. You can remove this connection at any time.';
   const choices=by('alpha-scope-choices');choices.replaceChildren();
   for(const scope of def.scopes){
    const label=elem('label','alpha-scope'),check=elem('input'),copy=elem('span');
    check.type='checkbox';check.value=scope.id;check.checked=r.scopes.includes(scope.id);check.onchange=updateAuthorize;
    copy.append(elem('strong','',scope.label),elem('small','',scope.detail));label.append(check,copy);choices.append(label)
   }
   by('alpha-authorize').textContent=r.status==='connected'?'Save test permissions':'Connect test provider';updateAuthorize();by('alpha-back').focus()
  }catch{tell('Unable to open test permissions.')}
 }
 function showOverview(){state.view++;state.provider=null;overview.hidden=false;consent.hidden=true;render()}
 by('alpha-back').onclick=()=>{showOverview();tell();by('alpha-done').focus()};
 by('alpha-authorize').onclick=()=>{
  const id=state.provider;if(!id)return;
  try{
   const scopes=[...by('alpha-scope-choices').querySelectorAll('input:checked')].map(x=>x.value);
   service.connect(id,scopes);showOverview();tell(PROVIDERS[id].name+' is connected in test mode.');by('alpha-done').focus();
  }catch{tell('Choose valid test permissions.')}
 };
 const picker=by('alpha-profile');picker.value=profile;
 by('alpha-switch').disabled=true;picker.onchange=()=>{by('alpha-switch').disabled=picker.value===profile||!PROFILES.includes(picker.value)};
 by('alpha-switch').onclick=()=>{if(PROFILES.includes(picker.value)&&picker.value!==profile)onSwitch(picker.value)};
 by('alpha-done').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{state.view++;state.provider=null;onClose()});
 return {open(){if(dialog.open)return;showOverview();tell();picker.value=profile;by('alpha-switch').disabled=true;dialog.showModal();by('alpha-done').focus({preventScroll:true})}}
}
