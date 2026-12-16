/* Pure model for account onboarding. No network or storage access. */
export const OPTIONS=Object.freeze({
 focus:[['fitness','Fitness'],['nutrition','Nutrition'],['life','Life & routines'],['health','Health & Wellness']],
 units:[['','Keep current / decide later'],['us','US Customary'],['metric','Metric']],
 location:[['','No preference'],['gym','Gym'],['home','Home'],['outdoors','Outdoors'],['mixed','A mix']],
 style:[['strength','Strength'],['conditioning','Conditioning'],['cardio','Cardio'],['mobility','Mobility'],['sports','Sport-specific'],['balanced','Variety']],
 equipment:[['bodyweight','Bodyweight'],['dumbbells','Dumbbells'],['barbells','Barbells'],['machines','Machines'],['bands','Bands'],['cardio','Cardio equipment']],
 duration:[['','No preference'],['20','20 min'],['30','30 min'],['45','45 min'],['60','60 min'],['75','75 min']],
 sessions:[['','Keep current / decide later'],...Array.from({length:7},(_,i)=>[String(i+1),String(i+1)+' per week'])],
 meals:[['','No preference'],['quick','Quick meals'],['prep','Meal prep'],['family','Shared or family meals'],['variety','Varied meals']],
 approach:[['','No preference'],['omnivore','Mixed foods'],['vegetarian','Vegetarian'],['vegan','Vegan'],['pescatarian','Pescatarian']],
 planning:[['groceries','Grocery planning'],['recipes','Recipe library'],['daily','Day-by-day meal logging'],['weekly','Weekly meal planning']],
 life:[['tasks','Tasks'],['habits','Habits'],['lists','Custom lists'],['routines','Daily routines']],
 wellness:[['sleep','Sleep'],['energy','Energy'],['mood','Mood'],['activity','Movement'],['recovery','Recovery']],
 starters:[['plan','Plan my day'],['walk','Take a walk'],['mobility','Stretch or mobility'],['meals','Plan meals'],['reset','Evening reset'],['journal','Daily reflection']]
});
const STARTERS=Object.freeze({
 plan:['Plan my day','Morning'],walk:['Take a walk','Afternoon'],mobility:['Stretch or mobility','Gym'],meals:['Plan meals','Morning'],reset:['Evening reset','Night'],journal:['Daily reflection','Night']
});
export const TEXT_FIELDS=['fitnessNote','nutritionNote','routineNote'];
const SINGLE=['units','location','duration','sessions','meals','approach'],MULTI=['focus','style','equipment','planning','life','wellness','starters'];
const regex=/\b(?:fasting|starv(?:e|ation|ing)|purge|purging|crash diet|weight[- ]loss|lose weight|cut weight|eat as little|anorexia|bulimia|eating disorder|calorie (?:limit|deficit|budget|target|cap)|(?:kcal|calories?)\s*(?:per day|a day|daily)|\d[\d,.]*\s*(?:kcal|calories?)|diabet(?:es|ic)|renal diet|kidney disease|medical diet|diagnos(?:is|ed)|prescription medication|password|private key|api key)\b/i;
const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const own=(v,k)=>Object.hasOwn(v,k);
const choices=(key)=>OPTIONS[key].map(x=>x[0]);
const labels=(key,values)=>values.map(v=>OPTIONS[key].find(x=>x[0]===v)?.[1]).filter(Boolean);
export function safeNote(value){
 if(typeof value!=='string')throw Error('Use ordinary short preferences.');
 const t=value.trim().replace(/\s+/g,' ');
 if(t.length>180||/[\u0000-\u001f\u007f]|https?:\/\/|\b[^\s@]+@[^\s@]+\.[^\s@]+\b|\b(?:\d[ -]?){13,19}\b/i.test(t)||/\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b|\bAIza[A-Za-z0-9_-]{30,}\b|\b\d{3}-\d{2}-\d{4}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)||regex.test(t))throw Error('Use a short routine preference without medical details, private credentials or restrictive food targets.');
 return t;
}
export const GENDERS=[['','Prefer not to say / not set'],['woman','Woman'],['man','Man'],['nonbinary','Nonbinary'],['another','Another identity']];
export function normalizePrivateProfile(raw={}){
 if(!plain(raw))throw Error('Invalid private profile.');
 const value=(key,min,max,integer=false)=>{
  const n=raw[key];
  if(n==null||n==='')return null;
  if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error(key==='ageYears'?'Enter an adult age from 18 to 120, or leave it blank.':key==='heightCm'?'Enter a valid height, or leave it blank.':'Enter a valid weight, or leave it blank.');
  return Math.round(n*100)/100;
 };
 const gender=raw.gender??'';
 if(!GENDERS.some(([key])=>key===gender))throw Error('Choose a gender option or leave it blank.');
 return {ageYears:value('ageYears',18,120,true),heightCm:value('heightCm',80,250),weightKg:value('weightKg',20,400),gender};
}
export function emptyProfile(){return {...Object.fromEntries([...SINGLE.map(k=>[k,'']),...MULTI.map(k=>[k,[]]),...TEXT_FIELDS.map(k=>[k,''])]),personal:normalizePrivateProfile()};}
export function normalizeProfile(raw){
 if(!plain(raw))throw Error('Invalid setup profile.');
 const p=emptyProfile();
 for(const k of SINGLE){const v=raw[k]??'';if(!choices(k).includes(v))throw Error('Invalid '+k);p[k]=v;}
 for(const k of MULTI){const v=raw[k]??[];if(!Array.isArray(v)||v.length>choices(k).length||v.some(x=>!choices(k).includes(x))||new Set(v).size!==v.length)throw Error('Invalid '+k);p[k]=choices(k).filter(x=>v.includes(x));}
 for(const k of TEXT_FIELDS)p[k]=safeNote(raw[k]??'');
 p.personal=normalizePrivateProfile(raw.personal??{});
 return p;
}
const MODULE_FIELDS={fitness:['location','style','equipment','duration','sessions','fitnessNote'],nutrition:['meals','approach','planning','nutritionNote'],life:['life','starters','routineNote'],health:['wellness']};
export function setupStepIds(raw){
 const focus=normalizeProfile({...emptyProfile(),focus:raw.focus??[]}).focus;
 return ['basics',...(focus.length?focus:OPTIONS.focus.map(x=>x[0])),'review'];
}
export function scopedProfile(raw){
 const p=normalizeProfile(raw),active=setupStepIds(p),blank=emptyProfile();
 for(const [module,fields] of Object.entries(MODULE_FIELDS))if(!active.includes(module))for(const key of fields)p[key]=blank[key];
 return p;
}
export function preferenceItems(raw){
 const p=scopedProfile(raw),out=[];
 const add=(category,parts)=>{const text=parts.filter(Boolean).join('; ');if(text){if(text.length>240)throw Error('Shorten the preference.');out.push({category,text});}};
 add('general',[p.focus.length?'My focus areas: '+labels('focus',p.focus).join(', '):'',p.units?'Preferred measurement system: '+labels('units',[p.units])[0]:'']);
 add('fitness',[p.location?'Training location: '+labels('location',[p.location])[0]:'',p.equipment.length?'Equipment: '+labels('equipment',p.equipment).join(', '):'']);
 add('fitness',[p.style.length?'Training style: '+labels('style',p.style).join(', '):'',p.duration?'Typical session: '+p.duration+' minutes':'',p.sessions?'Chosen weekly workout target: '+p.sessions:'']);
 add('fitness',[p.fitnessNote]);
 add('nutrition',[p.approach?'Eating preference: '+labels('approach',[p.approach])[0]:'',p.meals?'Meal routine: '+labels('meals',[p.meals])[0]:'',p.planning.length?'Planning priorities: '+labels('planning',p.planning).join(', '):'']);
 add('nutrition',[p.nutritionNote]);
 add('life',[p.life.length?'Organization priorities: '+labels('life',p.life).join(', '):'',p.wellness.length?'Wellness tracking interests (not medical facts): '+labels('wellness',p.wellness).join(', '):'']);
 add('life',[p.routineNote]);
 if(out.length>12||out.reduce((s,x)=>s+x.text.length,0)>2400)throw Error('Shorten your preferences.');
 return out;
}
function optionalMap(value,name){if(value===undefined)return {};if(!plain(value))throw Error('The existing '+name+' is not compatible. No changes made.');return value;}
export function planSetupChanges(data,raw,today){
 if(!plain(data)||typeof today!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(today))throw Error('Invalid planner or date.');
 const p=scopedProfile(raw),previous=optionalMap(data.preferences,'preferences'),{personal,...choices}=p,profile={version:1,choices};
 const preferences={...previous,basecampSetup:profile};
 // Keep identity and body details separate from the setup-to-AI memory reduction.
 // An empty profile explicitly clears only these details, not any logged measurements.
 if(own(raw,'personal')&&(own(previous,'basecampPrivateProfile')||Object.values(personal).some(v=>v!==null&&v!=='')))preferences.basecampPrivateProfile={version:1,...personal};
 if(p.units){const prior=optionalMap(previous.measurements,'measurement preferences');preferences.measurements={...prior,systems:{mass:p.units,length:p.units,volume:p.units,temperature:p.units}};}
 const updates={preferences};
 if(p.sessions){const goals=optionalMap(data.goals,'goals');updates.goals={...goals,weeklyWorkouts:Number(p.sessions)};}
 if(p.focus.length){
  const storage=optionalMap(data.alphaStorage,'navigation settings');
  const defaults=['home','workouts','meals','health','lists'],mapping={fitness:'workouts',nutrition:'meals',life:'lists',health:'health'};
  const prioritized=p.focus.map(k=>mapping[k]);let prior=[];
  try{const parsed=JSON.parse(storage['basecamp-v6-nav-order']||'null');if(Array.isArray(parsed))prior=parsed.filter(x=>defaults.includes(x));}catch{}
  const order=[...new Set(['home',...prioritized,...prior,...defaults])];
  updates.alphaStorage={...storage,'basecamp-v6-nav-order':JSON.stringify(order)};
 }
 const added=[];
 if(p.starters.length){
  const existing=optionalMap(data.todoItems,'habits and tasks'),next={...existing};
  for(const k of p.starters){const [title,category]=STARTERS[k],id='basecamp-setup-'+k;
   if(own(next,id)||Object.values(next).some(v=>v?.type==='habit'&&typeof v.title==='string'&&v.title.trim().toLowerCase()===title.toLowerCase()))continue;
   next[id]={id,title,type:'habit',listId:'',icon:'',category,date:today,time:'',interval:1,frequency:'days',days:[],priority:'normal',notes:''};added.push(title);
  }
  if(added.length)updates.todoItems=next;
 }
 return {updates,added,profile,items:preferenceItems(p)};
}
export const memoryKey=uid=>'basecamp.intelligence.memory.v1:'+uid;
/* Never silently overwrite an existing local profile. The UI requires explicit acknowledgment. */
export function deviceMemoryValue(items){
 if(!Array.isArray(items)||!items.length||items.length>12)throw Error('Choose preferences first.');
 return JSON.stringify({version:1,enabled:true,items});
}
