'use strict';
// Current account catalog search, separate from dated-awareness & automation scopes.
// All input is server-read from the authenticated UID's own planner; only reduced rows leave it.
const {GuardError}=require('./alpha-guard.cjs');
const {createHash}=require('node:crypto');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const LIB='basecamp-v6-fitness-library-v1',EX='basecamp-v6-exercise-catalog-v1';
const LOOKUP_SCOPES=Object.freeze({
 meal_library:{label:'Saved meals',fields:['data.mealLibrary']},
 training_library:{label:'Workout & exercise library',fields:['data.workoutTemplates','data.alphaStorage.'+LIB,'data.alphaStorage.'+EX]},
 lists:{label:'Groceries & lists',fields:['data.groceries','data.customLists','data.customListEntries']},
 performance_goals:{label:'Exercise goals',fields:['data.performanceGoals']},
 profile:{label:'Profile & setup preferences',fields:['data.preferences.basecampSetup','data.preferences.basecampPrivateProfile']}
});
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const obj=x=>plain(x)?x:{};
const values=x=>Object.values(obj(x)).filter(plain);
const arr=x=>Array.isArray(x)?x.filter(plain):[];
function clean(x,max=120){
 if(typeof x!=='string'||hasObviousSensitiveContent(x)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b|[\u0000-\u001f\u007f]/i.test(x))return '';
 return x.trim().replace(/\s+/g,' ').slice(0,max);
}
function validLookup(q){
 if(typeof q!=='string'||!q.trim()||q.length>800||hasObviousSensitiveContent(q)||/[\u0000-\u001f\u007f]/.test(q))throw new GuardError('invalid-argument','Use a short search question without private contact details or credentials.');
 return q.trim();
}
const norm=x=>String(x||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const stop=new Set('a an the and or of in on to for from with what whats is are was were do does did i me my our have has had can could would should please show tell find search look up list lists library saved existing current now today tomorrow available want need which any all give get there about how many much items item left still anything else that this those these it them one ones meal meals workout workouts exercise exercises grocery groceries shopping custom checklist template templates goal goals target targets profile preferences setup buy purchase cart still currently remaining pending checked completed count number ever really kind kinds type types options examples available using based have got ago yesterday favorite favourite favorites favourites recommend suggestion suggestions matching match similar exactly named name called contains contain include included includes anything everything'.split(' '));
function terms(q){return [...new Set(norm(q).split(' ').filter(x=>x.length>1&&!stop.has(x)))];}
function score(row,q,ts){
 const n=norm(row.label),v=norm(row.value),words=new Set((n+' '+v).split(' '));
 return (n.length>2&&(' '+norm(q)+' ').includes(' '+n+' ')?100:0)+ts.reduce((sum,t)=>sum+(n.split(' ').includes(t)?8:words.has(t)?2:0),0);
}
const row=(label,value)=>({label:clean(label)||'Record',value:String(value).slice(0,400)});
const num=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
function stringArray(v,max=8){return Array.isArray(v)?v.map(s=>clean(s,70)).filter(Boolean).slice(0,max):[];}
function libraryStorage(p,key){
 const value=obj(p.alphaStorage)[key];if(typeof value!=='string'||value.length>1500000)return [];
 try{return arr(JSON.parse(value));}catch{return [];}
}
function mealRows(p){
 return values(p.mealLibrary).flatMap(m=>{
  const name=clean(m.name);if(!name)return [];
  const macros=[['calories','kcal'],['protein','g protein'],['carbs','g carbs'],['fat','g fat']].flatMap(([k,u])=>num(m[k],1000000)===null?[]:[m[k]+' '+u]);
  const ingredients=arr(m.recipe?.ingredients).map(i=>clean(i.name,60)).filter(Boolean).slice(0,8);
  return [row(name,[clean(m.mealType,50)||'Saved meal',...macros,ingredients.length?'Ingredients: '+ingredients.join(', '):null].filter(Boolean).join(' · '))];
 });
}
function trainingRows(p,q){
 const templates=/\b(?:workout|training|template)s?\b/i.test(q),exercises=/\b(?:exercise|movement|equipment)s?\b/i.test(q);
 const saved=libraryStorage(p,LIB),catalog=libraryStorage(p,EX),week=Object.entries(obj(p.workoutTemplates)).filter(([d,v])=>/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i.test(d)&&plain(v));
 const result=[];
 const addTemplate=(name,t,kind)=>{const names=arr(t.exercises).map(x=>clean(x.name,70)).filter(Boolean);if(name)result.push(row(name,[kind,clean(t.category,50),names.length?'Exercises: '+names.slice(0,12).join(', '):'',names.length>12?'More exercises omitted':''].filter(Boolean).join(' · ')));};
 if(!exercises||templates){for(const t of saved)addTemplate(clean(t.name),t,'Saved workout template');for(const [d,t] of week)addTemplate(clean(t.title)||d,t,d+' starting template');}
 if(!templates||exercises){
  const seen=new Set();
  for(const e of catalog){const name=clean(e.name);if(!name)continue;seen.add(norm(name));result.push(row(name,['Saved exercise',clean(e.muscle,60),clean(e.equipment,60),stringArray(e.aliases,5).length?'Aliases: '+stringArray(e.aliases,5).join(', '):''].filter(Boolean).join(' · ')));}
  for(const t of [...saved,...week.map(x=>x[1])])for(const e of arr(t.exercises)){const name=clean(e.name);if(!name||seen.has(norm(name)))continue;seen.add(norm(name));result.push(row(name,'Exercise in saved template'));}
 }
 return result;
}
function listRows(p,q){
 const grocery=/\b(?:groceries|grocery|shopping list)\b/i.test(q);
 const lists=values(p.customLists).filter(l=>!l.archived&&['shopping','checklist'].includes(l.type)&&clean(l.name)&&typeof l.id==='string');
 // Prefer an explicitly named custom list, never substitute groceries for it.
 const named=lists.filter(l=>(' '+norm(q)+' ').includes(' '+norm(l.name)+' '));
 const rows=[];
 if(!named.length&&(!/\b(?:custom|checklist)\b/i.test(q)||grocery)){
  for(const g of arr(p.groceries)){
   const n=clean(g.name);if(n&&typeof g.checked==='boolean')rows.push(row(n,['Groceries',g.checked?'checked':'pending',clean(g.qty,65)].filter(Boolean).join(' · ')));
  }
 }
 if(!grocery||named.length){
  for(const l of named.length?named:lists){
   const name=clean(l.name),entries=values(p.customListEntries).filter(e=>e.listId===l.id&&clean(e.name)&&typeof e.done==='boolean');
   rows.push(row(name,'Saved '+l.type+' list · '+entries.filter(e=>!e.done).length+' pending / '+entries.length+' items'));
   for(const e of entries)rows.push(row(e.name,[name,e.done?'checked':'pending',l.type==='shopping'?clean(e.qty,65):''].filter(Boolean).join(' · ')));
  }
 }
 return rows;
}
const GOALS={
 weight_reps:['lb','reps','minimum'],reps_weight:['reps','lb','minimum'],reps:['reps'],duration:['sec'],weight_duration:['lb','sec','minimum'],duration_weight:['sec','lb','minimum'],distance:['mi'],distance_time:['mi','sec','maximum'],time_distance:['sec','mi','minimum'],completion:['sessions']
};
function performanceRows(p){
 return values(p.performanceGoals).flatMap(g=>{
  const name=clean(g.exerciseName),kind=Object.hasOwn(GOALS,g.kind)?GOALS[g.kind]:null;
  if(!name||!kind||g.archived||num(g.target,100000)===null||g.target<=0||kind[1]&&num(g.qualifier,100000)===null)return [];
  const date=typeof g.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(g.due)?g.due:'';
  return [row(name,[(g.kind==='time_distance'?'Maximum time: ':'Target: ')+g.target+' '+kind[0],kind[1]?kind[2]+' '+g.qualifier+' '+kind[1]:'',date?'Due '+date:''].filter(Boolean).join(' · '))];
 });
}
// Fixed, enumerated onboarding choices only; no free-text notes, contact info,
// medical history, or inferred sex. Body fields are never included in generic requests.
const CHOICES={
 focus:['fitness','nutrition','life','health'],units:['us','metric'],location:['gym','home','outdoors','mixed'],style:['strength','conditioning','cardio','mobility','sports','balanced'],equipment:['bodyweight','dumbbells','barbells','machines','bands','cardio'],duration:['20','30','45','60','75'],sessions:['1','2','3','4','5','6','7'],meals:['quick','prep','family','variety'],approach:['omnivore','vegetarian','vegan','pescatarian'],planning:['groceries','recipes','daily','weekly'],life:['tasks','habits','lists','routines'],wellness:['sleep','energy','mood','activity','recovery']
};
const CHOICE_LABELS={focus:'Focus areas',units:'Measurement preference',location:'Training location',style:'Training style',equipment:'Equipment',duration:'Typical session (minutes)',sessions:'Weekly workout preference',meals:'Meal routine',approach:'Eating preference',planning:'Planning priorities',life:'Life priorities',wellness:'Wellness tracking interests'};
function profileRows(p,q){
 const prefs=obj(p.preferences),setup=obj(prefs.basecampSetup),choices=setup.version===1?obj(setup.choices):{},profile=obj(prefs.basecampPrivateProfile),rows=[];
 const body=/\b(?:age|old am i|height|tall am i|weight|gender|body measurements?|personal details|private profile|my profile)\b/i.test(q);
 const all=/\b(?:personal details|private profile|my profile|body measurements?)\b/i.test(q);
 const setupAsked=!body||/\b(?:preferences?|setup|routine|profile)\b/i.test(q);
 const fitness=/\b(?:fitness|training|workout|exercise)\b/i.test(q),nutrition=/\b(?:nutrition|meal|food|eating)\b/i.test(q),life=/\b(?:life|routine|tasks|habits)\b/i.test(q),wellness=/\b(?:wellness|health)\b/i.test(q);
 const domainKeys=[...(fitness?['location','style','equipment','duration','sessions']:[]),...(nutrition?['meals','approach','planning']:[]),...(life?['life']:[]),...(wellness?['wellness']:[])];
 if(setupAsked)for(const [k,accepted] of Object.entries(CHOICES)){
  if(domainKeys.length&&!domainKeys.includes(k)&&!['focus','units'].includes(k))continue;
  const raw=Array.isArray(choices[k])?choices[k]:[choices[k]];
  const selected=accepted.filter(v=>raw.includes(v));
  if(selected.length)rows.push(row(CHOICE_LABELS[k],selected.join(', ')));
 }
 if(body&&profile.version===1){
  for(const [key,label,min,max,unit] of [['ageYears','Age',18,120,'years'],['heightCm','Height',80,250,'cm'],['weightKg','Profile weight',20,400,'kg']]){
   const word=key==='ageYears'?'age':key==='heightCm'?'height':'weight',v=profile[key];if((all||new RegExp('\\b'+word+'\\b','i').test(q)||key==='ageYears'&&/\bold am i\b/i.test(q)||key==='heightCm'&&/\btall am i\b/i.test(q))&&num(v,max)!==null&&v>=min&&(key!=='ageYears'||Number.isInteger(v)))rows.push(row(label,v+' '+unit));
  }
  if((all||/\bgender\b/i.test(q))&&['woman','man','nonbinary','another'].includes(profile.gender))rows.push(row('Self-reported gender',profile.gender));
 }
 return rows;
}
const BUILDERS={meal_library:mealRows,training_library:trainingRows,lists:listRows,performance_goals:performanceRows,profile:profileRows};
function buildLookup(planner,scope,date,endDate,lookup){
 const q=validLookup(lookup),ts=terms(q),candidate=BUILDERS[scope](planner,q);
 // Query rank over current matching records; never guess a failed search is a match.
 const ranked=candidate.map(r=>({r,rank:score(r,q,ts)})).sort((a,b)=>b.rank-a.rank||(scope==='lists'?Number(b.r.value.includes('pending'))-Number(a.r.value.includes('pending')):0)||a.r.label.localeCompare(b.r.label)||a.r.value.localeCompare(b.r.value));
 const matching=ranked.filter(x=>x.rank>0);
 const specific=ts.length>0&&!['profile','performance_goals'].includes(scope);
 const eligible=specific?matching:ranked;
 const rows=eligible.slice(0,30).map(x=>x.r);
 const limitations=['Current saved records only, not historical snapshots or proof of completion. Search ranks names and recorded labels; it is not a semantic match or permission to mutate records.','Internal identifiers, private notes, contact details, unrelated health data and raw record payloads are excluded.','Showing '+rows.length+' of '+eligible.length+' '+(specific?'keyword-matching':'eligible')+' shareable rows ('+candidate.length+' total candidates in the selected category).',...(ts.length&&!matching.length?['No specific keyword match was found. Rephrase or ask to browse the category; do not assume a record is absent.']:[]),...(scope==='profile'?['Optional setup and profile values are self-reported, may be outdated, and are not medical facts or grounds for calorie, weight-loss or diagnostic prescriptions.']:[]),...(scope==='performance_goals'?['Targets are in canonical stored units and are not evidence of attainment; compare with separately authorized checked actuals.']:[])];
 return {schema:'basecamp-lookup-v1',lookupHash:createHash('sha256').update(q).digest('hex'),category:LOOKUP_SCOPES[scope].label,date,...(endDate!==undefined?{endDate}:{}),rows:rows.length?rows:[row('Search','No shareable saved records found.')],limitations};
}
module.exports={LOOKUP_SCOPES,validLookup,buildLookup};

