// The catalogue covers the existing Home actions and cards; no new records or
// placeholder metrics are created. Search excludes tiles already in the draft.
export function homeGalleryMeta(id){
 const entries={
  'c:briefing':['Overview','Priority, next item and today’s progress'],
  'c:overview':['Overview','Daily activity, habits, meals and training'],
  'c:week':['Overview','Weekly progress and training calendar'],
  'c:goaltracker':['Overview','Progress toward your configured goals'],
  'c:consistency':['Overview','Workout targets, milestones and habit streaks'],
  'c:upcoming':['Overview','Tasks, meals, workouts and rest over the next three days'],
  'c:todos':['Life','Pending tasks, due dates and completion'],
  'c:habits':['Life','Daily habit progress and next habit'],
  'c:pinned':['Life','Remaining items from the lists you pin'],
  'c:training':['Fitness','Today’s workout, sets and exercise count'],
  'c:upcomingTraining':['Fitness','Planned workouts, activity and rest days'],
  'c:meals':['Nutrition','Meal logging progress and recorded nutrition'],
  'c:health':['Health & Wellness','Selected readings such as steps, sleep and weight'],
  'c:checkin':['Health & Wellness','Your recorded mood, energy, soreness and sleep'],
  'c:recovery':['Health & Wellness','Recorded recovery metrics and recent training'],
  'a:add-meal':['Nutrition','Log or plan a meal'],
  'a:meal-plan':['Nutrition','Open your meal planning calendar'],
  'a:meals':['Nutrition','Open today’s meal log'],
  'a:meal-library':['Nutrition','Find your saved meals'],
  'a:meal-history':['Nutrition','Review past meals'],
  'a:prep':['Nutrition','Open today’s meal preparation'],
  'a:add-todo':['Life','Create a task'],
  'a:add-grocery':['Life','Add an item to groceries'],
  'a:habits':['Life','Open your habit tracker'],
  'a:add-habit':['Life','Create a habit'],
  'a:add-item':['Life','Add an item to a list'],
  'a:groceries':['Life','Open your grocery list'],
  'a:todos':['Life','Open your to-do list'],
  'a:lists':['Life','Browse your lists'],
  'a:workout':['Fitness','Open today’s workout'],
  'a:training-plan':['Fitness','Open future workouts and rest days'],
  'a:history':['Fitness','Review past workouts'],
  'a:goals':['Overview','Open My goals'],
  'a:insights':['Overview','Review your progress and insights']
 };
 return entries[id]||['Overview','Open from Home'];
}
export function filterHomeGallery(entries,draft,{type='all',category='all',query=''}={}){
 const used=new Set((draft||[]).map(t=>t.id)),tokens=String(query).trim().toLowerCase().split(/\s+/).filter(Boolean),seen=new Set();
 return (entries||[]).filter(e=>{
  if(!e||typeof e.id!=='string'||used.has(e.id)||seen.has(e.id))return false;
  const kind=e.id.startsWith('a:')?'actions':e.id.startsWith('c:')?'widgets':'';
  if(!kind)return false;seen.add(e.id);
  const hay=[e.label,e.description,e.category,kind==='actions'?'shortcut action':'widget card'].join(' ').toLowerCase();
  return (type==='all'||type===kind)&&(category==='all'||category===e.category)&&tokens.every(t=>hay.includes(t));
 });
}
export function homeHoldMoved(origin,point,limit=10){
 return Math.hypot(point.x-origin.x,point.y-origin.y)>limit;
}

// Grid metadata lives in the existing account-scoped Home layout record.
// Retain the 6.1.0 size names so saved tile order and sizes carry forward.
export function gridSizesFor(id){
 if(typeof id!=='string')return [];
 if(id.startsWith('a:'))return ['action','half','square','wide'];
 if(id.startsWith('c:'))return ['half','square','wide','large','full'];
 return [];
}
export function gridFootprint(size){
 switch(size){
  case 'action':return {columns:1,rows:1};
  case 'half':return {columns:2,rows:1};
  case 'square':return {columns:2,rows:2};
  case 'large':return {columns:4,rows:2};
  default:return {columns:4,rows:1};
 }
}
// Scan an actual four-column cell grid in order. A square reserves two
// rows, so smaller items that follow can occupy both rows alongside it.
// Full-width items consume a whole row, without shifting later items ahead
// of earlier items (visual/read/tab order remains the saved order).
export function placeGridTiles(tiles){
 const used=new Set(),slots=[];let cursor=0;
 for(const tile of tiles){
  const {columns,rows}=gridFootprint(tile.size);
  for(let cell=cursor;;cell++){
   const row=Math.floor(cell/4),column=cell%4;
   if(column+columns>4)continue;
   const cells=[];for(let y=0;y<rows;y++)for(let x=0;x<columns;x++)cells.push((row+y)*4+column+x);
   if(cells.some(n=>used.has(n)))continue;
   for(const n of cells)used.add(n);
   slots.push({id:tile.id,row:row+1,column:column+1,columns,rows});
   cursor=cell+columns;break;
  }
 }
 return slots;
}
export function normalizeGrid(raw,cardKeys,actions){
 if(!Array.isArray(raw))return null;
 const seen=new Set(),out=[];
 for(const item of raw.slice(0,100)){
  if(!item||typeof item.id!=='string'||seen.has(item.id))continue;
  const type=item.id.slice(0,2),key=item.id.slice(2);
  if(type==='a:'&&Object.hasOwn(actions,key)){out.push({id:item.id,size:gridSizesFor(item.id).includes(item.size)?item.size:'action'});seen.add(item.id)}
  else if(type==='c:'&&cardKeys.includes(key)){out.push({id:item.id,size:gridSizesFor(item.id).includes(item.size)?item.size:'full'});seen.add(item.id)}
 }
 return out;
}
export function reconcileGrid(layout,cardKeys,actions){
 const visible=[...layout.actions.filter(k=>Object.hasOwn(actions,k)).map(k=>'a:'+k),...layout.order.filter(k=>cardKeys.includes(k)&&!layout.hidden.includes(k)).map(k=>'c:'+k)];
 const selected=new Set(visible),old=normalizeGrid(layout.grid,cardKeys,actions);
 // The first visit preserves existing shortcuts, visibility, order, and summarized cards.
 const defaultTile=id=>({id,size:id.startsWith('a:')?'action':id!=='c:briefing'&&id!=='c:pinned'&&layout.collapsed.includes(id.slice(2))?'wide':'full'});
 const current=(old||[]).filter(t=>selected.has(t.id)),used=new Set(current.map(t=>t.id));
 return [...current,...visible.filter(id=>!used.has(id)).map(defaultTile)];
}
export function applyGridLayout(layout,draft,cardKeys,actions){
 const grid=normalizeGrid(draft,cardKeys,actions)||[],chosen=grid.filter(t=>t.id.startsWith('c:')).map(t=>t.id.slice(2));
 const order=[...chosen,...layout.order.filter(k=>cardKeys.includes(k)&&!chosen.includes(k)),...cardKeys.filter(k=>!layout.order.includes(k)&&!chosen.includes(k))];
 return {...layout,grid,actions:grid.filter(t=>t.id.startsWith('a:')).map(t=>t.id.slice(2)),order,hidden:cardKeys.filter(k=>!chosen.includes(k))};
}
export function moveGridTile(grid,id,target,after=false){
 if(id===target||!grid.some(t=>t.id===id)||!grid.some(t=>t.id===target))return grid;
 const next=grid.filter(t=>t.id!==id);next.splice(next.findIndex(t=>t.id===target)+(after?1:0),0,grid.find(t=>t.id===id));return next;
}
// Resolve placement from the grid's current layout, not an animated element's
// visual bounds. Full-width cards use vertical insertion; half/quarter cards
// use horizontal insertion, including the unoccupied space at a row's end.
export function gridDropTarget(rects,point,bounds,source){
 if(!rects.length||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<bounds.left-16||point.x>bounds.right+16||point.y<bounds.top-48||point.y>bounds.bottom+48)return null;
 const distance=r=>{const dx=Math.max(r.left-point.x,0,point.x-r.right),dy=Math.max(r.top-point.y,0,point.y-r.bottom);return dx*dx+dy*dy};
 let target=rects.find(r=>distance(r)===0);
 if(!target){
  // A blank cell belongs to its visible row, even if a wide card on
  // the previous row is geometrically closer. Favor vertical alignment,
  // then choose the closest horizontal position within that band.
  const dy=r=>Math.max(r.top-point.y,0,point.y-r.bottom),closest=Math.min(...rects.map(dy));
  const band=rects.filter(r=>dy(r)===closest);target=band.reduce((best,r)=>distance(r)<distance(best)?r:best,band[0]);
 }
 if(target.id===source)return null;
 const full=target.right-target.left>=.8*(bounds.right-bounds.left),centerX=(target.left+target.right)/2,centerY=(target.top+target.bottom)/2;
 // When entering from the gap between rows, place on the nearest edge.
 const after=point.y<target.top?false:point.y>target.bottom?true:full?point.y>=centerY:point.x>=centerX;
 return {id:target.id,after};
}
export function gridEdgeScroll(point,bounds,max=18){
 if(!Number.isFinite(point.y)||point.x<bounds.left-16||point.x>bounds.right+16)return 0;
 const edge=Math.min(76,(bounds.bottom-bounds.top)/4);
 if(edge<=0)return 0;
 const clamp=n=>Math.max(0,Math.min(1,n));
 if(point.y<bounds.top+edge)return -max*clamp((bounds.top+edge-point.y)/edge)**2;
 if(point.y>bounds.bottom-edge)return max*clamp((point.y-bounds.bottom+edge)/edge)**2;
 return 0;
}
// Validate persisted compact-widget preferences against the actual tile and its
// supported options. Old Home layouts need no migration; absence means default.
export function widgetPreferenceSpec(id,schema={}){
 const k=String(id).slice(2),shortcut=String(id).startsWith('a:');
 if(shortcut)return {shortcut:true};
 const fields={
  training:{exercises:'Exercise count',sets:'Sets checked',sections:'Workout sections'},
  meals:{calories:'Calories',protein:'Protein',carbs:'Carbohydrates',fat:'Fat'},
  upcomingTraining:{workouts:'Workouts',rest:'Rest days',activity:'Activity days'},
  upcoming:{tasks:'To-dos',meals:'Meals',training:'Training & rest'},
  checkin:{energy:'Energy',mood:'Mood',soreness:'Soreness',sleep:'Sleep duration',quality:'Sleep quality'},
  consistency:{weeks:'Weeks at target',milestone:'Milestone',habits:'Habit streaks'}
 }[k]||null;
 return {shortcut:false,fields,primary:Object.hasOwn(schema,k)?schema[k]:k==='checkin'?fields:null,actions:['briefing','training','upcomingTraining','meals','todos','habits','pinned','upcoming','checkin'].includes(k),progress:['training','meals','habits'].includes(k),range:k==='upcomingTraining',context:k==='briefing'};
}
export function normalizeWidgetPreferences(raw,cardKeys,actions,schema={}){
 const out={};
 for(const id of [...cardKeys.map(k=>'c:'+k),...Object.keys(actions).map(k=>'a:'+k)]){
  const p=raw?.[id];if(!p||typeof p!=='object')continue;
  const spec=widgetPreferenceSpec(id,schema),v={};
  if(spec.shortcut&&['theme','light','dark'].includes(p.tone))v.tone=p.tone;
  if(spec.fields&&Array.isArray(p.fields))v.fields=Object.keys(spec.fields).filter(k=>p.fields.includes(k));
  if(spec.primary&&typeof p.primary==='string'&&Object.hasOwn(spec.primary,p.primary))v.primary=p.primary;
  if(spec.actions&&p.actions===false)v.actions=false;
  if(spec.progress&&p.progress===false)v.progress=false;
  if(spec.range&&p.days===3)v.days=3;
  if(spec.context&&p.context===false)v.context=false;
  if(Object.keys(v).length)out[id]=v;
 }
 return out;
}
// Merge only deliberately edited preferences against the most recent layout.
// Unrelated account sync updates, even within another widget, survive Save.
export function mergeWidgetPreferenceDraft(live,original,draft){
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const merge=(l,o,d)=>{
  if(equal(o,d))return l;
  if(isObj(o)||isObj(d)){
   const result=isObj(l)?{...l}:{};
   for(const key of new Set([...Object.keys(o||{}),...Object.keys(d||{})])){
    const value=merge(result[key],o?.[key],d?.[key]);if(value===undefined)delete result[key];else result[key]=value;
   }
   return Object.keys(result).length?result:d===undefined?undefined:{};
  }
  return d;
 };
 const out={...live};
 for(const key of ['tones','cardSettings','widgetPrefs','todoView','todoHabits','todoDensity']){const value=merge(live[key],original[key],draft[key]);if(value!==undefined)out[key]=value;else delete out[key]}
 // Pins and collapsed state are set-like; independent changes on another
 // device should not be undone when this dialog edits one membership.
 for(const key of ['pinnedLists','collapsed']){
  const before=original[key]||[],after=draft[key]||[];
  if(!equal(before,after)){
   const next=(live[key]||[]).filter(x=>!before.includes(x)||after.includes(x));for(const x of after)if(!before.includes(x)&&!next.includes(x))next.push(x);out[key]=next;
  }
 }
 return out;
}

// A read-only presentation model. Never invent goals or treat missing readings as zero.
export function dashboardWidgetData(kind,size,day,week,period,goals,selected,primary){
 const finite=n=>typeof n==='number'&&Number.isFinite(n),num=n=>finite(n)?new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(n):'—';
 const ratio=(n,t)=>finite(n)&&finite(t)&&t>0?Math.max(0,Math.min(1,n/t)):null;
 const metric=(key,label,value,tone,note='',progress=null)=>({key,label,value:String(value),tone,note,progress});
 const enabled=new Set(Array.isArray(selected)?selected:[]),g=goals||{},d=day||{},h=d.habits||{},w=d.training||{},logged=d.eaten?.length||0,planned=d.meals?.length||0;
 let rows=[],calendar=[];
 if(kind==='overview'){
  const status={finished:'Finished',rest:'Rest day',activity:'Activity',planned:'Planned',progress:'Started'};
  const training=metric('training','Training',w.status==='progress'&&w.total?w.done+'/'+w.total:status[w.status]||'No record','fitness',w.status==='progress'?'Sets checked':'Today',w.status==='finished'?1:w.status==='progress'?ratio(w.done,w.total):null);
  const habits=metric('habits','Habits',h.total?h.completed+'/'+h.total:'—','life',h.total?h.remaining+' left':'None scheduled',ratio(h.completed,h.total));
  const c=d.totals?.calories,p=d.totals?.protein;
  const meals=metric('calories','Meals logged',String(logged)+(planned?'/'+planned:''),'nutrition',c?.count?num(c.value)+' kcal'+(c.count<logged?' known':' logged'):planned?'Planned today':'No meals planned',ratio(logged,planned));
  const protein=metric('protein','Protein',p?.count?num(p.value)+' g':'—','nutrition',p?.count?p.count<logged?'Known values':'Logged today':'No recorded value');
  const steps=metric('steps','Steps',num(d.health?.steps),'wellness',finite(d.health?.steps)?'Today':'No reading',ratio(d.health?.steps,g.steps));
  const exercise=metric('exerciseMinutes','Exercise',finite(d.health?.exerciseMinutes)?num(d.health.exerciseMinutes)+' min':'—','wellness',finite(d.health?.exerciseMinutes)?'Today':'No reading',ratio(d.health?.exerciseMinutes,g.exerciseMinutes));
  rows=[habits,meals,training,protein,steps,exercise].filter(m=>enabled.has(m.key));
 }else if(kind==='week'){
  const p=period||{},tr=p.training||{},ha=p.habits||{},steps=p.activity?.steps||{},elapsed=(week||[]).filter(x=>x.date<=d.date).length;
  const target=finite(g.weeklyWorkouts)&&g.weeklyWorkouts>0?g.weeklyWorkouts:null;
  const training=metric('training','Workouts',num(tr.finished)+(target?'/'+target:''),'fitness',target?'Weekly goal':'Finished',ratio(tr.finished,target));
  const nutrition=metric('nutrition','Meal log days',num(p.loggedDays)+(elapsed?'/'+elapsed:''),'nutrition','Days so far',ratio(p.loggedDays,elapsed));
  const habits=metric('habits','Habits',ha.total?Math.round(ha.completed/ha.total*100)+'%':'—','life',ha.total?ha.completed+'/'+ha.total+' done':'None scheduled',ratio(ha.completed,ha.total));
  const activity=metric('steps','Avg. steps',num(steps.value),'wellness',steps.days?steps.days+' prior days':'No prior readings',ratio(steps.value,g.steps));
  rows=[training,nutrition,habits,activity].filter(m=>enabled.has(m.key));
  if(enabled.has('calendar'))calendar=(week||[]).map((r,i)=>{
   const status=r.plannedRest?'rest-planned':r.date>d.date&&r.status==='empty'?'future':r.status||'empty';
   const names={finished:'Finished',progress:'In progress',planned:'Planned',rest:'Rest recorded',activity:'Activity recorded','rest-planned':'Planned rest',future:'Upcoming',empty:'No record'};
   return {day:['M','T','W','T','F','S','S'][i],date:r.date,status:Object.hasOwn(names,status)?status:'empty',label:names[status]||'No record',today:r.date===d.date};
  });
 }
 if(primary&&enabled.has(primary))rows.sort((a,b)=>Number(b.key===primary)-Number(a.key===primary));
 const calendarFirst=primary==='calendar'&&calendar.length>0,showCalendar=calendar.length>0&&(calendarFirst||size==='large'||size==='square'||rows.length===0);
 const limit=calendarFirst&&['half','wide'].includes(size)?0:size==='half'?1:size==='square'?(showCalendar?2:3):size==='wide'?3:kind==='week'?4:6;
 return {metrics:rows.slice(0,limit),calendar:showCalendar?calendar:[],hasMore:rows.length>limit||calendar.length>0&&!showCalendar};
}

