// The network-isolated editor only supplies an allowlisted UI destination.
// The chat reads its own authorized context from the existing callable service.
const routes=Object.freeze({home:['home','goals'],fitness:['train'],nutrition:['nutrition','groceries'],health:['health','goals'],life:['life','tasks','habits','groceries']});
const destinations=new Set(Object.values(routes).flat());
const shape=(data,length)=>data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).length===length;
export function chatRoute(data,production=false){
 if(!shape(data,3)||data.type!=='intelligence'||typeof data.section!=='string'||
    !Object.hasOwn(routes,data.section)||!routes[data.section].includes(data.destination))return null;
 const params=new URLSearchParams({from:data.section,source:'planner',return:data.destination,embed:'1',build:'11.4',alpha:'1'});
 if(production){
  params.delete('alpha');params.set('build','6.3.1');params.set('release','1');
  return './intelligence-6.3.1.html?'+params;
 }
 return './intelligence-actions.html?'+params;
}
export function createAlphaSheet({win,doc,origin,current,dirty,onSaved,onReturn,onAutomationSnapshot=()=>{},nativeTransport,assistantTransport}){
 const el=id=>doc.getElementById(id),sheet=el('chat-sheet'),host=el('chat-host'),hint=el('chat-state'),notice=el('chat-notice'),back=el('chat-back');
 const paths=new Set(['preferences','preferences-save','session','ask','read','confirm','revoke','revise','discard']);
 const titles={chat:'Intelligence',records:'Calendar & records',permissions:'Record permissions',connections:'Connected assistants'};
 const frames=new Map();
 let savingAccess=null,owner=null,section='',destination='',route='',mode='',automation=false,navigating=false,timer=null,draft='',busy=false,recordPending=false;
 const valid=()=>!!(owner?.ready&&current(owner)&&!owner.broken);
 const matches=(key,source)=>!!(source&&frames.get(key)?.frame.contentWindow===source&&valid());
 const active=(key,source)=>mode===key&&sheet.open&&matches(key,source);
 const bodyOK=body=>!!body&&typeof body==='object'&&!Array.isArray(body);
 win.basecampAlphaAccountMatches=(source,uid)=>matches('chat',source)&&uid===owner.uid;
 // Record access remains distinct from chat access. Only the visible, account-bound
 // tool can use the planner's callable bridge. Settings cannot ask or save actions.
 win.basecampNativeRequest=async(source,path,body)=>{
  const key=mode;
  if(!active(key,source)||!(key==='records'?paths.has(path):key==='permissions'&&['preferences','preferences-save'].includes(path))||
     !bodyOK(body)||typeof nativeTransport!=='function')throw Error('owner_sign_in_required');
  if(key==='permissions'&&path==='preferences-save'){
   if(busy)throw Error('record_tool_busy');
   if(recordPending&&!win.confirm('Changing permissions ends your record session and discards the unsaved record request. Continue?'))throw Error('record_change_cancelled');
  }
  const r=owner;
  const changing=key==='permissions'&&path==='preferences-save',request=changing?{}:null;
  if(changing)savingAccess=request;
  let result;
  try{
   result=await nativeTransport(r,path,body);
   if(owner===r&&changing&&result?.state==='preferences'){const waiting=draft;remove('records');draft=waiting}
  }finally{
   if(changing&&request===savingAccess){
    savingAccess=null;
    if(sheet.open&&mode==='records'&&valid())show('records');
   }
  }
  if(path==='confirm'&&result?.state==='saved'&&current(r))onSaved(r);
  if(owner!==r||!matches(key,source))throw Error('owner_sign_in_required');
  return result;
 };
 win.basecampAssistantRequest=async(source,path,body)=>{
  if(!active('connections',source)||!['status','permissions','disconnect','verify'].includes(path)||typeof assistantTransport!=='function'||!bodyOK(body)||(['status','verify'].includes(path)&&Object.keys(body).length!==0))throw Error('Open Connected assistants from Basecamp Settings.');
  const r=owner,result=await assistantTransport(r,path,body);
  if(owner!==r||!active('connections',source))throw Error('Account changed. Close and reopen Settings.');
  return result;
 };
 function remove(key){
  const item=frames.get(key);frames.delete(key);item?.frame.remove();
  if(key==='records'){busy=false;recordPending=false;draft='';back.title='Back to chat'}
 }
 function deliver(){
  const item=frames.get(mode);
  if(!sheet.open||!valid()||!item?.loaded)return;
  clearTimeout(timer);hint.hidden=true;
  if(mode==='chat')item.frame.contentWindow.postMessage(automation?{type:'basecamp:intelligence-automations'}:{type:'basecamp:intelligence-entry',section,destination},origin);
  if(mode==='records'&&draft){
   item.frame.contentWindow.postMessage({type:'basecamp:record-draft',text:draft},origin);
   draft='';
  }
 }
 function show(key){
  if(!sheet.open||!valid())return;
  clearTimeout(timer);mode=key;
  el('chat-title').textContent=titles[key];back.hidden=key!=='records';back.disabled=busy;
  for(const [name,item] of frames){item.frame.inert=item.frame.hidden=name!==key}
  if(key==='records'&&savingAccess){
   const item=frames.get(key);
   if(item)item.frame.hidden=item.frame.inert=true;
   hint.hidden=false;el('chat-retry').hidden=true;el('chat-load').textContent='Updating permissions…';
   return;
  }
  if(frames.get(key)?.loaded){deliver();return}
  hint.hidden=false;el('chat-retry').hidden=true;
  el('chat-load').textContent='Opening '+titles[key]+'…';
  if(!frames.has(key)){
   const frame=doc.createElement('iframe');
   frame.title=key==='chat'?'Basecamp Intelligence':titles[key];frame.referrerPolicy='no-referrer';
   frame.src=key==='chat'?route:key==='connections'?'./assistant-link-production.html?v=6.2.5':
    './integrations-alpha/records-631.html?view='+(key==='permissions'?'permissions':'chat');
   frames.set(key,{frame,loaded:false});host.appendChild(frame);
  }
  timer=setTimeout(()=>{
   if(valid()&&sheet.open&&mode===key&&!frames.get(key)?.loaded){
    el('chat-load').textContent='Still connecting. Check your connection and try again.';el('chat-retry').hidden=false;
   }
  },15000);
 }
 function resize(){
  const v=win.visualViewport;
  // Only the top-level viewport sees the iPhone keyboard. A zoom gesture
  // should magnify the UI without changing the editor or sheet height.
  if(v&&Math.abs((v.scale||1)-1)>.02)return;
  const height=v?.height||win.innerHeight,top=Math.max(0,v?.offsetTop||0);
  const offset=Math.max(0,win.innerHeight-height-top);
  const keyboard=win.innerHeight-height>105;
  const page=doc.body;
  page?.toggleAttribute?.('data-soft-keyboard',keyboard);
  if(keyboard){
   page?.style?.setProperty('--visible-height',Math.floor(height)+'px');
   page?.style?.setProperty('--visible-top',Math.floor(top)+'px');
  }
  if(!sheet.open)return;
  const ratio=keyboard||offset>72?1:win.innerWidth<=700?.94:.88;
  const pixels=Math.floor(height*ratio);
  page?.style?.setProperty('--chat-space',Math.floor(top+height-pixels)+'px');
  sheet.style.setProperty('--height',pixels+'px');
  sheet.style.setProperty('--bottom',Math.floor(offset)+'px');
 }
 function annotate(r){
  if(owner!==r)return;
  const draft=dirty(r);
  notice.hidden=!draft;
  notice.textContent=draft?'Chat uses saved data. Your unsaved planner edits stay separate.':'';
 }

 function open(r,data,view=''){
  const next=chatRoute(data,true);
  if(!next||sheet.open||!current(r)||r.broken||!r.ready)return;
  if(owner&&owner!==r)reset();
  owner=r;section=data.section;destination=data.destination;route=next;automation=view==='automations';
  navigating=false;sheet.showModal();resize();annotate(r);
  show(['permissions','connections'].includes(view)?view:'chat');
 }
 function reset(){
  clearTimeout(timer);savingAccess=owner=null;if(sheet.open)sheet.close();
  mode=section=destination=route='';automation=navigating=false;
  for(const key of frames.keys())remove(key);
 }
 function message(event){
  if(event.origin!==origin||!valid())return;
  const m=event.data,source=event.source;
  const key=[...frames.keys()].find(k=>matches(k,source));
  if(!key)return;
  if(shape(m,1)&&m.type==='basecamp:intelligence-ready'){
   if(!frames.get(key).loaded){frames.get(key).loaded=true;if(mode===key)deliver()}
   return;
  }
  if(key==='records'){
   if(shape(m,2)&&m.type==='basecamp:native-busy'&&typeof m.busy==='boolean')back.disabled=busy=m.busy;
   if(shape(m,2)&&m.type==='basecamp:record-pending'&&typeof m.pending==='boolean'){
    recordPending=m.pending;back.title=recordPending?'Back to chat. Your draft stays here.':'Back to chat';
   }
   return;
  }
  if(key!=='chat'||!frames.get(key).loaded)return;
  if(shape(m,2)&&m.type==='basecamp:intelligence-automation-summary'){onAutomationSnapshot(owner,m.summary);return}
  if(shape(m,1)&&m.type==='basecamp:intelligence-saved'){onSaved(owner);return}
  if(!active('chat',source))return;
  if(shape(m,1)&&m.type==='basecamp:intelligence-close'){sheet.close();return}
  if(shape(m,2)&&m.type==='basecamp:intelligence-navigate'&&destinations.has(m.destination)){owner.port.postMessage({type:'navigate',destination:m.destination});navigating=true;sheet.close();return}
  if(!shape(m,2)||typeof m.text!=='string'||m.text.length>800)return;
  if(m.type==='basecamp:records-open'){draft=m.text.trim();automation=false;show('records')}
  if(m.type==='basecamp:intelligence-quick'){owner.port.postMessage({type:'chat-quick',text:m.text.trim()});navigating=true;sheet.close()}
 }
 back.onclick=()=>{if(mode==='records'&&!busy){draft='';show('chat')}};
 el('chat-retry').onclick=()=>{
  if(!sheet.open||!valid()||frames.get(mode)?.loaded)return;
  const text=draft;remove(mode);draft=text;show(mode);
 };
 el('chat-close').onclick=()=>sheet.close();
 sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close()});
 sheet.addEventListener('close',()=>{
  if(sheet.open)return;
  clearTimeout(timer);mode=draft='';remove('connections');remove('permissions');
  for(const {frame} of frames.values())frame.inert=frame.hidden=true;
  if(valid()){if(!navigating)owner.port.postMessage({type:'focus'});onReturn(owner)}
  navigating=false;
 });
 win.addEventListener('resize',resize);win.addEventListener('pageshow',resize);
 win.visualViewport?.addEventListener('resize',resize);win.visualViewport?.addEventListener('scroll',resize);
 return {open,reset,message,annotate};
}
