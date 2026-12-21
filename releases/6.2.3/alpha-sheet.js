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
  params.delete('alpha');params.set('build','6.1.15');params.set('release','1');
  return './intelligence-6.1.15.html?'+params;
 }
 return './intelligence-actions.html?'+params;
}
export function createAlphaSheet({win,doc,origin,current,dirty,onSaved,onReturn,onAutomationSnapshot=()=>{},nativeTransport,assistantTransport}){
 const el=id=>doc.getElementById(id),sheet=el('chat-sheet'),host=el('chat-host'),hint=el('chat-state'),notice=el('chat-notice'),toggle=el('native-intelligence-toggle');
 const nativePaths=new Set(['preferences','preferences-save','session','ask','read','confirm','revoke','revise','discard']);
 let frame=null,nativeFrame=null,owner=null,section='',destination='',route='',panel='',loaded=false,mode='',timer=null,nativeTimer=null,nativeBusy=false,legacyAvailable=false,navigating=false;
 const valid=()=>!!(owner?.ready&&current(owner)&&!owner.broken);
 const nativeValid=source=>!!(nativeFrame&&source===nativeFrame.contentWindow&&sheet.open&&valid());
 win.basecampAlphaAccountMatches=(source,uid)=>!!(frame&&source===frame.contentWindow&&valid()&&uid===owner.uid);
 // Only the legacy preview uses its own Firebase sign-in. The new frame never
 // receives a Firebase token: the mounted planner authenticates each request.
 win.basecampNativeAccountMatches=(source,uid)=>nativeValid(source)&&mode==='preview'&&uid===owner.uid;
 win.basecampNativeRequest=async(source,path,body)=>{
  if(!nativeValid(source)||mode!=='native'||!nativePaths.has(path)||typeof nativeTransport!=='function'||!body||typeof body!=='object'||Array.isArray(body))throw Error('owner_sign_in_required');
  const r=owner,result=await nativeTransport(r,path,body);
  if(path==='confirm'&&result?.state==='saved'&&current(r))onSaved(r);
  if(!nativeValid(source)||owner!==r||mode!=='native')throw Error('owner_sign_in_required');
  return result;
 };
 win.basecampAssistantRequest=async(source,path,body)=>{
  if(!nativeValid(source)||mode!=='connections'||!['status','permissions','disconnect','verify'].includes(path)||typeof assistantTransport!=='function'||!body||typeof body!=='object'||Array.isArray(body)||(['status','verify'].includes(path)&&Object.keys(body).length!==0))throw Error('Open Connected assistants from Basecamp Settings.');
  const r=owner,result=await assistantTransport(r,path,body);
  if(!nativeValid(source)||owner!==r||mode!=='connections')throw Error('Account changed. Close and reopen Settings.');
  return result;
 };
 function updateToggle(){
  if(!toggle)return;
  toggle.hidden=!sheet.open||panel==='automations'||panel==='permissions'||panel==='connections';
  toggle.textContent=mode==='classic'?(legacyAvailable?'New preview':'New Intelligence'):'Classic chat';
  toggle.setAttribute('aria-pressed',String(mode!=='classic'));
  toggle.disabled=nativeBusy;
 }
 function closeNative(){
  clearTimeout(nativeTimer);nativeTimer=null;nativeBusy=false;
  const child=nativeFrame;nativeFrame=null;child?.remove();
 }
 function detachClassic(){clearTimeout(timer);loaded=false;const child=frame;frame=null;child?.remove()}
 function post(){
  if(!loaded||!sheet.open||!frame||!valid()||mode!=='classic')return;
  frame.contentWindow.postMessage(panel==='automations'?{type:'basecamp:intelligence-automations'}:{type:'basecamp:intelligence-entry',section,destination},origin);
 }
 function classic(){
  closeNative();mode='classic';
  el('chat-title').textContent='Intelligence';
  if(frame){frame.hidden=false;frame.inert=false;if(loaded){hint.hidden=true;post()}else{hint.hidden=false;el('chat-load').textContent='Opening Intelligence…';el('chat-retry').hidden=false}}
  else{
   loaded=false;hint.hidden=false;el('chat-retry').hidden=true;el('chat-load').textContent='Opening Intelligence…';
   frame=doc.createElement('iframe');frame.title='Basecamp Intelligence';frame.referrerPolicy='no-referrer';frame.src=route;host.appendChild(frame);
   timer=setTimeout(()=>{if(mode==='classic'&&!loaded&&valid()){el('chat-load').textContent='Intelligence is taking longer to connect.';el('chat-retry').hidden=false}},15000);
  }
  updateToggle();
 }
 function connections(){
  if(!valid()||!sheet.open||panel!=='connections')return;
  closeNative();mode='connections';el('chat-title').textContent='Connected assistants';
  if(frame){frame.hidden=true;frame.inert=true}
  nativeFrame=doc.createElement('iframe');nativeFrame.title='Connected assistants';nativeFrame.referrerPolicy='no-referrer';nativeFrame.src='./assistant-link-production.html?v=6.2.3';
  hint.hidden=false;el('chat-retry').hidden=true;el('chat-load').textContent='Opening connections…';host.appendChild(nativeFrame);
  nativeTimer=setTimeout(()=>{if(mode==='connections'&&nativeFrame){el('chat-load').textContent='Connections are taking longer to load.';el('chat-retry').hidden=false}},15000);
  updateToggle();
 }
 function native(legacy=false){
  if(!valid()||!sheet.open||panel==='automations')return;
  closeNative();mode=legacy?'preview':'native';
  el('chat-title').textContent=panel==='permissions'?'Intelligence permissions':'Intelligence';
  if(frame){frame.hidden=true;frame.inert=true}
  nativeFrame=doc.createElement('iframe');nativeFrame.title=legacy?'Basecamp Intelligence private preview':'Basecamp Intelligence';nativeFrame.referrerPolicy='no-referrer';
  nativeFrame.src=legacy?'./integrations-alpha/intelligence-alpha.html?embed=production&v=13.0-preview':'./integrations-alpha/intelligence-production-621.html?view='+(panel==='permissions'?'permissions':'chat')+'&v=6.2.1';
  hint.hidden=false;el('chat-retry').hidden=true;el('chat-load').textContent='Opening Intelligence…';host.appendChild(nativeFrame);
  nativeTimer=setTimeout(()=>{if(nativeFrame){if(panel==='permissions'){el('chat-load').textContent='Intelligence permissions are taking longer to connect.';el('chat-retry').hidden=false}else classic()}},15000);
  updateToggle();
 }
 if(toggle)toggle.onclick=()=>{if(nativeBusy)return;if(mode==='classic')native(legacyAvailable);else classic()};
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
  if(!next||sheet.open||!current(r)||r.broken||r.saving||!r.ready)return;
  if(owner&&owner!==r)reset();
  owner=r;section=data.section;destination=data.destination;route=next;panel=['automations','permissions','connections'].includes(view)?view:'';
  legacyAvailable=false;sheet.showModal();resize();annotate(r);
  if(panel==='automations')classic();else if(panel==='connections')connections();else native();
 }
 function reset(){owner=null;if(sheet.open)sheet.close();section=destination=route=panel=mode='';legacyAvailable=false;closeNative();detachClassic();updateToggle()}
 function message(event){
  if(event.origin!==origin||!valid())return;
  const m=event.data;
  if(nativeFrame&&event.source===nativeFrame.contentWindow&&sheet.open){
   if(shape(m,1)&&m.type==='basecamp:intelligence-ready'){clearTimeout(nativeTimer);hint.hidden=true;return}
   if(shape(m,2)&&m.type==='basecamp:native-unavailable'&&typeof m.legacy==='boolean'&&mode==='native'){
    legacyAvailable=m.legacy;nativeBusy=false;
    if(panel==='permissions'){clearTimeout(nativeTimer);hint.hidden=true;updateToggle()}else classic();
    return;
   }
   if(shape(m,1)&&m.type==='basecamp:intelligence-saved'&&mode==='preview'){onSaved(owner);return}
   if(shape(m,2)&&m.type==='basecamp:native-busy'&&typeof m.busy==='boolean'){nativeBusy=m.busy;updateToggle();return}
   return;
  }
  if(!frame||event.source!==frame.contentWindow)return;
  if(shape(m,1)&&m.type==='basecamp:intelligence-ready'){
   clearTimeout(timer);loaded=true;if(mode==='classic'){hint.hidden=true;post()}return;
  }
  if(!loaded)return;
  if(shape(m,2)&&m.type==='basecamp:intelligence-automation-summary'){onAutomationSnapshot(owner,m.summary);return}
  if(shape(m,1)&&m.type==='basecamp:intelligence-saved'){onSaved(owner);return}
  if(!sheet.open||mode!=='classic')return;
  if(shape(m,1)&&m.type==='basecamp:intelligence-close'){sheet.close();return}
  if(shape(m,2)&&m.type==='basecamp:intelligence-navigate'&&destinations.has(m.destination)){owner.port.postMessage({type:'navigate',destination:m.destination});navigating=true;sheet.close()}
 }
 el('chat-retry').onclick=()=>{if(!sheet.open||!valid())return;if(mode==='classic'){detachClassic();classic()}else if(mode==='connections')connections();else native(mode==='preview')};
 el('chat-close').onclick=()=>sheet.close();
 sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close()});
 sheet.addEventListener('close',()=>{if(sheet.open)return;closeNative();if(valid()){if(!navigating)owner.port.postMessage({type:'focus'});onReturn(owner)}navigating=false;updateToggle()});
 win.addEventListener('resize',resize);win.addEventListener('pageshow',resize);
 win.visualViewport?.addEventListener('resize',resize);win.visualViewport?.addEventListener('scroll',resize);
 return {open,reset,message,annotate};
}
