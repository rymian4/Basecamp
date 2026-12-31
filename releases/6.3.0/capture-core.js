// Functions are installed in the planner's isolated script. Actions describe a
// change first. Only the checked rows can mutate the planner on confirmation.
export function bcDates(){
 const pattern=/\b(?:\d{4}-\d\d-\d\d|today|tonight|tomorrow|yesterday|(?:next |this )?(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?))\b/i;
 function day(text,base=localDate()){
  const value=String(text).match(pattern)?.[0].toLowerCase();
  if(!mealValidDate(base))throw Error('Choose a valid date.');
  if(!value||value==='today'||value==='tonight')return base;
  if(/^\d/.test(value)){
   if(!mealValidDate(value))throw Error('Check the date and try again.');
   return value;
  }
  if(value==='tomorrow'||value==='yesterday')return mealShift(base,value==='tomorrow'?1:-1);
  const index=['sun','mon','tue','wed','thu','fri','sat'].indexOf(value.split(' ').at(-1).slice(0,3));
  const weekday=new Date(base+'T12:00:00Z').getUTCDay();
  const diff=(index-weekday+7)%7;
  return mealShift(base,diff||(/^next /.test(value)?7:0));
 }
 const remove=new RegExp('(?:\\b(?:on|for|by)\\s+)?'+pattern.source,'i');
 return {date:()=>localDate(),day,stripDay:t=>String(t).replace(remove,' ').replace(/\s+/g,' ').trim(),datePattern:pattern};
}
export function bcWellness(api){
 const label=s=>s.charAt(0).toUpperCase()+s.slice(1).toLowerCase();
 function parse(input,ctx){
  const local=ctx.kind==='health'||ctx.kind==='body';
  const text=input.toLowerCase().replace(/(\d)½/g,'$1.5').replace(/(\d) and a half (hours?|hrs?)/g,'$1.5 hours').replace(/a little sore/g,'mild soreness').replace(/feeling (good|great|okay|low)/g,'$1 mood');
  if(!local&&!/\b(?:slept|sleep|sore(?:ness)?|body fat|weighed|weigh in|waist|energy|mood|my weight)\b|^weight\b|^\d+(?:\.\d+)?\s*(?:lbs?|kg)$/i.test(text))return null;
  if(/\b(?:not|never|didn't|goal|plan to|want to|lost|gained|add|reduce|under|over)\b/.test(text))throw Error('Enter actual readings, for example “Slept 7 hours, weight 171 lb”.');
  const date=api.day(text,api.datePattern.test(text)?api.date():ctx.date||api.date());
  if(date>api.date())throw Error('Use today or a past date for a check-in.');
  const changes=[],stamp=mealDateText(date);
  function put(store,key,name,value,display){
   const prior=state[store]?.[date]?.[key];
   if(prior===value)return;
   changes.push({label:name+' · '+display,detail:stamp+(prior===undefined?'':' · Update existing reading'),group:store==='bodyMeasurements'?'Measurements':'Daily check-in',apply(){
    if(state[store]?.[date]?.[key]!==prior)throw Error('That reading changed. Please review again.');
    state[store]??={};
    state[store][date]={...state[store][date],[key]:value,updatedAt:new Date().toISOString()};
   }});
  }
  const sleep=text.match(/\b(?:slept|sleep(?: was| of)?|got)\s*:?\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(?:and )?(\d+)\s*(?:minutes?|mins?|m))?\b/)||text.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(\d+)\s*(?:min(?:ute)?s?|m))? (?:of )?sleep\b/);
  if(sleep){
   const mins=Math.round(Number(sleep[1])*60)+Number(sleep[2]||0);
   if(!a82ValidSleep(mins)||Number(sleep[2])>=60)throw Error('Check your sleep hours and minutes.');
   put('dailyCheckins','sleepMinutes','Sleep',mins,a82SleepText(mins));
  }
  for(const [k,options] of Object.entries({...b5310CheckinOptions,sleepQuality:a82SleepQuality})){
   const names=({soreness:'soreness|sore',sleepQuality:'sleep quality|sleep'})[k]||k;
   const opts=options.join('|'),match=text.match(new RegExp('\\b(?:('+opts+') (?:'+names+')|(?:'+names+')(?::| was| is| level)? (?:of )?('+opts+'))\\b','i'));
   if(match){const v=label(match[1]||match[2]);put('dailyCheckins',k,k==='sleepQuality'?'Sleep quality':label(k),v,v)}
   else if(k==='soreness'&&/\b(?:no soreness|no pain or soreness)\b/.test(text))put('dailyCheckins',k,'Soreness','None','None');
  }
  const names={weightLb:'weight|weigh(?:ed| in|ing)?(?: in)?',bodyFatPct:'body fat(?: percentage)?',waistIn:'waist',hipsIn:'hips?',chestIn:'chest',armIn:'(?:upper )?arms?',thighIn:'thighs?'};
  for(const [key,terms] of Object.entries(names)){
   const [_,name,defaultUnit]=a83BodyMetric(key);
   const units=key==='weightLb'?'lbs?|pounds?|kg|kilograms?':key==='bodyFatPct'?'%|percent':'inches|inch|in|cm|"';
   const amount='(\\d+(?:\\.\\d+)?)\\s*('+units+')?(?![a-z0-9.])';
   const direct=text.match(new RegExp('\\b(?:'+terms+')\\b(?: is| was| at| of|:)?\\s*'+amount));
   const reversed=text.match(new RegExp('(?:^|[, ]+)'+amount+'\\s+(?:'+terms+')\\b'));
   const match=direct||reversed||(key==='weightLb'&&text.match(/(?:^|[, ]+)(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kg|kilograms?)\b/));
   if(!match)continue;
   const unit=match[2]?(/^k/.test(match[2])?'kg':/^(lb|pound)/.test(match[2])?'lb':/^cm/.test(match[2])?'cm':/^(%|percent)/.test(match[2])?'%':'in'):defaultUnit;
   const parsed=a83ParseBody(key,unit,match[1],state.bodyMeasurements?.[date]?.[key]);
   if(!parsed.ok||parsed.value===null)throw Error('Check the '+name.toLowerCase()+' value.');
   put('bodyMeasurements',key,name,parsed.value,match[1]+' '+unit);
  }
  if(!changes.length)throw Error('No new readings found. Try “Slept 7h 15m, mild soreness, weighed 171 lb”.');
  return changes;
 }
 function mount(){
  const checkin=b5310OpenCheckin,body=a83OpenBodyEditor;
  function attach(id,date){
   const form=document.getElementById(id);
   if(!form)return;
   let dirty=false;
   form.addEventListener('input',e=>{if(e.target.name!=='date')dirty=true});
   api.attach(form,()=>({kind:id==='a83-body-form'?'body':'health',date:form.elements.namedItem('date')?.value||date,dirty,close:()=>form.closest('dialog')?.close()}),id==='a83-body-form'?'Weighed 171.4 lb, waist 32 inches':'Slept 7 hours, low energy, weighed 171.4 lb');
  }
  b5310OpenCheckin=function(date=api.date()){checkin(date);attach('b5310-checkin-form',date)};
  a83OpenBodyEditor=function(date=api.date()){body(date);attach('a83-body-form',date)};
 }
 return {parse,mount};
}
export function bcCapturePlan(api){
 function trip(text){
  const span=text.match(/\b(?:travel(?:ing|ling)?|out of town|on vacation|away)\b.*?\b(?:from )?(.+?)\s+(?:through|thru|until|to|–|-)\s+(.+)$/i);
  if(!span||!api.datePattern.test(span[1])||!api.datePattern.test(span[2]))throw Error('Include both travel dates, like “Traveling Thursday through Sunday”.');
  const start=api.day(span[1]),end=api.day(span[2],start);
  if(start<api.date()||end<start||end>mealShift(start,30))throw Error('Use a range of up to 31 days starting today or later.');
  const result=[api.fitness,api.meals,api.life].flatMap(module=>module.travel(start,end));
  if(!result.length)throw Error('There are no eligible plans or habits to adjust for those days.');
  return result;
 }
 function route(text,ctx){
  if(ctx.dirty)throw Error('Save or cancel your manual changes first.');
  if(!text)throw Error('Type a quick update first.');
  if(/^(?:(?:i(?: am|'m)?|we(?: are|'re)?) )?(?:travel(?:ing|ling)?|out of town|on vacation|away)\b/i.test(text))return trip(text);
  const groups={life:api.life,health:api.wellness,body:api.wellness,meal:api.meals,mealPlan:api.meals,prep:api.meals,training:api.fitness,exercise:api.fitness,habit:api.life,task:api.life,grocery:api.life,list:api.life};
  if(ctx.kind!=='home')return groups[ctx.kind]?.parse(text,ctx);
  if(/\b(?:workout|gym|reps?|sets?|dumbbells?)\b/i.test(text)&&!/(?:remind me|make a task|to-do|need to)\b/i.test(text)){
   const fitness=api.fitness.parse(text,ctx);
   if(fitness?.length)return fitness;
  }
  if(/^(?:i )?(?:just )?(?:ate|had|drank|consumed)\b|\b(?:breakfast|lunch|dinner|brunch|snack|ingredients for|groceries for|prepped|meal prep)\b/i.test(text)){
   const meal=api.meals.parse(text,ctx);
   if(meal?.length)return meal;
  }
  return api.wellness.parse(text,ctx)||api.fitness.parse(text,ctx)||api.meals.parse(text,ctx)||api.life.parse(text,ctx);
 }
 function plan(raw,ctx){
  const value=raw.trim().replace(/[’‘]/g,"'").replace(/[ \t]+/g,' ');
  if(!value||value.length>1200)throw Error('Enter up to 1,200 characters.');
  const clauses=ctx.kind==='home'?value.split(/(?:[;\n]+|[.!?]\s+|(?:,\s*(?:and )?|\s+(?:and|then|also)\s+)(?=(?:i(?:'m| am)? )?(?:just )?(?:took|had|ate|drank|need to|pick up|remind me|add|slept|weighed|call|finished|completed|did|log|moved?|plan|walked|traveling|bought|mark|make a task|schedule)\b))/i):[value];
  const results=[],seen=new Set(),skipped=[];
  for(let piece of clauses){
   piece=piece.replace(/^\s*(?:and |then )?/i,'').replace(/[.!?]+$/,'').trim();
   if(!piece)continue;
   const key=piece.toLowerCase();
   if(seen.has(key))continue;
   seen.add(key);
   try{
   const rows=route(piece,ctx);
   if(!rows?.length)throw Error('Couldn’t match “'+piece.slice(0,85)+'”. Add more detail or try AI.');
   results.push(...rows);
   }catch(e){
    if(clauses.length===1||e instanceof ReferenceError||e instanceof TypeError)throw e;
    skipped.push('Not included · '+piece.slice(0,80)+' — '+e.message);
   }
  }
  if(!results.length)throw Error(skipped.join(' ')||'No changes to review.');
  if(skipped.length)results.warning=skipped.join('\n');
  if(results.length>120)throw Error('Try a shorter list or date range.');
  return results;
 }
 return {plan,trip};
}
