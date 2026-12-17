import {demoSession,DEMO_UID} from './demo-store.js';
const session=demoSession(sessionStorage),el=id=>document.getElementById(id);
let user=null,readyUid='',step=0;
const slides=[
 {title:'Make Home your own',text:'See what is planned today, check off habits and jump to your most-used actions.',tab:'Home',items:[['Today’s workout','Your training plan'],['Meals','Plan or log something you ate'],['Habits & tasks','See what needs doing']],tip:'Use module customization and Quick Actions to make Home work the way you do.'},
 {title:'Train on your terms',text:'Use Fitness to build workouts, track exercise sets and see your progress. Start by creating or choosing a workout.',tab:'Fitness',items:[['Today','Create or log a workout'],['Progress','Review completed training'],['Library','Save exercises and templates']],tip:'Create a template once and reuse it. Nothing is scheduled for you automatically.'},
 {title:'Plan meals, or just log them',text:'Nutrition brings meal planning, daily logging and grocery lists together.',tab:'Nutrition',items:[['Meals','Log what you ate'],['Library','Save food and recipes'],['Groceries','Add or check off groceries']],tip:'Build your own meals and grocery list. Tracking is optional.'},
 {title:'Organize your everyday life',text:'Use Life for personal tasks, habits, and custom lists. Health & Wellness lets you view check-ins and manually entered activity.',tab:'Life & Health',items:[['Tasks','Plan your upcoming to-dos'],['Habits','Create routines that suit you'],['Health & Wellness','Log check-ins and activity']],tip:'Your data stays in your own account.'},
 {title:'Meet Intelligence',text:'Ask for help planning a workout, making a meal plan, or organizing your lists. For clear, simple actions, you can turn on Quick save; larger changes still need review.',tab:'Intelligence',items:[['Ask a question','“Build a workout for tomorrow”'],['Quick save','Save clear, simple actions automatically if enabled'],['Intelligence access','Choose which sections to share']],tip:'Optional AI access is controlled from Settings. Your remembered choices currently apply to this account in this browser.'}
];

function show(which){for(const id of ['welcome','tour','finish'])el(id).hidden=id!==which;window.scrollTo(0,0)}
function update(){el('login').hidden=el('email-demo').hidden=!!user;el('signed').hidden=!user;el('intro-copy').hidden=!!user;el('account').textContent=user?'Signed in as demo@example.test':'';el('activate').disabled=!user||!el('ack').checked;el('switch').hidden=!user;}
function renderTour(){
 const s=slides[step];el('dots').replaceChildren(...slides.map((_,i)=>{const n=document.createElement('span');n.className='dot'+(i<=step?' active':'');return n}));
 el('stepLabel').textContent='Quick tour · '+(step+1)+' of '+slides.length;
 el('tourTitle').textContent=s.title;el('tourText').textContent=s.text;el('mockTitle').textContent=s.tab;
 el('mockBody').replaceChildren(...s.items.map(([label,desc])=>{const n=document.createElement('div'),d=document.createElement('em');n.className='minicard';n.textContent=label;d.textContent=desc;n.append(d);return n}));
 el('tip').textContent=s.tip;el('prev').textContent=step?'Back':'Welcome';el('next').textContent=step===slides.length-1?'Finish':'Next';show('tour');
}
function finishTour(){show(user&&readyUid===user.uid?'finish':'welcome')}

function login(){user={uid:DEMO_UID};readyUid='';el('ack').checked=false;el('status').textContent='Simulated sign-in';update()}
function reset(){session.reset();user=null;readyUid='';el('ack').checked=false;el('status').textContent='Ready to start fresh.';show('welcome');update()}
el('login').onclick=el('email-demo').onclick=login;
el('ack').onchange=update;
el('activate').onclick=()=>{if(!user||!el('ack').checked)return;try{session.start();readyUid=user.uid;show('finish')}catch{el('status').textContent='Demo storage is unavailable. Enable session storage and try again.'}};
el('switch').onclick=el('finishSwitch').onclick=reset;
el('preview').onclick=el('again').onclick=()=>{step=0;renderTour()};
el('prev').onclick=()=>{if(step){step--;renderTour()}else finishTour()};
el('next').onclick=()=>{if(step<slides.length-1){step++;renderTour()}else finishTour()};
el('skip').onclick=finishTour;
el('open').onclick=el('skipSetup').onclick=e=>{if(!user||readyUid!==user.uid){e.preventDefault();show('welcome')}};
update();