// Module widgets are local summaries of existing records; no new schema,
// no inferred workouts, nutrition targets or automatic meal completion.
export function moduleWidgetData(kind,{date,log=null,stats={},plannedRest=false,sections=[],slots=[],meals=[],totals={}}={}){
 const valid=n=>Number.isFinite(n)&&n>=0,number=n=>valid(n)?new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(n):'—';
 const progress=(done,total)=>valid(done)&&valid(total)&&total>0?Math.min(1,Math.max(0,done/total)):null;
 const statusLabel={empty:'Not planned',planned:'Planned',progress:'In progress',finished:'Finished',rest:'Rest recorded',activity:'Activity recorded','planned-rest':'Planned rest',blocked:'Delivery paused'};
 if(kind==='training'){
  const status=plannedRest&&!log?'planned-rest':Object.hasOwn(statusLabel,stats.status)?stats.status:'empty';
  const workout=!!log&&!['rest','activity','planned-rest','empty','blocked'].includes(status);
  return {status,label:statusLabel[status],title:log?.title||(status==='planned-rest'?'Rest day':'No workout planned'),workout,count:workout&&valid(stats.count)?stats.count:null,done:workout&&valid(stats.done)?stats.done:null,total:workout&&valid(stats.total)?stats.total:null,progress:workout?progress(stats.done,stats.total):null,sections:workout?sections.filter(s=>typeof s==='string'&&s).slice(0,4):[],action:status==='progress'?'Continue':status==='finished'?'Review':workout?'View workout':'View day'};
 }
 if(kind==='upcomingTraining'){
  const rows=slots.filter(s=>s&&s.date>date&&(s.log||s.rest)).slice(0,7).map(s=>({date:s.date,title:s.log?.title||(s.rest?'Rest day':'Training'),status:s.rest&&!s.log?'planned-rest':Object.hasOwn(statusLabel,s.status)?s.status:'planned',label:statusLabel[s.rest&&!s.log?'planned-rest':s.status]||'Planned'}));
  return {rows,workouts:rows.filter(s=>!['rest','activity','planned-rest'].includes(s.status)).length,rest:rows.filter(s=>['rest','planned-rest'].includes(s.status)).length,activities:rows.filter(s=>s.status==='activity').length};
 }
 if(kind==='meals'){
  const records=meals.filter(m=>m?.name),eaten=records.filter(m=>m.status==='eaten'),pending=records.find(m=>m.status!=='eaten');
  const target=pending&&typeof pending.slot==='string'&&pending.key===date+'|'+pending.slot?{date,slot:pending.slot,key:pending.key,name:pending.name,type:pending.label||pending.mealType||'Meal'}:null;
  const macros=['calories','protein','carbs','fat'].map(key=>{const t=totals[key]||{},known=valid(t.count)&&t.count>0&&valid(t.value)?Math.min(t.count,eaten.length):0;return {key,label:{calories:'Calories',protein:'Protein',carbs:'Carbs',fat:'Fat'}[key],value:known?number(t.value)+(key==='calories'?' kcal':' g'):'—',known,partial:known>0&&known<eaten.length}});
  return {count:records.length,logged:eaten.length,remaining:records.length-eaten.length,progress:progress(eaten.length,records.length),target,macros};
 }
 return null;
}
// A one-tap log may apply only to the same named, currently unlogged date/slot.
// It must never toggle an already eaten meal back to planned.
export function widgetMealCanLog(target,live,today){
 return !!target&&target.date===today&&typeof target.slot==='string'&&target.slot.length>0&&target.key===today+'|'+target.slot&&!!live&&typeof live.name==='string'&&!!live.name&&live.name===target.name&&live.status!=='eaten';
}

// Project only actual dated occurrences. Keep complete/missed states separate;
// future scheduled items may be previewed but never marked done by this widget.
export function lifeWidgetData(rows,today){
 const list=(Array.isArray(rows)?rows:[]).filter(r=>r?.item?.id&&r.item.title&&typeof r.date==='string');
 const pending=list.filter(r=>!r.completed&&!r.missed),due=pending.filter(r=>r.date<=today);
 const next=due[0]||pending[0]||null;
 return {total:list.length,done:list.filter(r=>r.completed).length,missed:list.filter(r=>r.missed).length,remaining:pending.length,overdue:pending.filter(r=>r.date<today).length,future:pending.filter(r=>r.date>today).length,next,action:due[0]||null,rows:pending.slice(0,3),additionalRows:pending.filter(r=>r!==next).slice(0,3)};
}
// A second tap (including on a detached button) or a changed occurrence is a no-op.
export function widgetOccurrenceCanComplete(target,rows,today){
 if(!target||target.date>today||target.completed||target.missed)return false;
 return (rows||[]).some(r=>!r.completed&&!r.missed&&r.date===target.date&&r.key===target.key&&r.source===target.source&&r.listId===target.listId&&r.entryId===target.entryId&&JSON.stringify(r.item)===JSON.stringify(target.item));
}
export function wellnessWidgetData(rows,selected,size,primary){
 const allowed=new Set(selected||[]),chosen=(rows||[]).filter(r=>allowed.has(r.key));if(primary&&allowed.has(primary))chosen.sort((a,b)=>Number(b.key===primary)-Number(a.key===primary));
 const limit=size==='half'?1:size==='square'?2:size==='wide'?3:6;
 return {metrics:chosen.slice(0,limit),more:Math.max(0,chosen.length-limit),empty:!chosen.length};
}

