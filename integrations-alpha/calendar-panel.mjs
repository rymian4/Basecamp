import {agenda,dayKey,parseCalendarSnapshot} from './calendars.mjs';
import {createLiveCalendarFrame} from './live-calendar-frame.mjs?v=12.2.9';
const friendlyDay=day=>new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
const friendlyTime=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
export function mountCalendarPanel({doc,store,onConnections,onClose=()=>{},onSummary=()=>{}}){
 const by=id=>doc.getElementById(id),dialog=by('alpha-calendars'),importPanel=by('cal-import'),file=by('cal-file'),name=by('cal-name'),preview=by('cal-preview'),confirm=by('cal-import-confirm'),feedback=by('cal-feedback');
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const tell=(s='')=>{feedback.textContent=s};
 const live=createLiveCalendarFrame({doc,win:doc.defaultView,host:by('cal-live-host'),onSummary});
 let view='live';
 function setView(next){
  view=next==='samples'?'samples':'live';const showLive=view==='live';dialog.querySelector('.alpha-sheet-body').scrollTop=0;
  by('cal-live-tab').setAttribute('aria-pressed',String(showLive));by('cal-sample-tab').setAttribute('aria-pressed',String(!showLive));
  by('cal-live').hidden=!showLive;by('cal-samples').hidden=showLive;
  if(showLive&&dialog.open)live.activate();else live.suspend();
  if(!showLive)render();else clearImport()
 }
 by('cal-live-tab').onclick=()=>setView('live');by('cal-sample-tab').onclick=()=>setView('samples');
 const close=()=>{live.suspend();dialog.close()};
 doc.defaultView.addEventListener('pagehide',live.suspend);
 doc.defaultView.addEventListener('pageshow',()=>{if(dialog.open&&view==='live')live.activate()});
 let draft=null,revision=0;
 function clearImport(){revision++;draft=null;file.value='';name.value='';preview.textContent='';confirm.disabled=true;importPanel.hidden=true}
 function render(){
  const sources=store.sources(),root=by('cal-sources'),items=by('cal-events');root.replaceChildren();items.replaceChildren();
  if(!sources.length)root.append(el('p','cal-empty','No calendars yet. Connect the Apple sample provider or import a calendar file.'));
  for(const source of sources){
   const row=el('div','cal-source'),label=el('label','cal-source-label'),toggle=el('input'),dot=el('span','cal-dot'),caption=el('span','cal-name');
   dot.style.backgroundColor=source.color;toggle.type='checkbox';toggle.checked=source.selected;toggle.dataset.source=source.id;
   toggle.onchange=()=>{store.setSelected(source.id,toggle.checked);renderAgenda()};
   caption.append(el('strong','',source.name),el('small','',source.mode==='mock'?'Apple Calendar · Sample':'Calendar file · Local snapshot'));
   label.append(toggle,dot,caption);row.append(label);
   if(source.mode==='snapshot'){const remove=el('button','cal-remove','Remove');remove.type='button';remove.dataset.removeSource=source.id;remove.onclick=()=>{store.removeSnapshot(source.id);render();tell('Calendar snapshot removed.');by('cal-import-open').focus()};row.append(remove)}
   root.append(row);
  }
  renderAgenda()
 }
 function renderAgenda(){
  const items=by('cal-events'),sources=store.sources(),now=dayKey();
  items.replaceChildren();
  const list=agenda(sources,now,Number(by('cal-range').value));
  if(!list.length){items.append(el('p','cal-empty',sources.some(s=>s.selected)?'No supported events in this date range.':'Select calendars to see their events.'));return}
  let day='';
  for(const item of list){
   if(item.day!==day){day=item.day;items.append(el('h4','cal-date',day===now?'Today · '+friendlyDay(day):friendlyDay(day)))}
   const row=el('article','cal-event'),dot=el('span','cal-dot'),data=el('div','cal-event-content');
   dot.style.backgroundColor=item.color;
   const when=item.allDay?(item.startDay<day?'All day · Ongoing':'All day'):(dayKey(new Date(item.startAt))<day?'Ongoing · Until '+friendlyTime(item.endAt):friendlyTime(item.startAt)+(item.endAt>item.startAt&&dayKey(new Date(item.endAt))===day?' – '+friendlyTime(item.endAt):''));
   data.append(el('strong','',item.title),el('small','',when+' · '+item.sourceName+(item.sourceMode==='mock'?' · Sample':'')));
   row.append(dot,data);items.append(row)
  }
 }
 by('cal-done').onclick=close;
 by('cal-connect').onclick=()=>{close();onConnections()};
 by('cal-range').onchange=renderAgenda;
 by('cal-import-open').onclick=()=>{clearImport();importPanel.hidden=false;tell();file.focus()};
 by('cal-import-cancel').onclick=()=>{clearImport();by('cal-import-open').focus()};
 file.onchange=async()=>{
  const active=++revision,chosen=file.files?.[0];draft=null;confirm.disabled=true;preview.textContent='';
  if(!chosen)return;
  try{
   if(chosen.size>1024*1024)throw Error('Choose an .ics file under 1 MB.');
   const parsed=parseCalendarSnapshot(await chosen.text());if(active!==revision)return;
   draft=parsed;name.value=parsed.name||chosen.name.replace(/\.ics$/i,'').slice(0,80);
   const skipped=parsed.warnings.recurring+parsed.warnings.unsupported+parsed.warnings.duplicate+parsed.warnings.cancelled;
   preview.textContent=parsed.events.length+' supported events ready.'+(skipped?' '+skipped+' entries skipped (recurring, unsupported, cancelled or duplicates).':'')+(parsed.warnings.recurring?' Recurring series are not expanded in this build.':'');
   confirm.disabled=parsed.events.length===0;
  }catch(error){if(active===revision)preview.textContent=error.message||'Unable to read this calendar file.'}
 };
 confirm.onclick=()=>{if(!draft||!draft.events.length)return;const parsed=draft;store.addSnapshot(parsed,name.value);clearImport();render();tell('Calendar snapshot imported. This is not live sync.');by('cal-import-open').focus()};
 dialog.addEventListener('cancel',()=>live.suspend());
 dialog.addEventListener('close',()=>{if(dialog.open)return;live.suspend();clearImport();onClose()});
 return {open(initial='live',route=null){if(dialog.open){setView(initial);if(route&&initial==='live')live.focus(route);return}clearImport();tell();dialog.showModal();setView(initial);if(route&&initial==='live')live.focus(route);by('cal-done').focus({preventScroll:true})}}
}
