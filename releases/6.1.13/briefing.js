// Local, contextual intelligence: no provider request. Only explicit preference saves modify the planner.
// Stored in the user's own planner preference map; absent settings retain 6.0.29 behavior.
export function normalizeNoticePreferences(value){
 const v=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 const time=(x,fallback)=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x)?x:fallback;
 const quietStart=time(v.quietStart,'22:00'),quietEnd=time(v.quietEnd,'06:00');
 return {version:1,morningAI:v.morningAI===true,middayAI:v.middayAI===true,eveningAI:v.eveningAI===true,meals:v.meals===true,mealCheckTime:time(v.mealCheckTime,'19:00'),workouts:v.workouts!==false,tasks:v.tasks!==false,habits:v.habits!==false,overdue:v.overdue!==false,dailyStart:time(v.dailyStart,'00:00'),quiet:v.quiet===true&&quietStart!==quietEnd,quietStart,quietEnd};
}
export function withNoticePreferences(planner,value,normalize=normalizeNoticePreferences){
 const old=planner?.preferences;
 return {...(old&&typeof old==='object'&&!Array.isArray(old)?old:{}),basecampNotifications:normalize(value)};
}
export function buildBriefing({date,hour,minute=0,workout={},plannedRest=false,tasks=[],habits=[],meals=[],preferences,focus=[],weeklyGoal=null,snoozed=[],completedTasks=[],tomorrow=null,history=[],goals={},todayWellness=null,setupChoices=null,automation=null},normalize=normalizeNoticePreferences){
 const prefs=normalize(preferences);
 const notices=[],seen=new Set();
 const id=(kind,key)=>{let a=2166136261,b=2246822519;for(const ch of String(key)){const n=ch.codePointAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b^n,3266489917)}return kind+':'+date+':'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0')};
 const add=(kind,key,title,detail,target,attention=false)=>{const token=id(kind,key);if(seen.has(token))return;seen.add(token);notices.push({id:token,kind,title,detail,target,attention})};
 const targetFor=r=>({id:r.item.id,date:r.date,source:r.source==='grocery'?'grocery':r.source==='custom'?'custom':'todo',listId:r.listId||r.item.listId||''});
 const time=hour*60+minute;
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
 const dailyReady=time>=minutes(prefs.dailyStart);
 const quietStart=minutes(prefs.quietStart),quietEnd=minutes(prefs.quietEnd);
 const quietNow=prefs.quiet&&(quietStart<quietEnd?time>=quietStart&&time<quietEnd:time>=quietStart||time<quietEnd);
 const timeLabel=t=>{if(typeof t!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))return '';const h=Number(t.slice(0,2));return (h%12||12)+':'+t.slice(3)+(h<12?' AM':' PM')};
 const pending=rows=>rows.filter(r=>r?.item&&r.date<=date&&!r.completed&&!r.missed);
 const due=r=>{const t=r.item.time;if(r.date<date||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t||''))return true;return Number(t.slice(0,2))*60+Number(t.slice(3))<=time};
 const leftTasks=pending(tasks),leftHabits=pending(habits),dueTasks=leftTasks.filter(due),dueHabits=leftHabits.filter(due);
 // Timed reminders follow the recorded time, even if it precedes the daily start.
 const notify=r=>r.date<date?dailyReady&&prefs.overdue:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.item.time||'')?due(r):dailyReady;
 const status=workout.status,posted=Number(workout.count)>0&&['planned','progress'].includes(status)&&!plannedRest;
 if(posted&&prefs.workouts&&dailyReady)add('workout',date,status==='progress'?'Continue your workout':'Your workout is ready',workout.title||'Open today’s training',{date,source:'workout'},status==='progress');
 for(const r of dueTasks.filter(r=>prefs.tasks&&notify(r))){const label=timeLabel(r.item.time),high=r.item.priority==='high',detail=[r.date<date?'Overdue · '+r.date:label?'Due today · '+label:'Due today',high?'High priority':''].filter(Boolean).join(' · ');add('task',r.date+'|'+(r.key||r.item.id),String(r.item.title||'To-do'),detail,targetFor(r),r.date<date||!!label||high)}
 for(const r of dueHabits.filter(r=>prefs.habits&&notify(r))){const label=timeLabel(r.item.time);add('habit',r.date+'|'+(r.key||r.item.id),String(r.item.title||'Habit'),label?'Due today · '+label:'Today’s habit',targetFor(r),!!label)}
 const remainingMeals=meals.filter(m=>m&&m.status!=='eaten').length,logged=meals.filter(m=>m?.status==='eaten').length;
 if(prefs.meals&&remainingMeals&&time>=minutes(prefs.mealCheckTime)){
  const remaining=meals.filter(m=>m&&m.status!=='eaten'),meal=remaining.length===1?remaining[0]:null;
  // Only an exact native dated slot is eligible for a one-tap meal log.
  if(meal?.name&&typeof meal.slot==='string'&&meal.slot&&meal.key===date+'|'+meal.slot)
   add('meal',date,String(meal.name),'Planned meal · not logged',{date,source:'meal',key:meal.key,slot:meal.slot});
  else add('meal',date,'Review today’s meals',remainingMeals+' planned '+(remainingMeals===1?'meal':'meals')+' not logged',{date,source:'meal'});
 }
 // The briefing is read-only and uses actual dated records, not inferred health needs.
 // User focus affects ties among flexible items, never the priority of an imminent or overdue item.
 const selected=new Set(Array.isArray(focus)?focus.filter(x=>['fitness','nutrition','life','health'].includes(x)):[]);
 const muted=new Set(Array.isArray(snoozed)?snoozed:[]),candidates=[];
 const morning=hour<12,evening=hour>=18,phase=morning?'morning':evening?'evening':'midday';
 const domain={workout:'fitness',task:'life',habit:'life',meal:'nutrition',goal:'fitness'};
 const push=(kind,score,headline,detail='',target=null,key='')=>{
  if(key&&muted.has(id(kind,key)))return;
  candidates.push({kind,score:score+(score<70&&selected.has(domain[kind])?7:0),headline,detail,target,key});
 };
 const name=r=>String(r.item.title||'Untitled').trim().slice(0,130)||'Untitled';
 const rowKey=r=>r.date+'|'+(r.key||r.item.id);
 const workoutTitle=String(workout.title||'Today’s workout').trim().slice(0,130)||'Today’s workout';
 const workoutDetail=[workoutTitle,Number(workout.count)>0?workout.count+' '+(workout.count===1?'exercise':'exercises'):''].filter(Boolean).join(' · ');
 if(posted){
  const started=status==='progress';
  push('workout',started?100:morning?64:evening?31:53,started?'Your workout is underway.':morning?'Your workout is posted. Let’s get after it!':'Your workout is ready whenever you are.',started&&Number.isFinite(workout.total)&&workout.total>0&&Number.isFinite(workout.done)&&workout.done>=0&&workout.done<=workout.total?workoutTitle+' · '+workout.done+'/'+workout.total+' sets checked':workoutDetail,{date,source:'workout'},date);
 }
 const rowFocus=(r,kind)=>{
  const label=timeLabel(r.item.time),past=r.date<date,high=r.item.priority==='high';
  const score=past?95:high?90:label?84:kind==='task'?(morning?51:evening?40:59):(morning?47:evening?59:54);
  const text=[name(r),past?'Overdue':label?'Due '+label:high?'High priority':'Due today',r.listName||''].filter(Boolean).join(' · ');
  push(kind,score,past?'An overdue item needs attention.':high?'A high-priority item is due.':label?'It’s time for a scheduled '+(kind==='habit'?'habit.':'to-do.'):kind==='habit'?'Keep your routine going.':'One next step for today.',text,targetFor(r),rowKey(r));
 };
 dueTasks.forEach(r=>rowFocus(r,'task'));dueHabits.forEach(r=>rowFocus(r,'habit'));
 const upcoming=[...leftTasks.map(row=>({row,kind:'task'})),...leftHabits.map(row=>({row,kind:'habit'}))].filter(({row,kind})=>row.date===date&&timeLabel(row.item.time)&&!due(row)&&!muted.has(id(kind,rowKey(row)))).sort((a,b)=>minutes(a.row.item.time)-minutes(b.row.item.time)||Number(b.row.item.priority==='high')-Number(a.row.item.priority==='high'));
 // Preview only real timed tasks/habits in the next hour. They are not unread notifications
 // until the scheduled time arrives, and carry the same opaque record ID as the due reminder.
 const previewSeen=new Set();
 const upcomingNotices=upcoming.filter(({row,kind})=>(kind==='task'?prefs.tasks:prefs.habits)&&minutes(row.item.time)-time<=60).flatMap(({row,kind})=>{
  const token=id(kind,rowKey(row));if(seen.has(token)||previewSeen.has(token))return [];previewSeen.add(token);
  return [{id:token,kind,title:name(row),detail:'At '+timeLabel(row.item.time),target:targetFor(row),attention:false,preview:true}];
 }).slice(0,20);
 const next=upcoming[0];
 if(next){const r=next.row,score=minutes(r.item.time)-time<=60?74:21;push(next.kind,score,'Coming up at '+timeLabel(r.item.time)+'.',name(r),targetFor(r),rowKey(r))}
 if(remainingMeals)push('meal',morning?30:evening?46:49,morning?'Your meals are planned for today.':'Your daily meal log is ready to review.',remainingMeals+' planned '+(remainingMeals===1?'meal':'meals')+' not logged',{date,source:'meal'},date);
 const activeGoal=weeklyGoal&&Number.isInteger(weeklyGoal.target)&&weeklyGoal.target>0&&weeklyGoal.target<=7&&Number.isInteger(weeklyGoal.finished)&&weeklyGoal.finished>=0&&weeklyGoal.finished<=7?weeklyGoal:null;
 let progress='';
 if(status==='finished')progress='Today’s training is checked off.';
 else if(status==='rest')progress='Rest day recorded.';
 else if(plannedRest)progress='Planned rest day.';
 else if(status==='activity')progress='Today’s activity is recorded.';
 const checkedHabits=habits.filter(r=>r.date===date&&r.completed).length,checkedTasks=tasks.filter(r=>r.date===date&&r.completed).length;
 if(!progress&&checkedHabits+checkedTasks)progress=[checkedTasks?checkedTasks+' '+(checkedTasks===1?'to-do':'to-dos')+' completed':'',checkedHabits?checkedHabits+' '+(checkedHabits===1?'habit':'habits')+' checked off':''].filter(Boolean).join(' · ');
 if(activeGoal){const g=activeGoal.finished+'/'+activeGoal.target+' weekly workouts completed';progress=progress?progress+' · '+g:g}
 candidates.sort((a,b)=>b.score-a.score);
 let best=candidates[0];
 if(!best&&status==='finished')best={kind:'workout',headline:'Training is checked off. Nice work today!',detail:'',target:{date,source:'workout'}};
 else if(!best&&(plannedRest||status==='rest'))best={kind:'workout',headline:'Today is set aside for rest. Enjoy the reset.',detail:'',target:{date,source:'workout'}};
 else if(!best&&status==='activity')best={kind:'workout',headline:'Your activity is recorded for today.',detail:'',target:{date,source:'workout'}};
 else if(!best&&logged+checkedTasks+checkedHabits>0)best={kind:'',headline:'You’re making progress today.',detail:'',target:null};
 else if(!best&&(leftTasks.length||leftHabits.length||posted||remainingMeals))best={kind:'',headline:'Your reminders are set aside for now.',detail:'',target:null};
 else if(!best)best={kind:'',headline:morning?'A fresh start. What would you like to do today?':evening?'Take a moment to get ready for tomorrow.':'Make the rest of today count.',detail:'',target:null};
 const {headline,kind,detail,target}=best;
 // Keep actions bound to the exact current occurrence, independent of inbox preferences or read state.
 const focusRow=['task','habit'].includes(kind)?(kind==='task'?leftTasks:leftHabits).find(r=>rowKey(r)===best.key):null;
 const focusNotice=focusRow?{id:id(kind,rowKey(focusRow)),kind,title:name(focusRow),detail:best.detail,target:targetFor(focusRow),preview:!due(focusRow),token:id('focus',JSON.stringify([kind,rowKey(focusRow),name(focusRow),focusRow.item.time,focusRow.item.priority,focusRow.listName,targetFor(focusRow),due(focusRow)]))}:null;
 const nextTarget=next?{kind:next.kind,target:targetFor(next.row),token:id('next',JSON.stringify([next.kind,rowKey(next.row),name(next.row),next.row.item.time,targetFor(next.row)]))}:null;
 const nextText=next&&!(best.kind===next.kind&&best.target?.id===next.row.item.id&&best.target?.date===next.row.date)?'Next at '+timeLabel(next.row.item.time)+' · '+name(next.row):'';
 // Do not duplicate the same accomplishment in the headline and the supporting progress line.
 if((status==='finished'&&headline.includes('checked off'))||((plannedRest||status==='rest')&&headline.includes('set aside for rest'))||(status==='activity'&&headline.includes('activity is recorded')))progress=activeGoal?activeGoal.finished+'/'+activeGoal.target+' weekly workouts completed':'';
 const bits=[];if(leftTasks.length)bits.push(leftTasks.length+' to-do'+(leftTasks.length===1?'':'s')+' left');if(leftHabits.length)bits.push(leftHabits.length+' habit'+(leftHabits.length===1?'':'s')+' left');if(logged)bits.push(logged+' meal'+(logged===1?'':'s')+' logged');else if(remainingMeals)bits.push(remainingMeals+' meal'+(remainingMeals===1?'':'s')+' planned');
 // Evening recap and next-day outlook are calculated from the authenticated planner only.
 // Never treat an unlogged meal, future habit, or absent workout as a failure.
 let eveningReview=null,middayReview=null;
 if(!morning){
  const rowId=r=>(r.source||'todo')+'|'+(r.key||r.item?.id||'')+'|'+r.date;
  const doneTasks=new Set([...tasks,...completedTasks].filter(r=>r?.item&&r.date===date&&r.completed&&!r.missed).map(rowId)).size;
  const doneHabits=new Set(habits.filter(r=>r?.item&&r.date===date&&r.completed&&!r.missed).map(rowId)).size;
  const recap=[];
  if(status==='finished')recap.push('Workout finished');
  else if(status==='rest')recap.push('Rest day recorded');
  else if(status==='activity')recap.push('Activity recorded');
  else if(status==='progress'&&Number.isInteger(workout.done)&&workout.done>0&&Number.isInteger(workout.total)&&workout.total>=workout.done)recap.push(workout.done+'/'+workout.total+' workout sets checked');
  if(doneTasks)recap.push(doneTasks+' '+(doneTasks===1?'to-do':'to-dos')+' checked off');
  if(doneHabits)recap.push(doneHabits+' '+(doneHabits===1?'habit':'habits')+' checked off');
  if(logged)recap.push(logged+' '+(logged===1?'meal':'meals')+' logged');
  const review=recap.join(' · ')||'No completed items recorded for today yet.';
  if(!evening)middayReview=review;
  if(evening){
  const d=new Date(date+'T12:00:00Z');let nextDate='';
  if(Number.isFinite(d.getTime())){d.setUTCDate(d.getUTCDate()+1);nextDate=d.toISOString().slice(0,10)}
  let outlook=null;
  if(nextDate&&tomorrow?.date===nextDate){
   const tw=tomorrow.workout||{},parts=[],links=[];
   const rows=(values)=>Array.isArray(values)?values.filter(r=>r?.item&&r.date===nextDate&&!r.completed&&!r.missed):[];
   const t=rows(tomorrow.tasks),h=rows(tomorrow.habits);
   const mealCount=Array.isArray(tomorrow.meals)?tomorrow.meals.filter(m=>m?.name&&m.status!=='eaten').length:0;
   if(tomorrow.plannedRest||tw.status==='rest'){parts.push('Rest day planned');links.push({kind:'workout',label:'Training'})}
   else if(tw.status==='planned'&&Number(tw.count)>0){parts.push(String(tw.title||'Workout planned').trim().slice(0,90)||'Workout planned');links.push({kind:'workout',label:'Training'})}
   else if(tw.status==='activity'){parts.push(String(tw.title||'Activity planned').trim().slice(0,90)||'Activity planned');links.push({kind:'workout',label:'Training'})}
   else if(tw.status==='progress'||tw.status==='finished'){parts.push('Training record exists');links.push({kind:'workout',label:'Training'})}
   if(t.length){parts.push(t.length+' '+(t.length===1?'to-do':'to-dos'));links.push({kind:'task',label:'Tasks'})}
   if(h.length){parts.push(h.length+' '+(h.length===1?'habit':'habits'));links.push({kind:'habit',label:'Habits'})}
   if(mealCount){parts.push(mealCount+' '+(mealCount===1?'meal':'meals')+' planned');links.push({kind:'meal',label:'Meals'})}
   const timed=[...t,...h].filter(r=>timeLabel(r.item.time)).sort((a,b)=>minutes(a.item.time)-minutes(b.item.time))[0];
   outlook={date:nextDate,summary:parts.join(' · ')||'Nothing on the planner yet.',first:timed?'First timed item: '+timeLabel(timed.item.time)+' · '+name(timed):'',links};
  }
  eveningReview={recap:review,outlook,priority:best.score>=74};
  }
 }
 // Local observations compare only completed calendar days and actual recorded outcomes.
 // They are about record coverage and goal attainment, not a grade of the user's health.
 const allowed=selected.size?selected:new Set(['fitness','nutrition','life','health']);
 const observations=[],period='Past 7 days · through yesterday';
 const dayStamp=Date.parse(date+'T00:00:00Z'),byDate=new Map();
 if(Number.isFinite(dayStamp)&&Array.isArray(history)){
  for(const r of history){if(!r||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))continue;const d=Date.parse(r.date+'T00:00:00Z');if(d<dayStamp&&d>=dayStamp-28*86400000&&new Date(d).toISOString().slice(0,10)===r.date&&!byDate.has(r.date))byDate.set(r.date,r)}
 }
 const recent=[],prior=[];
 for(const r of byDate.values()){const t=Date.parse(r.date+'T00:00:00Z');if(t>=dayStamp-14*86400000)(t>=dayStamp-7*86400000?recent:prior).push(r)}
 const count=(rows,fn)=>rows.filter(fn).length;
 const integer=(n,min=0,max=100000)=>Number.isInteger(n)&&n>=min&&n<=max;
 const plural=(n,word)=>n+' '+word+(n===1?'':'s');
 const addInsight=(kind,title,text,range=period)=>observations.push({kind,title,text,period:range});
 const compare=(n,b)=>b>0?(n===b?' — the same count as the prior 7 days.':', compared with '+b+' in the prior 7 days.') :'.';
 if(allowed.has('fitness')){
  const n=count(recent,r=>r.workoutFinished===true),b=count(prior,r=>r.workoutFinished===true);
  if(n>=2) addInsight('fitness','Training consistency',plural(n,'finished workout')+' recorded'+compare(n,b));
  else if(activeGoal&&activeGoal.finished>=activeGoal.target) addInsight('fitness','Workout goal met',activeGoal.finished+' of '+activeGoal.target+' finished workouts recorded. Your weekly goal is met.','This week · Mon–Sun');
  else if(n===1) addInsight('fitness','Training record','One finished workout recorded. Review your sessions to see your progress.');
 }
 if(allowed.has('nutrition')){
  const n=count(recent,r=>integer(r.mealsLogged,1)),b=count(prior,r=>integer(r.mealsLogged,1));
  if(n>0)addInsight('nutrition','Meal logging pattern','Meal entries logged on '+plural(n,'day')+' out of 7'+(b>0?(n===b?' — matching the prior 7 days.':', compared with '+b+' in the prior 7 days.') :'.'));
 }
 if(allowed.has('life')){
  const outcomes=recent.filter(r=>integer(r.habitTotal,1)&&integer(r.habitDone)&&integer(r.habitMissed)&&r.habitDone+r.habitMissed<=r.habitTotal&&r.habitDone+r.habitMissed>0);
  const goal=integer(goals?.habitPercent,1,100)?goals.habitPercent:null,met=goal?count(outcomes,r=>100*r.habitDone>=goal*r.habitTotal):0;
  const habits=new Map();
  for(const r of recent){const seenHabits=new Set();for(const h of Array.isArray(r.checkedHabits)?r.checkedHabits:[]){if(!h||typeof h.id!=='string'||!h.id||seenHabits.has(h.id)||typeof h.name!=='string'||!h.name.trim())continue;seenHabits.add(h.id);const old=habits.get(h.id);habits.set(h.id,{name:h.name.trim().slice(0,100),count:(old?.count||0)+1})}}
  const habitual=[...habits.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))[0];
  const done=recent.reduce((n,r)=>n+(integer(r.tasksDone)?r.tasksDone:0),0);
  if(goal&&outcomes.length>=2&&met>0)addInsight('life','Habit goal progress','Your '+goal+'% habit check-off goal was met on '+met+' of '+outcomes.length+' days with recorded habit outcomes.');
  else if(habitual&&habitual.count>=2)addInsight('life','A routine taking shape',habitual.name+' was checked off on '+plural(habitual.count,'day')+' in your recent records.');
  else if(done>0)addInsight('life','To-do progress',plural(done,'dated item')+(done===1?' is':' are')+' checked off.');
  else if(habitual)addInsight('life','Habit check-in',habitual.name+' has a recorded check-in.');
 }
 if(allowed.has('health')){
  const stepGoal=integer(goals?.steps,1,100000)?goals.steps:null,stepDays=recent.filter(r=>Number.isFinite(r.steps)&&r.steps>=0),met=stepGoal?count(stepDays,r=>r.steps>=stepGoal):0;
  const checkins=count(recent,r=>r.checkin===true);
  if(stepGoal&&stepDays.length>=2&&met>0)addInsight('health','Activity goal progress','Your step goal was met on '+met+' of '+stepDays.length+' days with recorded steps.');
  else if(checkins>0)addInsight('health','Wellness check-in pattern',plural(checkins,'day')+' with a recorded wellness check-in. Review your notes and trends in Health & Wellness.');
 }
 // Four equally sized, closed rolling weeks (oldest first). No historical
 // goal versions are implied: any comparison is against the current target.
 // The chart counts records, never assumes that missing records are failures.
 const weeks=Array.from({length:4},()=>[]),longRows=[],recordedAreas=new Map();
 for(const r of byDate.values()){const days=Math.round((dayStamp-Date.parse(r.date+'T00:00:00Z'))/86400000);if(days>=1&&days<=28)weeks[3-Math.floor((days-1)/7)].push(r)}
 const weeksCount=fn=>weeks.map(w=>count(w,fn));
 const all=[...byDate.values()];
 const sum=values=>values.reduce((a,b)=>a+b,0);
 const habitRecorded=r=>integer(r.habitTotal,1)&&integer(r.habitDone)&&integer(r.habitMissed)&&r.habitDone+r.habitMissed<=r.habitTotal&&r.habitDone+r.habitMissed>0;
 const stepRecorded=r=>Number.isFinite(r.steps)&&r.steps>=0&&r.steps<=100000;
 const longRow=(kind,title,metric,fn,detail,action,label)=>{
  const values=weeksCount(fn),total=sum(values);if(total<2)return;
  for(const r of all)if(fn(r)){if(!recordedAreas.has(r.date))recordedAreas.set(r.date,new Set());recordedAreas.get(r.date).add(kind)}
  longRows.push({kind,title,metric,values,total,detail,action,label,token:id('tip','four-week|'+kind+'|'+action+'|'+values.join(',')+'|'+detail)});
 };
 if(allowed.has('fitness')){
  const fn=r=>r.workoutFinished===true,values=weeksCount(fn),target=integer(goals?.weeklyWorkouts,1,7)?goals.weeklyWorkouts:activeGoal?.target;
  const met=target?values.filter(v=>v>=target).length:0;
  const detail=target?'Current goal: '+target+'/week. '+met+' of these 7-day periods have that many finished workouts recorded. '+(values[3]>=target?'Review what worked for your recent schedule.':'Review the upcoming training schedule against your goal, including planned rest.'):'Review your workout history to see which schedule has worked for you.';
  longRow('fitness','Fitness','Finished workouts',fn,detail,'fitness','Review training');
 }
 if(allowed.has('nutrition')){
  const fn=r=>integer(r.mealsLogged,1),gaps=count(all,r=>r.mealsSaved===true&&!fn(r));
  const detail=gaps?plural(gaps,'day')+' with saved meals but no meal logs. Review the log and adjust your planning if useful.':'Review the meals you’ve recorded when planning the next week.';
  longRow('nutrition','Nutrition','Days with meal logs',fn,detail,'meals','Open meal log');
 }
 if(allowed.has('life')){
  const resolved=all.filter(r=>habitRecorded(r)&&r.habitDone+r.habitMissed===r.habitTotal);
  const target=integer(goals?.habitPercent,1,100)?goals.habitPercent:null;
  const met=target?count(resolved,r=>100*r.habitDone>=target*r.habitTotal):0;
  const detail=target&&resolved.length>=2?'Compared with your current '+target+'% habit goal: '+met+' of '+resolved.length+' fully marked days reached it. '+(met===resolved.length?'Keep the routines that worked for you.':'Consider simplifying or rescheduling the routines that are hard to fit.'):'Review your habit schedule to keep track of the routines that matter to you.';
  if(sum(weeksCount(habitRecorded))>=2)longRow('life','Life','Days with habit check-ins',habitRecorded,detail,'habits','Review habits');
  else longRow('life','Life','Days with completed to-dos',r=>integer(r.tasksDone,1),'Review your tasks to see what you can carry into your next week.','life','Review tasks');
 }
 if(allowed.has('health')){
  const stepDays=all.filter(stepRecorded),stepTarget=integer(goals?.steps,1,100000)?goals.steps:null;
  const met=stepTarget?count(stepDays,r=>r.steps>=stepTarget):0;
  if(stepDays.length>=2)longRow('health','Health & wellness','Days with step readings',stepRecorded,stepTarget?'Your current step goal was reached on '+met+' of '+stepDays.length+' days with recorded steps. Review the activity trend.':'Review the available activity readings and their coverage.','health','View activity');
  else longRow('health','Health & wellness','Days with wellness check-ins',r=>r.checkin===true,'Review your recorded check-ins for patterns you want to discuss or track.','health','View wellness');
 }
 let milestone=null;
 if(Number.isFinite(dayStamp)&&typeof goals?.milestone==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(goals.milestone)){
  const end=Date.parse(goals.milestone+'T00:00:00Z'),days=Math.round((end-dayStamp)/86400000);
  if(Number.isFinite(end)&&new Date(end).toISOString().slice(0,10)===goals.milestone&&days>=0&&days<=3660)milestone={days,date:goals.milestone,token:id('tip','four-week|milestone|'+goals.milestone)};
 }
 const overlap=[...recordedAreas.values()].filter(kinds=>kinds.size>=2).length;
 const longReview=longRows.length||milestone?{rows:longRows,multi:overlap>=2?overlap:null,milestone}:null;
 // Rotate across selected areas once per calendar day, not on each refresh.
 const offset=observations.length&&Number.isFinite(dayStamp)?((Math.floor(dayStamp/86400000)%observations.length)+observations.length)%observations.length:0;
 const insights=observations.slice(offset).concat(observations.slice(0,offset));
 // One optional, relevant next step. This is not a notification and never writes.
 // Timed commitments remain real regardless of focus; flexible suggestions
 // honor selected areas and are reevaluated from current records on every tap.
 let recommendation=null;
 const suggest=(k,key,description,label,t)=>{
  recommendation={token:id('tip',phase+'|'+k+'|'+key),kind:k,text:description,label,target:t};
 };
 if(!quietNow&&dailyReady&&status!=='progress'){
  if(nextText&&next&&minutes(next.row.item.time)-time<=120){
   const r=next.row;
   suggest(next.kind,rowKey(r),nextText,next.kind==='habit'?'View habit':'View item',targetFor(r));
  }else{
   const focused=k=>!selected.size||selected.has(k);
   const choices=setupChoices&&typeof setupChoices==='object'?setupChoices:{};
   const wellness=Array.isArray(choices.wellness)?choices.wellness:[];
   const checkinWanted=selected.has('health')&&wellness.some(x=>['sleep','energy','mood','recovery'].includes(x));
   const availableWorkout=candidates.find(x=>x.kind==='workout'&&x.target?.date===date);
   const availableMeal=candidates.find(x=>x.kind==='meal');
   const availableHabit=candidates.find(x=>x.kind==='habit'&&x.target?.date===date&&x.target?.source==='todo');
   const stepsMet=focused('health')&&Number.isInteger(goals?.steps)&&goals.steps>0&&goals.steps<=100000&&Number.isFinite(todayWellness?.steps)&&todayWellness.steps>=goals.steps&&todayWellness.steps>=0;
   const priorities=morning?['workout','checkin','meal','habit','activity']:evening?['checkin','activity']:['meal','habit','workout','checkin','activity'];
   for(const k of priorities){
    if(k===best.kind)continue;
    if(k==='workout'&&focused('fitness')&&availableWorkout&&posted){
     const goalText=activeGoal&&activeGoal.finished<activeGoal.target?' · '+activeGoal.finished+'/'+activeGoal.target+' workouts this week':'';
     suggest(k,date,'Today’s training · '+workoutTitle+goalText,'Preview workout',{date,source:'workout'});break;
    }
    if(k==='meal'&&focused('nutrition')&&availableMeal&&remainingMeals){
     const records=meals.filter(m=>m?.name&&m.status!=='eaten'),slot=morning?'breakfast':'lunch';
     const matches=records.filter(m=>String(m.slot||m.type||'').trim().toLowerCase()===slot);
     const chosen=matches.length===1?matches[0]:records.length===1&&remainingMeals===1?records[0]:null;
     suggest(k,date,chosen?'Planned meal · '+String(chosen.name).trim().slice(0,120):remainingMeals+' planned '+(remainingMeals===1?'meal':'meals')+' available to review','View meals',{date,source:'meal'});break;
    }
    if(k==='habit'&&focused('life')&&availableHabit&&best.kind!=='task'){
     suggest(k,availableHabit.key,'Your routine · '+availableHabit.detail,'View habit',availableHabit.target);break;
    }
    if(k==='checkin'&&checkinWanted&&todayWellness?.checkin===false){
     suggest(k,date,'A quick wellness check-in can help you keep track of how you feel.','Check in',{date,source:'checkin'});break;
    }
    if(k==='activity'&&stepsMet){
     suggest(k,date,'Your recorded steps have reached today’s goal.','View activity',{date,source:'activity'});break;
    }
   }
   // A genuinely blank nutrition-focused day offers a starting point only
   // when the user explicitly selected meal logging during setup.
   if(!recommendation&&!evening&&!best.kind&&!logged&&!remainingMeals&&selected.has('nutrition')&&Array.isArray(choices.planning)&&choices.planning.includes('daily')){
    suggest('meal',date,'Start with your first meal log whenever you’re ready.','Open daily log',{date,source:'meal'});
   }
  }
 }
 // Scheduled results are private server drafts, not posted planner records.
 let automationOpportunity=null;
 const a=automation?.summary;
 if(!quietNow&&dailyReady&&status!=='progress'&&a&&Array.isArray(a.enabled)&&Array.isArray(a.ready)){
  const ready=a.ready.filter(r=>a.enabled.includes(r.kind)&&automation.checkedDay===date&&(
   r.kind==='focus'&&r.date===date||
   r.kind==='workout'&&r.date===date&&!automation.blockedWorkout&&!posted&&!plannedRest&&!['finished','rest','activity'].includes(status)||
   r.kind==='meals'&&r.date>=date&&r.date<=new Date(Date.parse(date+'T00:00:00Z')+7*86400000).toISOString().slice(0,10)
  ));
  if(ready.length){
   const names=ready.map(r=>({workout:'Workout draft',meals:'Meal plan draft',focus:'Scheduled focus'})[r.kind]);
   automationOpportunity={kind:'ready',token:id('tip','auto|'+a.revision+'|'+ready.map(r=>r.kind+r.date).join('|')),text:names.join(' · ')+' ready',label:ready.length===1&&ready[0].kind==='focus'?'View daily focus':'Review results'};
  }else if(a.revision===0&&!a.enabled.length&&!automation.dismissed&&!nextText&&(!best.score||best.score<74)&&!recommendation){
   const choices=setupChoices||{};
   let tip='';
   if(activeGoal&&activeGoal.finished<activeGoal.target&&(!selected.size||selected.has('fitness'))&&!posted&&!plannedRest&&!automation.blockedWorkout&&!['finished','rest','activity'].includes(status))
    tip='Schedule workout drafts for your '+activeGoal.target+'-workout weekly goal.';
   else if(selected.has('nutrition')&&Array.isArray(choices.planning)&&choices.planning.includes('weekly'))
    tip='Get a weekly meal plan draft on your preferred day.';
   if(tip)automationOpportunity={kind:'setup',token:id('tip','auto-setup|'+a.revision),text:tip,label:'Set up schedules'};
  }
 }
 return {date,phase,headline,kind,detail,target,focusNotice,next:nextText,nextTarget,recommendation,automationOpportunity,progress,middayReview,eveningReview,insights,longReview,quietNow,waitUntil:dailyReady?'':timeLabel(prefs.dailyStart),allDisabled:!prefs.workouts&&!prefs.tasks&&!prefs.habits&&!prefs.meals,summary:bits.join(' · '),notices:notices.slice(0,100),upcomingNotices,overflow:Math.max(0,notices.length-100)};
}
export function validNoticeState(value){
 const date=typeof value?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)?value.date:'';
 if(!date)return {date:'',ids:[]};
 const ids=Array.isArray(value.ids)?[...new Set(value.ids.filter(x=>typeof x==='string'&&/^(workout|task|habit|meal):\d{4}-\d{2}-\d{2}:[0-9a-f]{16}$/.test(x)&&x.split(':')[1]===date))].slice(0,200):[];
 return {date,ids};
}
export function readNotices(storage,uid){try{return validNoticeState(JSON.parse(storage.getItem('basecamp.notices.v1:'+uid)||'null'))}catch{return {date:'',ids:[]}}}
export function saveNotices(storage,uid,value){
 const next=validNoticeState(value),old=readNotices(storage,uid);
 if(!next.date||!Array.isArray(value.ids)||value.ids.length>200)return old;
 if(old.date>next.date)return old;
 if(old.date===next.date)next.ids=[...new Set([...old.ids,...next.ids])].slice(-200);
 storage.setItem('basecamp.notices.v1:'+uid,JSON.stringify(next));return next;
}
// Device-only opaque snooze receipts. No meal, task, habit or workout content is persisted.
export function validSnoozes(value,now=Date.now()){
 const date=typeof value?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)?value.date:'';
 if(!date)return {date:'',entries:[]};
 const byId=new Map();for(const row of Array.isArray(value.entries)?value.entries.slice(0,200):[]){
  if(!row||typeof row.id!=='string'||!/^(workout|task|habit|meal):\d{4}-\d{2}-\d{2}:[0-9a-f]{16}$/.test(row.id)||row.id.split(':')[1]!==date||!Number.isSafeInteger(row.until)||row.until<=now||row.until>now+3600000)continue;
  byId.set(row.id,{id:row.id,until:row.until});
 }
 return {date,entries:[...byId.values()].slice(-100)};
}
export function readSnoozes(storage,uid,now=Date.now()){try{return validSnoozes(JSON.parse(storage.getItem('basecamp.noticeSnoozes.v1:'+uid)||'null'),now)}catch{return {date:'',entries:[]}}}
export function setNoticeSnooze(storage,uid,date,id,minutes,now=Date.now()){
 const prior=readSnoozes(storage,uid,now);
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof id!=='string'||!/^(workout|task|habit|meal):\d{4}-\d{2}-\d{2}:[0-9a-f]{16}$/.test(id)||id.split(':')[1]!==date||![0,60].includes(minutes)||prior.date>date)return prior;
 const entries=prior.date===date?prior.entries.filter(x=>x.id!==id):[];
 if(minutes)entries.push({id,until:now+minutes*60000});
 const next={date,entries:entries.slice(-100)};storage.setItem('basecamp.noticeSnoozes.v1:'+uid,JSON.stringify(next));return next;
}
// Explicit actions act only on the still-current due record. Nothing is inferred,
// and no private target identifiers or titles are sent to the notices bridge.
export function noticeAction(notice){
 if(notice.kind==='workout')return {label:notice.title==='Continue your workout'?'Continue':'Start workout',verb:'startWorkout'};
 if(notice.kind==='habit')return {label:'Done',verb:'checkHabit'};
 if(notice.kind==='meal')return notice.target?.key&&notice.target?.slot?{label:'Log meal',verb:'logMeal'}:{label:'View meals',verb:'openMeals'};
 if(notice.target?.source==='grocery')return {label:'Purchased',verb:'purchase'};
 if(notice.target?.source==='custom')return {label:'Complete',verb:'completeList'};
 return {label:'Complete',verb:'completeTask'};
}
export function resolveNoticeAction(model,notice){
 const live=[...model.notices,...(model.upcomingNotices||[])].find(n=>n.id===notice.id);
 if(!live||live.kind!==notice.kind||!!live.preview!==!!notice.preview||live.title!==notice.title||live.detail!==notice.detail||JSON.stringify(live.target)!==JSON.stringify(notice.target))return null;
 return live;
}
// Installed inside the isolated editor; private text never crosses the bridge.
export function installBriefing(build,normalize,withPreferences,actionFor=noticeAction,resolve=resolveNoticeAction){
 const renderedHome=new WeakMap(),renderedWidgets=new WeakMap();
 let read={date:'',ids:[]},snoozes={date:'',entries:[]},sender=null,lastSignature='',unreadOnly=false,ai={date:'',phase:'',status:'available',text:''},automation={checkedAt:0,summary:null,dismissed:false};
 function current(){
  const date=localDate(),now=new Date(),log=homeWorkoutFor(state,date),stats=homeWorkoutStats(log);
  const goals=typeof readGoals==='function'?readGoals(state.goals):{},weeklyGoal=goals.weeklyWorkouts&&typeof homeWeek==='function'?{target:goals.weeklyWorkouts,finished:homeWeek(state,date).filter(d=>d.date<=date&&d.status==='finished').length}:null;
  const tasks=scopedTodoOccurrences(state,date,'today').filter(r=>r.item.type!=='habit');
  const setupChoices=state.preferences?.basecampSetup?.choices,focus=setupChoices?.focus;
  const areas=new Set(Array.isArray(focus)?focus.filter(k=>['fitness','nutrition','life','health'].includes(k)):[]),uses=k=>!areas.size||areas.has(k);
  const completed=uses('life')||now.getHours()>=12?scopedTodoOccurrences(state,date,'completed').filter(r=>r?.item&&r.item.type!=='habit'&&r.completed&&!r.missed):[];
  const taskCounts=new Map(),taskKeys=new Set(),mealCounts=new Map(),mealSavedDates=new Set(),steps=new Map(),history=[];
  const todayWellness=uses('health')?{}:null;
  if(todayWellness&&typeof b5310ReadCheckin==='function')todayWellness.checkin=Object.keys(b5310ReadCheckin(date)||{}).length>0;
  const start=Date.parse(date+'T00:00:00Z'),historyDates=new Set(Array.from({length:28},(_,i)=>new Date(start-(i+1)*86400000).toISOString().slice(0,10)));
  if(uses('life'))for(const r of completed){if(!historyDates.has(r.date))continue;const key=r.date+'|'+(r.source||'todo')+'|'+(r.key||r.item.id);if(taskKeys.has(key))continue;taskKeys.add(key);taskCounts.set(r.date,(taskCounts.get(r.date)||0)+1)}
  if(uses('nutrition'))for(const [key,m] of Object.entries(state.mealEntries||{})){const d=key.slice(0,10);if(historyDates.has(d)&&key[10]==='|'&&m?.name){mealSavedDates.add(d);if(m.status==='eaten')mealCounts.set(d,(mealCounts.get(d)||0)+1)}}
  if(uses('health')&&typeof healthRows==='function')for(const r of healthRows(state.healthSnapshot,'steps')){if(historyDates.has(r.date))steps.set(r.date,r.value);else if(r.date===date&&todayWellness&&Number.isFinite(r.value)&&r.value>=0)todayWellness.steps=r.value}
  for(const d of historyDates){
   const r={date:d};
   if(uses('fitness'))r.workoutFinished=homeWorkoutStats(homeWorkoutFor(state,d)).status==='finished';
   if(uses('nutrition')){r.mealsLogged=mealCounts.get(d)||0;r.mealsSaved=mealSavedDates.has(d)}
   if(uses('life')){const hs=habitTrackerRows(state,d,'').filter(x=>x.date===d&&x.item);r.habitTotal=hs.length;r.habitDone=hs.filter(x=>x.completed&&!x.missed).length;r.habitMissed=hs.filter(x=>x.missed&&!x.completed).length;r.checkedHabits=hs.filter(x=>x.completed&&!x.missed).map(x=>({id:x.item.id,name:x.item.title}));r.tasksDone=taskCounts.get(d)||0}
   if(uses('health')){r.checkin=typeof b5310ReadCheckin==='function'&&Object.keys(b5310ReadCheckin(d)).length>0;if(steps.has(d))r.steps=steps.get(d)}
   history.push(r);
  }
  let tomorrow=null,completedTasks=now.getHours()>=12?completed.filter(r=>r.date===date):[];
  if(now.getHours()>=18){
   const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);const next=d.toISOString().slice(0,10),nextLog=homeWorkoutFor(state,next);
   // Completed recurring tasks may have advanced out of today's active occurrence list.
   completedTasks=completed.filter(r=>r.date===date);
   tomorrow={date:next,workout:{...homeWorkoutStats(nextLog),title:nextLog?.title},plannedRest:!!a610RestFor(state,next),tasks:scopedTodoOccurrences(state,date,'upcoming').filter(r=>r.item.type!=='habit'&&r.date===next),habits:habitTrackerRows(state,next,''),meals:mealDayEntries(state,next)};
  }
  return build({date,hour:now.getHours(),minute:now.getMinutes(),workout:{...stats,title:log?.title},plannedRest:!!a610RestFor(state,date),tasks,completedTasks,tomorrow,habits:habitTrackerRows(state,date,''),meals:mealDayEntries(state,date),preferences:state.preferences?.basecampNotifications,focus,weeklyGoal,history,goals,todayWellness,setupChoices,automation:{...automation,checkedDay:automation.checkedAt?(()=>{const d=new Date(automation.checkedAt);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')})():'',blockedWorkout:!!log||!!a610RestFor(state,date)||!!state.workoutRemovedDates?.[date]},snoozed:snoozes.date===date?snoozes.entries.filter(x=>x.until>Date.now()).map(x=>x.id):[]},normalize);
 }
 function ids(model){return read.date===model.date?new Set(read.ids):new Set()}
 function sleeping(model){return new Map(snoozes.date===model.date?snoozes.entries.filter(x=>x.until>Date.now()).map(x=>[x.id,x.until]):[])}
 function count(model){const seen=ids(model),sleep=sleeping(model);return model.notices.filter(n=>!seen.has(n.id)&&!sleep.has(n.id)).length}
 function snooze(n,minutes){const model=current(),live=resolve(model,n);if(!live||![0,60].includes(minutes)){refresh();return}const entries=[...sleeping(model)].map(([id,until])=>({id,until})).filter(x=>x.id!==live.id);if(minutes)entries.push({id:live.id,until:Date.now()+3600000});snoozes={date:model.date,entries:entries.slice(-100)};sender?.({type:'notices-snooze',date:model.date,id:live.id,minutes});refresh()}
 function badgeText(model){const n=count(model);return model.quietNow||!n?'':n>=100?'99+':n+(model.overflow?'+':'')}
 function updateBell(model){
  if(typeof document==='undefined')return;
  const button=document.getElementById('bc-notification-bell'),indicator=document.getElementById('bc-notification-count');
  if(!button||!indicator)return;
  const text=badgeText(model);indicator.textContent=text;indicator.hidden=!text;
  const label=model.quietNow?'Notifications · Quiet hours':text?'Notifications · '+text+' unread':'Notifications';
  button.setAttribute('aria-label',label);button.title=label;
 }
 function route(kind,target){if(kind==='checkin'){if(typeof b5310OpenCheckin==='function')b5310OpenCheckin();return}else if(kind==='activity'){if(typeof a81OpenHealth==='function')a81OpenHealth('today');return}if(target?.source==='grocery')openListGroceries();else if(target?.source==='custom'&&target.listId)openCustomList(target.listId);else if(kind==='workout'){if(workoutTimer.running)showTab('workouts');else{homeOpenWorkout(target?.date);if(homeWorkoutStats(homeWorkoutFor(state,localDate())).status==='progress'&&typeof bcTrainStart==='function')bcTrainStart()}}else if(kind==='task')showTab('todos','today');else if(kind==='habit'){if(target?.listId)showTab('todos',{listId:target.listId,view:'today'});else openCustomList('builtin-habits')}else if(kind==='meal')homeOpenMeals();else document.getElementById('alpha-intelligence')?.click()}
 function openNotice(n){
  const live=resolve(current(),n);if(!live){refresh();return}
  if(!live.preview){if(sleeping(current()).has(live.id))snooze(live,0);mark([live.id])}document.getElementById('bc-inbox-dialog').close();
  if(live.target?.source==='grocery')openListGroceries();
  else if(live.target?.source==='custom'&&live.target.listId)openCustomList(live.target.listId);
  else if(live.kind==='workout'){if(workoutTimer.running)showTab('workouts');else{homeOpenWorkout(live.target.date);if(live.title==='Continue your workout'&&typeof bcTrainStart==='function')bcTrainStart()}}
  else if(live.kind==='meal')route('meal');
  else if(live.kind==='habit')showTab('todos',{listId:live.target?.listId||'builtin-habits',view:'today'});
  else if(live.target?.listId)showTab('todos',{listId:live.target.listId,view:'today'});
  else route(live.kind);
  focusNoticeTarget(live.target);
 }
 function focusNoticeTarget(t){
  if(!t?.id||typeof document.querySelectorAll!=='function')return;
  const nodes=[...document.querySelectorAll('.tab-panel:not([hidden]) [data-todo-id],.tab-panel:not([hidden]) [data-dated-check],.tab-panel:not([hidden]) [data-custom-check],.tab-panel:not([hidden]) [data-home-grocery],.tab-panel:not([hidden]) .grocery-item[data-id]')];
  const node=nodes.find(n=>{const d=n.dataset;return t.source==='todo'?d.todoId===t.id&&d.todoDate===t.date:t.source==='custom'?d.customCheck===t.id||d.datedSource==='custom'&&d.datedCheck===t.id:t.source==='grocery'?d.homeGrocery===t.id||d.id===t.id||d.datedSource==='grocery'&&d.datedCheck===t.id:false});
  if(node){let p=node.closest('details');while(p){p.open=true;p=p.parentElement?.closest('details')}node.scrollIntoView?.({block:'center',behavior:'instant'});node.focus?.({preventScroll:true})}
 }
 function liveAction(model,n,home){return home?(model.focusNotice?.token===n.token?model.focusNotice:null):resolve(model,n)}
 function takeAction(n,home=false){
  const live=liveAction(current(),n,home);
  if(!live){refresh();return}
  const t=live.target||{},verb=actionFor(live).verb;
  if(verb==='startWorkout'){
   openNotice(live);if(!workoutTimer.running&&typeof bcTrainStart==='function'&&live.title!=='Continue your workout')bcTrainStart();return;
  }
  if(verb==='openMeals'){openNotice(live);return}
  if(verb==='logMeal'){
   const rec=state.mealEntries?.[t.key];if(t.date===localDate()&&t.key===t.date+'|'+t.slot&&rec?.name&&rec.name===live.title&&rec.status!=='eaten'&&typeof a71ToggleMeal==='function')a71ToggleMeal(t.date,t.slot);
  }else if(verb==='checkHabit'){
   if(state.todoItems?.[t.id]?.type==='habit'&&habitLogStatus(state,t.id,t.date)==='pending')setHabitLog(t.id,t.date,'done');
  }else if(verb==='purchase'){
   const g=state.groceries?.find(x=>x.id===t.id);if(g&&!g.checked&&g.date===t.date){g.checked=true;save(true);renderGroceries();refreshListViews();announceListCheck(g.name,'Purchased')}
  }else if(verb==='completeList'){
   const item=state.customListEntries?.[t.id];if(item&&!item.done&&item.date===t.date&&item.listId===t.listId)toggleCustomItem(t.id);
  }else if(verb==='completeTask'){
   const item=state.todoItems?.[t.id];if(item&&item.type!=='habit'&&!state.todoCompletions?.[t.id+'|'+t.date])toggleTodoCompletion(t.id,t.date);
  }
  refresh(home);
 }
 // Secondary controls are chosen for the actual record. Snooze is for reminders
 // that will become useful later, not an alternative to editing a dated list.
 function secondaryFor(n,sleep,seen){
  if(n.kind==='habit'&&n.target?.date===localDate()&&state.todoItems?.[n.target?.id]?.type==='habit')return {label:'Not done',verb:'missHabit'};
  if(sleep.has(n.id))return {label:'Now',verb:'unsnooze'};
  const t=n.target||{},item=state.todoItems?.[t.id];
  if(n.kind==='meal'){
   if(t.key&&t.slot)return {label:'View log',verb:'view'};
   return seen.has(n.id)?null:{label:'Snooze',verb:'snooze'};
  }
  if(n.kind==='workout')return n.title==='Continue your workout'||seen.has(n.id)?null:{label:'Snooze',verb:'snooze'};
  if(t.source==='grocery')return null;
  if(t.source==='custom')return {label:'Edit item',verb:'editCustom'};
  if(n.kind==='habit')return null;
  if(item?.type==='task'&&(n.preview||t.date<localDate()||!item.time))return {label:'Reschedule',verb:'reschedule'};
  return n.preview||seen.has(n.id)?null:{label:'Snooze',verb:'snooze'};
 }
 function habitExtraFor(n,sleep,seen){
  if(n.kind!=='habit'||n.preview||n.target?.date!==localDate()||state.todoItems?.[n.target?.id]?.type!=='habit')return null;
  if(sleep.has(n.id))return {label:'Now',verb:'unsnooze'};
  return seen.has(n.id)?null:{label:'Snooze',verb:'snooze'};
 }
 function takeSecondary(n,action,home=false){
  const model=current(),live=liveAction(model,n,home);if(!live){refresh();return}
  const next=[secondaryFor(live,sleeping(model),ids(model)),habitExtraFor(live,sleeping(model),ids(model))].find(x=>x?.verb===action.verb);
  if(!next||next.verb!==action.verb){refresh();return}
  const t=live.target||{};
  if(next.verb==='snooze'||next.verb==='unsnooze'){snooze(live,next.verb==='snooze'?60:0);return}
  if(next.verb==='view'){openNotice(live);return}
  if(next.verb==='missHabit'){
   if(t.date===localDate()&&state.todoItems?.[t.id]?.type==='habit'&&habitLogStatus(state,t.id,t.date)==='pending')setHabitLog(t.id,t.date,'missed');
  }else if(next.verb==='reschedule'){
   const item=state.todoItems?.[t.id];if(item?.type==='task'&&item.date===t.date&&typeof openTodoEditor==='function'){
    if(document.getElementById('bc-inbox-dialog')?.open)document.getElementById('bc-inbox-dialog').close();openTodoEditor(t.id);document.getElementById('todo-date')?.focus?.({preventScroll:true});return;
   }
  }else if(next.verb==='editCustom'){
   const item=state.customListEntries?.[t.id];if(item&&!item.done&&item.listId===t.listId&&item.date===t.date&&typeof openCustomItemEditor==='function'){
    if(document.getElementById('bc-inbox-dialog')?.open)document.getElementById('bc-inbox-dialog').close();openCustomItemEditor(t.id);return;
   }
  }
  refresh(home);
 }
 function aiBody(model){
  const state=ai.date===model.date&&ai.phase===model.phase?ai:{status:'available',text:''};
  if(state.status==='ready'&&state.text)return '<div class="bc-ai-text"><strong>'+({morning:'Morning AI note',midday:'Midday AI note',evening:'Evening AI note'}[model.phase])+'</strong><p>'+esc(state.text)+'</p><button type="button" class="home-link bc-ai-refresh" onclick="bcBriefing.refreshAI()">Refresh note</button></div>';
  const label=state.status==='access'?'Set up AI briefing':state.status==='loading'?'Preparing briefing…':state.status==='offline'?'AI briefing · Offline':state.status==='error'?'Retry AI briefing':({morning:'Morning AI briefing',midday:'Midday AI briefing',evening:'Evening AI briefing'}[model.phase]||'AI briefing');
  return '<button type="button" class="home-link bc-ai-request" onclick="bcBriefing.askAI()" '+(state.status==='loading'?'disabled aria-busy="true"':state.status==='offline'?'disabled':'')+'>'+esc(label)+'</button>';
 }
 function eveningBody(review){
  const o=review.outlook;
  return '<div class="bc-evening"><div><strong>Today’s recap</strong><p>'+esc(review.recap)+'</p></div>'+(o?'<div class="bc-evening-next"><strong>Tomorrow</strong><p>'+esc(o.summary)+'</p>'+(o.first?'<small>'+esc(o.first)+'</small>':'')+(o.links.length?'<div class="bc-evening-links">'+o.links.map(link=>'<button type="button" class="home-link" onclick="bcBriefing.visitTomorrow(\''+link.kind+'\')" aria-label="View tomorrow’s '+esc(link.label.toLowerCase())+'">'+esc(link.label)+' →</button>').join('')+'</div>':'')+'</div>':'')+'</div>';
 }
 let insightsExpanded=false,reviewExpanded=false;
 function insightRow(item){
  return '<div class="bc-insight-row"><div><strong>'+esc(item.title)+'</strong><p>'+esc(item.text)+'</p><small>'+esc(item.period)+'</small></div><button type="button" class="home-link" onclick="bcBriefing.visitInsight(\''+item.kind+'\')" aria-label="View '+esc(item.kind==='health'?'Health and Wellness':item.kind)+' progress">View →</button></div>';
 }
 function longReviewBody(review){
  if(!review)return '';
  const chart=row=>'<div class="bc-review-bars" role="img" aria-label="'+esc(row.metric+' across four 7-day periods, oldest to newest: '+row.values.join(', '))+'">'+row.values.map(value=>'<div class="bc-review-bar" aria-hidden="true"><span>'+value+'</span><i aria-hidden="true" style="--bar:'+Math.round(value/7*100)+'%"></i></div>').join('')+'</div>';
  const rows=review.rows.map(row=>'<section class="bc-review-row"><div class="bc-review-heading"><strong>'+esc(row.title)+'</strong><span>'+row.total+' · '+esc(row.metric)+'</span></div>'+chart(row)+'<p>'+esc(row.detail)+'</p><button type="button" class="home-link" onclick="bcBriefing.visitLongReview(\''+row.token+'\')">'+esc(row.label)+' →</button></section>').join('');
  const multi=review.multi?'<p class="bc-review-context">Records overlap in two or more tracked areas on '+review.multi+' days.</p>':'';
  const milestone=review.milestone?'<div class="bc-review-milestone"><span>'+esc(review.milestone.days===0?'Your milestone is today':review.milestone.days+' '+(review.milestone.days===1?'day':'days')+' to your milestone')+'</span><button type="button" class="home-link" onclick="bcBriefing.visitLongReview(\''+review.milestone.token+'\')">View goals →</button></div>':'';
  return '<details class="bc-insight-more bc-long-review" '+(reviewExpanded?'open':'')+' ontoggle="if(this.isConnected)bcBriefing.setReviewExpanded(this.open)"><summary>4-week review</summary><div class="bc-review-body">'+(review.rows.length?'<div class="bc-review-period"><span>Past 28 days · through yesterday</span><small>Oldest 7 days → newest 7 days</small></div>':'')+milestone+multi+rows+'</div></details>';
 }
 function visitLongReview(token){
  if(typeof token!=='string')return;
  const review=current().longReview;if(!review)return;
  if(review.milestone?.token===token){openProgress('goals');return}
  const row=review.rows.find(r=>r.token===token);if(!row)return;
  if(row.action==='meals')homeOpenMeals();
  else if(row.action==='habits')openCustomList('builtin-habits');
  else if(['fitness','life','health'].includes(row.action))openProgress(row.action);
 }
 function insightsBody(model){
  const rows=model.insights||[];if(!rows.length&&!model.longReview)return '';
  return '<section class="bc-personal-insights" aria-label="Personal insights">'+(rows.length?insightRow(rows[0]):'')+(rows.length>1?'<details class="bc-insight-more" '+(insightsExpanded?'open':'')+' ontoggle="bcBriefing.setInsightsExpanded(this.open)"><summary>More insights ('+(rows.length-1)+')</summary>'+rows.slice(1).map(insightRow).join('')+'</details>':'')+longReviewBody(model.longReview)+'</section>';
 }
 function visitInsight(kind){if(!['fitness','nutrition','life','health'].includes(kind)||!current().insights.some(r=>r.kind===kind))return;openProgress(kind)}
 function recommendationBody(model){
  const tip=model.recommendation;
  if(!tip)return '';
  return '<div class="bc-next-step"><span>'+esc(tip.text)+'</span><button type="button" class="home-link" onclick="bcBriefing.visitRecommendation(\''+tip.token+'\')">'+esc(tip.label)+' →</button></div>';
 }
 function visitRecommendation(token){
  if(typeof token!=='string')return;
  const tip=current().recommendation;
  if(!tip||tip.token!==token)return;
  route(tip.kind,tip.target);focusNoticeTarget(tip.target);
 }
 function automationBody(model){
  const tip=model.automationOpportunity;if(!tip)return '';
  return '<div class="bc-next-step"><span>'+esc(tip.text)+'</span><div class="bc-automation-actions"><button type="button" class="home-link" onclick="bcBriefing.visitAutomation(\''+tip.token+'\')">'+esc(tip.label)+' →</button>'+(tip.kind==='setup'?'<button type="button" class="home-link" onclick="bcBriefing.dismissAutomation(\''+tip.token+'\')">Not now</button>':'')+'</div></div>';
 }
 function visitAutomation(token){if(current().automationOpportunity?.token===token)sender?.({type:'automations-open'})}
 function dismissAutomation(token){const tip=current().automationOpportunity;if(tip?.kind==='setup'&&tip.token===token){automation.dismissed=true;sender?.({type:'automation-tip-dismiss'});refresh(true)}}
 function visitTarget(kind,target){
  if(kind==='task'&&target?.source==='todo'&&target.listId)showTab('todos',{listId:target.listId,view:'today'});
  else route(kind,target);
  focusNoticeTarget(target);
 }
 function focusActions(model,label){
  const n=model.focusNotice;
  if(!n)return '<button type="button" class="home-link bc-brief-action" onclick="bcBriefing.visit()">'+esc(label)+' →</button>';
  const modelIds=ids(model),sleep=sleeping(model),primary=actionFor(n);let secondary=secondaryFor(n,sleep,modelIds);
  if(secondary?.verb==='reschedule'&&state.todoItems?.[n.target.id]?.date!==n.target.date)secondary=null;
  const options=[primary,...(secondary&&['reschedule','editCustom','missHabit'].includes(secondary.verb)?[secondary]:[])];
  // Tokens are opaque and never include private titles or IDs in executable attributes.
  return options.map((a,i)=>'<button type="button" class="home-link bc-brief-action '+(i===0?'bc-focus-primary':'bc-focus-secondary')+'" onclick="bcBriefing.actFocus(\''+n.token+'\',\''+a.verb+'\')">'+esc(a.label)+'</button>').join('')+'<button type="button" class="home-link bc-focus-view" onclick="bcBriefing.actFocus(\''+n.token+'\',\'view\')">View →</button>';
 }
 function actFocus(token,verb){
  const model=current(),n=model.focusNotice;if(!n||n.token!==token){refresh(true);return}
  if(verb==='view'){visitTarget(n.kind,n.target);return}
  if(actionFor(n).verb===verb){takeAction(n,true);return}
  const a=secondaryFor(n,sleeping(model),ids(model));if(a?.verb===verb&&['reschedule','editCustom','missHabit'].includes(verb)&&(verb!=='reschedule'||state.todoItems?.[n.target.id]?.date===n.target.date))takeSecondary(n,a,true);
 }
 function visitNext(token){const next=current().nextTarget;if(next?.token===token)visitTarget(next.kind,next.target)}
 function focusBody(model,label){
  const n=model.focusNotice;
  const items=n?'<p class="bc-brief-detail">'+esc(n.title)+'</p><p class="bc-focus-meta">'+esc(model.detail.startsWith(n.title+' · ')?model.detail.slice(n.title.length+3):model.detail===n.title?'':model.detail)+'</p>':(model.detail?'<p class="bc-brief-detail">'+esc(model.detail)+'</p>':'');
  return '<section class="bc-focus-block"><p class="bc-brief-headline">'+esc(model.headline)+'</p>'+items+'<div class="bc-focus-actions">'+focusActions(model,label)+'</div></section>';
 }
 function nextBody(model){
  if(!model.next||!model.nextTarget)return '';
  const n=model.nextTarget;
  return '<div class="bc-brief-up-next"><div><strong>Up next</strong><p class="bc-brief-next">'+esc(model.next)+'</p></div><button type="button" class="home-link" onclick="bcBriefing.visitNext(\''+n.token+'\')">View '+(n.kind==='habit'?'habit':'to-do')+' →</button></div>';
 }
 function progressBody(model){
  const value=model.middayReview||model.progress||model.summary;if(!value)return '';
  return '<section class="bc-brief-progress-block"><strong>'+(model.middayReview||model.progress?'So far today':'Today at a glance')+'</strong><div class="bc-progress-items">'+value.split(' · ').map(item=>'<span>'+esc(item)+'</span>').join('')+'</div></section>';
 }
 function body(model){
  const label=model.target?.source==='grocery'?'View groceries':model.target?.source==='custom'?'Open list':{workout:'View workout',task:'View to-dos',habit:'View habits',meal:'View meals'}[model.kind]||'Ask Intelligence';
  const evening=model.eveningReview;
  if(evening)return (evening.priority?focusBody(model,label):'')+eveningBody(evening)+(automationBody(model)||recommendationBody(model))+'<div class="bc-brief-controls">'+aiBody(model)+'</div>'+insightsBody(model);
   return focusBody(model,label)+nextBody(model)+(automationBody(model)||recommendationBody(model))+progressBody(model)+'<div class="bc-brief-controls">'+aiBody(model)+'</div>'+insightsBody(model);
 }
 function visitTomorrow(kind){
  const o=current().eveningReview?.outlook;if(!o||!o.links.some(l=>l.kind===kind))return;
  if(kind==='workout'){if(typeof workoutTimer!=='undefined'&&workoutTimer.running){showTab('workouts');return}homeOpenWorkout(o.date)}
  else if(kind==='task')a96OpenDayTasks(o.date);
  else if(kind==='meal')a96OpenDayMeals(o.date);
  else if(kind==='habit'){openCustomList('builtin-habits');setHabitTrackerDate(o.date)}
 }

 // The same live briefing model powers full cards, compact widgets and the
 // inbox. Compact actions use existing exact-occurrence token validation.
 function phaseTitle(model){return {morning:'Morning briefing',midday:'Midday check-in',evening:'Evening recap'}[model.phase]||'Intelligence'}
 function widget(size,model=current(),layout=homeLayout){
  const prefs=layout.widgetPrefs?.['c:briefing']||{},n=model.focusNotice,label=phaseTitle(model),headline=n?n.title:model.headline;
  const meta=n?(n.preview?'Coming up':model.detail.includes('Overdue')?'Overdue':model.detail.includes('High priority')?'High priority':n.kind==='habit'?'Habit':'To-do'):'';
  const a=n?actionFor(n):null,secondary=n?secondaryFor(n,sleeping(model),ids(model)):null;
  const status=meta?'<small class="bc-intel-meta" data-urgent="'+(meta==='Overdue'||meta==='High priority')+'">'+esc(meta)+'</small>':'';
  const open='<button type="button" class="bc-intel-open" data-bc-intel-open aria-label="'+esc('Open '+label+'. '+headline+(meta?', '+meta:''))+'"><span class="bc-intel-head"><span class="bc-intel-symbol" aria-hidden="true">✦</span><span>'+esc(size==='half'?'Intelligence':label)+'</span><span aria-hidden="true">›</span></span>'+status+'<strong class="bc-intel-priority">'+esc(headline)+'</strong></button>';
  if(size==='half')return open;
  const verb=a?.verb,primary=n?'<button type="button" class="bc-intel-primary" aria-label="'+esc(a.label+': '+n.title)+'" onclick="bcBriefing.actFocus(\''+n.token+'\',\''+verb+'\')">'+esc(a.label)+'</button>':model.target?'<button type="button" class="bc-intel-primary" onclick="bcBriefing.visit()">'+esc({workout:'View workout',meal:'View meals',checkin:'Check in',activity:'View activity'}[model.kind]||'View')+'</button>':'';
  const later=n&&secondary&&['reschedule','editCustom','missHabit'].includes(secondary.verb)&&(secondary.verb!=='reschedule'||state.todoItems?.[n.target.id]?.date===n.target.date)?'<button type="button" class="bc-intel-secondary" aria-label="'+esc(secondary.label+': '+n.title)+'" onclick="bcBriefing.actFocus(\''+n.token+'\',\''+secondary.verb+'\')">'+esc(secondary.label)+'</button>':'';
  const next=model.next&&model.nextTarget?'<button type="button" class="bc-intel-next" onclick="bcBriefing.visitNext(\''+model.nextTarget.token+'\')"><small>Up next</small><strong>'+esc(model.next)+'</strong></button>':'';
  const progress=model.middayReview||model.progress||model.eveningReview?.recap||model.summary;
  const side=size==='large'&&prefs.context!==false?'<div class="bc-intel-context">'+next+(progress?'<div class="bc-intel-progress"><small>Today</small><span>'+esc(progress)+'</span></div>':'')+'</div>':'';
  return '<div class="bc-intel-main">'+open+(primary&&prefs.actions!==false?'<div class="bc-intel-actions">'+primary+(size==='large'?later:'')+'</div>':'')+'</div>'+side;
 }

 function markup(){const model=current();updateBell(model);return '<article class="home-card bc-brief-card"><div class="home-card-head"><h3><span class="bc-brief-phase">'+phaseTitle(model)+'</span></h3></div><div data-bc-brief-body>'+body(model)+'</div></article>'}
 function refresh(force=false){
  if(activeHomeDrag)return;
  const model=current(),container=document.querySelector('[data-bc-brief-body]'),heading=container?.parentElement?.querySelector('h3');
  if(heading){const phase=heading.querySelector?.('.bc-brief-phase');if(phase)phase.textContent=phaseTitle(model);else heading.textContent=phaseTitle(model)}
  if(container){const next=body(model),before=renderedHome.get(container);if(next!==before&&(force===true||!container.contains(document.activeElement))){const focused=container.contains(document.activeElement);if(container.innerHTML!==next)container.innerHTML=next;renderedHome.set(container,next);if(focused&&force===true)container.querySelector('.bc-ai-request:not(:disabled),.bc-brief-action')?.focus({preventScroll:true})}}
  // Refresh the mounted widget independently; the full card is hidden when
  // compact. Preserve a focused control until an explicit action completes.
  const compact=document.querySelector('[data-bc-intel-widget]');
  if(compact){const next=widget(compact.dataset.bcIntelWidget,model),focused=compact.contains(document.activeElement);if(renderedWidgets.get(compact)!==next&&(force===true||!focused)){if(compact.innerHTML!==next)compact.innerHTML=next;renderedWidgets.set(compact,next);if(focused&&force===true)compact.querySelector('[data-bc-intel-open]')?.focus({preventScroll:true})}}
  updateBell(model);
  const summary=document.querySelector('.bc-brief-card .b533-collapsed-summary');if(summary)summary.textContent=model.automationOpportunity?.kind==='ready'?model.automationOpportunity.text:model.headline;
  if(document.getElementById('bc-inbox-dialog')?.open)renderInbox(model);
 }
 function mark(values){const model=current(),allowed=new Set(model.notices.map(n=>n.id));read={date:model.date,ids:[...new Set([...ids(model),...values.filter(x=>allowed.has(x))])].slice(-200)};if(sender)sender({type:'notices-read',date:read.date,ids:read.ids});refresh()}
 function renderInbox(model,force=false){
  const list=document.getElementById('bc-inbox-list'),all=document.getElementById('bc-inbox-all'),seen=ids(model),sleep=sleeping(model);
  const previews=model.upcomingNotices||[];
  const signature=JSON.stringify([model.notices,previews,[...seen],[...sleep],model.overflow,model.quietNow,model.allDisabled,model.waitUntil,unreadOnly,model.phase,[...model.notices,...previews].map(n=>[secondaryFor(n,sleep,seen)?.verb||'',habitExtraFor(n,sleep,seen)?.verb||''])]);if(!force&&lastSignature===signature)return;lastSignature=signature;
  const pane=document.getElementById('bc-inbox-main'),scrollTop=pane?.scrollTop||0,focused=document.activeElement,focusedRow=focused?.closest?.('.bc-notice-row'),oldRows=[...(list.querySelectorAll?.('.bc-notice-row')||[])],focusIndex=oldRows.indexOf(focusedRow),focusLabel=focused?.getAttribute?.('aria-label');
  const unread=count(model),asleep=model.notices.filter(n=>sleep.has(n.id)).length;all.disabled=!unread;all.hidden=!unread;document.getElementById('bc-inbox-status').textContent=[model.allDisabled?'Reminders off':unread?unread+' unread':model.notices.length&&!asleep?'All read':'',asleep?asleep+' snoozed':'',model.quietNow?'Quiet hours':''].filter(Boolean).join(' · ');const filter=document.getElementById('bc-inbox-filter');if(filter){filter.textContent=unreadOnly?'Show all':'Unread only';filter.setAttribute('aria-pressed',String(unreadOnly));filter.hidden=!unreadOnly&&!model.notices.length&&!previews.length}
  document.getElementById('bc-inbox-tools').hidden=!model.quietNow&&!model.allDisabled&&!model.notices.length&&!previews.length&&!unreadOnly;list.replaceChildren();
  if(unreadOnly&&!unread||!unreadOnly&&!model.notices.length&&!previews.length){const p=document.createElement('p');p.className='bc-inbox-empty';p.textContent=unreadOnly?'No unread notifications.':model.allDisabled?'Reminders are turned off. You can turn them on in Preferences.':model.waitUntil?'Untimed daily reminders begin at '+model.waitUntil+'. Scheduled items still follow their own time.':'You’re all caught up. Reminders will appear here when things are due.';list.append(p)}
  const group=n=>n.preview?1:sleep.has(n.id)?3:seen.has(n.id)?4:n.attention?0:2;
  const grouped=(unreadOnly?model.notices.filter(n=>!sleep.has(n.id)&&!seen.has(n.id)):[...model.notices,...previews]).sort((a,b)=>group(a)-group(b));let prior=-1;
  for(const n of grouped){
   const g=group(n);if(g!==prior){const heading=document.createElement('h3');heading.className='bc-notice-group';heading.dataset.attention=String(g===0);heading.textContent=['Needs attention','Coming up · next hour','Today','Snoozed','Read'][g];list.append(heading);prior=g}
   const row=document.createElement('div');row.className='bc-notice-row'+(n.kind==='habit'?' is-habit':'')+(seen.has(n.id)?' is-read':'')+(sleep.has(n.id)?' is-snoozed':'')+(n.preview?' is-preview':'');
   row.dataset.attention=String(g===0);const b=document.createElement('button');b.type='button';b.className='bc-notice-open';const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=n.title;detail.textContent=sleep.has(n.id)?'Until '+new Date(sleep.get(n.id)).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})+' · '+n.detail:n.detail;b.append(title,detail);b.onclick=()=>openNotice(n);b.setAttribute('aria-label','View '+n.title);
   const action=actionFor(n),button=document.createElement('button');button.type='button';button.className='bc-notice-action';button.textContent=action.label;button.setAttribute('aria-label',action.label+': '+n.title);button.onclick=()=>takeAction(n);row.append(b,button);
   for(const secondary of [secondaryFor(n,sleep,seen),habitExtraFor(n,sleep,seen)].filter(Boolean)){const later=document.createElement('button');later.type='button';later.className='bc-notice-later'+(secondary.verb==='snooze'||secondary.verb==='unsnooze'?' bc-notice-snooze':'');later.textContent=secondary.label;later.setAttribute('aria-label',(secondary.verb==='unsnooze'?'Show now':secondary.verb==='snooze'?'Snooze for one hour':secondary.label)+': '+n.title);later.onclick=()=>takeSecondary(n,secondary);row.append(later)}list.append(row);
  }
  if(model.overflow&&!unreadOnly){const p=document.createElement('p');p.textContent='More due items are available in your planner.';list.append(p)}
  if(pane)pane.scrollTop=scrollTop;
  if(focusIndex>=0){const rows=[...(list.querySelectorAll?.('.bc-notice-row')||[])],same=[...(list.querySelectorAll?.('button')||[])].find(b=>b.getAttribute('aria-label')===focusLabel);(same||rows[Math.min(focusIndex,rows.length-1)]?.querySelector('.bc-notice-action')||document.getElementById('bc-inbox-done'))?.focus?.({preventScroll:true})}
 }
 function showPreferences(show,daily=false){
  const panel=document.getElementById('bc-inbox-prefs'),main=document.getElementById('bc-inbox-main'),link=document.getElementById('bc-inbox-pref-toggle');
  panel.hidden=!show;main.hidden=show;link.textContent=show?'Inbox':'Preferences';link.setAttribute('aria-expanded',String(show));link.hidden=show&&daily;
  const heading=document.getElementById('bc-inbox-title'),reminders=document.getElementById('bc-notice-reminder-prefs'),timing=document.getElementById('bc-notice-timing-prefs'),dailyPrefs=document.getElementById('bc-daily-ai-prefs');
  if(heading)heading.textContent=show&&daily?'Daily Intelligence':'Notifications';if(reminders)reminders.hidden=daily;if(timing)timing.hidden=daily;if(dailyPrefs)dailyPrefs.hidden=!daily;
  if(show){const prefs=normalize(state.preferences?.basecampNotifications);for(const k of ['workouts','tasks','habits','overdue','quiet','morningAI','middayAI','eveningAI','meals'])panel.elements[k].checked=prefs[k];for(const k of ['dailyStart','quietStart','quietEnd','mealCheckTime'])panel.elements[k].value=prefs[k];updateControls();panel.querySelector('[role=status]').textContent=''}
 }
 function updateControls(){const p=document.getElementById('bc-inbox-prefs');p.elements.overdue.disabled=!p.elements.tasks.checked;p.elements.mealCheckTime.disabled=!p.elements.meals.checked;p.elements.quietStart.disabled=p.elements.quietEnd.disabled=!p.elements.quiet.checked}
 function savePreferences(event){
  event.preventDefault();const p=event.currentTarget,e=p.elements,status=p.querySelector('[role=status]');
  const raw=Object.fromEntries(['workouts','tasks','habits','overdue','quiet','morningAI','middayAI','eveningAI','meals'].map(k=>[k,e[k].checked]));
  for(const k of ['dailyStart','quietStart','quietEnd','mealCheckTime'])raw[k]=e[k].value;
  if(raw.quiet&&raw.quietStart===raw.quietEnd){status.textContent='Choose different start and end times for quiet hours.';return}
  const next=normalize(raw),prior=normalize(state.preferences?.basecampNotifications);
  if(JSON.stringify(next)!==JSON.stringify(prior)){state.preferences=withPreferences(state,next,normalize);save()}
  showPreferences(false);refresh();
  document.getElementById('bc-inbox-dialog').close();
 }
 function open(preferences=false){const d=document.getElementById('bc-inbox-dialog');if(!d)return;unreadOnly=false;showPreferences(preferences===true||preferences==='intelligence',preferences==='intelligence');const model=current();updateBell(model);renderInbox(model,true);if(!d.open){d.showModal();const main=document.getElementById('bc-inbox-main'),panel=document.getElementById('bc-inbox-prefs');if(main)main.scrollTop=0;if(panel)panel.scrollTop=0}}
 function connect(send){sender=send;const d=document.createElement('dialog');d.id='bc-inbox-dialog';d.setAttribute('aria-labelledby','bc-inbox-title');
  d.innerHTML='<div class="bc-inbox-head"><h2 id="bc-inbox-title">Notifications</h2><button type="button" id="bc-inbox-pref-toggle" aria-controls="bc-inbox-prefs" aria-expanded="false">Preferences</button><button type="button" id="bc-inbox-done" autofocus>Done</button></div><div id="bc-inbox-main"><div class="bc-inbox-tools" id="bc-inbox-tools"><span id="bc-inbox-status"></span><button type="button" id="bc-inbox-filter" aria-pressed="false">Unread only</button><button type="button" id="bc-inbox-all">Mark all read</button></div><div id="bc-inbox-list"></div></div><form id="bc-inbox-prefs" hidden><fieldset id="bc-notice-reminder-prefs"><legend>Remind me about</legend><label class="bc-pref-switch"><span>Workouts</span><input type="checkbox" name="workouts"></label><label class="bc-pref-switch"><span>To-dos</span><input type="checkbox" name="tasks"></label><label class="bc-pref-switch bc-pref-sub"><span>Include overdue to-dos</span><input type="checkbox" name="overdue"></label><label class="bc-pref-switch"><span>Habits</span><input type="checkbox" name="habits"></label><label class="bc-pref-switch"><span>Meal log check-in</span><input type="checkbox" name="meals"></label><label class="bc-pref-time"><span>Meal check-in time</span><input type="time" name="mealCheckTime" required></label><p class="bc-pref-help">Optional reminder to review unlogged planned meals. Nothing is logged automatically.</p></fieldset><fieldset id="bc-notice-timing-prefs"><legend>Timing</legend><label class="bc-pref-time"><span>Daily reminders after</span><input type="time" name="dailyStart" required></label><p class="bc-pref-help">Workouts and unscheduled reminders begin at this time. Items with a scheduled time follow that time.</p><label class="bc-pref-switch"><span>Quiet hours</span><input type="checkbox" name="quiet"></label><div class="bc-pref-times"><label class="bc-pref-time"><span>From</span><input type="time" name="quietStart" required></label><label class="bc-pref-time"><span>Until</span><input type="time" name="quietEnd" required></label></div><p class="bc-pref-help">Pauses the unread badge and automatic Intelligence notes. You can still open the inbox. Times use your device’s local time.</p></fieldset><fieldset id="bc-daily-ai-prefs" hidden><legend>Automatic AI notes</legend><label class="bc-pref-switch"><span>Morning briefing</span><input type="checkbox" name="morningAI"></label><label class="bc-pref-switch"><span>Midday check-in</span><input type="checkbox" name="middayAI"></label><label class="bc-pref-switch"><span>Evening recap</span><input type="checkbox" name="eveningAI"></label><p class="bc-pref-help">Optional AI notes when Basecamp is open: before noon, noon–6 PM, and after 6 PM. Each enabled note generates at most once per period per device, respects quiet hours, and uses only your enabled Intelligence data categories. No planner changes. Notes remain on this device for today.</p></fieldset><p class="bc-pref-help">These settings sync with your private planner. They do not change tasks, workout plans or daily briefing content.</p><p role="status" aria-live="polite"></p><button type="submit" class="bc-pref-save">Save preferences</button></form>';document.body.append(d);
  const panel=document.getElementById('bc-inbox-prefs');panel.onsubmit=savePreferences;panel.onchange=updateControls;
  const bell=document.getElementById('bc-notification-bell');if(bell){bell.onclick=open;updateBell(current())}
  const filter=document.getElementById('bc-inbox-filter');if(filter)filter.onclick=()=>{unreadOnly=!unreadOnly;renderInbox(current(),true)};
  document.getElementById('bc-inbox-pref-toggle').onclick=()=>showPreferences(panel.hidden);
  document.getElementById('bc-inbox-done').onclick=()=>d.close();document.getElementById('bc-inbox-all').onclick=()=>{const model=current(),sleep=sleeping(model);mark(model.notices.filter(n=>!sleep.has(n.id)).map(n=>n.id))};
  document.getElementById('bc-notices-settings').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();open(true)};
  const daily=document.getElementById('bc-daily-intelligence-settings');if(daily)daily.onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();open('intelligence')};
  setInterval(refresh,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});window.addEventListener('focus',refresh);
 }
 function apply(msg){read={date:msg.date,ids:msg.ids};refresh()}
 function applySnooze(msg){snoozes={date:msg.date,entries:msg.entries};refresh()}
 function applyAutomation(msg){automation={checkedAt:msg.checkedAt,summary:msg.summary,dismissed:msg.dismissed};refresh(true)}
 function applyAI(msg){ai={date:msg.date,phase:msg.phase,status:msg.status,text:msg.text};refresh(true)}
 return {markup,widget,refresh,open,connect,apply,applySnooze,applyAI,applyAutomation,actFocus,visitNext,visitAutomation,dismissAutomation,askAI:()=>sender?.({type:'ai-briefing-request'}),refreshAI:()=>sender?.({type:'ai-briefing-refresh'}),visitTomorrow,visitInsight,visitRecommendation,visitLongReview,setReviewExpanded:value=>{reviewExpanded=value===true},setInsightsExpanded:value=>{insightsExpanded=value===true},summary:()=>{const m=current();return m.automationOpportunity?.kind==='ready'?m.automationOpportunity.text:m.eveningReview&&!m.eveningReview.priority?m.eveningReview.recap:m.headline},visit:()=>{const model=current();visitTarget(model.kind,model.target)}};
}