// Serialized into the verified, opaque-origin planner alongside its native UI.
export function installHomeGrid(normalize,reconcile,applyLayout,move,dropTarget,edgeScroll,sizesFor,pack){
 const $=id=>document.getElementById(id),icons={training:'train',week:'history',todos:'list',meals:'meal',pinned:'list',health:'pulse',overview:'chart',habits:'check',goaltracker:'target',upcoming:'clock',checkin:'sun',recovery:'pulse',consistency:'chart',upcomingTraining:'history',briefing:'sun'};
 let draft=[],draftPrefs=null,originalPrefs=null,preferencesOpen=false,selected='',tour=-1,drag=null,original='',galleryMode='all',galleryCategory='all',galleryQuery='',galleryChoice='',gallerySize='square',ignoreClickUntil=0;
 const animations=new Map();
 const tiles=()=>reconcile(homeLayout,homeCardKeys,homeActionCatalog);
 const key=id=>id.slice(2),action=id=>id.startsWith('a:'),label=id=>action(id)?homeActionCatalog[key(id)].label:homeCardNames[key(id)],glyph=id=>homeGlyph(action(id)?homeActionCatalog[key(id)].icon:icons[key(id)]||'chart');
 const sizeLabel={action:'1 × 1',half:'2 × 1',square:'2 × 2',wide:'4 × 1',large:'4 × 2',full:'Full card'};
 const selectable=id=>sizesFor(id).length>1;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const tilePrefs=(id,layout=homeLayout)=>layout?.widgetPrefs?.[id]||{};
 const fieldsFor=(id,layout=homeLayout)=>tilePrefs(id,layout).fields||Object.keys(widgetPreferenceSpec(id,b5312Schema).fields||{});
 const tileTone=(id,layout=homeLayout)=>action(id)?tilePrefs(id,layout).tone||'theme':layout.tones?.[key(id)]||(['briefing','overview','week'].includes(key(id))?'dark':'theme');
 const cardPref=(id,layout)=>{const k=key(id),p=layout.cardSettings?.[k]||{};return {metrics:p.metrics||b5312DefaultMetrics(k),density:p.density||'detailed',range:p.range||7}};
 const hasField=(id,field,layout=homeLayout)=>fieldsFor(id,layout).includes(field);

 const escape=s=>esc(String(s??''));
 const summary=k=>k==='pinned'?(homeLayout.pinnedLists.length?homeLayout.pinnedLists.length+' pinned lists':'Pin a list from Life'):b533HomeSummary(k,overviewDay(state,localDate()))||'View details';
 function shortcutFamily(id){
  if(!action(id))return '';
  if(['a:add-todo','a:todos'].includes(id))return 'tasks';
  return ({Nutrition:'nutrition',Fitness:'fitness',Life:'life'})[homeGalleryMeta(id)[0]]||'overview';
 }
 function shortLabel(id){const names={workout:'Workout','add-item':'Add item','meal-library':'My meals','meal-history':'Meal history',history:'History',meals:'Daily log','add-grocery':'Add grocery','add-todo':'Add to-do','add-habit':'Add habit'};return action(id)?names[key(id)]||label(id):label(id)}
 function paintPlacement(grid,items,nodes,offset=0){
  const byId=new Map(nodes.map(n=>[n.dataset.bcTile||n.dataset.tileId,n]));
  // Explicit tracks are essential when the embedded planner is initially
  // hidden: auto-sized implicit rows can pick up stale intrinsic heights.
  // Only a full-detail card may grow its own row. Compact rows always have
  // the same fixed unit, even before a tab visit or a later data update.
  const sizes=new Map(items.map(t=>[t.id,t.size])),tracks=Array(offset).fill('auto');
  for(const slot of pack(items)){
   for(let row=slot.row+offset-1;row<slot.row+offset-1+slot.rows;row++)tracks[row]=sizes.get(slot.id)==='full'?'minmax(var(--bc-grid-unit),max-content)':'var(--bc-grid-unit)';
   const node=byId.get(slot.id);if(!node)continue;
   node.style.gridColumn=slot.column+' / span '+slot.columns;
   node.style.gridRow=(slot.row+offset)+' / span '+slot.rows;
   node.dataset.slotRow=String(slot.row);node.dataset.slotColumn=String(slot.column);node.dataset.slotRows=String(slot.rows);node.dataset.slotColumns=String(slot.columns);
  }
  grid.style.gridTemplateRows=tracks.join(' ')||'none';
 }
 function metric(k){
  const d=overviewDay(state,localDate()),h=d.habits,w=d.training;
  if(k==='habits'&&h.total)return {value:h.completed+' / '+h.total,detail:h.remaining+' remaining today',ratio:h.completed/h.total};
  if(k==='meals'&&d.meals.length)return {value:d.eaten.length+' / '+d.meals.length,detail:'Meals logged today',ratio:d.eaten.length/d.meals.length};
  if(k==='training'&&w.total)return {value:w.done+' / '+w.total,detail:w.status==='finished'?'Workout finished':'Sets checked today',ratio:w.done/w.total};
  if(k==='todos'){const n=homeTodoGroups(state,d.date,validHomeTodoView(homeLayout.todoView)).flatMap(g=>g.rows).filter(o=>!o.completed&&!o.missed).length;return {value:String(n),detail:'Remaining · '+homeTodoViews[homeLayout.todoView]}}
  return null;
 }

 // Compact widgets open their native, fully interactive card in a modal
 // bottom sheet. The original grid keeps its exact size and placement.
 let detailKey='',detailOwner=null,detailCard=null,detailHomeTop=0,detailHomeLeft=0;
 const guardedDetailChecks=new WeakSet();
 function initDetail(){
  if($('bc-widget-detail'))return $('bc-widget-detail');
  const d=document.createElement('dialog');d.id='bc-widget-detail';d.setAttribute('aria-labelledby','bc-widget-detail-title');
  d.innerHTML='<header class="bc-widget-detail-head"><h2 id="bc-widget-detail-title"></h2><button type="button" id="bc-widget-detail-done" autofocus>Done</button></header><div id="bc-widget-detail-body" tabindex="0" aria-label="Widget details"></div>';
  $('home').append(d);
  $('bc-widget-detail-done').onclick=()=>closeDetail();
  d.addEventListener('cancel',e=>{e.preventDefault();closeDetail()});
  d.addEventListener('close',()=>{if(!d.open&&detailKey)closeDetail()});
  d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDetail()});
  return d;
 }
 function mountDetail(node,card){
  const host=$('bc-widget-detail-body');if(!host||!card)return;
  const y=host.scrollTop,focused=host.contains(document.activeElement),opened=new Set([...host.querySelectorAll('details')].map((el,i)=>el.open?(el.dataset.group||el.dataset.habitOutcome||el.id||'position:'+i):null).filter(Boolean));
  const shell=document.createElement('div');shell.className=node.className;shell.classList.remove('bc-grid-item');shell.classList.add('bc-widget-detail-card');shell.dataset.widgetTone=node.dataset.widgetTone;
  const head=card.querySelector(':scope > .home-card-head'),toggle=head?.querySelector('[data-home-collapse]');
  if(head&&toggle){applyHomeCardCollapse(card,head,toggle,detailKey,false);toggle.hidden=true;head.onclick=null}
  card.hidden=false;
  // The original controls keep their native listeners. A stale detached
  // check from a card that just re-rendered must not toggle the record back.
  for(const b of card.querySelectorAll('[data-todo-id],[data-habit-missed],[data-custom-check],[data-dated-check],[data-home-grocery]')){
   if(guardedDetailChecks.has(b)||typeof b.onclick!=='function')continue;
   const run=b.onclick;guardedDetailChecks.add(b);b.onclick=function(e){if(this.isConnected)run.call(this,e)};
  }
  shell.append(card);host.replaceChildren(shell);
  [...card.querySelectorAll('details')].forEach((el,i)=>{if(opened.has(el.dataset.group||el.dataset.habitOutcome||el.id||'position:'+i))el.open=true});
  detailOwner=node;detailCard=card;
  if(focused)$('bc-widget-detail-done').focus({preventScroll:true});
  host.scrollTop=y;
 }
 function openDetail(k){
  if(detailKey||document.querySelector('dialog[open]'))return;
  const node=document.querySelector('#home-dashboard [data-bc-tile="c:'+k+'"]'),card=node?.querySelector(':scope > .home-card');
  if(!node||!card)return;
  const d=initDetail();detailKey=k;detailHomeTop=bcScrollY();detailHomeLeft=bcScrollX();
  $('bc-widget-detail-title').textContent=label('c:'+k);
  d.showModal();mountDetail(node,card);$('bc-widget-detail-body').scrollTop=0;$('bc-widget-detail-done').focus({preventScroll:true});
  if(bcScrollY()!==detailHomeTop||bcScrollX()!==detailHomeLeft)bcScrollTo({top:detailHomeTop,left:detailHomeLeft,behavior:'instant'});
 }
 function closeDetail(restoreFocus=true){
  if(!detailKey)return;
  const k=detailKey,d=$('bc-widget-detail'),owner=detailOwner,card=detailCard;
  detailKey='';detailOwner=null;detailCard=null;
  if(card&&owner?.isConnected){card.hidden=true;owner.append(card)}
  $('bc-widget-detail-body')?.replaceChildren();
  if(d?.open)d.close();
  if(restoreFocus&&!$('home')?.hidden){
   document.querySelector('#home-dashboard [data-bc-tile="c:'+k+'"] :is(.bc-grid-compact,.bc-intel-open)')?.focus({preventScroll:true});
   if(bcScrollY()!==detailHomeTop||bcScrollX()!==detailHomeLeft)bcScrollTo({top:detailHomeTop,left:detailHomeLeft,behavior:'instant'});
  }
 }
 function moduleDesigned(tile,container,layout=homeLayout){
  const k=key(tile.id),size=tile.size;if(!['training','upcomingTraining','meals'].includes(k))return false;
  const today=localDate(),half=size==='half',wide=size==='wide',large=size==='large',box=document.createElement('div');
  box.className='bc-module-widget';box.dataset.moduleWidget=k;
  box.dataset.moduleSize=size;
  const title=half?{training:'Training',upcomingTraining:'Training plan',meals:'Meals'}[k]:label(tile.id);
  const head='<span class="bc-module-head"><span class="bc-module-icon">'+glyph(tile.id)+'</span><span>'+escape(title)+'</span><span aria-hidden="true">›</span></span>';
  const bar=ratio=>tilePrefs(tile.id,layout).progress!==false&&ratio!==null?'<span class="bc-module-bar" aria-hidden="true"><i style="width:'+Math.round(ratio*100)+'%"></i></span>':'';
  let body='',side='',actionText='',aria='',run=null;
  if(k==='training'){
   const log=homeWorkoutFor(state,today),w=homeWorkoutStats(log),plannedRest=!!a610RestFor(state,today);
   const sections=log&&!isNonWorkoutDay(log)?[...new Set(log.exercises.map(ex=>WORKOUT_SECTION_LABELS[workoutSection(ex)]||workoutSection(ex)))]:[];
   const m=moduleWidgetData(k,{date:today,log,stats:w,plannedRest,sections});
   const status='<small class="bc-module-status" data-status="'+m.status+'">'+escape(m.label)+'</small>';
   const count=hasField(tile.id,'exercises',layout)&&m.workout&&m.count!==null?m.count+' '+(m.count===1?'exercise':'exercises'):'';
   const sets=hasField(tile.id,'sets',layout)&&m.workout&&m.total>0?m.done+'/'+m.total+' sets checked':'';
   body=half?'<strong class="bc-module-main-value">'+escape(m.label)+'</strong>':status+'<strong class="bc-module-title">'+escape(m.title)+'</strong>'+(!large&&sets?'<small class="bc-module-note">'+escape(sets)+'</small>'+bar(m.progress):!large&&count?'<small class="bc-module-note">'+escape(count)+'</small>':'');
   if(large&&fieldsFor(tile.id,layout).length)side='<div class="bc-module-side bc-workout-side">'+(m.workout?'<div class="bc-module-facts">'+(hasField(tile.id,'exercises',layout)?'<span><small>Exercises</small><strong>'+escape(m.count===null?'—':m.count)+'</strong></span>':'')+(hasField(tile.id,'sets',layout)?'<span><small>Sets checked</small><strong>'+escape(m.total>0?m.done+'/'+m.total:'—')+'</strong></span>':'')+'</div>'+(hasField(tile.id,'sets',layout)?bar(m.progress):'')+(hasField(tile.id,'sections',layout)&&m.sections.length?'<div class="bc-module-section-list">'+m.sections.map(s=>'<span>'+escape(s)+'</span>').join('')+'</div>':''):'<small class="bc-module-note">'+escape(m.status==='planned-rest'?'Rest is planned for today.':m.status==='rest'?'Intentional rest recorded.':m.status==='activity'?'Activity recorded for today.':'Open Fitness to plan or record today.')+'</small>')+'</div>';
   aria=[m.label,m.title,count,sets].filter(Boolean).join('. ');actionText=m.action;run=()=>container.querySelector('.home-start')?.click();
  }else if(k==='upcomingTraining'){
   const days=tilePrefs(tile.id,layout).days||7,fields=fieldsFor(tile.id,layout),slots=Array.from({length:days},(_,i)=>a610Slot(state,mealShift(today,i+1))).filter(s=>fields.includes(s.rest&&!s.log||['rest','planned-rest'].includes(s.status)?'rest':s.status==='activity'?'activity':'workouts')),m=moduleWidgetData(k,{date:today,slots}),n=m.rows[0];
   const dateLabel=r=>mealDateText(r.date,{weekday:'short',month:'short',day:'numeric'});
   const counts=[m.workouts+' workout'+(m.workouts===1?'':'s'),m.rest?m.rest+' rest':null,m.activities?m.activities+' activity':null].filter(Boolean).join(' · ');
   body=half?'<strong class="bc-module-main-value">'+escape(m.rows.length?m.rows.length+' planned':fields.length?'No plan':'No types')+'</strong>':(n?'<small class="bc-module-status">Next · '+escape(dateLabel(n))+'</small><strong class="bc-module-title">'+escape(n.title)+'</strong>'+(!large?'<small class="bc-module-note">'+escape(counts)+'</small>':''):'<strong class="bc-module-title">'+(fields.length?'Nothing scheduled':'No types selected')+'</strong><small class="bc-module-note">Next '+days+' days</small>');
   if(large)side='<div class="bc-module-side bc-plan-side">'+(m.rows.length?'<small class="bc-module-note">'+escape(counts)+' · next '+days+' days</small>'+m.rows.slice(0,3).map(r=>'<span class="bc-plan-row"><small>'+escape(mealDateText(r.date,{weekday:'short'}))+' '+Number(r.date.slice(-2))+'</small><strong>'+escape(r.title)+'</strong></span>').join(''):'<small class="bc-module-note">'+(fields.length?'Nothing matches these preferences.':'Choose training types in Customize.')+'</small>')+'</div>';
   aria=m.rows.length?counts+'. Next '+dateLabel(n)+', '+n.title+'. '+n.label:'No matching training or rest in the next '+days+' days';actionText='View plan';run=()=>a610OpenPlan();
  }else{
   const meals=mealDayEntries(state,today).map(m=>({...m,label:mealSlotLabel(m.slot,m)})),m=moduleWidgetData(k,{date:today,meals,totals:mealTotals(meals.filter(x=>x.status==='eaten'))}),target=m.target;
   m.macros=m.macros.filter(x=>hasField(tile.id,x.key,layout));
   const count=m.count?m.logged+'/'+m.count:String(m.logged);
   const info=m.count?(m.remaining?m.remaining+' not logged':'All meals logged'):'No meals added';
   body='<span class="bc-meal-count"><strong>'+escape(count)+'</strong><small>logged</small></span>'+(!half?bar(m.progress):'')+(!half&&target?'<span class="bc-meal-next"><small>Next to log · '+escape(target.type)+'</small><strong>'+escape(target.name)+'</strong></span>':!half?'<small class="bc-module-note">'+escape(info)+'</small>':'');
   if(large&&m.macros.length)side='<div class="bc-module-side bc-nutrition-side"><small class="bc-module-note">Recorded nutrition'+(m.macros.some(x=>x.partial)?' · *partial':'')+'</small><div class="bc-nutrition-facts">'+m.macros.map(x=>'<span><small>'+escape(x.label+(x.key==='calories'?' · kcal':' · g'))+'</small><strong>'+escape(x.value.replace(/ (kcal|g)$/,''))+(x.partial?'<sup aria-hidden="true">*</sup>':'')+'</strong></span>').join('')+'</div></div>';
   aria=count+' meals logged. '+info+(target?'. Next to log: '+target.name:'')+(large?'. '+m.macros.map(x=>x.label+' '+x.value+(x.partial?', known values only':'')).join('; '):'');
   actionText=target?'Log meal':'Add meal';
   // Revalidate the actual dated record at the moment of the explicit click.
   // Never call the native toggle if the entry has been logged or replaced.
   const snapshot=target?JSON.stringify(state.mealEntries?.[target.key]):null;
   run=()=>{if(!target){runHomeAction('add-meal');return}const live=state.mealEntries?.[target.key];if(widgetMealCanLog(target,live,mealToday())&&JSON.stringify(live)===snapshot)a71ToggleMeal(target.date,target.slot);else renderHomeDashboard()};
   if(target)box.dataset.mealAction=target.key;
  }
  const open='<button type="button" class="bc-grid-compact bc-module-open" aria-label="'+escape('Open '+label(tile.id)+'. '+aria)+'">'+head+'<span class="bc-module-content">'+body+'</span></button>';
  const actionAria=k==='meals'&&box.dataset.mealAction?'Log as eaten: '+(state.mealEntries?.[box.dataset.mealAction]?.name||'meal'):actionText;
  box.innerHTML='<div class="bc-module-main">'+open+(!half&&tilePrefs(tile.id,layout).actions!==false?'<button type="button" class="bc-module-action" aria-label="'+escape(actionAria)+'">'+escape(actionText)+'</button>':'')+'</div>'+side;
  box.querySelector('.bc-module-open').onclick=()=>openDetail(k);
  const b=box.querySelector('.bc-module-action');if(b)b.onclick=run;
  container.prepend(box);return true;
 }

 function lifeWellnessDesigned(tile,container,layout=homeLayout){
  const k=key(tile.id),size=tile.size,half=size==='half',wide=size==='wide',large=size==='large',today=localDate();
  if(!['todos','habits','pinned','upcoming','health','checkin','recovery','goaltracker','consistency'].includes(k))return false;
  const box=document.createElement('div');box.className='bc-module-widget bc-life-widget';box.dataset.moduleWidget=k;box.dataset.moduleSize=size;
  const titles={todos:layout.todoView==='habits'?'Habits':'To-dos',habits:'Habits',pinned:'Pinned lists',upcoming:'Upcoming',health:'Health & activity',checkin:'Check-in',recovery:'Recovery',goaltracker:'Goal tracker',consistency:'Consistency'};
  const title=titles[k],head='<span class="bc-module-head"><span class="bc-module-icon">'+glyph(tile.id)+'</span><span>'+escape(title)+'</span><span aria-hidden="true">›</span></span>';
  const value=s=>'<strong class="bc-module-main-value">'+escape(s)+'</strong>',note=s=>'<small class="bc-module-note">'+escape(s)+'</small>',progress=(n,t)=>tilePrefs(tile.id,layout).progress!==false&&t>0?'<span class="bc-module-bar" aria-hidden="true"><i style="width:'+Math.round(100*n/t)+'%"></i></span>':'';
  const row=(name,detail,status='')=>'<span class="bc-life-row"'+(status==='overdue'?' data-due-status="overdue"':'')+'><strong>'+escape(name)+'</strong><small>'+escape(detail)+'</small></span>';
  const sideRows=(label,rows)=>'<div class="bc-module-side bc-life-side">'+note(label)+rows.join('')+'</div>';
  const dateLabel=d=>d<today?'Overdue':d===today?'Today':mealDateText(d,{weekday:'short',month:'short',day:'numeric'});
  const count=(n,s)=>n+' '+s+(n===1?'':'s');
  let body='',side='',actionText='',actionAria='',run=null,aria='';
  if(k==='todos'||k==='habits'){
   const getRows=()=>k==='habits'?habitTrackerRows(state,localDate(),''):homeTodoGroups(state,localDate(),validHomeTodoView(layout.todoView),layout).flatMap(g=>g.rows);
   const m=lifeWidgetData(getRows(),today),isHabit=k==='habits'||layout.todoView==='habits';
   const view=isHabit?'Today':homeTodoViews[validHomeTodoView(layout.todoView)];
   const pending=m.next?m.next.item.title:'';
   const summary=isHabit?m.done+'/'+m.total+' done':m.remaining+' left';
   const counts=isHabit?m.remaining+' remaining'+(m.missed?' · '+m.missed+' not done':''):view;
   const summaryNote='<small class="bc-module-note">'+escape(counts)+(!isHabit&&m.overdue?' · <span data-due-status="overdue">'+m.overdue+' overdue</span>':'')+'</small>';
   const nextStatus=m.next&&m.next.date<today?' data-due-status="overdue"':'';
   body=value(summary)+(!half&&!wide?summaryNote:'')+(!half&&!wide&&isHabit?progress(m.done,m.total):'')+(!half&&pending?'<span class="bc-life-next"'+nextStatus+'><small>'+escape(dateLabel(m.next.date))+'</small><strong>'+escape(pending)+'</strong></span>':!half?note(m.total?'All recorded':'Nothing scheduled'):'');
   if(large&&m.additionalRows.length)side=sideRows(isHabit?'More habits':'More to-dos',m.additionalRows.map(r=>row(r.item.title,dateLabel(r.date),r.date<today?'overdue':'')));
   // A summary can truncate the item title. Only the named native rows
   // in the detail sheet may complete a task or habit.
   aria=summary+'. '+view+'. '+m.overdue+' overdue. '+m.missed+' marked not done.'+(pending?' Next: '+pending:'');
  }else if(k==='pinned'){
   const lists=layout.pinnedLists.flatMap(id=>{
    const list=id==='groceries'?{id,name:'Groceries',type:'shopping'}:scheduledListDefinition(state,id);if(!list)return [];
    const entries=id==='groceries'?(state.groceries||[]).map(g=>({title:g.name,done:!!g.checked})):scheduledList(list)?listOccurrences(state,id,today,list.type==='habits'?'today':['all','completed'].includes(list.view)?'upcoming':a111TaskView(list.view)).map(r=>({title:r.item.title,done:!!r.completed,missed:!!r.missed})):listEntries(state,id).map(r=>({title:r.name,done:!!r.done}));
    const left=entries.filter(r=>!r.done&&!r.missed);return [{id,name:list.name,left:left.length,total:entries.length,done:entries.filter(r=>r.done).length,next:left[0]?.title||''}];
   }),first=lists[0],remaining=lists.reduce((n,l)=>n+l.left,0);
   body=value(lists.length?count(lists.length,'list'):'No pins')+(!half&&!wide?note(lists.length?remaining+' items left in pinned views':'Pin a list in Life'):'')+(!half&&first?'<span class="bc-life-next"><small>'+escape(first.name+' · '+first.left+' left')+'</small><strong>'+escape(first.next||'No pending items')+'</strong></span>':'');
   if(large)side=sideRows('Pinned lists',lists.length?lists.slice(0,3).map(l=>row(l.name,l.left+' left')):[note('Choose lists in Life')]);
   actionText=lists.length===1?'Open list':'View lists';actionAria=lists.length===1?'Open list: '+first.name:actionText;
   run=()=>lists.length===1?(first.id==='groceries'?openListGroceries():openCustomList(first.id)):openListsOverview();
   aria=lists.length+' pinned lists. '+remaining+' items remaining. '+lists.map(l=>l.name+', '+l.left+' left').join('; ');
  }else if(k==='upcoming'){
   const fields=fieldsFor(tile.id,layout),days=b5310UpcomingDays(today).map(d=>({...d,due:fields.includes('tasks')?d.due:[],meals:fields.includes('meals')?d.meals:[],log:fields.includes('training')?d.log:null,rest:fields.includes('training')?d.rest:null})),tasks=days.reduce((n,d)=>n+d.due.length,0),meals=days.reduce((n,d)=>n+d.meals.length,0),training=days.filter(d=>d.log||d.rest).length;
   const next=days.find(d=>d.due.length||d.meals.length||d.log||d.rest),first=next&&(next.due[0]?.item.title||next.log?.title||(next.rest?'Planned rest':next.meals[0]?.name));
   const context=[fields.includes('tasks')?count(tasks,'task'):'',fields.includes('meals')?count(meals,'meal'):'',fields.includes('training')?training+' training/rest days':''].filter(Boolean).join(' · ');
   body=value(next?(tasks?count(tasks,'task'):meals?count(meals,'meal'):count(training,'day')):fields.length?'No plans':'No categories')+(!half&&!wide?note('Next 3 days'+(next?' · '+context:'')):'')+(!half&&next?'<span class="bc-life-next"><small>'+escape(dateLabel(next.date))+'</small><strong>'+escape(first||'Scheduled')+'</strong></span>':'');
   if(large&&fields.length)side=sideRows('Next 3 days',days.map(d=>row(mealDateText(d.date,{weekday:'short',day:'numeric'}),[d.due.length?count(d.due.length,'task'):'',d.meals.length?count(d.meals.length,'meal'):'',d.log?'Training':d.rest?'Rest':''].filter(Boolean).join(' · ')||'No plans')));
   actionText='View plan';run=()=>openDetail(k);aria=context+(first?'. Next: '+first:'');
  }else{
   const metric=(key,label,val,detail='',p=null)=>({key,label,value:String(val??'—'),detail,progress:p});
   let rows=[],selected=[],density='detailed';
   if(k==='health'||k==='recovery'){
    const pref=cardPref(tile.id,layout);selected=pref.metrics;density=pref.density;
    const defs=[['steps','Steps'],['activeCalories','Active energy'],['exerciseMinutes','Exercise'],['distanceMiles','Distance'],['sleepMinutes','Sleep'],['restingHR','Resting HR'],['hrv','HRV'],['vo2max','VO₂ max'],['weightLb','Weight']];
    const g=readGoals(state.goals);
    rows=defs.filter(([id])=>selected.includes(id)).map(([id,label])=>{
     const r=id==='weightLb'?a83BodyLatest(id,today):a81Rows(state.healthSnapshot,id).filter(x=>x.date<=today).at(-1),m=a81DisplayMetric(id);
     const v=id==='weightLb'?a83BodyValue(id,r):id==='sleepMinutes'?(r?a82SleepText(r.value):'—'):p52Number(a81DisplayReading(r,m)?.value,a81Unit(m),m[3]);
     const detail=r?(r.date===today?'Today':'Last '+healthDateShort(r.date)):'No reading';
     return metric(id,label,v,detail,r&&r.date===today&&Number.isFinite(g[id])&&g[id]>0&&['steps','activeCalories','exerciseMinutes','distanceMiles'].includes(id)?Math.min(1,r.value/g[id]):null);
    });
    if(k==='recovery'){
     const days=Array.from({length:7},(_,i)=>homeWorkoutStats(homeWorkoutFor(state,mealShift(today,i-6)))),c=b5310ReadCheckin(today);
     rows.push(metric('training','Last 7 days',count(days.filter(d=>d.status==='finished').length,'workout'),days.filter(d=>['rest','activity'].includes(d.status)).length+' rest/activity days'),metric('feedback','Energy',c.energy||'—',c.soreness?'Soreness: '+c.soreness:'No soreness response'));
    }
   }else if(k==='checkin'){
    const d=b5310ReadCheckin(today),exists=Object.keys(d).length>0;
    rows=[metric('energy','Energy',d.energy),metric('mood','Mood',d.mood),metric('soreness','Soreness',d.soreness),metric('sleep','Sleep',d.sleepMinutes!==undefined?a82SleepText(d.sleepMinutes):'—'),metric('quality','Sleep quality',d.sleepQuality)];
    // Prefer recorded responses; don't replace missing data with a suggested score.
    rows=rows.filter(r=>hasField(tile.id,r.key,layout)&&r.value!=='—');selected=rows.map(r=>r.key);
    actionText=exists?'Edit check-in':'Check in';run=()=>b5310OpenCheckin();actionAria=actionText;
    if(!exists)body=value('Not recorded')+(!half?note('Optional daily feedback'):'');
    else if(!rows.length)body=value('Recorded')+(!half?note(fieldsFor(tile.id,layout).length?'No selected responses recorded':'No fields selected'):'');
    aria=exists?'Check-in recorded today. '+rows.map(r=>r.label+' '+r.value).join('; '):'No check-in recorded today';
   }else if(k==='goaltracker'){
    const p=cardPref(tile.id,layout),d=overviewDay(state,today),g=readGoals(state.goals),finished=homeWeek(state,today).filter(x=>x.date<=today&&x.status==='finished').length,m=b5310Milestone(g,today),weight=a83BodyLatest('weightLb',today);
    selected=p.metrics;density=p.density;
    const target=(key,label,v,unit='')=>metric(key,label,p52Number(v,unit,0),Number.isFinite(g[key])?p52Number(g[key],unit,0)+' target':'No target',Number.isFinite(v)&&Number.isFinite(g[key])&&g[key]>0?Math.min(1,v/g[key]):null);
    rows=[metric('weeklyWorkouts','Workouts',finished+(g.weeklyWorkouts?'/'+g.weeklyWorkouts:''),'This week',g.weeklyWorkouts?Math.min(1,finished/g.weeklyWorkouts):null),target('protein','Protein',d.totals.protein.count?d.totals.protein.value:null,'g'),metric('weight','Weight',a83BodyValue('weightLb',weight),'Target: '+a83GoalText(g)),metric('milestone','Milestone',m?.value||'Not set',m?.note||'Choose in Goals'),...['calories','carbs','fat'].map(id=>target(id,{calories:'Calories',carbs:'Carbs',fat:'Fat'}[id],d.totals[id]?.count?d.totals[id].value:null,id==='calories'?'kcal':'g')),target('steps','Steps',d.health.steps),target('exerciseMinutes','Exercise',d.health.exerciseMinutes,'min'),target('habitPercent','Habits',d.habits.total?Math.round(100*d.habits.completed/d.habits.total):null,'%')];
   }else{
    const d=b5310ConsistencyData(today);
    rows=[metric('weeks','Weeks at target',d.target&&d.recordedWeeks?String(d.streak):'—',d.target?'Current workout goal':'Set weekly target'),metric('milestone','Milestone',d.m?.value||'Not set',d.m?.note||'Choose in Goals'),...d.habits.map((h,i)=>metric('habit'+i,h.title,count(h.streak,'day'),'Habit streak'))];rows=rows.filter(r=>hasField(tile.id,r.key.startsWith('habit')?'habits':r.key,layout));selected=rows.map(r=>r.key);
   }
   const data=wellnessWidgetData(rows,selected,size,tilePrefs(tile.id,layout).primary),stats=data.metrics;
   // A check-in has a real action; other cards use the whole area for drill-down.
   if(k==='checkin'&&stats.length){
    const main=stats[0];body=value(main.value)+note(main.label)+(stats[1]&&!half&&!wide&&!large?row(stats[1].label,stats[1].value):'');
    if(large)side=sideRows('Today’s feedback',stats.length>1?stats.slice(1,5).map(x=>row(x.label,x.value)):[note('No other responses recorded')]);
   }else if(k!=='checkin'){
    const cells=stats.map(m=>'<span class="bc-life-metric" data-metric="'+escape(m.key)+'"><small>'+escape(m.label+(half&&m.detail.startsWith('Last ')?' · '+m.detail.slice(5):''))+'</small><strong>'+escape(m.value)+'</strong>'+(!half&&m.detail?'<small class="bc-life-stamp">'+escape(m.detail)+'</small>':'')+(density!=='compact'&&!half&&m.progress!==null?progress(m.progress,1):'')+'</span>').join('');
    body=stats.length?'<span class="bc-life-metrics" data-count="'+stats.length+'">'+cells+'</span>':value('No metrics')+(!half?note('Choose metrics in Customize'):'');
    aria=stats.map(m=>m.label+' '+m.value+(m.detail?', '+m.detail:'')).join('; ')||'No metrics selected';
    box.classList.add('bc-life-metric-widget');
   }
  }
  box.innerHTML='<div class="bc-module-main"><button type="button" class="bc-grid-compact bc-module-open" aria-label="'+escape('Open '+title+'. '+aria)+'">'+head+'<span class="bc-module-content">'+body+'</span></button>'+(!half&&run&&tilePrefs(tile.id,layout).actions!==false?'<button type="button" class="bc-module-action" aria-label="'+escape(actionAria||actionText)+'">'+escape(actionText)+'</button>':'')+'</div>'+side;
  box.querySelector('.bc-module-open').onclick=()=>openDetail(k);const actionButton=box.querySelector('.bc-module-action');if(actionButton)actionButton.onclick=run;
  container.prepend(box);return true;
 }

 function designed(tile,container,layout=homeLayout){
  const k=key(tile.id),size=tile.size;
  if(k==='briefing'){
   const box=document.createElement('div');box.className='bc-intel-widget';box.dataset.bcIntelWidget=size;box.innerHTML=bcBriefing.widget(size,undefined,layout);
   box.addEventListener('click',e=>{if(e.target.closest('[data-bc-intel-open]'))openDetail(k)});container.prepend(box);return true;
  }
  if(moduleDesigned(tile,container,layout)||lifeWellnessDesigned(tile,container,layout))return true;
  if(!['overview','week'].includes(k))return false;
  const today=localDate(),day=overviewDay(state,today),week=k==='week'?homeWeek(state,today):[],period=k==='week'?insightsPeriod(state,today,week.filter(d=>d.date<=today).length):null,pref=cardPref(tile.id,layout);
  const data=dashboardWidgetData(k,size,day,week,period,readGoals(state.goals),pref.metrics,tilePrefs(tile.id,layout).primary),b=document.createElement('button');b.type='button';b.className='bc-grid-compact bc-dashboard-widget';b.dataset.widgetKind=k;
  const title=size==='half'?(k==='overview'?'Today':'This week'):label(tile.id);
  const notes=size==='large'&&pref.density!=='compact',bars=pref.density!=='compact'&&size!=='half',m=data.metrics;
  const stats=m.map(x=>'<span class="bc-dash-stat" data-metric="'+escape(x.key)+'" data-tone="'+escape(x.tone)+'"><span class="bc-dash-stat-label">'+escape(x.label)+'</span><strong>'+escape(x.value)+'</strong>'+(notes&&x.note?'<small>'+escape(x.note)+'</small>':'')+(bars&&x.progress!==null?'<span class="bc-dash-bar" aria-hidden="true"><i style="width:'+Math.round(x.progress*100)+'%"></i></span>':'')+'</span>').join('');
  const symbols={finished:'✓',progress:'◐',planned:'○',rest:'R',activity:'A','rest-planned':'R',future:'–',empty:'·'};
  const calendar=data.calendar.length?'<span class="bc-dash-calendar" aria-hidden="true">'+data.calendar.map(x=>'<span class="bc-dash-day" data-status="'+x.status+'" data-today="'+x.today+'"><small>'+x.day+'</small><b>'+symbols[x.status]+'</b></span>').join('')+'</span>':'';
  b.setAttribute('aria-label','Open '+label(tile.id)+'. '+(m.map(x=>x.label+' '+x.value+(x.note?', '+x.note:'')).join('; ')||(!calendar?'No metrics selected':'Training calendar'))+(calendar?'. '+data.calendar.map(x=>x.date+' '+x.label).join('; '):''));
  b.innerHTML='<span class="bc-dash-head"><span class="bc-dash-symbol">'+glyph(tile.id)+'</span><span>'+escape(title)+'</span><span aria-hidden="true">›</span></span>'+(stats?'<span class="bc-dash-stats" data-count="'+m.length+'">'+stats+'</span>':'')+calendar+(!stats&&!calendar?'<span class="bc-dash-empty">Choose metrics in Customize</span>':'');
  b.onclick=()=>openDetail(k);container.prepend(b);return true;
 }
 function compact(tile,container,layout=homeLayout){
  if(designed(tile,container,layout))return;
  const k=key(tile.id),b=document.createElement('button');b.type='button';b.className='bc-grid-compact';b.setAttribute('aria-label','Open '+label(tile.id));
  const m=metric(k),half=tile.size==='half',summaryText=summary(k),parts=summaryText.split(' · '),title=half?({overview:'Overview',training:'Training',meals:'Meals',habits:'Habits',goaltracker:'Goals',upcomingTraining:'Training plan',consistency:'Consistency',health:'Health & activity',checkin:'Check-in'}[k]||label(tile.id)):label(tile.id);
  const track=m&&Number.isFinite(m.ratio)&&!half?'<span class="bc-grid-track" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,Math.round(m.ratio*100)))+'%"></i></span>':'';
  const value=m?'<span class="bc-grid-metric"><strong>'+escape(m.value)+'</strong><small>'+escape(m.detail)+'</small>'+track+'</span>':half?'<span class="bc-grid-value">'+escape(parts[0])+'</span>':'<span class="bc-grid-value bc-grid-summary-lines">'+parts.map(v=>'<span>'+escape(v)+'</span>').join('')+'</span>';
  b.setAttribute('aria-label','Open '+label(tile.id)+'. '+(m?m.value+' '+m.detail:summaryText));
  b.innerHTML='<span class="bc-grid-widget-top"><span class="bc-grid-icon">'+glyph(tile.id)+'</span><span class="bc-grid-widget-title">'+escape(title)+'</span><span class="bc-grid-arrow" aria-hidden="true">›</span></span>'+value;
  b.onclick=()=>openDetail(k);
  container.prepend(b);
 }
 // A hold on a tile's navigation surface opens its existing transactional
 // editor. Inline actions and full-card inputs never participate in the hold.
 const boundHomeRoots=new WeakSet();
 let homeHold=null,heldClick=null;
 function directTarget(target){
  const node=target?.closest?.('[data-bc-tile]');if(!node)return null;
  const control=target.closest('button,a,input,select,textarea,[contenteditable]');
  if(node.matches('.bc-grid-shortcut')&&(!control||control===node))return node;
  if(control)return control.matches('.bc-grid-compact,.bc-module-open,.bc-intel-open')?node:null;
  return target.closest('.home-card-head')?node:null;
 }
 function stopHomeHold(){if(homeHold){clearTimeout(homeHold.timer);homeHold=null}}
 function directOpen(id){
  if(!tiles().some(t=>t.id===id)||document.querySelector('dialog[open]')||activeHomeDrag)return false;
  init();open(false,id);return true;
 }
 function bindDirectEditing(root){
  if(boundHomeRoots.has(root))return;boundHomeRoots.add(root);
  root.addEventListener('pointerdown',e=>{
   const node=directTarget(e.target);if(!node||e.button!==0||e.isPrimary===false||document.querySelector('dialog[open]'))return;
   stopHomeHold();heldClick=null;const press={node,id:node.dataset.bcTile,pointer:e.pointerId,x:e.clientX,y:e.clientY,timer:null};
   press.timer=setTimeout(()=>{
    if(homeHold!==press||!node.isConnected||!directOpen(press.id)){stopHomeHold();return}
    heldClick={node,pointer:press.pointer,x:press.x,y:press.y,until:Date.now()+1200};stopHomeHold();
   },520);homeHold=press;
  },{passive:true});
  document.addEventListener('pointermove',e=>{if(homeHold?.pointer===e.pointerId&&homeHoldMoved(homeHold,{x:e.clientX,y:e.clientY}))stopHomeHold()},{passive:true});
  const end=e=>{if(homeHold?.pointer===e.pointerId)stopHomeHold();if(heldClick?.pointer===e.pointerId)heldClick.until=Date.now()+450};
  document.addEventListener('pointerup',end,{passive:true});document.addEventListener('pointercancel',end,{passive:true});window.addEventListener('blur',stopHomeHold);
  // Browsers may synthesize a click after releasing a held touch. Never let
  // that click run the original shortcut or land on a modal button.
  document.addEventListener('click',e=>{
   if(!heldClick||Date.now()>heldClick.until)return;
   if(e.target.closest?.('[data-bc-tile]')===heldClick.node||(e.detail!==0&&e.target.closest?.('#bc-home-grid-dialog')&&!homeHoldMoved(heldClick,{x:e.clientX,y:e.clientY},20))){
    e.preventDefault();e.stopImmediatePropagation();heldClick=null;
   }
  },true);
  root.addEventListener('contextmenu',e=>{
   const node=directTarget(e.target);if(!node)return;
   if(document.querySelector('#bc-home-grid-dialog[open]')){e.preventDefault();return}
   stopHomeHold();if(directOpen(node.dataset.bcTile)){e.preventDefault();heldClick={node,x:e.clientX,y:e.clientY,pointer:e.pointerId,until:Date.now()+450}}
  });
  root.addEventListener('keydown',e=>{
   if(!(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'))return;
   const node=directTarget(e.target);if(node&&directOpen(node.dataset.bcTile))e.preventDefault();
  });
 }

 function apply(root){
  bindDirectEditing(root);root.classList.add('bc-command-grid');
  const all=tiles(),cards=new Map([...root.querySelectorAll(':scope > [data-home-key]')].map(node=>['c:'+node.dataset.homeKey,node])),shortcuts=new Map([...root.querySelectorAll('[data-home-action]')].map(node=>['a:'+node.dataset.homeAction,node]));
  const nav=root.querySelector(':scope > .home-quick-actions');if(nav)nav.remove();
  if(detailKey&&!all.some(t=>t.id==='c:'+detailKey&&t.size!=='full'))closeDetail(false);
  const placed=[],nodes=[];
  for(const tile of all){
   let node=action(tile.id)?shortcuts.get(tile.id):cards.get(tile.id);
   if(!node&&tile.id==='c:pinned'){
    node=document.createElement('div');node.className='home-reorder-card b539-tone-'+b539CardTone('pinned');node.innerHTML='<article class="home-card"><div class="home-card-head"><h3>Pinned lists</h3></div><p class="muted">Pin a list from Life to show it here.</p><button type="button" class="home-link">Open lists →</button></article>';node.querySelector('button').onclick=()=>openListsOverview();
   }
   if(!node)continue;
   node.dataset.bcTile=tile.id;node.dataset.bcSize=tile.size;node.dataset.widgetTone=tileTone(tile.id);node.classList.add('bc-grid-item');
   if(action(tile.id))node.classList.add('b539-tone-'+tileTone(tile.id));
   if(action(tile.id)){
    node.classList.add('bc-grid-shortcut');node.dataset.widgetFamily=shortcutFamily(tile.id);
    node.setAttribute('aria-keyshortcuts','Shift+F10');node.setAttribute('aria-description','Hold or press Shift+F10 to edit this shortcut');
    const caption=node.querySelector('.home-action-content b');if(caption&&tile.size!=='action')caption.textContent=label(tile.id);
    root.append(node);placed.push(tile);nodes.push(node);continue
   }
   const card=node.firstElementChild,k=key(tile.id);
   if(tile.size!=='full'){card.hidden=true;compact(tile,node)}
   const surface=node.querySelector(':scope > .bc-grid-compact, .bc-module-open,.bc-intel-open');if(surface){surface.setAttribute('aria-haspopup','dialog');surface.setAttribute('aria-keyshortcuts','Shift+F10');surface.setAttribute('aria-description','Hold or press Shift+F10 to edit this widget')}
   root.append(node);placed.push(tile);nodes.push(node);if(detailKey===k&&tile.size!=='full'&&$('bc-widget-detail')?.open)mountDetail(node,card);
  }
  paintPlacement(root,placed,nodes,1);
  if(!all.length){const empty=document.createElement('button');empty.type='button';empty.className='home-card bc-grid-empty';empty.textContent='Add your first widget or shortcut';empty.onclick=()=>{init();open(false,'',true)};root.append(empty)}
 }
 function renderPreferences(item){
  const root=$('bc-grid-prefs'),toggle=$('bc-grid-card-settings');root.hidden=!item||!preferencesOpen;toggle.setAttribute('aria-expanded',String(!!item&&preferencesOpen));toggle.textContent=preferencesOpen?'Hide preferences':'Widget preferences';
  if(!item||!preferencesOpen)return;
  const id=item.id,k=key(id),spec=widgetPreferenceSpec(id,b5312Schema),p=tilePrefs(id,draftPrefs),native=Object.hasOwn(b5312Schema,k)&&!action(id),cp=native?cardPref(id,draftPrefs):null;
  const select=(field,title,options,current)=>'<label class="bc-pref-select"><span>'+escape(title)+'</span><select data-widget-pref="'+escape(field)+'" aria-label="'+escape(title)+'">'+Object.entries(options).map(([v,t])=>'<option value="'+escape(v)+'" '+(String(current)===v?'selected':'')+'>'+escape(t)+'</option>').join('')+'</select></label>';
  const check=(field,title,checked,entry='')=>'<label class="bc-pref-check"><input type="checkbox" data-widget-pref="'+escape(field)+'" data-pref-entry="'+escape(entry)+'" '+(checked?'checked':'')+'><span>'+escape(title)+'</span></label>';
  const checks=(field,options,chosen)=>'<div class="bc-pref-checks">'+Object.entries(options).map(([v,t])=>check(field,t,chosen.includes(v),v)).join('')+'</div>';
  let html='<div class="bc-pref-group"><h4>Appearance</h4>'+select('tone','Color scheme',{theme:'Match app theme',light:'Light',dark:'Dark'},tileTone(id,draftPrefs));
  if(!action(id)&&item.size==='full')html+=select('collapsed','Full card on Home',{expanded:'Expanded',collapsed:'Collapsed'},draftPrefs.collapsed.includes(k)?'collapsed':'expanded');
  html+='</div>';
  if(native){
   const primaryOptions=Object.fromEntries(Object.entries(b5312Schema[k]).filter(([m])=>cp.metrics.includes(m)));
   html+='<div class="bc-pref-group"><h4>Displayed information</h4>'+checks('metric',b5312Schema[k],cp.metrics)+(cp.metrics.length?select('primary','Show first in compact widgets',{auto:'Automatic',...primaryOptions},primaryOptions[p.primary]?p.primary:'auto'):'<small>No metrics selected. The widget will show an empty state.</small>')+select('density','Detail',{detailed:'Detailed',compact:'Minimal'},cp.density)+(k==='health'?select('range','Full card chart range',{'7':'7 days','14':'14 days','30':'30 days'},cp.range):'')+'</div>';
  }
  if(k==='todos'&&!action(id))html+='<div class="bc-pref-group"><h4>To-dos</h4>'+select('todoView','Show',homeTodoViews,draftPrefs.todoView)+select('todoHabits','Include habits',{auto:'Automatic · avoid duplicates',show:'Always include',hide:'Tasks only'},draftPrefs.todoHabits)+select('todoDensity','Full card task list',{focus:'Focus · up to 4 tasks',full:'All tasks'},draftPrefs.todoDensity)+'</div>';
  if(k==='pinned'&&!action(id)){
   const lists=[...Object.values(builtinScheduledLists),{id:'groceries',name:'Groceries'},...customLists(state)],options=Object.fromEntries(lists.map(l=>[l.id,l.name]));
   html+='<div class="bc-pref-group"><h4>Lists to pin</h4>'+checks('pin',options,draftPrefs.pinnedLists)+'<small>These are the same Home pins as in Life.</small></div>';
  }
  if(!action(id)&&(spec.fields||spec.actions&&!['todos','habits'].includes(k)||spec.progress||spec.context||spec.range)){
   const fields=fieldsFor(id,draftPrefs),groupTitle=k==='meals'?'Nutrition totals · large widget':k==='training'?'Training details':k==='upcomingTraining'?'Training types':k==='upcoming'?'Upcoming categories':k==='checkin'?'Check-in fields':'Displayed information';
   html+='<div class="bc-pref-group"><h4>Compact widget options</h4>';
   if(spec.fields)html+='<small>'+escape(groupTitle)+'</small>'+checks('field',spec.fields,fields);
   if(k==='checkin'&&fields.length){const options=Object.fromEntries(Object.entries(spec.fields).filter(([x])=>fields.includes(x)));html+=select('primary','Show first',{auto:'Automatic',...options},options[p.primary]?p.primary:'auto')}
   if(spec.range)html+=select('days','Look ahead',{'3':'3 days','7':'7 days'},p.days||7);
   if(spec.progress)html+=check('progress','Show progress bar',p.progress!==false);
   if(spec.context)html+=check('context','Show next item & today’s progress in large size',p.context!==false);
   if(spec.actions&&!['todos','habits'].includes(k))html+=check('actions','Show direct action button',p.actions!==false);
   html+='<small>Available space depends on the tile size. Full cards retain their complete tools and records.</small></div>';
  }
  root.innerHTML=html+'<button type="button" id="bc-grid-prefs-reset">Reset this tile’s preferences</button>';
 }
 function changePreference(e){
  if(drag||!draftPrefs||!selected)return;
  const control=e.target.closest('[data-widget-pref]');if(!control)return;
  const id=selected,k=key(id),spec=widgetPreferenceSpec(id,b5312Schema),field=control.dataset.widgetPref,entry=control.dataset.prefEntry||'',v=control.value,checked=control.checked;
  const p={...tilePrefs(id,draftPrefs)},updateTile=()=>{draftPrefs.widgetPrefs={...draftPrefs.widgetPrefs,[id]:p};draftPrefs.widgetPrefs=normalizeWidgetPreferences(draftPrefs.widgetPrefs,homeCardKeys,homeActionCatalog,b5312Schema)};
  const membership=(arr,k,on)=>on?[...new Set([...arr,k])]:arr.filter(x=>x!==k);
  if(field==='tone'&&['theme','light','dark'].includes(v)){
   if(action(id)){p.tone=v;updateTile()}else draftPrefs.tones={...draftPrefs.tones,[k]:v};
  }else if(field==='collapsed'&&!action(id))draftPrefs.collapsed=membership(draftPrefs.collapsed,k,v==='collapsed');
  else if(field==='pin'&&id==='c:pinned'&&(entry==='groceries'||scheduledListDefinition(state,entry)))draftPrefs.pinnedLists=membership(draftPrefs.pinnedLists,entry,checked);
  else if(field==='todoView'&&id==='c:todos')draftPrefs.todoView=validHomeTodoView(v);
  else if(field==='todoHabits'&&id==='c:todos'&&['auto','show','hide'].includes(v))draftPrefs.todoHabits=v;
  else if(field==='todoDensity'&&id==='c:todos'&&['focus','full'].includes(v))draftPrefs.todoDensity=v;
  else if(['metric','density','range'].includes(field)&&!action(id)&&Object.hasOwn(b5312Schema,k)){
   const cp={...draftPrefs.cardSettings?.[k]};
   if(field==='metric'&&Object.hasOwn(b5312Schema[k],entry)){cp.metrics=membership(cardPref(id,draftPrefs).metrics,entry,checked);if(!checked&&p.primary===entry){delete p.primary;updateTile()}}
   else if(field==='density'&&['compact','detailed'].includes(v))cp.density=v;
   else if(field==='range'&&k==='health'&&[7,14,30].includes(Number(v)))cp.range=Number(v);
   draftPrefs.cardSettings=b5312Normalize({...draftPrefs.cardSettings,[k]:cp});
  }else if(field==='field'&&spec.fields&&Object.hasOwn(spec.fields,entry)){
   p.fields=membership(fieldsFor(id,draftPrefs),entry,checked);if(!checked&&p.primary===entry)delete p.primary;updateTile();
  }else if(field==='primary'&&spec.primary){
   if(v==='auto')delete p.primary;else if(Object.hasOwn(spec.primary,v))p.primary=v;updateTile();
  }else if(field==='days'&&spec.range){p.days=Number(v);updateTile()}
  else if(['progress','actions','context'].includes(field)&&spec[field]){if(checked)delete p[field];else p[field]=false;updateTile()}
  else return;
  render('',true);
  [...$('bc-grid-prefs').querySelectorAll('[data-widget-pref]')].find(x=>x.dataset.widgetPref===field&&(x.dataset.prefEntry||'')===entry)?.focus({preventScroll:true});
 }
 function resetPreferences(){
  if(drag||!selected||!draftPrefs)return;
  const k=key(selected);
  delete draftPrefs.widgetPrefs[selected];
  if(!action(selected)){
   delete draftPrefs.tones[k];delete draftPrefs.cardSettings[k];
   if(k==='todos'){draftPrefs.todoView='today';draftPrefs.todoHabits='auto';draftPrefs.todoDensity='focus'}
   const defaults=normalizeHomeLayout(null).collapsed;
   draftPrefs.collapsed=draftPrefs.collapsed.filter(x=>x!==k);if(defaults.includes(k))draftPrefs.collapsed.push(k);
  }
  render('',true);$('bc-grid-prefs-reset')?.focus({preventScroll:true});
 }

 // Preview the actual compact renderer with the draft preferences and current
 // records, but discard every listener, event attribute and interactive id.
 // Full cards use a large summary preview rather than a clipped native form.
 function renderTileSample(root,id,size){
  if(!root)return;
  root.replaceChildren();root.dataset.previewSize=size;
  const showSize=size==='full'?'large':size,foot=gridFootprint(showSize),layout=applyLayout(draftPrefs,draft,homeCardKeys,homeActionCatalog),sample=document.createElement('div'),content=document.createElement('div');
  sample.className='bc-widget-sample bc-grid-item b539-tone-'+tileTone(id,layout);
  sample.dataset.bcSize=showSize;sample.dataset.widgetTone=tileTone(id,layout);
  sample.style.setProperty('--sample-cols',foot.columns);sample.style.setProperty('--sample-rows',foot.rows);
  if(action(id)){
   content.className='bc-grid-shortcut';content.dataset.bcSize=size;content.dataset.widgetTone=tileTone(id,layout);content.dataset.widgetFamily=shortcutFamily(id);
   content.innerHTML='<span class="home-action-icon">'+glyph(id)+'</span><span class="home-action-content"><b>'+escape(size==='action'?shortLabel(id):label(id))+'</b></span>';
   sample.append(content);
  }else{
   const temp=document.createElement('div');compact({id,size:showSize},temp,layout);
   // cloneNode removes assigned listeners and onclick properties, including
   // direct task completion and workout launch. Inline attributes are scrubbed.
   for(const child of temp.children)sample.append(child.cloneNode(true));
  }
  for(const node of [sample,...sample.querySelectorAll('*')]){
   for(const attr of [...node.attributes])if(/^on/i.test(attr.name)||['id','data-bc-intel-widget','data-bc-intel-open','data-home-action','data-meal-action','href'].includes(attr.name))node.removeAttribute(attr.name);
   if(node.matches('button,input,select,textarea,a,[tabindex]'))node.tabIndex=-1;
  }
  sample.inert=true;sample.setAttribute('aria-hidden','true');root.append(sample);const summary=sample.querySelector('.bc-grid-compact,.bc-intel-open')?.getAttribute('aria-label');root.setAttribute('aria-label',label(id)+' '+sizeLabel[size]+' read-only preview'+(summary?'. '+summary:''));
  if(size==='full'){const hint=document.createElement('small');hint.className='bc-widget-full-hint';hint.textContent='Summary preview · full card expands to show its complete controls and details.';root.append(hint)}
 }
 function renderGallery(){
  if(!$('bc-home-grid-dialog')?.open)return;
  const groupNames=['Overview','Life','Fitness','Nutrition','Health & Wellness'];
  const entries=[...homeCardKeys.map(k=>'c:'+k),...Object.keys(homeActionCatalog).map(k=>'a:'+k)].map(id=>{const [category,description]=homeGalleryMeta(id);return {id,label:label(id),category,description}});
  const matches=filterHomeGallery(entries,draft,{type:galleryMode,category:galleryCategory,query:galleryQuery});
  const root=$('bc-grid-gallery'),detail=$('bc-gallery-detail'),active=matches.find(x=>x.id===galleryChoice);
  if(!active){galleryChoice='';detail.hidden=true;detail.replaceChildren()}
  root.innerHTML=groupNames.map(group=>{
   const items=matches.filter(e=>e.category===group);if(!items.length)return '';
   return '<section class="bc-gallery-group"><h4>'+escape(group)+'</h4><div class="bc-gallery-items">'+items.map(e=>'<div class="bc-gallery-item"><button type="button" class="bc-gallery-preview" data-preview-tile="'+escape(e.id)+'" aria-controls="bc-gallery-detail" aria-expanded="'+(galleryChoice===e.id)+'" aria-label="'+escape('Preview '+e.label)+'"><span class="bc-grid-icon">'+glyph(e.id)+'</span><span><strong>'+escape(e.label)+'</strong><small>'+escape(e.description)+'</small></span><span class="bc-gallery-chevron" aria-hidden="true">›</span></button><button type="button" class="bc-gallery-quick-add" data-add-tile="'+escape(e.id)+'" aria-label="'+escape('Add '+e.label)+'" title="'+escape('Add '+e.label)+'">+</button></div>').join('')+'</div></section>';
  }).join('')||'<p class="bc-gallery-empty">'+(galleryQuery?'No matching widgets or shortcuts. Try a different search.':'No more items in this category.')+'</p>';
  $('bc-gallery-count').textContent=matches.length+' available';
  if(active){
   const sizes=sizesFor(active.id);if(!sizes.includes(gallerySize))gallerySize=action(active.id)?'action':'square';
   detail.hidden=false;
   detail.innerHTML='<div class="bc-gallery-detail-top"><div><h4>'+escape(active.label)+'</h4><small>'+escape(active.description)+'</small></div><button type="button" id="bc-gallery-back" aria-label="Close widget preview">Close</button></div><div class="bc-gallery-size-options" aria-label="Choose widget size">'+sizes.map(s=>'<button type="button" data-gallery-size="'+s+'" aria-pressed="'+(gallerySize===s)+'">'+escape(sizeLabel[s])+'</button>').join('')+'</div><div class="bc-widget-surface" id="bc-gallery-surface" role="img" aria-label="'+escape(active.label+' '+sizeLabel[gallerySize]+' read-only preview')+'"></div><button type="button" id="bc-gallery-add" class="primary">Add '+escape(active.label)+'</button>';
   renderTileSample($('bc-gallery-surface'),active.id,gallerySize);
  }
 }
 function chooseGalleryTile(id){
  if(drag||draft.some(t=>t.id===id)||!normalize([{id,size:action(id)?'action':'square'}],homeCardKeys,homeActionCatalog)?.length)return;
  galleryChoice=id;gallerySize=action(id)?'action':'square';renderGallery();$('bc-gallery-detail').scrollIntoView({block:'nearest',behavior:'instant'});$('bc-gallery-detail').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 }
 function showGallery(){
  if(drag)return;
  $('bc-gallery-section').scrollIntoView({block:'start',behavior:'instant'});$('bc-grid-search').focus({preventScroll:true});
 }

 function render(focusId='',keepPreview=false){
  const d=$('bc-home-grid-dialog');if(!d?.open)return;
  const p=$('bc-grid-preview'),body=$('bc-grid-editor-body'),scroll=body.scrollTop;
  if(!keepPreview){for(const animation of animations.values())animation.cancel();animations.clear();p.innerHTML=draft.map(t=>'<div class="bc-grid-preview-tile" data-tile-id="'+escape(t.id)+'" data-size="'+t.size+'" data-selected="'+(selected===t.id)+'"><button type="button" class="bc-grid-select-tile" aria-pressed="'+(selected===t.id)+'" aria-label="'+escape(label(t.id)+', '+sizeLabel[t.size]+'. Select to edit.')+'"><span class="bc-grid-preview-icon">'+glyph(t.id)+'</span><strong>'+escape(shortLabel(t.id))+'</strong>'+(t.size!=='action'?'<small>'+escape(sizeLabel[t.size])+'</small>':'')+'</button><button type="button" class="bc-grid-grip" aria-label="Drag '+escape(label(t.id))+' to move" title="Drag to move">⠿</button></div>').join('')||'<p class="bc-grid-preview-empty">Add a widget or shortcut below.</p>';}
  else for(const node of p.querySelectorAll('[data-tile-id]')){const current=node.dataset.tileId===selected;node.dataset.selected=String(current);node.querySelector('.bc-grid-select-tile')?.setAttribute('aria-pressed',String(current))}
  for(const node of previewNodes())node.dataset.tone=tileTone(node.dataset.tileId,draftPrefs);
  paintPlacement(p,draft,previewNodes());
  const item=draft.find(t=>t.id===selected),panel=$('bc-grid-selection');panel.hidden=!item;
  if(item){
   const i=draft.indexOf(item);$('bc-grid-selected-name').textContent=label(item.id);
   $('bc-grid-sizes').hidden=!selectable(item.id);for(const b of $('bc-grid-sizes').children){b.hidden=!sizesFor(item.id).includes(b.dataset.size);b.setAttribute('aria-pressed',String(b.dataset.size===item.size))}
   $('bc-grid-prev').disabled=i===0;$('bc-grid-next').disabled=i===draft.length-1;
   $('bc-grid-card-settings').hidden=false;$('bc-grid-card-settings').disabled=false;
  }
  renderPreferences(item);
  if(item){$('bc-selected-surface').setAttribute('aria-label',label(item.id)+' '+sizeLabel[item.size]+' read-only preview');renderTileSample($('bc-selected-surface'),item.id,item.size)}
  if(!item)$('bc-selected-surface').replaceChildren();
  renderGallery();
  const steps=['Add a widget from the gallery: search or tap a name to preview sizes first.','Select a tile and try a size: small, square, wide or full. Widget preferences change the information and color.','Drag a tile by its handle, or use the move buttons.','Tap Save when your layout is ready. On Home, tap a widget for details or hold it to edit.'];
  $('bc-grid-tour').hidden=tour<0;$('bc-grid-tour-text').textContent=steps[tour]||'';
  body.scrollTop=scroll;
  if(focusId)[...p.querySelectorAll('[data-tile-id]')].find(b=>b.dataset.tileId===focusId)?.querySelector('.bc-grid-select-tile')?.focus({preventScroll:true});
 }
 function select(id){selected=id;render(id,true)}
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 const previewNodes=()=>[...$('bc-grid-preview').querySelectorAll(':scope > [data-tile-id]')];
 // Only move the existing source element: pointer capture, keyboard focus and
 // the gesture's origin all survive. FLIP animates neighbor tiles into their
 // new slots, rather than destroying and recreating the preview DOM.
 function reflow(next,id,animate=true){
  const p=$('bc-grid-preview'),nodes=previewNodes(),byId=new Map(nodes.map(n=>[n.dataset.tileId,n])),source=byId.get(id);if(!source)return false;
  const i=next.findIndex(t=>t.id===id),following=next[i+1],sibling=following?byId.get(following.id):null;
  const before=new Map(nodes.map(n=>[n,n.getBoundingClientRect()]));
  for(const a of animations.values())a.cancel();animations.clear();
  if(source.nextElementSibling!==sibling)p.insertBefore(source,sibling);
  draft=next;paintPlacement(p,draft,previewNodes());
  if(!animate||reduced())return true;
  for(const n of nodes){
   if(!n.isConnected||n===source&&drag?.started)continue;
   const start=before.get(n),end=n.getBoundingClientRect(),dx=start.left-end.left,dy=start.top-end.top;
   if((Math.abs(dx)<1&&Math.abs(dy)<1)||typeof n.animate!=='function')continue;
   const a=n.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});
   animations.set(n,a);a.onfinish=a.oncancel=()=>{if(animations.get(n)===a)animations.delete(n)};
  }return true;
 }
 function changed(next){return next.length!==draft.length||next.some((t,i)=>t.id!==draft[i].id)}
 function announceMove(id){$('bc-grid-live').textContent=label(id)+' moved to position '+(draft.findIndex(t=>t.id===id)+1)}
 function reorder(id,other,after){
  const next=move(draft,id,other,after);if(!changed(next)||!reflow(next,id))return;
  selected=id;if(tour===2)tour=3;render(id,true);announceMove(id);
 }
 function add(id,size=action(id)?'action':selectable(id)?'square':'full'){if(drag||draft.some(t=>t.id===id))return;const t=normalize([{id,size}],homeCardKeys,homeActionCatalog)?.[0];if(!t)return;draft.push(t);selected=id;galleryChoice='';if(tour===0&&!action(id))tour=1;render(id);$('bc-grid-selection').scrollIntoView({block:'nearest',behavior:'instant'})}
 function resize(s){if(drag)return;const item=draft.find(t=>t.id===selected);if(!item||!sizesFor(item.id).includes(s))return;item.size=s;if(tour===1)tour=2;render();$('bc-grid-sizes').querySelector('[data-size="'+s+'"]')?.focus({preventScroll:true})}
 function relative(n){if(drag)return;const i=draft.findIndex(t=>t.id===selected),other=draft[i+n];if(i>=0&&other)reorder(selected,other.id,n>0)}
 function reset(){
  if(drag)return;
  // Restore the original Basecamp defaults, while retaining list pins and content preferences.
  if(!confirm('Reset the Home layout? Your records and pinned lists will stay.'))return;
  const defaults=normalizeHomeLayout({pinnedLists:draftPrefs.pinnedLists,cardSettings:draftPrefs.cardSettings,tones:draftPrefs.tones,widgetPrefs:draftPrefs.widgetPrefs});
  draft=reconcile(defaults,homeCardKeys,homeActionCatalog);if(draftPrefs.pinnedLists.length&&!draft.some(t=>t.id==='c:pinned'))draft.push({id:'c:pinned',size:'full'});selected='';render();
 }
 function commit(){
  if(drag)return;
  const edited=JSON.stringify(draft)!==original,merged=mergeWidgetPreferenceDraft(homeLayout,originalPrefs,draftPrefs);
  const next=normalizeHomeLayout(edited?applyLayout(merged,draft,homeCardKeys,homeActionCatalog):merged);
  if(JSON.stringify(homeLayout)!==JSON.stringify(next)){homeLayout=next;try{demoLocal.setItem(homeLayoutKey,JSON.stringify(homeLayout))}catch{}}
  $('bc-home-grid-dialog').close();renderHomeDashboard();document.querySelector('.v6-home-customize')?.focus({preventScroll:true});
 }
 function settings(){
  if(drag||!selected)return;preferencesOpen=!preferencesOpen;render('',true);
  if(preferencesOpen)$('bc-grid-prefs').scrollIntoView({block:'nearest',behavior:'instant'});
 }
 function open(walkthrough=false,targetId='',goGallery=false){
  const d=$('bc-home-grid-dialog');if(d.open)return;
  draft=tiles().map(t=>({...t}));original=JSON.stringify(draft);originalPrefs=clone(homeLayout);draftPrefs=clone(homeLayout);preferencesOpen=false;selected=draft.some(t=>t.id===targetId)?targetId:'';tour=walkthrough?0:-1;galleryMode='all';galleryCategory='all';galleryQuery='';galleryChoice='';$('bc-grid-filter').value='all';$('bc-grid-category').value='all';$('bc-grid-search').value='';
  d.showModal();render();$('bc-grid-editor-body').scrollTop=0;if(goGallery)showGallery();else if(selected){$('bc-grid-selection').scrollIntoView({block:'start',behavior:'instant'});$('bc-grid-selected-name').focus({preventScroll:true})}else $('bc-grid-cancel').focus({preventScroll:true});
 }
 function init(){
  if($('bc-home-grid-dialog'))return;
  const d=document.createElement('dialog');d.id='bc-home-grid-dialog';d.setAttribute('aria-labelledby','bc-grid-title');
  d.innerHTML='<header class="bc-grid-editor-head"><div><h2 id="bc-grid-title">Customize Home</h2><small>Your personal command center</small></div><button id="bc-grid-add-jump" type="button" aria-label="Browse widgets and shortcuts">+ Add</button><button id="bc-grid-cancel" type="button">Cancel</button><button id="bc-grid-save" type="button" class="primary">Save</button></header><div id="bc-grid-editor-body"><div id="bc-grid-tour" hidden><b>Try the new Home</b><p id="bc-grid-tour-text"></p><button id="bc-grid-tour-skip" type="button">Skip walkthrough</button></div><div class="bc-grid-editor-label"><h3>Your layout</h3><small>Tap to edit · Drag the handle</small></div><div id="bc-grid-preview" aria-label="Home layout preview"></div><section id="bc-grid-selection" hidden aria-label="Selected tile"><div class="bc-grid-editor-label"><h3 id="bc-grid-selected-name" tabindex="-1"></h3><button id="bc-grid-remove" type="button">Remove</button></div><div id="bc-selected-surface" class="bc-widget-surface" role="img"></div><div id="bc-grid-sizes" aria-label="Tile size"><button data-size="action" aria-label="One by one shortcut" type="button"><span class="bc-size-shape"></span><span>1×1</span></button><button data-size="half" aria-label="Two by one" type="button"><span class="bc-size-shape"></span><span>2×1</span></button><button data-size="square" aria-label="Two by two square" type="button"><span class="bc-size-shape"></span><span>2×2</span></button><button data-size="wide" aria-label="Four by one wide" type="button"><span class="bc-size-shape"></span><span>4×1</span></button><button data-size="large" aria-label="Four by two large" type="button"><span class="bc-size-shape"></span><span>4×2</span></button><button data-size="full" aria-label="Full detailed card" type="button"><span class="bc-size-shape"></span><span>Full card</span></button></div><div class="bc-grid-moves"><button id="bc-grid-prev" type="button">← Move earlier</button><button id="bc-grid-next" type="button">Move later →</button></div><button id="bc-grid-card-settings" type="button" aria-controls="bc-grid-prefs" aria-expanded="false">Widget preferences</button><div id="bc-grid-prefs" hidden></div></section><section id="bc-gallery-section" aria-label="Widget gallery"><div class="bc-grid-editor-label"><h3>Widget gallery</h3><small id="bc-gallery-count" aria-live="polite"></small></div><input type="search" id="bc-grid-search" placeholder="Search widgets &amp; shortcuts" aria-label="Search widgets and shortcuts" autocomplete="off"><div class="bc-gallery-filters"><select id="bc-grid-filter" aria-label="Filter by type"><option value="all">All types</option><option value="actions">Shortcuts</option><option value="widgets">Widgets</option></select><select id="bc-grid-category" aria-label="Filter by module"><option value="all">All modules</option><option value="Overview">Overview</option><option value="Life">Life</option><option value="Fitness">Fitness</option><option value="Nutrition">Nutrition</option><option value="Health &amp; Wellness">Health &amp; Wellness</option></select></div><div id="bc-gallery-detail" role="region" aria-label="Widget preview" hidden></div><div id="bc-grid-gallery"></div></section><div class="bc-grid-reset"><button id="bc-grid-reset" type="button">Reset layout</button></div><div id="bc-grid-live" role="status" aria-live="polite" class="bc-grid-sr"></div></div>';
  document.body.append(d);
  $('bc-grid-cancel').onclick=()=>d.close();$('bc-grid-save').onclick=commit;$('bc-grid-reset').onclick=reset;$('bc-grid-card-settings').onclick=settings;
  $('bc-grid-prefs').onchange=changePreference;$('bc-grid-prefs').onclick=e=>{if(e.target.closest('#bc-grid-prefs-reset'))resetPreferences()};
  $('bc-grid-add-jump').onclick=showGallery;
  $('bc-grid-tour-skip').onclick=()=>{tour=-1;render()};$('bc-grid-filter').onchange=e=>{galleryMode=e.target.value;galleryChoice='';renderGallery()};
  $('bc-grid-category').onchange=e=>{galleryCategory=e.target.value;galleryChoice='';renderGallery()};
  $('bc-grid-search').oninput=e=>{galleryQuery=e.target.value;galleryChoice='';renderGallery()};
  $('bc-grid-gallery').onclick=e=>{const b=e.target.closest('[data-add-tile]'),p=e.target.closest('[data-preview-tile]');if(b)add(b.dataset.addTile);else if(p)chooseGalleryTile(p.dataset.previewTile)};
  $('bc-gallery-detail').onclick=e=>{
   const b=e.target.closest('[data-gallery-size]');if(b&&galleryChoice&&sizesFor(galleryChoice).includes(b.dataset.gallerySize)){gallerySize=b.dataset.gallerySize;renderGallery();$('bc-gallery-detail').querySelector('[aria-pressed=true]')?.focus({preventScroll:true})}
   else if(e.target.closest('#bc-gallery-add')&&galleryChoice)add(galleryChoice,gallerySize);
   else if(e.target.closest('#bc-gallery-back')){const id=galleryChoice;galleryChoice='';renderGallery();[...$('bc-grid-gallery').querySelectorAll('[data-preview-tile]')].find(x=>x.dataset.previewTile===id)?.focus({preventScroll:true})}
  };
  $('bc-grid-remove').onclick=()=>{if(drag)return;draft=draft.filter(t=>t.id!==selected);selected='';render()};
  $('bc-grid-sizes').onclick=e=>{const b=e.target.closest('[data-size]');if(b)resize(b.dataset.size)};
  $('bc-grid-prev').onclick=()=>relative(-1);$('bc-grid-next').onclick=()=>relative(1);
  const p=$('bc-grid-preview');
  p.onclick=e=>{if(drag||e.detail!==0&&Date.now()<ignoreClickUntil)return;const b=e.target.closest('[data-tile-id]');if(b)select(b.dataset.tileId)};
  p.onkeydown=e=>{const b=e.target.closest('[data-tile-id]');if(b&&['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key)){e.preventDefault();selected=b.dataset.tileId;relative(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)}};
  // The fixed ghost follows the touch without consuming layout space.
  // The source remains a placeholder; its neighbors reflow immediately.
  const pane=$('bc-grid-editor-body');
  function naturalRect(node,gridRect){
   const left=gridRect.left+p.clientLeft+node.offsetLeft,top=gridRect.top+p.clientTop+node.offsetTop;
   return {id:node.dataset.tileId,left,top,right:left+node.offsetWidth,bottom:top+node.offsetHeight};
  }
  function lift(v){
   const source=v.source,r=source.getBoundingClientRect(),ghost=source.cloneNode(true);
   v.started=true;v.ghost=ghost;v.anchorX=v.startX-r.left;v.anchorY=v.startY-r.top;
   ghost.removeAttribute('data-tile-id');ghost.removeAttribute('data-selected');ghost.classList.add('bc-grid-ghost');ghost.setAttribute('aria-hidden','true');ghost.inert=true;
   for(const button of ghost.querySelectorAll('button'))button.tabIndex=-1;
   ghost.style.width=r.width+'px';ghost.style.height=r.height+'px';d.append(ghost);
   source.classList.add('bc-grid-placeholder');d.classList.add('bc-grid-is-dragging');selected=v.id;
   frame(v,performance.now());v.raf=requestAnimationFrame(t=>tick(v,t));
  }
  function frame(v,now,force=false){
   if(drag!==v||!v.started)return;
   v.ghost.style.transform='translate3d('+(v.x-v.anchorX)+'px,'+(v.y-v.anchorY)+'px,0) scale(1.025)';
   const bounds=p.getBoundingClientRect(),clip=pane.getBoundingClientRect();
   if(v.y<clip.top-8||v.y>clip.bottom+8)return;
   // Require a little deliberate motion between flips; layout reflow must not
   // cause a stationary finger to repeatedly swap back and forth.
   const scroll=pane.scrollTop,delta=Math.hypot(v.x-v.lastX,v.y-v.lastY,scroll-v.lastScroll);
   if(delta<9||!force&&now-v.lastMove<45)return;
   const target=dropTarget(previewNodes().map(n=>naturalRect(n,bounds)),{x:v.x,y:v.y},bounds,v.id);
   if(!target)return;
   const next=move(draft,v.id,target.id,target.after);if(!changed(next))return;
   v.lastX=v.x;v.lastY=v.y;v.lastScroll=scroll;v.lastMove=now;
   reflow(next,v.id);
  }
  function tick(v,now){
   if(drag!==v||!v.started||!d.open)return;
   const elapsed=Math.min(34,Math.max(0,now-v.lastTick));v.lastTick=now;
   const speed=edgeScroll({x:v.x,y:v.y},pane.getBoundingClientRect());
   if(speed){const rect=pane.getBoundingClientRect(),bottom=p.getBoundingClientRect().bottom,limit=Math.min(pane.scrollHeight-pane.clientHeight,pane.scrollTop+Math.max(0,bottom-rect.bottom+18));pane.scrollTop=Math.max(0,Math.min(limit,pane.scrollTop+speed*elapsed/16.667))}
   frame(v,now);v.raf=requestAnimationFrame(t=>tick(v,t));
  }
  function finish(e,apply){
   if(!drag||e&&drag.pointer!==e.pointerId)return;
   const v=drag;
   if(apply&&v.started&&e){v.x=e.clientX;v.y=e.clientY;frame(v,performance.now(),true)}
   drag=null;cancelAnimationFrame(v.raf||0);v.ghost?.remove();v.source.classList.remove('bc-grid-placeholder');d.classList.remove('bc-grid-is-dragging');
   try{if(p.hasPointerCapture(v.pointer))p.releasePointerCapture(v.pointer)}catch{}
   if(v.started){
    ignoreClickUntil=Date.now()+300;
    if(!apply){if(changed(v.order))reflow(v.order,v.id);selected=v.previousSelection}
    else {selected=v.id;if(tour===2&&draft.some((t,i)=>t.id!==v.order[i].id))tour=3;announceMove(v.id)}
    render(apply?v.id:'',true);
   }else if(apply)select(v.id);
  }
  p.onpointerdown=e=>{
   const b=e.target.closest('.bc-grid-grip')?.closest('[data-tile-id]');if(!b||drag||e.button!==0||e.isPrimary===false)return;
   e.preventDefault();ignoreClickUntil=0;
   drag={id:b.dataset.tileId,source:b,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,started:false,order:[...draft],previousSelection:selected,lastX:-Infinity,lastY:-Infinity,lastScroll:0,lastMove:-Infinity,lastTick:performance.now(),raf:0};
   try{p.setPointerCapture(e.pointerId)}catch{}
  };
  p.onpointermove=e=>{
   const v=drag;if(!v||v.pointer!==e.pointerId)return;v.x=e.clientX;v.y=e.clientY;
   if(!v.started&&Math.hypot(v.x-v.startX,v.y-v.startY)<6)return;
   e.preventDefault();if(!v.started)lift(v);else frame(v,performance.now());
  };
  p.onpointerup=e=>finish(e,true);p.onpointercancel=p.onlostpointercapture=e=>finish(e,false);
  d.addEventListener('cancel',e=>{if(drag){e.preventDefault();finish(null,false)}});
  window.addEventListener('blur',()=>{if(drag)finish(null,false)});
  d.addEventListener('close',()=>{if(d.open)return;if(drag)finish(null,false);for(const a of animations.values())a.cancel();animations.clear();draft=[];draftPrefs=null;originalPrefs=null;$('bc-selected-surface').replaceChildren();$('bc-gallery-detail').replaceChildren();preferencesOpen=false;galleryChoice='';selected='';tour=-1;document.querySelector('.v6-home-customize')?.focus({preventScroll:true})});
 }
 return {apply,closeDetail,open(walkthrough=false){init();open(walkthrough)}};
}

export const HOME_GRID_CSS=String.raw`
#planner-content #home #home-dashboard.bc-command-grid{--bc-grid-unit:clamp(68px,calc((100vw - 42px)/4),112px);display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:auto;grid-auto-rows:var(--bc-grid-unit);gap:8px;align-content:start;align-items:stretch;grid-auto-flow:row}
#planner-content #home #home-dashboard.bc-command-grid>.home-intro{grid-column:1/-1;grid-row:1;min-width:0;align-self:start}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item{min-width:0;min-height:0;align-self:stretch;margin:0}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item[data-bc-size=action]{grid-column:span 1}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item[data-bc-size=half],#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item[data-bc-size=square]{grid-column:span 2}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item[data-bc-size=wide],#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item[data-bc-size=full]{grid-column:1/-1}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item>[hidden],#planner-content #home .bc-command-grid .home-drag-handle,#planner-content #home .bc-command-grid .home-collapse-toggle[hidden]{display:none!important}
#planner-content #home .bc-grid-shortcut{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:5px;min-width:0;width:100%;height:100%;min-height:44px;box-sizing:border-box;border:1px solid var(--border);border-radius:13px;background:var(--surface);color:var(--ink);padding:7px 3px;box-shadow:0 2px 10px var(--shadow)}
#planner-content #home .bc-grid-shortcut .home-action-icon{width:28px;height:28px;flex:none;border-radius:8px;display:grid;place-items:center;background:var(--accent-soft,var(--subtle-surface));color:var(--accent)}
#planner-content #home .bc-grid-shortcut .home-action-icon svg{width:19px;height:19px}
#planner-content #home .bc-grid-shortcut .home-action-content{width:100%;min-width:0;flex:none;line-height:1.2}
#planner-content #home .bc-grid-shortcut b{font-size:11px;line-height:1.2;overflow-wrap:anywhere}
#planner-content #home .bc-grid-compact{box-sizing:border-box;width:100%;height:100%;min-height:44px;display:flex;flex-direction:column;justify-content:space-between;gap:9px;padding:12px;border:1px solid var(--border);border-radius:15px;background:var(--surface);color:var(--ink);text-align:left;box-shadow:0 2px 10px var(--shadow);white-space:normal}
#planner-content #home [data-bc-size=square] .bc-grid-compact{justify-content:flex-start}
#planner-content #home [data-bc-size=wide] .bc-grid-compact{flex-direction:row;align-items:center;gap:12px}
#planner-content #home [data-bc-size=wide] .bc-grid-widget-top{flex:1}
#planner-content #home [data-bc-size=wide] .bc-grid-value{flex:1;text-align:right;font-size:15px}
#planner-content #home .bc-grid-widget-top{display:flex;align-items:center;gap:6px;min-width:0;width:100%}
.bc-grid-icon{display:grid;place-items:center;width:34px;height:34px;flex:0 0 34px;border-radius:9px;color:var(--accent);background:var(--subtle-surface)}
.bc-grid-icon svg{width:20px;height:20px}
#planner-content #home .bc-grid-widget-title{font-size:12px;line-height:1.25;font-weight:700;overflow-wrap:anywhere;flex:1}
#planner-content #home .bc-grid-arrow{font-size:20px;color:var(--muted);line-height:1;flex:none}
#planner-content #home .bc-grid-value{font-size:17px;line-height:1.25;font-weight:730;overflow-wrap:anywhere}
#planner-content #home .bc-grid-metric{display:grid;gap:5px;min-width:0}
#planner-content #home .bc-grid-metric strong{font-size:clamp(20px,5vw,28px);font-weight:760;font-variant-numeric:tabular-nums;line-height:1.1}
#planner-content #home .bc-grid-metric small{font-size:11px;color:var(--muted);line-height:1.25}
#planner-content #home .bc-grid-track{height:5px;border-radius:8px;background:var(--subtle-surface);overflow:hidden}
#planner-content #home .bc-grid-track i{display:block;height:100%;background:var(--accent);border-radius:8px}
#planner-content #home [data-bc-size=wide] .bc-grid-metric{flex:1;text-align:right;min-width:66px}
#planner-content #home .bc-grid-close-detail{width:100%;min-height:44px;margin:0 0 5px;border:1px solid var(--border);background:var(--subtle-surface);color:var(--ink);border-radius:10px;font-size:13px}
#planner-content #home .bc-grid-empty{grid-column:1/-1;min-height:75px}
#bc-home-grid-dialog{box-sizing:border-box;color:var(--ink);background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:0;width:min(100% - 18px,540px);max-width:100%;max-height:88dvh;overflow:hidden}
#bc-home-grid-dialog[open]{display:flex;flex-direction:column}
#bc-home-grid-dialog::backdrop{background:#101a2b88}
#bc-home-grid-dialog [hidden]{display:none!important}
#bc-home-grid-dialog .bc-grid-editor-head{display:flex;align-items:center;gap:6px;padding:13px 12px;border-bottom:1px solid var(--border);background:var(--surface);flex:none}
#bc-home-grid-dialog .bc-grid-editor-head>div{flex:1;min-width:0}
#bc-home-grid-dialog h2{font-size:19px;line-height:1.2;margin:0 0 2px;letter-spacing:-.025em}
#bc-home-grid-dialog small{display:block;font-size:11px;color:var(--muted);line-height:1.3}
#bc-home-grid-dialog button,#bc-home-grid-dialog select{min-height:44px;box-sizing:border-box;font-size:13px;border-radius:10px}
#bc-home-grid-dialog button.primary{color:var(--on-accent,#fff);background:var(--accent);font-weight:700}
#bc-grid-editor-body{overflow:auto;overscroll-behavior:contain;min-height:0;padding:12px 12px 18px;flex:1}
#bc-home-grid-dialog .bc-grid-editor-label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0 7px}
#bc-home-grid-dialog h3{font-size:14px;margin:0;line-height:1.25;min-width:0}
#bc-grid-preview{--bc-grid-unit:clamp(60px,calc((100vw - 65px)/4),103px);position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:var(--bc-grid-unit);align-content:start;grid-auto-flow:row;align-items:stretch;gap:6px;padding:8px;border:1px solid var(--border);border-radius:14px;background:var(--page,var(--subtle-surface))}
#bc-grid-preview .bc-grid-preview-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;gap:4px;padding:6px 3px;border:1px solid var(--border);background:var(--surface);color:var(--ink);position:relative;touch-action:pan-y;white-space:normal;box-shadow:0 1px 4px var(--shadow);overflow-wrap:anywhere}
#bc-grid-preview .bc-grid-preview-tile[data-selected=true]{outline:2px solid var(--accent);outline-offset:-2px;background:var(--subtle-surface)}
#bc-grid-preview .bc-grid-placeholder{outline:2px dashed var(--accent);outline-offset:-2px;opacity:.55;background:var(--subtle-surface)}
#bc-grid-preview .bc-grid-placeholder>*{visibility:hidden}
#bc-home-grid-dialog .bc-grid-ghost{position:fixed;top:0;left:0;z-index:6;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;overflow:hidden;background:var(--surface);color:var(--ink);border:2px solid var(--accent);border-radius:12px;box-shadow:0 12px 26px #10203545;will-change:transform;transform-origin:0 0}
#bc-home-grid-dialog .bc-grid-ghost .bc-grid-select-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;width:100%;height:100%;padding:5px;background:transparent;color:inherit;border:0;text-align:center;font-size:11px;white-space:normal}
#bc-home-grid-dialog .bc-grid-ghost .bc-grid-grip{display:none}
#bc-home-grid-dialog.bc-grid-is-dragging{user-select:none;-webkit-user-select:none}
#bc-home-grid-dialog.bc-grid-is-dragging .bc-grid-grip{cursor:grabbing}
#bc-home-grid-dialog.bc-grid-is-dragging .bc-grid-editor-head button{pointer-events:none}
@media(prefers-reduced-motion:reduce){#bc-home-grid-dialog .bc-grid-ghost{will-change:auto}}
#bc-grid-preview .bc-grid-preview-tile[data-size=action]{grid-column:span 1;min-height:0}
#bc-grid-preview .bc-grid-preview-tile[data-size=half],#bc-grid-preview .bc-grid-preview-tile[data-size=square]{grid-column:span 2;min-height:0}
#bc-grid-preview .bc-grid-preview-tile[data-size=wide],#bc-grid-preview .bc-grid-preview-tile[data-size=large]{grid-column:1/-1;min-height:0;flex-direction:row;gap:8px}
#bc-grid-preview .bc-grid-preview-tile[data-size=full]{grid-column:1/-1;min-height:100px}
#bc-grid-preview .bc-grid-select-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;height:100%;padding:8px 3px 4px;background:transparent;color:inherit;border:0;white-space:normal;min-width:0;touch-action:pan-y}
#bc-grid-preview [data-size=action] .bc-grid-select-tile{justify-content:flex-end;padding-top:24px}
#bc-grid-preview :is([data-size=half],[data-size=wide],[data-size=large]) .bc-grid-select-tile{flex-direction:row;gap:8px;padding-right:38px}
#bc-grid-preview .bc-grid-grip{position:absolute;top:0;right:0;min-width:44px;min-height:44px;border:0;background:transparent;color:var(--muted);font-size:20px;cursor:grab;padding:3px;touch-action:none;user-select:none;-webkit-user-select:none;line-height:1}
#bc-grid-preview .bc-grid-preview-tile strong{font-size:11px;line-height:1.2;text-align:center}
.bc-grid-preview-icon{width:22px;height:22px;display:grid;place-items:center;color:var(--accent)}
.bc-grid-preview-icon svg{width:20px;height:20px}
.bc-grid-preview-empty{grid-column:1/-1;color:var(--muted);text-align:center;font-size:13px}
#bc-grid-selection{margin:10px 0;padding:10px;border:1px solid var(--border);border-radius:13px;background:var(--subtle-surface)}
#bc-grid-selection .bc-grid-editor-label{margin:0 0 7px}
#bc-grid-selection #bc-grid-remove{color:var(--danger)}
#bc-grid-sizes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:7px}.bc-grid-moves{display:flex;gap:6px;margin-bottom:7px}
#bc-grid-sizes button,.bc-grid-moves button{flex:1;min-width:0;padding:6px 3px;white-space:normal}
#bc-grid-sizes button[aria-pressed=true]{border-color:var(--accent);background:var(--accent);color:var(--on-accent,#fff)}
#bc-grid-card-settings{width:100%}
#bc-grid-filter{max-width:48%;height:44px;font-size:16px}
#bc-grid-gallery{display:grid;gap:7px;grid-template-columns:repeat(2,minmax(0,1fr))}
#bc-grid-gallery button{display:flex;align-items:center;text-align:left;gap:6px;min-width:0;padding:8px;min-height:65px;background:var(--surface);border:1px solid var(--border);white-space:normal;overflow-wrap:anywhere}
#bc-grid-gallery button>span:nth-child(2){flex:1;min-width:0}
#bc-grid-gallery strong{font-size:12px;display:block;line-height:1.25}
#bc-grid-gallery small{font-size:10px;margin-top:2px}
#bc-grid-gallery .bc-grid-icon{width:25px;height:25px;flex-basis:25px}
#bc-grid-gallery .bc-grid-icon svg{width:17px;height:17px}
.bc-grid-reset{display:flex;justify-content:center;margin-top:12px}
#bc-grid-tour{padding:12px;background:var(--subtle-surface);border:1px solid var(--accent);border-radius:13px}
#bc-grid-tour p{font-size:13px;margin:4px 0 6px}
.bc-grid-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#home-customize-dialog[data-bc-detail] .b5311-shortcuts,#home-customize-dialog[data-bc-detail] .a76-home-displays,#home-customize-dialog[data-bc-detail] .b5311-section,#home-customize-dialog[data-bc-detail] .b5311-available,#home-customize-dialog[data-bc-detail] .b5311-reset,#home-customize-dialog[data-bc-detail] .home-drag-handle,#home-customize-dialog[data-bc-detail] .b5311-row-main>button:not([aria-expanded]){display:none!important}
`+['training','week','todos','meals','pinned','health','overview','habits','goaltracker','upcoming','checkin','recovery','consistency','upcomingTraining','briefing'].map(k=>'#home-customize-dialog[data-bc-detail="'+k+'"] .b5311-card-row:not([data-home-key="'+k+'"]){display:none!important}').join('')+String.raw`
@media(max-width:600px){#bc-home-grid-dialog{position:fixed;inset:auto 0 0;margin:0;width:100%;max-height:min(91dvh,calc(100dvh - env(safe-area-inset-top)));border-radius:20px 20px 0 0}#bc-grid-editor-body{padding-bottom:max(18px,env(safe-area-inset-bottom))}}
@media(max-width:340px){#bc-grid-gallery{grid-template-columns:1fr}#bc-home-grid-dialog .bc-grid-editor-head{gap:3px;padding-inline:8px}#bc-home-grid-dialog h2{font-size:16px}#planner-content #home [data-bc-size=wide] .bc-grid-compact{flex-direction:column;align-items:stretch}#planner-content #home [data-bc-size=wide] .bc-grid-value{text-align:left}}
@media(min-width:701px){#planner-content #home #home-dashboard.bc-command-grid{gap:12px}#planner-content #home [data-bc-size=square] .bc-grid-compact{aspect-ratio:auto;min-height:175px}#planner-content #home .bc-grid-shortcut{aspect-ratio:auto;min-height:84px}#planner-content #home .bc-grid-compact{padding:16px}}

/* 6.1.11: a common cell scale for native Home and its editor. */
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item:not([data-bc-size=full]){min-height:0;min-block-size:0;max-block-size:100%;box-sizing:border-box}
#planner-content #home #home-dashboard.bc-command-grid>.home-reorder-card.bc-grid-item:not([data-bc-size=full]){display:block;overflow:hidden;border-radius:15px}
#planner-content #home .bc-grid-compact{min-block-size:0;max-block-size:100%;overflow:hidden}
#planner-content #home .bc-grid-shortcut[data-bc-size=action]{padding:5px 3px;gap:5px}
#planner-content #home .bc-grid-shortcut:is([data-bc-size=half],[data-bc-size=wide]){flex-direction:row;justify-content:flex-start;text-align:left;padding:10px;gap:9px}
#planner-content #home .bc-grid-shortcut:is([data-bc-size=half],[data-bc-size=wide]) .home-action-content{flex:1;width:auto}
#planner-content #home .bc-grid-shortcut[data-bc-size=half] b{font-size:12px}
#planner-content #home .bc-grid-shortcut[data-bc-size=wide] b{font-size:15px}
#planner-content #home .bc-grid-shortcut[data-bc-size=wide] .home-action-icon{width:36px;height:36px}
#planner-content #home .bc-grid-shortcut[data-bc-size=square]{padding:12px;gap:10px}
#planner-content #home .bc-grid-shortcut[data-bc-size=square] b{font-size:15px}
#planner-content #home .bc-grid-shortcut[data-bc-size=square] .home-action-icon{width:48px;height:48px;border-radius:14px}
#planner-content #home .bc-grid-shortcut[data-bc-size=square] .home-action-icon svg{width:27px;height:27px}
#planner-content #home :is([data-home-action=add-meal],[data-home-action=meals],[data-home-action=meal-plan],[data-home-action=meal-library],[data-home-action=meal-history],[data-home-action=prep]) .home-action-icon{background:#986326;color:#fff}
#planner-content #home :is([data-home-action=workout],[data-home-action=history],[data-home-action=training-plan]) .home-action-icon{background:#28664c;color:#fff}
#planner-content #home :is([data-home-action=add-grocery],[data-home-action=groceries],[data-home-action=habits],[data-home-action=add-habit],[data-home-action=add-item],[data-home-action=lists]) .home-action-icon{background:#23766f;color:#fff}
#planner-content #home :is([data-home-action=add-todo],[data-home-action=todos]) .home-action-icon{background:#23588e;color:#fff}
#planner-content #home [data-bc-tile="c:meals"] .bc-grid-icon{background:#986326;color:#fff}
#planner-content #home :is([data-bc-tile="c:training"],[data-bc-tile="c:upcomingTraining"]) .bc-grid-icon{background:#28664c;color:#fff}
#planner-content #home :is([data-bc-tile="c:habits"],[data-bc-tile="c:pinned"]) .bc-grid-icon{background:#23766f;color:#fff}
#planner-content #home [data-bc-tile="c:todos"] .bc-grid-icon{background:#23588e;color:#fff}
#planner-content #home [data-bc-size=half] .bc-grid-compact{padding:8px 9px;gap:5px;justify-content:center}
#planner-content #home [data-bc-size=half] .bc-grid-widget-top{gap:4px;width:100%}
#planner-content #home [data-bc-size=half] .bc-grid-icon{width:22px;height:22px;flex:0 0 22px;border-radius:6px}
#planner-content #home [data-bc-size=half] .bc-grid-icon svg{width:15px;height:15px}
#planner-content #home [data-bc-size=half] .bc-grid-widget-title{font-size:11px;line-height:1.15}
#planner-content #home [data-bc-size=half] .bc-grid-arrow{font-size:15px}
#planner-content #home [data-bc-size=half] .bc-grid-value{font-size:14px;line-height:1.2}
#planner-content #home [data-bc-size=half] .bc-grid-metric{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
#planner-content #home [data-bc-size=half] .bc-grid-metric strong{font-size:18px}
#planner-content #home [data-bc-size=half] .bc-grid-metric small{font-size:10px}
#planner-content #home [data-bc-size=square] .bc-grid-compact{min-height:44px;aspect-ratio:auto;height:100%;gap:12px;justify-content:flex-start}
#planner-content #home [data-bc-size=square] :is(.bc-grid-metric,.bc-grid-value){margin-block:auto}
#planner-content #home [data-bc-size=large] .bc-grid-compact{min-height:44px;height:100%;padding:14px;justify-content:flex-start;gap:10px}
#planner-content #home [data-bc-size=large] .bc-grid-metric{margin-block:auto;gap:8px}
#planner-content #home [data-bc-size=large] .bc-grid-metric strong{font-size:clamp(26px,7vw,36px)}
#planner-content #home [data-bc-size=large] .bc-grid-metric small{font-size:13px}
#planner-content #home .bc-grid-summary-lines{display:grid;gap:6px}
#planner-content #home .bc-grid-summary-lines span+span{font-size:13px;line-height:1.3;font-weight:550;color:var(--muted)}
#planner-content #home [data-bc-size=large] .bc-grid-summary-lines{margin-block:auto;font-size:22px}
#planner-content #home [data-bc-size=large] .bc-grid-summary-lines span+span{font-size:15px}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-empty{grid-row:2}
#bc-grid-preview .bc-grid-preview-tile{height:auto;align-self:stretch;min-width:0;min-height:0;box-sizing:border-box}
#bc-grid-preview .bc-grid-preview-tile:not([data-size=full]){overflow:hidden;max-block-size:100%}
#bc-grid-preview :is([data-size=half],[data-size=wide]) .bc-grid-select-tile{flex-direction:row;align-items:center;justify-content:center;gap:4px;flex-wrap:wrap;padding:6px 30px 6px 4px}
#bc-grid-preview [data-size=half] .bc-grid-select-tile small{font-size:10px}
#bc-grid-preview [data-size=large] .bc-grid-select-tile{flex-direction:column}
#bc-grid-preview .bc-grid-preview-empty{grid-row:1}
#bc-grid-sizes button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:67px;padding:6px 4px;font-size:12px;font-weight:650;white-space:nowrap}
#bc-grid-sizes .bc-size-shape{display:block;height:16px;width:16px;border:1.5px solid currentColor;border-radius:4px;background:currentColor;opacity:.75}
#bc-grid-sizes [data-size=half] .bc-size-shape{width:30px;height:14px}
#bc-grid-sizes [data-size=square] .bc-size-shape{width:26px;height:26px}
#bc-grid-sizes [data-size=wide] .bc-size-shape{width:50px;height:14px}
#bc-grid-sizes [data-size=large] .bc-size-shape{width:50px;height:25px}
#bc-grid-sizes [data-size=full] .bc-size-shape{width:50px;height:30px;background:repeating-linear-gradient(to bottom,currentColor 0 2px,transparent 2px 6px);border-radius:4px}
@media(max-width:340px){
 #planner-content #home [data-bc-size=wide] .bc-grid-compact{flex-direction:row;align-items:center}
 #planner-content #home [data-bc-size=half] .bc-grid-compact{padding:6px}
 #planner-content #home [data-bc-size=half] .bc-grid-metric{gap:3px}
 #planner-content #home [data-bc-size=half] .bc-grid-metric strong{font-size:16px}
 #bc-grid-preview :is([data-size=half],[data-size=wide]) .bc-grid-select-tile{padding-right:23px}
}
/* Purpose-built compact widgets: one clean title, legible metric labels and
   values, and a compact week strip. Track dimensions remain fixed. */
#planner-content #home .bc-grid-item .bc-dashboard-widget{display:flex;flex-direction:column;justify-content:flex-start;gap:7px;padding:10px;overflow:hidden}
#planner-content #home [data-bc-size=wide] .bc-dashboard-widget{flex-direction:column;align-items:stretch;gap:4px;padding:8px 10px}
#planner-content #home [data-bc-size=half] .bc-dashboard-widget{gap:3px;padding:7px 9px}
#planner-content #home .bc-dash-head{display:flex;align-items:center;gap:5px;font-size:12px;font-weight:750;line-height:1.1;min-height:18px;flex:none;width:100%;color:var(--ink)}
#planner-content #home .bc-dash-head>span:nth-child(2){flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-dash-head>span:last-child{font-size:18px;color:var(--muted);font-weight:600}
#planner-content #home .bc-dash-symbol{display:grid;place-items:center;width:22px;height:22px;flex:none;border-radius:6px;color:var(--accent);background:var(--accent-soft,var(--subtle-surface))}
#planner-content #home .bc-dash-symbol svg{width:15px;height:15px}
#planner-content #home [data-bc-size=half] .bc-dash-symbol,#planner-content #home [data-bc-size=wide] .bc-dash-symbol{width:18px;height:18px}
#planner-content #home .bc-dash-stats{display:grid;grid-template-columns:minmax(0,1fr);align-content:center;gap:7px;min-width:0;min-height:0;flex:1}
#planner-content #home [data-bc-size=wide] .bc-dash-stats{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;align-content:center}
#planner-content #home [data-bc-size=wide] .bc-dash-stats[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
#planner-content #home [data-bc-size=wide] .bc-dash-stats[data-count="1"]{grid-template-columns:1fr}
#planner-content #home [data-bc-size=large] .bc-dash-stats{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 10px;align-content:center}
#planner-content #home [data-bc-size=large] [data-widget-kind=week] .bc-dash-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 14px}
#planner-content #home [data-bc-size=large] [data-widget-kind=week] .bc-dash-stat small{display:none}
#planner-content #home .bc-dash-stat{--metric-color:#23588e;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 5px;min-width:0;min-height:0;line-height:1.1}
#planner-content #home .bc-dash-stat[data-tone=fitness]{--metric-color:#28664c}
#planner-content #home .bc-dash-stat[data-tone=life]{--metric-color:#23766f}
#planner-content #home .bc-dash-stat[data-tone=nutrition]{--metric-color:#986326}
#planner-content #home .bc-dash-stat[data-tone=wellness]{--metric-color:#416a99}
#planner-content #home .bc-dash-stat-label{font-size:11px;color:var(--muted);font-weight:650;min-width:0}
#planner-content #home .bc-dash-stat strong{font-size:16px;font-weight:760;font-variant-numeric:tabular-nums;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;color:var(--ink);line-height:1.15}
#planner-content #home .bc-dash-stat small{grid-column:1/-1;color:var(--muted);font-size:9px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-dash-bar{grid-column:1/-1;height:4px;background:var(--border);border-radius:5px;overflow:hidden;display:block}
#planner-content #home .bc-dash-bar i{display:block;height:100%;border-radius:5px;background:var(--metric-color)}
#planner-content #home [data-bc-size=wide] .bc-dash-stat,#planner-content #home [data-bc-size=large] [data-widget-kind=overview] .bc-dash-stat{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px}
#planner-content #home [data-bc-size=wide] .bc-dash-bar,#planner-content #home [data-bc-size=large] [data-widget-kind=overview] .bc-dash-bar{width:100%}
#planner-content #home [data-bc-size=half] .bc-dash-stat strong{font-size:18px}
#planner-content #home .bc-dash-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;flex:none;align-items:end;margin-top:auto}
#planner-content #home .bc-dash-day{display:grid;gap:2px;justify-items:center;min-width:0;color:var(--muted)}
#planner-content #home .bc-dash-day small{font-size:9px;font-weight:700;line-height:1}
#planner-content #home .bc-dash-day b{display:grid;place-items:center;width:100%;max-width:22px;height:20px;border-radius:6px;background:var(--subtle-surface);font-size:11px;line-height:1;font-weight:750;color:var(--muted)}
#planner-content #home .bc-dash-day[data-status=finished] b{background:#28664c;color:white}
#planner-content #home .bc-dash-day:is([data-status=progress],[data-status=planned]) b{background:var(--accent-soft);color:var(--accent-text)}
#planner-content #home .bc-dash-day:is([data-status=rest],[data-status=rest-planned],[data-status=activity]) b{background:var(--accent-soft);color:var(--accent-text)}
#planner-content #home .bc-dash-day[data-status=future] b{background:transparent}
#planner-content #home .bc-dash-day[data-today=true] b{outline:1px solid var(--accent);outline-offset:1px}
#planner-content #home .bc-dash-empty{font-size:12px;line-height:1.25;color:var(--muted);margin:auto 0}
#planner-content #home [data-bc-tile="c:briefing"]:not([data-bc-size=full]){background:none}
/* Intelligence retains its dark Basecamp treatment. Details and actions
   are separate buttons, never nested. Native full briefing remains intact. */
#planner-content #home .bc-intel-widget{background:var(--hero,#173756);color:#fff;border:1px solid #ffffff29;box-shadow:0 2px 10px var(--shadow);border-radius:15px;box-sizing:border-box;width:100%;height:100%;padding:7px 9px;display:flex;gap:8px;min-width:0;min-height:0;overflow:hidden}
#planner-content #home .bc-intel-main{display:flex;flex-direction:column;justify-content:space-between;flex:1;min-width:0;min-height:0;gap:5px}
#planner-content #home .bc-intel-widget button{appearance:none;border:0;color:inherit;font-family:inherit;min-width:0;min-height:44px;border-radius:8px;box-sizing:border-box;font-size:11px}
#planner-content #home .bc-intel-open{display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:4px;background:transparent;flex:1;padding:2px 0;text-align:left;width:100%;min-width:0}
#planner-content #home .bc-intel-head{display:flex;align-items:center;gap:5px;color:#e1ecf6;font-size:12px;font-weight:700;line-height:1.1}
#planner-content #home .bc-intel-head>span:nth-child(2){flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-intel-symbol{font-size:16px;line-height:1;flex:none}
#planner-content #home .bc-intel-meta{font-size:10px;line-height:1;font-weight:700;color:#bbd0e5}
#planner-content #home .bc-intel-meta[data-urgent=true]{color:#ffd49e}
#planner-content #home .bc-intel-priority{font-weight:720;line-height:1.2;font-size:15px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
#planner-content #home .bc-intel-actions{display:flex;gap:4px;flex:none}
#planner-content #home .bc-intel-primary{background:#e4eef9;color:#173756!important;font-weight:750;flex:1;padding:5px 8px}
#planner-content #home .bc-intel-secondary{color:#e4eef9;border:1px solid #ffffff44!important;background:transparent;font-weight:650;flex:1;padding:5px 6px}
#planner-content #home [data-bc-size=wide] .bc-intel-main{flex-direction:row;gap:10px;align-items:center}
#planner-content #home [data-bc-size=wide] .bc-intel-actions{min-width:84px}
#planner-content #home [data-bc-size=wide] .bc-intel-priority{font-size:14px;-webkit-line-clamp:1}
#planner-content #home [data-bc-size=half] .bc-intel-priority{font-size:12px;-webkit-line-clamp:2}
#planner-content #home [data-bc-size=large] .bc-intel-widget{padding:10px;gap:10px}
#planner-content #home .bc-intel-context{flex:0 0 44%;display:flex;flex-direction:column;justify-content:center;gap:6px;border-left:1px solid #ffffff30;padding-left:9px;min-width:0;overflow:hidden}
#planner-content #home .bc-intel-next{background:#ffffff12;text-align:left;display:grid;gap:3px;align-content:center;padding:5px 6px}
#planner-content #home .bc-intel-context small{display:block;color:#c9daec;font-size:10px;font-weight:650;line-height:1.1}
#planner-content #home .bc-intel-next strong,#planner-content #home .bc-intel-progress span{font-size:11px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
#planner-content #home .bc-intel-progress span{margin-top:3px}
@media(max-width:340px){
 #planner-content #home .bc-grid-item .bc-dashboard-widget{padding:7px;gap:4px}
 #planner-content #home .bc-dash-head{font-size:11px}
 #planner-content #home .bc-dash-stat-label{font-size:10px}
 #planner-content #home .bc-dash-stat strong{font-size:14px}
 #planner-content #home .bc-dash-stat small{font-size:8px}
 #planner-content #home .bc-dash-day b{height:17px;font-size:10px}
 #planner-content #home .bc-intel-priority{font-size:13px}
 #planner-content #home .bc-intel-head{font-size:11px}
 #planner-content #home .bc-intel-widget{padding:6px 7px}
 #planner-content #home .bc-intel-secondary,#planner-content #home .bc-intel-primary{padding-inline:4px}
}
/* Fitness and Nutrition use the same exact cell tracks, but data-specific
   layouts and native actions. No nested buttons. */
#planner-content #home .bc-module-widget{--module-color:#28664c;display:flex;gap:8px;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius:15px;box-shadow:0 2px 10px var(--shadow);padding:7px 9px}
#planner-content #home .bc-module-widget[data-module-widget=meals]{--module-color:#986326}
#planner-content #home .bc-module-main{display:flex;flex-direction:column;justify-content:space-between;gap:4px;flex:1;min-width:0;min-height:0}
#planner-content #home .bc-module-widget .bc-grid-compact.bc-module-open{display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:4px;text-align:left;min-width:0;min-height:0;height:auto;max-height:none;flex:1;padding:0;border:0;border-radius:7px;box-shadow:none;background:transparent;overflow:hidden}
#planner-content #home .bc-module-head{display:flex;align-items:center;gap:5px;font-size:12px;line-height:1.1;font-weight:740;flex:none;min-width:0;width:100%}
#planner-content #home .bc-module-head>span:nth-child(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#planner-content #home .bc-module-head>span:last-child{font-size:17px;color:var(--muted);font-weight:600}
#planner-content #home .bc-module-icon{background:var(--module-color);color:white;display:grid;place-items:center;width:20px;height:20px;border-radius:6px;flex:none}
#planner-content #home .bc-module-icon svg{width:14px;height:14px}
#planner-content #home .bc-module-content{display:flex;flex-direction:column;gap:3px;min-width:0;min-height:0;justify-content:center;flex:1;width:100%}
#planner-content #home .bc-module-title{font-size:15px;font-weight:750;line-height:1.14;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;min-width:0}
#planner-content #home .bc-module-main-value{font-size:17px;line-height:1.16;font-weight:750;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#planner-content #home .bc-module-status{font-size:10px;font-weight:720;color:var(--muted);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-module-status[data-status=finished]{color:var(--positive-text,var(--muted))}
#planner-content #home .bc-module-note{font-size:10px;line-height:1.2;color:var(--muted);display:block;min-width:0;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-module-bar{display:block;height:4px;flex:none;background:var(--border);border-radius:5px;overflow:hidden;width:100%}
#planner-content #home .bc-module-bar i{display:block;height:100%;background:var(--module-color);border-radius:5px}
#planner-content #home .bc-module-action{background:var(--module-color);color:white;border:0;min-height:44px;flex:none;border-radius:9px;font-size:12px;font-weight:720;padding:5px 8px;white-space:normal;line-height:1.15;cursor:pointer}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-main{flex-direction:row;align-items:center;gap:9px}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-action{min-width:82px;max-width:39%}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-title{-webkit-line-clamp:1;font-size:14px}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-open{gap:3px}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-content{gap:2px}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-status{display:none}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-head{font-size:11px}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-head .bc-module-icon{width:17px;height:17px}
#planner-content #home .bc-module-widget[data-module-size=half] .bc-module-open{min-height:44px}
#planner-content #home .bc-module-widget[data-module-size=large]{padding:10px;gap:10px}
#planner-content #home .bc-module-side{flex:0 0 46%;min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:7px;border-left:1px solid var(--border);padding-left:9px;overflow:hidden}
#planner-content #home .bc-module-facts,#planner-content #home .bc-nutrition-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 6px}
#planner-content #home .bc-module-facts>span,#planner-content #home .bc-nutrition-facts>span{display:grid;gap:3px;min-width:0}
#planner-content #home .bc-module-facts small,#planner-content #home .bc-nutrition-facts small{font-size:10px;color:var(--muted);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-module-facts strong,#planner-content #home .bc-nutrition-facts strong{font-variant-numeric:tabular-nums;font-size:16px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-module-section-list{display:flex;flex-wrap:wrap;gap:4px;max-height:42px;overflow:hidden}
#planner-content #home .bc-module-section-list span{background:var(--subtle-surface);border-radius:5px;padding:3px 5px;font-size:9px;line-height:1.15}
#planner-content #home .bc-plan-row{display:grid;grid-template-columns:36px minmax(0,1fr);align-items:baseline;gap:4px;padding:4px 0;border-bottom:1px solid var(--border)}
#planner-content #home .bc-plan-row:last-child{border-bottom:0}
#planner-content #home .bc-plan-row small{font-size:10px;font-weight:700;color:var(--muted)}
#planner-content #home .bc-plan-row strong{font-size:11px;line-height:1.15;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:0}
#planner-content #home .bc-meal-count{display:flex;align-items:baseline;gap:6px;line-height:1;min-width:0}
#planner-content #home .bc-meal-count strong{font-size:22px;font-weight:770;letter-spacing:-.025em;white-space:nowrap;font-variant-numeric:tabular-nums}
#planner-content #home .bc-meal-count small{font-size:11px;font-weight:650;color:var(--muted)}
#planner-content #home .bc-meal-next{display:flex;flex-direction:column;gap:2px;min-width:0}
#planner-content #home .bc-meal-next small{font-size:9px;color:var(--muted);font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.1}
#planner-content #home .bc-meal-next strong{font-size:12px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-meal-count strong{font-size:17px}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-meal-next{flex-direction:row;align-items:baseline}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-meal-next small{flex:none;max-width:52%}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-meal-next strong{flex:1}
#planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-bar{height:3px}
@media(max-width:340px){
 #planner-content #home .bc-module-widget{padding:6px 7px;gap:5px}
 #planner-content #home .bc-module-widget[data-module-size=large]{padding:7px;gap:6px}
 #planner-content #home .bc-module-head{font-size:11px}
 #planner-content #home .bc-module-title{font-size:13px}
 #planner-content #home .bc-module-main-value{font-size:15px}
 #planner-content #home .bc-meal-count strong{font-size:19px}
 #planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-main{gap:6px}
 #planner-content #home .bc-module-widget[data-module-size=wide] .bc-module-action{min-width:72px}
 #planner-content #home .bc-module-side{padding-left:6px;gap:5px}
 #planner-content #home .bc-module-facts strong,#planner-content #home .bc-nutrition-facts strong{font-size:14px}
 #planner-content #home .bc-module-facts small,#planner-content #home .bc-nutrition-facts small{font-size:9px}
 #planner-content #home .bc-module-action{font-size:11px;padding-inline:5px}
}
/* Life and wellness tiles: actual occurrence/list summaries and dated readings. */
#planner-content #home .bc-life-widget{--module-color:#22766d}
#planner-content #home .bc-life-widget:is([data-module-widget=health],[data-module-widget=recovery],[data-module-widget=checkin]){--module-color:#53658b}
#planner-content #home .bc-life-widget:is([data-module-widget=goaltracker],[data-module-widget=consistency]){--module-color:#275a91}
#planner-content #home .bc-life-next{display:flex;flex-direction:column;gap:2px;min-width:0}
#planner-content #home .bc-life-next small{font-size:9px;color:var(--muted);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-life-next strong{font-size:12px;font-weight:700;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-life-row{display:flex;justify-content:space-between;gap:4px;min-width:0;align-items:baseline;border-bottom:1px solid var(--border);padding:3px 0}
#planner-content #home .bc-life-row:last-child{border-bottom:0}
#planner-content #home .bc-life-row strong{font-size:11px;line-height:1.2;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
#planner-content #home .bc-life-row small{font-size:9px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none;max-width:64%}
#planner-content #home .bc-life-widget[data-module-size=wide] .bc-life-next{flex-direction:row;align-items:baseline;gap:6px}
#planner-content #home .bc-life-widget[data-module-size=wide] .bc-life-next small{flex:none;max-width:45%}
#planner-content #home .bc-life-widget[data-module-size=wide] .bc-module-main-value{font-size:15px}
#planner-content #home .bc-life-widget[data-module-size=wide] .bc-module-bar{height:3px}
#planner-content #home .bc-life-metrics{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;min-width:0;align-content:center}
#planner-content #home .bc-life-metric{display:flex;flex-direction:column;gap:2px;min-width:0;overflow:hidden}
#planner-content #home .bc-life-metric small{font-size:10px;color:var(--muted);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planner-content #home .bc-life-metric strong{font-size:17px;font-weight:760;line-height:1.12;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-variant-numeric:tabular-nums}
#planner-content #home .bc-life-metric .bc-life-stamp{font-size:9px}
#planner-content #home [data-module-size=wide] .bc-life-metrics,#planner-content #home [data-module-size=large] .bc-life-metrics{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 7px}
#planner-content #home .bc-life-metrics[data-count="1"]{grid-template-columns:minmax(0,1fr)}
#planner-content #home .bc-life-metrics[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
#planner-content #home [data-module-size=square] .bc-life-metrics[data-count="2"]{grid-template-columns:minmax(0,1fr);gap:9px}
#planner-content #home [data-module-size=wide] .bc-life-metric strong{font-size:14px}
#planner-content #home [data-module-size=wide] .bc-life-metric .bc-life-stamp{font-size:8px}
#planner-content #home [data-module-size=wide] .bc-life-metric .bc-module-bar{display:none}
#planner-content #home [data-module-size=large] .bc-life-metric strong{font-size:16px}
#planner-content #home .bc-life-metric-widget .bc-module-open{justify-content:flex-start}
@media(max-width:340px){
 #planner-content #home .bc-life-metric strong{font-size:14px}
 #planner-content #home [data-module-size=large] .bc-life-metric strong{font-size:13px}
 #planner-content #home [data-module-size=wide] .bc-life-metric strong{font-size:13px}
 #planner-content #home .bc-life-next strong{font-size:11px}
 #planner-content #home .bc-life-metric small{font-size:9px}
}

/* Per-tile preferences live in the same draft editor as size and order. */
#bc-grid-card-settings{background:var(--surface);border:1px solid var(--border);color:var(--accent-text);font-weight:690}
#bc-grid-card-settings[aria-expanded=true]{border-color:var(--accent);color:var(--accent-text)}
#bc-grid-prefs{display:grid;gap:9px;margin-top:8px}
#bc-grid-prefs .bc-pref-group{padding:10px;background:var(--surface);border:1px solid var(--border);border-radius:11px;display:grid;gap:7px;min-width:0}
#bc-grid-prefs h4{font-size:13px;font-weight:730;margin:0;line-height:1.2}
#bc-grid-prefs .bc-pref-select{display:grid;gap:3px;font-size:12px;color:var(--ink);min-width:0}
#bc-grid-prefs .bc-pref-select select{width:100%;min-width:0;max-width:100%;font-size:16px;padding:7px 8px;background:var(--input-bg,var(--surface));color:var(--ink);border:1px solid var(--input-border,var(--border))}
#bc-grid-prefs .bc-pref-checks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
#bc-grid-prefs .bc-pref-check{display:flex;align-items:center;gap:7px;min-height:44px;min-width:0;padding:4px 6px;margin:0;border:1px solid var(--border);border-radius:8px;color:var(--ink);font-size:12px;line-height:1.25;overflow-wrap:anywhere;box-sizing:border-box}
#bc-grid-prefs .bc-pref-check input[type=checkbox]{flex:none;width:18px;height:18px;min-width:18px;min-height:18px;margin:0;padding:0;accent-color:var(--accent)}
#bc-grid-prefs .bc-pref-check:has(input:checked){border-color:var(--accent-border,var(--accent));background:var(--accent-soft,var(--subtle-surface))}
#bc-grid-prefs-reset{background:transparent;border:1px solid var(--border);color:var(--muted);font-weight:650}
#bc-grid-preview .bc-grid-preview-tile[data-tone=dark],#bc-home-grid-dialog .bc-grid-ghost[data-tone=dark]{background:var(--hero,#173756);color:#f8fafc}
#bc-grid-preview .bc-grid-preview-tile[data-tone=dark] :is(.bc-grid-preview-icon,.bc-grid-grip,small),#bc-home-grid-dialog .bc-grid-ghost[data-tone=dark] :is(.bc-grid-preview-icon,small){color:#d9e6f4}
#bc-grid-preview .bc-grid-preview-tile[data-tone=light],#bc-home-grid-dialog .bc-grid-ghost[data-tone=light]{background:#fff;color:#1d2939}
#bc-grid-preview .bc-grid-preview-tile[data-tone=light] :is(.bc-grid-preview-icon,.bc-grid-grip,small),#bc-home-grid-dialog .bc-grid-ghost[data-tone=light] :is(.bc-grid-preview-icon,small){color:#435469}
#bc-grid-preview .bc-grid-preview-tile[data-selected=true]:is([data-tone=dark],[data-tone=light]){outline:2px solid var(--accent);outline-offset:-2px}
#planner-content #home [data-widget-tone=light] .bc-intel-widget,#planner-content #home [data-widget-tone=theme] .bc-intel-widget{background:var(--surface);color:var(--ink);border-color:var(--border)}
#planner-content #home :is([data-widget-tone=light],[data-widget-tone=theme]) .bc-intel-widget :is(.bc-intel-head,.bc-intel-meta,.bc-intel-context small){color:var(--muted)}
#planner-content #home :is([data-widget-tone=light],[data-widget-tone=theme]) .bc-intel-meta[data-urgent=true]{color:var(--danger)}
#planner-content #home :is([data-widget-tone=light],[data-widget-tone=theme]) .bc-intel-primary{background:var(--accent);color:var(--on-accent,#fff)!important}
#planner-content #home :is([data-widget-tone=light],[data-widget-tone=theme]) .bc-intel-secondary{background:var(--surface);color:var(--accent-text);border-color:var(--border)!important}
#planner-content #home :is([data-widget-tone=light],[data-widget-tone=theme]) .bc-intel-context{border-color:var(--border)}
#planner-content #home :is([data-widget-tone=light],[data-widget-tone=theme]) .bc-intel-next{background:var(--subtle-surface)}
#planner-content #home .bc-grid-shortcut[data-widget-tone=dark]{background:var(--surface);color:var(--ink);border-color:var(--border)}
@media(max-width:340px){#bc-grid-prefs .bc-pref-group{padding:8px}#bc-grid-prefs .bc-pref-checks{grid-template-columns:minmax(0,1fr)}}

/* Gallery and read-only miniature surfaces share the Home widget renderers. */
#bc-home-grid-dialog .bc-grid-editor-head #bc-grid-add-jump{padding:6px 8px;background:var(--surface);color:var(--accent-text);border:1px solid var(--border);white-space:nowrap}
#bc-grid-search{display:block;box-sizing:border-box;width:100%;min-height:44px;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--input-bg,var(--surface));color:var(--ink);font-size:16px}
.bc-gallery-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:7px 0 14px}
#bc-grid-filter,#bc-grid-category{box-sizing:border-box;width:100%;max-width:100%;min-width:0;font-size:16px;padding:5px;background:var(--surface);color:var(--ink);border:1px solid var(--border)}
#bc-grid-gallery{display:flex;flex-direction:column;gap:14px}
.bc-gallery-group h4{margin:0 0 6px;font-size:12px;line-height:1.3;font-weight:700;color:var(--muted)}
.bc-gallery-items{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
.bc-gallery-item{display:flex;min-width:0;align-items:center;gap:3px;overflow:hidden;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
#bc-grid-gallery button.bc-gallery-preview{border:0;background:transparent;box-shadow:none;flex:1;min-width:0;display:flex;text-align:left;align-items:center;gap:8px;min-height:60px;padding:8px}
#bc-grid-gallery .bc-gallery-preview strong{font-size:14px}
#bc-grid-gallery .bc-gallery-preview small{font-size:11px}
#bc-grid-gallery .bc-gallery-preview .bc-grid-icon{width:34px;height:34px;flex-basis:34px}
#bc-grid-gallery .bc-gallery-chevron{color:var(--muted);font-size:20px;flex:none}
#bc-grid-gallery button.bc-gallery-quick-add{height:44px;min-height:44px;min-width:44px;max-width:44px;flex:none;justify-content:center;margin-right:6px;padding:0;font-size:22px;color:var(--accent-text);background:var(--subtle-surface)}
.bc-gallery-empty{margin:4px 0;color:var(--muted);font-size:13px}
#bc-gallery-detail{padding:10px;margin:8px 0 14px;border:1px solid var(--border);border-radius:14px;background:var(--subtle-surface)}
.bc-gallery-detail-top{display:flex;align-items:center;gap:7px;margin-bottom:8px}
.bc-gallery-detail-top>div{flex:1;min-width:0}
.bc-gallery-detail-top h4{margin:0 0 3px;font-size:16px;line-height:1.25}
.bc-gallery-size-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
#bc-home-grid-dialog .bc-gallery-size-options button{padding:5px;border:1px solid var(--border);color:var(--ink);background:var(--surface)}
#bc-home-grid-dialog .bc-gallery-size-options button[aria-pressed=true]{background:var(--accent-soft,var(--surface));border:2px solid var(--accent);color:var(--accent-text);font-weight:700}
#bc-gallery-add{width:100%}
.bc-widget-surface{--sample-cell:clamp(68px,calc((100vw - 42px)/4),112px);--sample-gap:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-width:0;margin:6px 0 10px;padding:7px 0;border:1px dashed var(--border);border-radius:12px;background:var(--page,var(--surface));overflow:hidden}
.bc-widget-sample{box-sizing:border-box;width:min(100%,calc(var(--sample-cols)*var(--sample-cell) + (var(--sample-cols) - 1)*var(--sample-gap)));height:calc(var(--sample-rows)*var(--sample-cell) + (var(--sample-rows) - 1)*var(--sample-gap));position:relative;min-width:0;min-height:0;overflow:hidden;pointer-events:none;border-radius:15px}
.bc-widget-full-hint{max-width:100%;text-align:center;padding:2px 6px 0}
#planner-content #home :is(.bc-grid-shortcut,.bc-grid-compact,.bc-intel-open,.home-card-head){-webkit-touch-callout:none;user-select:none;touch-action:pan-y}
@media(max-width:340px){#bc-home-grid-dialog .bc-grid-editor-head #bc-grid-add-jump{font-size:12px;padding:5px}#bc-home-grid-dialog .bc-grid-editor-head button{padding-inline:5px}#bc-home-grid-dialog .bc-grid-editor-head small{display:none}#bc-home-grid-dialog .bc-grid-editor-head h2{font-size:14px}.bc-gallery-size-options{gap:4px}}

.bc-widget-surface .b539-tone-dark{color-scheme:dark;--surface:var(--hero);--subtle-surface:#34475a;--ink:#f8fafc;--muted:#cbd8ea;--accent:#a9c0d5;--accent-text:#e0ebf7;--accent-soft:#ffffff15;--accent-border:#ffffff35;--on-accent:#243447;--border:#ffffff30;--border-soft:#ffffff24;--input-bg:#34475a;--input-border:#ffffff45;--selected-bg:#ffffff20;--selected-text:white;--positive-text:#b9dbc3;--danger:#ffadb6;--b533-green:#b9dbc3;--b533-blue:#93bce9;--b533-amber:#e7ba81;--b533-purple:#c4a9eb;--b533-teal:#85cfc3;--b533-red:#ef9ba1}

.bc-widget-surface .b539-tone-light{color-scheme:light;--surface:#fff;--subtle-surface:#f8fafc;--ink:#1d2939;--muted:#657488;--accent:#435469;--accent-text:#34475c;--accent-soft:#eaf0f6;--accent-border:#ccd5e0;--on-accent:#fff;--border:#e0e6ef;--border-soft:#edf1f6;--input-bg:#fff;--input-border:#c8d3e0;--selected-bg:#e3eaf2;--selected-text:#263b53;--positive-text:#177c50;--danger:#ae404a;--b533-green:#28664c;--b533-blue:#376b9d;--b533-amber:#986326;--b533-purple:#795a9c;--b533-teal:#23766f;--b533-red:#ad525a}

/* The detail modal sits above the page, with an opaque fixed header and
   a single independently scrolling body. Home stays in its compact grid. */
#bc-widget-detail{box-sizing:border-box;width:min(100% - 24px,560px);max-width:100%;max-height:88dvh;margin:auto;padding:0;background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius:20px;overflow:hidden;overscroll-behavior:contain;box-shadow:0 12px 48px #0004}
#bc-widget-detail[open]{display:flex;flex-direction:column}
#bc-widget-detail::backdrop{background:#101a2b88}
#bc-widget-detail .bc-widget-detail-head{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 14px;background:var(--surface);color:var(--ink);border-bottom:1px solid var(--border);flex:none}
#bc-widget-detail-title{flex:1;min-width:0;font-size:19px;line-height:1.25;margin:0;overflow-wrap:anywhere}
#bc-widget-detail-done{flex:none;min-height:44px;padding:0 14px;border:1px solid var(--border);border-radius:11px;background:var(--surface);color:var(--accent-text);font-size:14px;font-weight:700}
#bc-widget-detail-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:12px 10px max(16px,env(safe-area-inset-bottom));scrollbar-gutter:auto}
#planner-content #home #bc-widget-detail .home-reorder-card{display:block;min-width:0;margin:0}
#planner-content #home #bc-widget-detail .home-card{width:100%;box-sizing:border-box;min-width:0;margin:0;box-shadow:none}
#planner-content #home #bc-widget-detail .home-drag-handle,#planner-content #home #bc-widget-detail [data-home-collapse],#planner-content #home #bc-widget-detail .b533-collapsed-summary{display:none!important}
#planner-content #home #bc-widget-detail .home-card-head{touch-action:auto;user-select:auto}
#planner-content #home #bc-widget-detail button.todo-check{min-width:44px;min-height:44px}
@media(max-width:700px){#bc-widget-detail{position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:100%;max-height:min(90dvh,calc(100dvh - max(12px,env(safe-area-inset-top))));border-radius:20px 20px 0 0}#bc-widget-detail[open]{animation:bc-widget-detail-in .18s ease-out}}
@keyframes bc-widget-detail-in{from{transform:translateY(32px);opacity:.75}to{transform:translateY(0);opacity:1}}
@media(prefers-reduced-motion:reduce){#bc-widget-detail[open]{animation:none}}

/* Final Home polish: identical shortcut cues in Home and read-only previews;
   safe wrapping for long titles without changing compact grid geometry. */
#planner-content #home .bc-grid-shortcut[data-widget-family=nutrition] .home-action-icon{background:#986326;color:#fff}
#planner-content #home .bc-grid-shortcut[data-widget-family=fitness] .home-action-icon{background:#28664c;color:#fff}
#planner-content #home .bc-grid-shortcut[data-widget-family=life] .home-action-icon{background:#23766f;color:#fff}
#planner-content #home .bc-grid-shortcut[data-widget-family=tasks] .home-action-icon{background:#23588e;color:#fff}
#planner-content #home :is([data-module-size=square],[data-module-size=large]) .bc-life-next strong{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow-wrap:anywhere;overflow:hidden}
#planner-content #home .bc-grid-item:not([data-bc-size=full]) :is(.bc-module-open,.bc-module-content,.bc-life-next,.bc-dash-stats){min-width:0;min-height:0}
#planner-content #home .home-reorder-card :is(.todo-edit,.home-workout-title,.home-meal-name){min-width:0;overflow-wrap:anywhere}
#planner-content #home .home-reorder-card .todo-edit b,#planner-content #home .home-reorder-card .todo-edit small{white-space:normal;overflow-wrap:anywhere;word-break:normal}
#planner-content #home #bc-widget-detail .todo-row .todo-edit{min-width:0;flex:1;max-width:100%}
#planner-content #home #bc-widget-detail :is(.todo-edit b,.todo-edit small){display:block;white-space:normal;max-width:100%;overflow-wrap:anywhere}
#bc-home-grid-dialog :is(.bc-gallery-preview,.bc-gallery-quick-add):focus-visible,#bc-widget-detail-done:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}
@media(min-width:701px){.bc-widget-surface{--sample-gap:12px}}
`;
