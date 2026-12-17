'use strict';
function buildFocus(contexts,date){
 const items=[];
 const prompts={fitness:'Help me review today’s saved workout and decide my next step.',nutrition:'Help me organize my saved meals for today.',activity:'Help me understand my recorded activity for today.',life:'Help me prioritize my due tasks and scheduled habits for today.',goals:'Help me review my saved activity and habit goals.'};
 const add=(scope,heading,detail)=>items.push({scope,heading,detail,question:prompts[scope]});
 for(const {scope,context} of contexts){
  if(context?.date!==date||!Array.isArray(context.rows)||!Object.hasOwn(prompts,scope))continue;
  const rows=context.rows.filter(r=>typeof r?.label==='string'&&typeof r.value==='string');
  const value=label=>rows.find(r=>r.label===label)?.value||'';
  if(scope==='fitness'){
   const match=value('Saved workout').match(/^(.+) · (planned|in progress|finished|rest|activity)$/);
   if(match){
    const [,title,state]=match;
    const titles={planned:'Training planned', 'in progress':'Training in progress',finished:'Workout finished',rest:'Rest day saved',activity:'Activity day saved'};
    const detail=value('Sets');add(scope,titles[state],title+(['planned','in progress','finished'].includes(state)&&/^\d+\/\d+ checked$/.test(detail)?' · '+detail:''));
   }else if(value('Workout'))add(scope,'Training','No confirmed workout record for today. Review or plan one if you want.');
  }else if(scope==='nutrition'){
   const match=value('Meals').match(/^(\d+) logged \/ (\d+) saved$/);
   if(match&&Number(match[1])<=Number(match[2])){
    const logged=Number(match[1]),saved=Number(match[2]);
    add(scope,'Meals',saved?logged+' logged · '+(saved-logged)+' saved but not logged. Check your meal plan when convenient.':'No meals saved for today. Plan or log meals when relevant.');
   }
  }else if(scope==='life'){
   const due=rows.map(r=>({label:r.label,match:r.value.match(/^(Task|Recurring task|Habit) · (\d{4}-\d{2}-\d{2}) · pending$/)})).filter(r=>r.match&&r.match[2]<=date);
   const tasks=due.filter(r=>r.match[1]!=='Habit'),habits=due.filter(r=>r.match[1]==='Habit'&&r.match[2]===date);
   if(tasks.length||habits.length){
    const next=tasks.slice().sort((a,b)=>a.match[2].localeCompare(b.match[2]))[0]||habits[0];
    add(scope,'Tasks & habits',[tasks.length?tasks.length+' visible pending task'+(tasks.length===1?'':'s'):null,habits.length?habits.length+' visible pending habit'+(habits.length===1?'':'s'):null].filter(Boolean).join(' · ')+'. First to review: '+next.label);
   }else if(rows.some(r=>r.label==='Tasks & habits'||/^(Task|Recurring task|Habit) · \d{4}-\d{2}-\d{2} · (done|missed)$/.test(r.value)))add(scope,'Tasks & habits','No pending items in the available records for today.');
  }else if(scope==='activity'){
   const readings=[['Steps',/^\d+(?:\.\d+)? steps$/],['Exercise',/^\d+(?:\.\d+)? min$/]].flatMap(([label,re])=>re.test(value(label))?[value(label)]:[]);
   if(readings.length)add(scope,'Activity recorded',readings.join(' · ')+'. Recorded progress so far; your day may be incomplete.');
   else if(rows.some(r=>r.value==='No reading for this date'))add(scope,'Activity','No activity reading available yet. Missing readings do not mean inactivity.');
  }else if(scope==='goals'){
   const goals=[['Daily steps',/^\d+(?:\.\d+)? steps$/],['Daily exercise',/^\d+(?:\.\d+)? min$/],['Weekly finished workouts',/^\d+(?:\.\d+)? sessions$/],['Habit completion',/^\d+(?:\.\d+)? %$/]].flatMap(([label,re])=>re.test(value(label))?[label+': '+value(label)]:[]);
   if(goals.length)add(scope,'Your saved goals',goals.join(' · '));
  }
 }
 return items;
}
module.exports={buildFocus};

