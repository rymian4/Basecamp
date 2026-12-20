import {validateCalendarRoute} from './calendar-navigation.mjs?v=12.2.9';
import {calendarAnswer,validateCalendarSummary,SUMMARY_TTL} from './calendar-summary.mjs?v=12.2.9';
import {releaseEditor} from '../releases/6.1.10/alpha-connected.js';
import {FRAME_PERMISSIONS} from '../releases/6.1.10/alpha-sandbox.js';
import {mountReleaseNotes} from '../releases/6.1.10/release-notes.js';
import {readPlanner,equal,proposedPlanner} from '../releases/6.1.10/alpha-sync.js';
import {encodePlanner} from '../releases/6.1.10/alpha-codec.js';
import {activeProfile,selectProfile,createConnectionService,addIntegrationSettings} from './connections.mjs?v=12.6.0';
import {createAlphaSession} from './store.mjs';
import {mountIntegrationPanel} from './panel.mjs?v=12.3.1';
import {createCalendarStore} from './calendars.mjs';
import {mountCalendarPanel} from './calendar-panel.mjs?v=12.2.9';
import {readGuideState,dismissGuide,setShellTheme,GUIDE_IDS,readLaunchRoute} from '../releases/6.1.10/guide.js';
import {readNotices,saveNotices,readSnoozes,setNoticeSnooze} from '../releases/6.1.10/briefing.js';
const by=id=>document.getElementById(id),DEMO_UID=activeProfile(sessionStorage),demo=createAlphaSession(sessionStorage,DEMO_UID);
const assistantProviders=Object.freeze({chatgpt:{name:'ChatGPT',url:'https://chatgpt.com/',logo:'../assistant-assets/chatgpt.svg'},claude:{name:'Claude',url:'https://claude.ai/',logo:'../assistant-assets/claude.svg'}});
function preferredAssistant(){const value=demo.device.getItem('preferred-assistant');return Object.hasOwn(assistantProviders,value)?value:'basecamp'}
function chooseAssistant(){for(const input of document.querySelectorAll('[name="preferred-assistant"]'))input.checked=input.value===preferredAssistant();by('assistant-preference-dialog').showModal()}
function openIntelligence(){const key=preferredAssistant();if(key==='basecamp'){by('demo-ai-dialog').showModal();return}const p=assistantProviders[key];by('assistant-launch-name').textContent=p.name;by('assistant-launch-logo').src=p.logo;const link=by('assistant-launch-link');link.href=p.url;link.textContent='Open '+p.name;by('assistant-launch-dialog').showModal()}
for(const input of document.querySelectorAll('[name="preferred-assistant"]'))input.addEventListener('change',()=>{if(input.checked&&(input.value==='basecamp'||Object.hasOwn(assistantProviders,input.value)))demo.device.setItem('preferred-assistant',input.value)});
by('assistant-preference-done').onclick=()=>by('assistant-preference-dialog').close();
by('assistant-launch-done').onclick=()=>by('assistant-launch-dialog').close();
by('assistant-launch-fallback').onclick=()=>{by('assistant-launch-dialog').close();by('demo-ai-dialog').showModal()};
by('assistant-launch-settings').onclick=()=>{by('assistant-launch-dialog').close();chooseAssistant()};
const connections=createConnectionService({storage:sessionStorage,profile:DEMO_UID});
const calendarStore=createCalendarStore({profile:DEMO_UID,device:demo.device,connections});
const integrations=mountIntegrationPanel({doc:document,service:connections,profile:DEMO_UID,onCalendar:(view)=>calendars.open(view),onSwitch:id=>{selectProfile(sessionStorage,id);location.reload()},onClose:()=>post({type:'focus'})});
const calendars=mountCalendarPanel({doc:document,store:calendarStore,onConnections:()=>integrations.open(),onClose:()=>post({type:'focus'}),onSummary:setCalendarSummary});
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let frame,port,planner,ready=false,failed=false,calendarSummary=null,calendarExpiry=null,answerKind='';
function setCalendarSummary(value){
 clearTimeout(calendarExpiry);calendarSummary=null;
 try{calendarSummary=validateCalendarSummary(value)}catch{}
 const s=calendarSummary;
 const counts=s?.home||s?.board;
 post({type:'alpha-calendar-home',summary:counts?{at:s.at,day:s.day,today:counts.today,week:counts.week,nextAt:counts.nextAt,board:s.board?{days:s.board.days,partial:s.board.partial,next:s.board.next}:null}:null});
 if(answerKind.startsWith('calendar')){by('demo-answer').textContent=calendarAnswer(s,answerKind);by('demo-answer').hidden=false}
 if(s)calendarExpiry=setTimeout(()=>setCalendarSummary(null),Math.max(0,Math.min(s.at+SUMMARY_TTL-Date.now(),new Date(new Date().setHours(24,0,0,0)).valueOf()-Date.now())));
}
window.addEventListener('pagehide',()=>{setCalendarSummary(null);by('demo-answer').textContent='';by('demo-answer').hidden=true;answerKind=''});
document.addEventListener('visibilitychange',()=>{if(calendarSummary){try{validateCalendarSummary(calendarSummary)}catch{setCalendarSummary(null)}}});
by('demo-ai-dialog').addEventListener('close',()=>{by('demo-answer').textContent='';by('demo-answer').hidden=true;answerKind=''});
function openCalendarFrom(id){by(id).close();calendars.open()}
by('demo-ai-calendar').onclick=()=>openCalendarFrom('demo-ai-dialog');
by('demo-access-calendar').onclick=()=>openCalendarFrom('demo-access-dialog');
const releaseNotes=mountReleaseNotes(document,{build:'6.1.10',onClose:()=>post({type:'focus'}),onTour:()=>post({type:'home-grid-tour'})});
const saveStatus=t=>{by('demo-save').textContent=t};
function fail(t='The Alpha test planner could not open. Reload or reset this test profile in Alpha test details.'){failed=true;ready=false;frame?.remove();port?.close();by('preview').hidden=true;by('demo-status').hidden=false;by('demo-status').textContent=t;}
function reset(){if(confirm('Reset this Alpha test profile and its test connections? Other profiles and production stay unchanged.')){demo.reset();location.reload()}}
by('demo-reset-details').onclick=reset;by('alpha-open').onclick=()=>integrations.open();
if(location.hash==='#connections'){history.replaceState(null,'',location.pathname+location.search);integrations.open();}
by('demo-done').onclick=()=>by('activity-dialog').close();
by('demo-personalize').onclick=()=>{by('activity-dialog').close();integrations.open()};
by('demo-ai-done').onclick=()=>{by('demo-ai-dialog').close();by('demo-answer').textContent='';by('demo-answer').hidden=true;answerKind='';port?.postMessage({type:'focus'})};
for(const b of document.querySelectorAll('[data-destination]'))b.onclick=()=>{by('demo-ai-dialog').close();port?.postMessage({type:'navigate',destination:b.dataset.destination})};
for(const b of document.querySelectorAll('[data-prompt]'))b.onclick=()=>{
 const answer=by('demo-answer'),kind=b.dataset.prompt,log=planner?.workoutLogs?.[localDay()];
 answerKind=kind;
 answer.textContent=kind.startsWith('calendar')?calendarAnswer(calendarSummary,kind):kind==='train'?(log?.title?'Your demo workout today is '+log.title+'. Open Train to view it.':'There is no workout planned today. Open Train to create a template or choose one.'):kind==='tasks'?(Object.values(planner?.todoItems||{}).some(x=>x?.type==='task')?'You have tasks in your demo planner. Open Tasks to review your current list.':'Your demo has no to-dos yet. Open Tasks to add your first one.'):'Open Nutrition to log a meal, create a reusable meal or build a grocery list.';
 answer.hidden=false;
};
const choices=[['fitness','Fitness'],['nutrition','Nutrition'],['activity','Activity'],['life','Tasks & habits'],['goals','Goals'],['profile','Profile & setup']];
by('demo-automations-done').onclick=()=>by('demo-automations-dialog').close();
function access(){
 let saved=[];try{saved=JSON.parse(demo.device.getItem('scopes')||'[]')}catch{}
 const root=by('demo-scopes');root.replaceChildren();
 for(const [key,name] of choices){const l=document.createElement('label'),input=document.createElement('input');l.style.display='block';l.style.padding='8px 0';input.type='checkbox';input.value=key;input.checked=saved.includes(key);l.append(input,document.createTextNode(' '+name));root.append(l)}
 by('demo-access-dialog').showModal();
}
by('demo-access-save').onclick=()=>{demo.device.setItem('scopes',JSON.stringify([...by('demo-scopes').querySelectorAll('input:checked')].map(x=>x.value)));by('demo-access-dialog').close();port?.postMessage({type:'focus'})};
function post(message){if(ready&&!failed)port.postMessage(message)}
function syncAutomation(){post({type:'automation-home-state',checkedAt:Date.now(),summary:{revision:0,enabled:[],ready:[]},dismissed:demo.device.getItem('automation-tip')==='dismissed'})}
function syncNotices(){post({type:'notices-init',...readNotices(demo.device,DEMO_UID)});post({type:'notices-snoozes',...readSnoozes(demo.device,DEMO_UID)})}
window.addEventListener('message',event=>{
 if(failed||port||!frame||event.source!==frame.contentWindow||event.origin!=='null'||event.data!=='basecamp:preview-port'||event.ports?.length!==1)return;
 port=event.ports[0];port.onmessageerror=()=>fail();
 port.onmessage=({data:msg})=>{
  if(failed)return;
  if(!ready){if(msg?.type!=='ready'||!equal(msg.data,planner))return fail();ready=true;by('demo-status').hidden=true;by('preview').hidden=false;setShellTheme(document,planner.preferences?.theme||'slate');
   const url=new URL(location.href),start=url.searchParams.get('bc-guide')==='1';const route=readLaunchRoute(url);if(route)post({type:'navigate',destination:route});post({type:'guide-init',dismissed:readGuideState(demo.device,DEMO_UID),start});syncNotices();syncAutomation();setCalendarSummary(calendarSummary);post({type:'status',state:'connected'});if(start||url.searchParams.has('bc-open')){url.searchParams.delete('bc-guide');url.searchParams.delete('bc-open');try{history.replaceState(null,'',url.href)}catch{}}return;}
  if(!msg||typeof msg!=='object')return;
  if(msg.type==='edit'){
   try{const next=proposedPlanner(planner,planner,msg.data,planner);demo.save(encodePlanner(next));planner=next;setShellTheme(document,planner.preferences?.theme||'slate');saveStatus('Alpha test changes saved locally.');post({type:'status',state:'connected'});}
   catch{saveStatus('Could not save this Alpha test edit.');post({type:'status',state:'attention'});}return;
  }
  if(msg.type==='release-notes-open'&&Object.keys(msg).length===1){releaseNotes.show();return}
  if(msg.type==='sync'){by('activity-dialog').showModal();return}
  if(msg.type==='personalize'&&Object.keys(msg).length===1){integrations.open();return}
  if(msg.type==='calendar-open'&&Object.keys(msg).length===1){calendars.open();return}
  if(msg.type==='calendar-open'&&Object.keys(msg).length===2){const route=validateCalendarRoute(msg.route);if(route)calendars.open('live',route);return}
  if(msg.type==='integrations-open'&&Object.keys(msg).length===1){integrations.open();return}
  if(msg.type==='assistant-settings-open'&&Object.keys(msg).length===1){location.assign('../assistant-link-alpha.html?from=integrations');return}
  if(msg.type==='demo-open'){reset();return}
  if(msg.type==='automation-tip-dismiss'&&Object.keys(msg).length===1){demo.device.setItem('automation-tip','dismissed');syncAutomation();return}
  if(msg.type==='automations-open'&&Object.keys(msg).length===1){by('demo-automations-dialog').showModal();return}
  if(msg.type==='assistant-preference-open'&&Object.keys(msg).length===1){chooseAssistant();return}
  if(msg.type==='intelligence'){openIntelligence();return}
  if(msg.type==='access'){access();return}
  if(msg.type==='guide-dismiss'&&GUIDE_IDS.includes(msg.chapter)){dismissGuide(demo.device,DEMO_UID,msg.chapter);return}
  if(msg.type==='notices-read'){saveNotices(demo.device,DEMO_UID,msg);syncNotices();return}
  if(msg.type==='notices-snooze'&&msg.date===localDay()&&[0,60].includes(msg.minutes)){setNoticeSnooze(demo.device,DEMO_UID,msg.date,msg.id,msg.minutes);syncNotices();return}
  if(['ai-briefing-request','ai-briefing-refresh'].includes(msg.type)&&Object.keys(msg).length===1){post({type:'ai-briefing-state',date:localDay(),phase:new Date().getHours()<12?'morning':new Date().getHours()<18?'midday':'evening',status:'error',text:''});by('demo-ai-dialog').showModal();return}
 };
 port.postMessage(planner);
});
async function open(){
 try{const data=demo.read()||demo.start();planner=readPlanner({exists:()=>true,metadata:{fromCache:false,hasPendingWrites:false},data:()=>({data})});
  const response=await fetch('../planner-6.1.10.json',{credentials:'omit',redirect:'error'});if(!response.ok)throw Error();
  const html=addIntegrationSettings(await releaseEditor(await response.text()));
  frame=document.createElement('iframe');frame.title='Basecamp Alpha 12.6.0 sandbox planner';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox',FRAME_PERMISSIONS);frame.srcdoc=html;by('preview').append(frame);
  setTimeout(()=>{if(!ready&&!failed)fail()},25000);
 }catch{fail()}
}
void open();


