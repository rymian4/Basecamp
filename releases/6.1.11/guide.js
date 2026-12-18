// First-use guidance is separate from private planner data and never writes records.
export const GUIDE_IDS=Object.freeze(['home','fitness','nutrition','life','health','intelligence','automations','settings']);
export const GUIDE_CHAPTERS=Object.freeze([
 {id:'home',title:'Your dashboard',short:'Home',intro:'See today’s plan and progress in one place. Make Home useful to you, not busy.',start:'Customize Home',startAction:'home-layout',items:[
  ['Make Home yours','Browse and preview shortcuts and widgets, resize them, and drag to arrange your own command center. Tap a widget for its details, or hold a tile on Home to edit it directly.','home-layout','Customize Home'],
  ['Quick actions','Place individual actions anywhere on Home, such as adding meals, tasks, groceries or habits.','home-actions','Edit quick actions'],
  ['Goals and progress','Set your own goals, then use the daily and weekly summaries to follow your progress.','goals','Open goals'],
  ['Your daily briefing','Check the Home briefing for what is next. Open the 4-week review once you have some history. Ask Intelligence questions or request changes anytime.','intelligence','Open Intelligence']]},
 {id:'fitness',title:'Train and track',short:'Fitness',intro:'Plan training, record what you actually do, and build a reusable library at your own pace.',start:'Create workout template',startAction:'fitness-create',items:[
  ['Today','Select a date to preview the workout. Tap Start workout to check off sets and record actuals, then finish when you’re done. You can also record rest and activity days.','fitness-today','Open Today'],
  ['Plan','Schedule workouts and rest days, choose templates, or ask Intelligence to draft a workout.','fitness-plan','Open Plan'],
  ['Library and History','Save reusable workouts and exercises in the library. History shows your recorded sessions.','fitness-library','Open Library'],
  ['Progress','Explore training consistency, performance and goals. Choose which progress modules you want to see.','fitness-progress','Open Progress']]},
 {id:'nutrition',title:'Plan and log meals',short:'Nutrition',intro:'Start with your next meal, or plan ahead. You don’t need a complete meal plan to use Basecamp.',start:'Add a meal',startAction:'nutrition-add',items:[
  ['Daily log','Select a date, add what you ate, or fill a planned meal. Mark it eaten when you actually have it. Nutrition values can be entered or estimated.','nutrition-log','Open Daily log'],
  ['My meals','Save favorite meals to reuse instead of entering the same recipe every time. Meal history is separate from the reusable library.','nutrition-library','Open My meals'],
  ['Plan and groceries','Plan future meals and turn structured recipes into a grocery list. Groceries are also available in Life.','nutrition-plan','Open Plan'],
  ['Shopping list','Add and check off groceries as you shop. You can pin the list to Home.','nutrition-groceries','Open Groceries'],
  ['Customize','Choose which daily nutrition summary cards you want. No nutrition targets are required.','nutrition-customize','Customize Nutrition']]},
 {id:'life',title:'Organize your day',short:'Life',intro:'Keep tasks, routines and lists together. Begin with one useful list or a habit you want to keep up.',start:'Add a to-do',startAction:'life-add',items:[
  ['Lists','Create a checklist, shopping list or other custom list. Pin the lists you reach for to Home.','life-lists','Open Lists'],
  ['Tasks','Give a to-do a date or leave it unscheduled. Mark it complete when finished.','life-tasks','Open Tasks'],
  ['Habits','Create a recurring habit, choose its schedule, and check off each occurrence.','life-habits','Open Habits'],
  ['Customize Life','Choose and reorder the modules you want on the Life overview.','life-customize','Customize Life']]},
 {id:'health',title:'Follow your wellness',short:'H&W',intro:'Choose the wellness information you want to follow. Missing readings mean no data recorded, not zero.',start:'Record a check-in',startAction:'health-add',items:[
  ['Today','View available daily activity and measurements. Customize which metrics are displayed.','health-today','Open Today'],
  ['Check-ins','Record available personal wellness measurements and check-ins when useful to you. All entries are optional.','health-checkins','Open Check-ins'],
  ['Trends','See your recorded history over time, rather than judging your day from one number.','health-trends','Open Trends'],
  ['Customize','Show only the metrics you care about and arrange them in your preferred order.','health-customize','Customize H&W']]},
 {id:'intelligence',title:'Meet Intelligence',short:'Intelligence',intro:'Use natural language to get help with Basecamp, ask questions, or prepare changes to your own planner.',start:'Open Intelligence',startAction:'intelligence',items:[
  ['Ask or act','Try “What’s planned for tomorrow?” or “Add apples to my grocery list.” For new things, describe what you want in your own words.','intelligence','Open Intelligence'],
  ['Your data, your choice','Data access and memory can be managed in Intelligence. Clear requests may save directly if enabled; plans or larger changes have a review.','access','Manage data access'],
  ['Memory and shortcuts','Use the ⋯ menu in Intelligence to manage remembered preferences, chat history, automatic nutrition estimates, and auto-save for simple actions. These are optional.','intelligence','Explore Intelligence']]},
 {id:'automations',title:'Let Basecamp plan ahead',short:'Automations',intro:'Choose recurring schedules for your own account. Each is optional and off until you save it.',start:'Set up automations',startAction:'automations',items:[
  ['Workout drafts','Choose training days, a local time, and training preferences. Basecamp can prepare a workout draft for you to review; it does not replace a saved session.','automations','Set up workout drafts'],
  ['Meal plan drafts','Choose selected days or a weekly schedule, meal types and preferences. Review the generated meal plan before saving it.','automations','Set up meal drafts'],
  ['Daily focus snapshot','Schedule a read-only snapshot of the categories you select. This scheduled snapshot does not use AI.','automations','Set up daily focus'],
  ['Stay in control','Review the latest results, change your schedule or pause all in Settings. Workout and meal drafts may send the instructions and optional history you select to OpenAI.','automations','Manage automations']]},
 {id:'settings',title:'Make Basecamp work for you',short:'Settings',intro:'Your account, preferences and choices are yours. These optional settings are available anytime, even after onboarding.',start:'Open Settings',startAction:'settings',items:[
  ['Profile & interests','Change the areas you want to use, your profile and preferences. You can start with one area and personalize the rest later.','personalize','Edit profile & interests'],
  ['Appearance','Choose your preferred theme; the same look follows your account. Try light themes or Midnight.','appearance','Choose appearance'],
  ['Navigation & units','Reorder bottom tabs and choose your measurement units in Settings. Each main area also has its own customization controls.','settings','Open Settings'],
  ['Daily Intelligence','Choose whether you want optional morning, midday and evening AI notes on Home. Set your Intelligence data access separately.','daily-intelligence','Manage daily notes'],
  ['Notifications','Choose reminders for workouts, tasks, habits and meals, set quiet hours, and take specific actions from the bell. These are in-app reminders.','notifications','Manage reminders'],
  ['Explore at your pace','Open this guide from Settings whenever you need help. Try demo mode to practice without affecting your real planner.','settings','Open Settings']]}
]);
function guideIds(value){return Array.isArray(value)?[...new Set(value.filter(id=>GUIDE_IDS.includes(id)))]:[]}
export function readGuideState(storage,uid){
 try{return guideIds(JSON.parse(storage.getItem('basecamp.guide.v1:'+uid)||'[]'))}catch{return []}
}
export function dismissGuide(storage,uid,id){
 if(typeof uid!=='string'||!uid||!GUIDE_IDS.includes(id))return;
 try{storage.setItem('basecamp.guide.v1:'+uid,JSON.stringify([...new Set([...readGuideState(storage,uid),id])]))}catch{}
}
export function guideEmpty(data,key,libraryCount=0){
 const any=x=>!!x&&typeof x==='object'&&Object.keys(x).length>0;
 const workout=any(data.workoutLogs)||any(data.workoutTemplates)||libraryCount>0;
 const meal=any(data.mealEntries)||any(data.mealLibrary)||any(data.mealWeekPlans)||any(data.menu);
 // Starter habits should not remove the first-use guidance for other Life tools.
 const life=Object.values(data.todoItems||{}).some(x=>x?.type==='task'||x?.type==='recurring')||Object.values(data.customLists||{}).some(x=>x&&!x.archived)||any(data.groceries);
 const health=Object.values(data.healthSnapshot?.series||{}).some(rows=>Array.isArray(rows)&&rows.some(r=>r&&typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(r.value)&&r.value>=0))||any(data.dailyCheckins)||any(data.bodyMeasurements);
 return ({home:!workout&&!meal&&!life&&!health,fitness:!workout,nutrition:!meal,life:!life,health:!health})[key]===true;
}
export const SHELL_THEMES=Object.freeze({slate:'#243447',ocean:'#173756',indigo:'#30294f',clay:'#623a36',forest:'#183f34',midnight:'#101d30'});
export function safeTheme(theme){return typeof theme==='string'&&Object.hasOwn(SHELL_THEMES,theme)?theme:'slate'}
export const LAUNCH_THEME_KEY='basecamp.appearance.launch.v1';
export function cacheShellTheme(storage,theme){try{if(theme==null)storage.removeItem(LAUNCH_THEME_KEY);else storage.setItem(LAUNCH_THEME_KEY,safeTheme(theme))}catch{}}
export function shellLaunchTheme(storage){try{return safeTheme(storage.getItem(LAUNCH_THEME_KEY))}catch{return 'slate'}}
const LAUNCH_OPTIONS=Object.freeze([
 {id:'fitness',route:'train',label:'Open Fitness',detail:'Preview, plan or start a workout.'},
 {id:'nutrition',route:'nutrition',label:'Open Nutrition',detail:'Log a meal, plan ahead or browse your library.'},
 {id:'life',route:'life',label:'Open Life',detail:'Add a task, create a list or track a habit.'},
 {id:'health',route:'health',label:'Open Health & Wellness',detail:'Start a check-in or explore your trends.'}
]);
export function setupLaunchOptions(focus){const selected=LAUNCH_OPTIONS.filter(x=>Array.isArray(focus)&&focus.includes(x.id));return (selected.length?selected:LAUNCH_OPTIONS).map(x=>({...x}))}
export function readLaunchRoute(url){const routes=url.searchParams.getAll('bc-open');return routes.length===1&&['train','nutrition','groceries','tasks','habits','life','health','goals','home'].includes(routes[0])?routes[0]:null}
export function applySetupTheme(plan,choice){
 // A theme is a presentation preference, not AI memory or a profile answer.
 if(choice==null)return plan;
 if(typeof choice!=='string'||!Object.hasOwn(SHELL_THEMES,choice))throw Error('Choose one of the six Basecamp themes.');
 return {...plan,updates:{...plan.updates,preferences:{...plan.updates.preferences,theme:choice}}};
}
export function setShellTheme(doc,theme){
 const safe=safeTheme(theme),color=SHELL_THEMES[safe];
 if(theme==null)delete doc.body.dataset.plannerTheme;
 else doc.body.dataset.plannerTheme=safe;
 // iOS reads the top-level document, not the network-isolated planner iframe.
 doc.documentElement.style.backgroundColor=color;
 doc.documentElement.style.setProperty?.('--bc-header',color);
 doc.documentElement.style.setProperty?.('--bc-launch-header',color);
 doc.body.style?.setProperty?.('--bc-header',color);
 const edge=doc.getElementById?.('bc-top-edge');if(edge?.style){
  // Replace the sampling surface only on a real theme change.
  if(edge.dataset?.nativeTheme&&edge.dataset.nativeTheme!==safe&&typeof edge.cloneNode==='function'&&typeof edge.replaceWith==='function'){
   const fresh=edge.cloneNode(false);fresh.style.backgroundColor=color;fresh.dataset.nativeTheme=safe;edge.replaceWith(fresh);
  }else{edge.style.backgroundColor=color;if(edge.dataset)edge.dataset.nativeTheme=safe}
 }
 const meta=doc.querySelector('meta[name="theme-color"]');
 if(meta&&meta.content!==color)meta.content=color;
}
export function connectGuide(send,chapters,isEmpty){
 const doc=document,by=id=>doc.getElementById(id),ids=chapters.map(x=>x.id);
 let dismissed=new Set(),ready=false,current='home',order=ids;
 const host=doc.createElement('aside');host.id='bc-first-use';host.hidden=true;
 host.setAttribute('aria-label','Getting started');
 const title=doc.createElement('h3'),description=doc.createElement('p'),buttons=doc.createElement('div');buttons.className='bc-guide-actions';
 const button=(text,fn,cls='')=>{const b=doc.createElement('button');b.type='button';b.textContent=text;b.className=cls;b.onclick=fn;return b};
 const start=button('Get started',()=>{},'primary'),learn=button('Guide',()=>open(current)),hide=button('Dismiss',()=>{dismissed.add(current);send({type:'guide-dismiss',chapter:current});refresh()});
 buttons.append(start,learn,hide);host.append(title,description,buttons);
 const dialog=doc.createElement('dialog');dialog.id='bc-guide-dialog';dialog.setAttribute('aria-labelledby','bc-guide-title');
 const top=doc.createElement('div');top.className='bc-guide-top';
 const label=doc.createElement('h2');label.id='bc-guide-title';label.textContent='Explore Basecamp';
 const close=button('Done',()=>dialog.close(),'bc-guide-close');top.append(label,close);
 const nav=doc.createElement('div');nav.className='bc-guide-nav';
 const select=doc.createElement('select');select.setAttribute('aria-label','Walkthrough section');
 for(const c of chapters){const o=doc.createElement('option');o.value=c.id;o.textContent=c.short;select.append(o)}
 select.onchange=()=>{if(!order.includes(select.value))order=ids;chapter(select.value,true)};nav.append(select);
 const step=doc.createElement('span');step.className='bc-guide-step';nav.append(step);
 const heading=doc.createElement('h3'),intro=doc.createElement('p'),items=doc.createElement('div');items.className='bc-guide-items';
 const foot=doc.createElement('div');foot.className='bc-guide-footer';
 const previous=button('Back',()=>chapter(order[order.indexOf(current)-1],true)),next=button('Next',()=>{const i=order.indexOf(current);if(i===order.length-1)dialog.close();else chapter(order[i+1],true)},'primary');
 foot.append(previous,next);dialog.append(top,nav,heading,intro,items,foot);doc.body.append(dialog);
 // All destinations are fixed native UI callbacks. Opening a guide never logs, saves or generates data.
 const routes={
  'home-layout':()=>v6OpenHomeCustomize(),'home-actions':()=>{showTab('home');bcHomeGrid.open()},'goals':()=>openProgress('goals'),
  'fitness-create':()=>bcCreateFirstWorkout(),'fitness-today':()=>showTab('workouts'),'fitness-plan':()=>a610OpenPlan(),'fitness-library':()=>showTab('fitness-library'),'fitness-progress':()=>openProgress('fitness'),
  'nutrition-add':()=>{v6OpenNutrition('plan');a71OpenAdd(mealToday())},'nutrition-log':()=>v6OpenNutrition('plan'),'nutrition-library':()=>v6OpenNutrition('library'),'nutrition-plan':()=>a71OpenPlan(),'nutrition-groceries':()=>openNutritionGroceries(),'nutrition-customize':()=>{v6OpenNutrition('plan');v6OpenModules('nutrition')},
  'life-add':()=>{showTab('todos','upcoming');a96OpenTaskNew()},'life-lists':()=>openListsOverview(),'life-tasks':()=>showTab('todos','upcoming'),'life-habits':()=>openCustomList('builtin-habits'),'life-customize':()=>{openListsOverview();v6OpenModules('life')},
  'health-add':()=>{a81OpenHealth('checkins');b5310OpenCheckin()},'health-today':()=>a81OpenHealth('today'),'health-checkins':()=>a81OpenHealth('checkins'),'health-trends':()=>a81OpenHealth('trends'),'health-customize':()=>{a81OpenHealth('today');v6OpenModules('health')},
  intelligence:()=>by('alpha-intelligence').click(),access:()=>{send({type:'access'})},automations:()=>send({type:'automations-open'}),settings:()=>{if(!by('v6-settings-dialog').open)toggleAppSettings()},appearance:()=>{if(!by('v6-settings-dialog').open)toggleAppSettings();const picker=by('theme-picker');if(picker){picker.open=true;picker.scrollIntoView?.({block:'nearest',behavior:'auto'})}},personalize:()=>by('bc-personalize').click(),'daily-intelligence':()=>by('bc-daily-intelligence-settings').click(),notifications:()=>by('bc-notices-settings').click()
 };
 const mainRoutes={home:()=>showTab('home'),fitness:routes['fitness-today'],nutrition:routes['nutrition-log'],life:routes['life-lists'],health:routes['health-today']};
 function visible(){return doc.querySelector('.tab-panel:not([hidden])')}
 function activeKey(panel){return panel?({home:'home',workouts:'fitness',meals:'nutrition',health:'health',lists:'life'})[activeSectionGroup(panel.id)]||'home':'home'}
 function refresh(){
  if(!ready)return;
  const panel=visible(),key=activeKey(panel),c=chapters.find(x=>x.id===key);
  const landing=panel&&({home:panel.id==='home',fitness:panel.id==='workouts',nutrition:panel.id==='menu'&&(typeof mealMode==='undefined'||mealMode==='plan'),life:panel.id==='lists',health:panel.id==='progress'&&(typeof a81HealthView==='undefined'||a81HealthView==='today')})[key];
  if(!landing||!c||dismissed.has(key)||!isEmpty(state,key,typeof flRead==='function'?flRead().length:0)){host.hidden=true;return}
  current=dialog.open?current:key;
  const focus=state.preferences?.basecampSetup?.choices?.focus;
  const first=key==='home'&&Array.isArray(focus)&&focus.length===1?chapters.find(x=>x.id===focus[0]&&['fitness','nutrition','life','health'].includes(x.id)):null;
  const entry=first||c;
  title.textContent=key==='home'?'Make Basecamp yours':'Get started with '+c.short;description.textContent=first?first.intro:c.intro;
  // A single card follows the visible native panel. No duplicate IDs or hidden interactive copies.
  if(host.parentNode!==panel)panel.prepend(host);
  start.textContent=entry.start;start.onclick=()=>{routes[entry.startAction]?.();refresh()};learn.onclick=()=>open(key);hide.onclick=()=>{dismissed.add(key);send({type:'guide-dismiss',chapter:key});refresh()};
  host.hidden=false;
 }
 function chapter(id,walk){
  if(!ids.includes(id))return;
  current=id;const c=chapters.find(x=>x.id===id),i=order.indexOf(id);
  if(walk&&mainRoutes[id]){mainRoutes[id]();window.scrollTo({top:0,behavior:'auto'})}
  select.value=id;step.textContent=(i+1)+' of '+order.length;heading.textContent=c.title;intro.textContent=c.intro;
  previous.disabled=i===0;next.textContent=i===order.length-1?'Finish':'Next: '+chapters.find(x=>x.id===order[i+1]).short;
  items.replaceChildren(...c.items.map(([name,detail,action,cta])=>{
   const row=doc.createElement('section'),h=doc.createElement('h4'),p=doc.createElement('p');
   h.textContent=name;p.textContent=detail;
   row.append(h,p,button(cta,()=>{dialog.close();routes[action]?.();window.scrollTo({top:0,behavior:'auto'});refresh()},'bc-guide-link'));
   return row;
  }));
  dialog.scrollTop=0;
 }
 function open(id,personal=false){if(!ready)return;const focus=state.preferences?.basecampSetup?.choices?.focus;order=personal&&Array.isArray(focus)&&focus.some(x=>['fitness','nutrition','life','health'].includes(x))?ids.filter(x=>['home','intelligence','automations','settings'].includes(x)||focus.includes(x)):ids;chapter(ids.includes(id)?id:activeKey(visible()),false);if(!dialog.open)dialog.showModal()}
 const settings=by('bc-guide-settings');
 settings.onclick=()=>{if(by('v6-settings-dialog').open)toggleAppSettings();open(activeKey(visible()))};
 const observer=new MutationObserver(()=>refresh());
 doc.querySelectorAll('.tab-panel').forEach(panel=>observer.observe(panel,{attributes:true,attributeFilter:['hidden']}));
 for(const id of ['meal-plan-view','meal-library-view','meal-history-view']){const view=by(id);if(view)observer.observe(view,{attributes:true,attributeFilter:['hidden']})}
 // A subview can change without changing which top-level panel is visible.
 doc.addEventListener?.('click',()=>queueMicrotask(refresh));
 return {refresh,init(value,start){
  dismissed=new Set(Array.isArray(value)?value.filter(x=>ids.includes(x)):[]);ready=true;refresh();if(start===true){mainRoutes.home();open('home',true)}
 }};
}
