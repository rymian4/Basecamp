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
export function createAlphaSheet({win,doc,origin,current,dirty,onSaved,onReturn,onAutomationSnapshot=()=>{}}){
 const el=id=>doc.getElementById(id);
 const sheet=el('chat-sheet'),host=el('chat-host'),hint=el('chat-state'),notice=el('chat-notice');
 const toggle=el('native-intelligence-toggle');
 let nativeFrame=null,nativeTimer=null,nativeBusy=false;
 let frame=null,owner=null,section='',destination='',loaded=false,route='',timer=null,panel='';
 function valid(){
  return !!(owner?.ready&&frame&&current(owner)&&!owner.broken);
 }
 // The child can only check a candidate account for its own mounted window.
 win.basecampAlphaAccountMatches=(source,uid)=>!!(source&&source===frame?.contentWindow&&typeof uid==='string'&&uid&&valid()&&uid===owner?.uid);
 // Check both the mounted preview window and the live planner account.
 win.basecampNativeAccountMatches=(source,uid)=>!!(nativeFrame&&sheet.open&&source===nativeFrame.contentWindow&&valid()&&typeof uid==='string'&&uid===owner?.uid);
 function previewButton(){
  if(!toggle)return;
  toggle.hidden=!sheet.open||!loaded||panel==='automations'||doc.body?.dataset?.release!=='6.1.15';
  toggle.textContent=nativeFrame?'Classic Intelligence':'New preview';
  toggle.setAttribute('aria-pressed',String(!!nativeFrame));
  toggle.disabled=nativeBusy;
 }
 function closeNative(){
  clearTimeout(nativeTimer);nativeTimer=null;nativeBusy=false;
  const child=nativeFrame;nativeFrame=null;child?.remove();
  if(frame){frame.hidden=false;frame.inert=false}
  if(loaded)hint.hidden=true;
  previewButton();
 }
 function openNative(){
  if(!valid()||!sheet.open||!loaded||panel==='automations'||nativeFrame)return;
  // Keep the classic chat mounted, including any unsent draft or pending review.
  frame.hidden=true;frame.inert=true;
  nativeFrame=doc.createElement('iframe');nativeFrame.title='Basecamp Intelligence private preview';nativeFrame.referrerPolicy='no-referrer';
  nativeFrame.src='./integrations-alpha/intelligence-alpha.html?embed=production&v=13.0-preview';
  host.appendChild(nativeFrame);hint.hidden=false;el('chat-retry').hidden=true;el('chat-load').textContent='Opening new Intelligence…';
  nativeTimer=setTimeout(()=>{if(nativeFrame){closeNative();el('chat-load').textContent='';}},15000);
  previewButton();
 }
 if(toggle)toggle.onclick=()=>{if(!nativeBusy){if(nativeFrame)closeNative();else openNative()}};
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
 function post(){
  if(loaded&&sheet.open&&valid()){
   if(panel==='automations')frame.contentWindow.postMessage({type:'basecamp:intelligence-automations'},origin);
   else frame.contentWindow.postMessage(doc.body?.dataset?.release==='6.1.15'?{type:'basecamp:intelligence-entry',section,destination}:{type:'basecamp:intelligence-context',section},origin);
  }
 }
 function detach(){
  closeNative();clearTimeout(timer);loaded=false;
  const child=frame;frame=null;child?.remove();previewButton();
 }
 function mount(){
  detach();
  hint.hidden=false;el('chat-retry').hidden=true;
  el('chat-load').textContent='Opening Intelligence…';
  frame=doc.createElement('iframe');
  frame.title='Basecamp Intelligence';
  frame.referrerPolicy='no-referrer';
  frame.src=route;
  host.appendChild(frame);
  timer=setTimeout(()=>{
   if(!loaded&&valid()){
    el('chat-load').textContent='Intelligence is taking longer to connect.';
    el('chat-retry').hidden=false;
   }
  },15000);
 }
 function open(r,data,view=''){
  const next=chatRoute(data,doc.body?.dataset?.release==='6.1.15');
  if(!next||sheet.open||!current(r)||r.broken||r.saving||!r.ready)return;
  if(owner&&owner!==r)reset();
  owner=r;section=data.section;destination=data.destination;route=next;panel=view==='automations'?'automations':'';
  sheet.showModal();resize();annotate(r);
  if(!frame)mount();else post();previewButton();
 }
 function reset(){
  owner=null;
  if(sheet.open)sheet.close();
  section='';destination='';route='';panel='';detach();
 }
 function message(event){
  if(nativeFrame&&event.source===nativeFrame.contentWindow&&event.origin===origin&&valid()&&sheet.open){
   const m=event.data;
   if(shape(m,1)&&m.type==='basecamp:intelligence-ready'){clearTimeout(nativeTimer);hint.hidden=true;return}
   if(shape(m,1)&&m.type==='basecamp:intelligence-saved'){onSaved(owner);return}
   if(shape(m,2)&&m.type==='basecamp:native-busy'&&typeof m.busy==='boolean'){nativeBusy=m.busy;previewButton();return}
   return;
  }
  if(!frame||!event.source||event.source!==frame.contentWindow||event.origin!==origin||!valid())return;
  const m=event.data;
  if(shape(m,1)&&m.type==='basecamp:intelligence-ready'){
   clearTimeout(timer);loaded=true;hint.hidden=true;post();previewButton();return;
  }
  if(!loaded)return;
  if(shape(m,2)&&m.type==='basecamp:intelligence-automation-summary'){onAutomationSnapshot(owner,m.summary);return}
  // A confirmed transaction can finish after the user collapses the sheet.
  if(shape(m,1)&&m.type==='basecamp:intelligence-saved'){onSaved(owner);return}
  if(!sheet.open)return;
  if(shape(m,1)&&m.type==='basecamp:intelligence-close'){sheet.close();return}
  if(shape(m,2)&&m.type==='basecamp:intelligence-navigate'&&destinations.has(m.destination)){
   const r=owner;
   r.port.postMessage({type:'navigate',destination:m.destination});
   navigating=true;
   sheet.close();
  }
 }
 let navigating=false;
 el('chat-retry').onclick=()=>{if(sheet.open&&!loaded&&valid())mount()};
 el('chat-close').onclick=()=>sheet.close();
 sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close()});
 sheet.addEventListener('close',()=>{
  closeNative();
  if(!sheet.open&&valid()){
   if(!navigating)owner.port.postMessage({type:'focus'});
   onReturn(owner);
  }
  navigating=false;
 });
 win.addEventListener('resize',resize);
 win.addEventListener('pageshow',resize);
 win.visualViewport?.addEventListener('resize',resize);
 win.visualViewport?.addEventListener('scroll',resize);
 return {open,reset,message,annotate};
}

