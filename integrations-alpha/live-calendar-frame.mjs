// Hosts a first-party private calendar document in the Life sheet. The sandbox
// planner retains its opaque origin and restricted CSP. Only visibility/height
// messages and separately consented, bounded presentation summaries cross.
import {validateCalendarSummary} from "./calendar-summary.mjs?v=12.2.8";
export function createLiveCalendarFrame({doc,win,host,onSummary=()=>{}}){
 let frame=null,active=false,ready=false;
 const origin=win.location.origin;
 const visibility=()=>{if(ready&&frame?.contentWindow)frame.contentWindow.postMessage({type:'basecamp-calendar-visibility',visible:active},origin)};
 function receive(event){
  if(!frame||event.origin!==origin||event.source!==frame.contentWindow)return;
  const msg=event.data;if(!msg||typeof msg!=='object')return;
  if(msg.type==='basecamp-calendar-ready'&&Object.keys(msg).length===1){ready=true;visibility();return}
  if(msg.type==='basecamp-calendar-summary'&&Object.keys(msg).length===2){
   // A hidden frame can revoke a summary but cannot publish a new one.
   if(msg.summary===null){onSummary(null);return}
   if(!active)return;
   try{onSummary(validateCalendarSummary(msg.summary))}catch{onSummary(null)}return
  }
  if(msg.type==='basecamp-calendar-height' &&Object.keys(msg).length===2&&Number.isSafeInteger(msg.height)&&msg.height>=100&&msg.height<=60000){
   frame.style.height=msg.height+'px'
  }
 }
 win.addEventListener('message',receive);
 function activate(){
  if(active)return;active=true;
  if(!frame){
   ready=false;frame=doc.createElement('iframe');frame.title='Connected Apple calendar';frame.className='cal-live-frame';
   frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
   frame.src='./apple-life.html?v=12.2.8';frame.addEventListener('load',visibility);host.replaceChildren(frame)
  }
  visibility()
 }
 function suspend(){if(!active)return;active=false;visibility()}
 function destroy(){onSummary(null);suspend();frame?.remove();frame=null;ready=false;host.replaceChildren();win.removeEventListener('message',receive)}
 return {activate,suspend,destroy}
}
