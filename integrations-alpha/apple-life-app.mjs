import {makeCalendarSummary,SUMMARY_TTL} from './calendar-summary.mjs';
import {mountAppleSync} from './apple-sync-ui.mjs?v=12.2.4';
import {createCalendarTransport} from './calendar-transport.mjs?v=12.2.4';
const parentOrigin=location.origin,main=document.getElementById('live-main');
let visible=false,controller=null,snapshot=null,expiry=null;
const sharing=document.getElementById('calendar-sharing'),choiceHome=document.getElementById('calendar-share-home'),choiceAI=document.getElementById('calendar-share-intelligence'),sharingStatus=document.getElementById('calendar-share-status');
function publish(){
 clearTimeout(expiry);let summary=null;
 try{summary=makeCalendarSummary(snapshot,{home:choiceHome.checked,intelligence:choiceAI.checked})}catch{}
 send({type:'basecamp-calendar-summary',summary});
 sharingStatus.textContent=summary?'Summary available until '+new Date(summary.at+SUMMARY_TTL).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+'.':snapshot?'Choose where to show your calendar.':'Refresh your calendar to share an updated summary.';
 if(summary)expiry=setTimeout(()=>{send({type:'basecamp-calendar-summary',summary:null});sharingStatus.textContent='Summary expired. Refresh to share again.'},Math.max(0,summary.at+SUMMARY_TTL-Date.now()));
}
function invalidate(){snapshot=null;publish();sharing.hidden=true}
function revoke(){choiceHome.checked=false;choiceAI.checked=false;invalidate()}
function gotSnapshot(next){snapshot=next;sharing.hidden=false;publish()}
choiceHome.onchange=choiceAI.onchange=publish;
const send=message=>{if(window.parent!==window)window.parent.postMessage(message,parentOrigin)};
const height=()=>send({type:'basecamp-calendar-height',height:Math.max(160,Math.min(60000,Math.ceil(main.getBoundingClientRect().height)+4))});
const onVisibility=event=>{
 if(event.source!==window.parent||event.origin!==parentOrigin)return;
 const msg=event.data;if(!msg||msg.type!=='basecamp-calendar-visibility'||Object.keys(msg).length!==2||typeof msg.visible!=='boolean')return;
 if(visible===msg.visible)return;visible=msg.visible;
 if(visible)controller?.restore();else {controller?.leave();snapshot=null;sharing.hidden=true;}
 height()
};
window.addEventListener('message',onVisibility);
const measure=new ResizeObserver(height);measure.observe(main);
window.addEventListener('pagehide',()=>{visible=false;revoke();controller?.leave()});
window.addEventListener('pageshow',()=>{send({type:'basecamp-calendar-ready'});height()});
send({type:'basecamp-calendar-ready'});height();
try{
 if(window.parent===window)throw Error('Open through Life');
 const transport=await createCalendarTransport();
 controller=mountAppleSync({doc:document,initiallyVisible:visible,onSnapshot:gotSnapshot,onInvalidate:invalidate,onRevoke:revoke,...transport});
 document.getElementById('live-loading').hidden=true;document.getElementById('sync-status').hidden=false;
 send({type:'basecamp-calendar-ready'});height()
}catch{
 document.getElementById('live-loading').textContent='Unable to open the private calendar. Try again.';const retry=document.getElementById('live-retry');retry.hidden=false;retry.onclick=()=>location.reload();height()
}
