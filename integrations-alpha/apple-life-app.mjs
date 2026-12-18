import {mountAppleSync} from './apple-sync-ui.mjs?v=12.2.3';
import {createCalendarTransport} from './calendar-transport.mjs?v=12.2.3';
const parentOrigin=location.origin,main=document.getElementById('live-main');
let visible=false,controller=null;
const send=message=>{if(window.parent!==window)window.parent.postMessage(message,parentOrigin)};
const height=()=>send({type:'basecamp-calendar-height',height:Math.max(160,Math.min(60000,Math.ceil(main.getBoundingClientRect().height)+4))});
const onVisibility=event=>{
 if(event.source!==window.parent||event.origin!==parentOrigin)return;
 const msg=event.data;if(!msg||msg.type!=='basecamp-calendar-visibility'||Object.keys(msg).length!==2||typeof msg.visible!=='boolean')return;
 if(visible===msg.visible)return;visible=msg.visible;
 if(visible)controller?.restore();else controller?.leave();
 height()
};
window.addEventListener('message',onVisibility);
const measure=new ResizeObserver(height);measure.observe(main);
window.addEventListener('pagehide',()=>{visible=false;controller?.leave()});
window.addEventListener('pageshow',()=>{send({type:'basecamp-calendar-ready'});height()});
send({type:'basecamp-calendar-ready'});height();
try{
 if(window.parent===window)throw Error('Open through Life');
 const transport=await createCalendarTransport();
 controller=mountAppleSync({doc:document,initiallyVisible:visible,...transport});
 document.getElementById('live-loading').hidden=true;document.getElementById('sync-status').hidden=false;
 send({type:'basecamp-calendar-ready'});height()
}catch{
 document.getElementById('live-loading').textContent='Unable to open the private calendar. Try again.';const retry=document.getElementById('live-retry');retry.hidden=false;retry.onclick=()=>location.reload();height()
}
