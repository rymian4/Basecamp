import {releaseEditor} from './alpha-connected.js';
import {FRAME_PERMISSIONS} from './alpha-sandbox.js';
import {mountReleaseNotes} from './release-notes.js';
import {readPlanner,equal,proposedPlanner} from './alpha-sync.js';
import {encodePlanner} from './alpha-codec.js';
import {demoSession,DEMO_UID} from './demo-store.js';
import {readGuideState,dismissGuide,setShellTheme,GUIDE_IDS,readLaunchRoute} from './guide.js';
import {readNotices,saveNotices,readSnoozes,setNoticeSnooze} from './briefing.js';
const by=id=>document.getElementById(id),demo=demoSession(sessionStorage);
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let frame,port,planner,ready=false,failed=false;
const releaseNotes=mountReleaseNotes(document,{build:'6.1.11',onClose:()=>post({type:'focus'}),onTour:()=>post({type:'home-grid-tour'})});
const saveStatus=t=>{by('demo-save').textContent=t};
function fail(t='The demo could not open. Reset it or reload to try again.'){failed=true;ready=false;frame?.remove();port?.close();by('preview').hidden=true;by('demo-status').hidden=false;by('demo-status').textContent=t;}
function reset(){if(confirm('Reset only the demo and repeat first-time onboarding?')){demo.reset();location.assign('./demo.html')}}
by('demo-reset').onclick=by('demo-reset-details').onclick=reset;
by('demo-done').onclick=()=>by('activity-dialog').close();
by('demo-personalize').onclick=()=>location.assign('./demo-setup.html');
by('demo-ai-done').onclick=()=>{by('demo-ai-dialog').close();port?.postMessage({type:'focus'})};
for(const b of document.querySelectorAll('[data-destination]'))b.onclick=()=>{by('demo-ai-dialog').close();port?.postMessage({type:'navigate',destination:b.dataset.destination})};
for(const b of document.querySelectorAll('[data-prompt]'))b.onclick=()=>{
 const answer=by('demo-answer'),kind=b.dataset.prompt,log=planner?.workoutLogs?.[localDay()];
 answer.textContent=kind==='train'?(log?.title?'Your demo workout today is '+log.title+'. Open Train to view it.':'There is no workout planned today. Open Train to create a template or choose one.'):kind==='tasks'?(Object.values(planner?.todoItems||{}).some(x=>x?.type==='task')?'You have tasks in your demo planner. Open Tasks to review your current list.':'Your demo has no to-dos yet. Open Tasks to add your first one.'):'Open Nutrition to log a meal, create a reusable meal or build a grocery list.';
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
   const url=new URL(location.href),start=url.searchParams.get('bc-guide')==='1';const route=readLaunchRoute(url);if(route)post({type:'navigate',destination:route});post({type:'guide-init',dismissed:readGuideState(demo.device,DEMO_UID),start});syncNotices();syncAutomation();post({type:'status',state:'connected'});if(start||url.searchParams.has('bc-open')){url.searchParams.delete('bc-guide');url.searchParams.delete('bc-open');try{history.replaceState(null,'',url.href)}catch{}}return;}
  if(!msg||typeof msg!=='object')return;
  if(msg.type==='edit'){
   try{const next=proposedPlanner(planner,planner,msg.data,planner);demo.save(encodePlanner(next));planner=next;setShellTheme(document,planner.preferences?.theme||'slate');saveStatus('Demo changes saved locally.');post({type:'status',state:'connected'});}
   catch{saveStatus('Could not save this demo edit.');post({type:'status',state:'attention'});}return;
  }
  if(msg.type==='release-notes-open'&&Object.keys(msg).length===1){releaseNotes.show();return}
  if(msg.type==='sync'){by('activity-dialog').showModal();return}
  if(msg.type==='personalize'){location.assign('./demo-setup.html');return}
  if(msg.type==='demo-open'){reset();return}
  if(msg.type==='automation-tip-dismiss'&&Object.keys(msg).length===1){demo.device.setItem('automation-tip','dismissed');syncAutomation();return}
  if(msg.type==='automations-open'&&Object.keys(msg).length===1){by('demo-automations-dialog').showModal();return}
  if(msg.type==='intelligence'){by('demo-ai-dialog').showModal();return}
  if(msg.type==='access'){access();return}
  if(msg.type==='guide-dismiss'&&GUIDE_IDS.includes(msg.chapter)){dismissGuide(demo.device,DEMO_UID,msg.chapter);return}
  if(msg.type==='notices-read'){saveNotices(demo.device,DEMO_UID,msg);syncNotices();return}
  if(msg.type==='notices-snooze'&&msg.date===localDay()&&[0,60].includes(msg.minutes)){setNoticeSnooze(demo.device,DEMO_UID,msg.date,msg.id,msg.minutes);syncNotices();return}
  if(['ai-briefing-request','ai-briefing-refresh'].includes(msg.type)&&Object.keys(msg).length===1){post({type:'ai-briefing-state',date:localDay(),phase:new Date().getHours()<12?'morning':new Date().getHours()<18?'midday':'evening',status:'error',text:''});by('demo-ai-dialog').showModal();return}
 };
 port.postMessage(planner);
});
async function open(){
 const data=demo.read();if(!data){location.replace('./demo.html');return}
 try{planner=readPlanner({exists:()=>true,metadata:{fromCache:false,hasPendingWrites:false},data:()=>({data})});
  const response=await fetch('./planner-6.1.11.json',{credentials:'omit',redirect:'error'});if(!response.ok)throw Error();
  const html=await releaseEditor(await response.text());
  frame=document.createElement('iframe');frame.title='Basecamp demo planner';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox',FRAME_PERMISSIONS);frame.srcdoc=html;by('preview').append(frame);
  setTimeout(()=>{if(!ready&&!failed)fail()},25000);
 }catch{fail()}
}
void open();
