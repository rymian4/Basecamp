// The network-isolated editor only supplies an allowlisted UI destination.
// The chat reads its own authorized context from the existing callable service.
const routes=Object.freeze({home:['home','goals'],fitness:['train'],nutrition:['nutrition','groceries'],health:['health','goals'],life:['life','tasks','habits','groceries']});
const destinations=new Set(Object.values(routes).flat());
const shape=(data,length)=>data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).length===length;
export function chatRoute(data){
 if(!shape(data,3)||data.type!=='intelligence'||typeof data.section!=='string'||
    !Object.hasOwn(routes,data.section)||!routes[data.section].includes(data.destination))return null;
 const params=new URLSearchParams({from:data.section,source:'planner',return:data.destination,embed:'1',build:'11.3',alpha:'1'});
 return './intelligence-actions.html?'+params;
}
export function createAlphaSheet({win,doc,origin,current,dirty,onSaved,onReturn}){
 const el=id=>doc.getElementById(id);
 const sheet=el('chat-sheet'),host=el('chat-host'),hint=el('chat-state'),notice=el('chat-notice');
 let frame=null,owner=null,section='',loaded=false,route='',timer=null;
 function valid(){
  return !!(owner?.ready&&frame&&current(owner)&&!owner.broken);
 }
 // The child can only check a candidate account for its own mounted window.
 win.basecampAlphaAccountMatches=(source,uid)=>!!(source&&source===frame?.contentWindow&&typeof uid==='string'&&uid&&valid()&&uid===owner?.uid);
 function resize(){
  if(!sheet.open)return;
  const v=win.visualViewport;
  const offset=v?Math.max(0,win.innerHeight-v.height-v.offsetTop):0;
  const ratio=offset>72?1:win.innerWidth<=700?.94:.88;
  sheet.style.setProperty('--height',Math.floor((v?.height||win.innerHeight)*ratio)+'px');
  sheet.style.setProperty('--bottom',Math.floor(offset)+'px');
 }
 function annotate(r){
  if(owner!==r)return;
  const draft=dirty(r);
  notice.hidden=!draft;
  notice.textContent=draft?'Chat uses saved data. Your unsaved planner edits stay separate.':'';
 }
 function post(){
  if(loaded&&sheet.open&&valid())frame.contentWindow.postMessage({type:'basecamp:intelligence-context',section},origin);
 }
 function detach(){
  clearTimeout(timer);loaded=false;
  const child=frame;frame=null;child?.remove();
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
 function open(r,data){
  const next=chatRoute(data);
  if(!next||sheet.open||!current(r)||r.broken||r.saving||!r.ready)return;
  if(owner&&owner!==r)reset();
  owner=r;section=data.section;route=next;
  sheet.showModal();resize();annotate(r);
  if(!frame)mount();else post();
 }
 function reset(){
  owner=null;
  if(sheet.open)sheet.close();
  section='';route='';detach();
 }
 function message(event){
  if(!frame||!event.source||event.source!==frame.contentWindow||event.origin!==origin||!valid())return;
  const m=event.data;
  if(shape(m,1)&&m.type==='basecamp:intelligence-ready'){
   clearTimeout(timer);loaded=true;hint.hidden=true;post();return;
  }
  if(!loaded)return;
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
  if(!sheet.open&&valid()){
   if(!navigating)owner.port.postMessage({type:'focus'});
   onReturn(owner);
  }
  navigating=false;
 });
 win.addEventListener('resize',resize);
 win.visualViewport?.addEventListener('resize',resize);
 win.visualViewport?.addEventListener('scroll',resize);
 return {open,reset,message,annotate};
}
