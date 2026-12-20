// Native setup leaf operations. Never access basecampPrivateProfile, notes,
// measurement systems, body/diet targets, credentials or layout settings.
import {OAuthError} from './oauth.mjs';
const fail=(code='invalid_action',status=400)=>{throw new OAuthError(code,status)};
const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const get=(v,k)=>map(v)&&Object.hasOwn(v,k)?v[k]:undefined;
export const PROFILE=Object.freeze({
 location:['','gym','home','outdoors','mixed'],
 style:['strength','conditioning','cardio','mobility','sports','balanced'],
 equipment:['bodyweight','dumbbells','barbells','machines','bands','cardio'],
 duration:['','20','30','45','60','75'],
 meals:['','quick','prep','family','variety'],
 approach:['','omnivore','vegetarian','vegan','pescatarian'],
 planning:['groceries','recipes','daily','weekly'],
 life:['tasks','habits','lists','routines'],
 wellness:['sleep','energy','mood','activity','recovery']
});
export const MULTI=['style','equipment','planning','life','wellness'];
const FOCUS=['fitness','nutrition','life','health'];
export const GOALS=Object.freeze({
 weeklyWorkouts:['sessions/week',1,7],
 habitPercent:['%',1,100],
 steps:['steps/day',1,30000],
 exerciseMinutes:['min/day',1,120],
 sleepHours:['h/night',1,12]
});
const goalValue=(key,value)=>{const spec=get(GOALS,key);return !!spec&&typeof value==='number'&&Number.isFinite(value)&&value>=spec[1]&&value<=spec[2]&&(key==='sleepHours'?Number.isInteger(value*10):Number.isInteger(value))};
function preferenceValue(key,value){
 const options=get(PROFILE,key);
 if(!options)fail();
 if(!MULTI.includes(key)){if(!options.includes(value))fail();return value}
 if(!Array.isArray(value)||value.length>options.length||new Set(value).size!==value.length||value.some(x=>!options.includes(x)))fail();
 return options.filter(x=>value.includes(x))
}
const encode=v=>typeof v==='string'?{stringValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
export const setupType=t=>t==='set_profile_preference'?'profile':t==='set_goal'?'goals':null;
export function normalizeSetup(c){
 const kind=setupType(c.type),key=kind==='profile'?'preference':'goal';
 if(!kind||!map(c)||Object.keys(c).length!==3||Object.keys(c).some(k=>!['type',key,'value'].includes(k))||typeof c[key]!=='string')fail();
 if(kind==='profile')return {type:c.type,preference:c.preference,value:preferenceValue(c.preference,c.value)};
 if(!goalValue(c.goal,c.value))fail();
 return {type:c.type,goal:c.goal,value:c.value}
}
const profilePath=k=>['preferences','basecampSetup','choices',k];
const goalPath=k=>['goals',k];
const setupVersion='preferences.basecampSetup.version';
const at=(data,path)=>path.reduce(get,data);
export function setupFields(c){
 return setupType(c.type)==='profile'?[setupVersion,profilePath(c.preference).join('.')]:[goalPath(c.goal).join('.')]
}
export function setupReadFields(category){
 return category==='profile'?[setupVersion,...['focus',...Object.keys(PROFILE)].map(k=>profilePath(k).join('.'))]:Object.keys(GOALS).map(k=>goalPath(k).join('.'))
}
export function setupRead(data,category){
 if(category==='profile'){
  if(at(data,['preferences','basecampSetup','version'])!==1)return {profileInitialized:false,preferences:{}};
  const preferences={},focus=at(data,profilePath('focus'));
  if(Array.isArray(focus)&&focus.length<=FOCUS.length&&new Set(focus).size===focus.length&&focus.every(x=>FOCUS.includes(x)))preferences.focus=focus;
  for(const key of Object.keys(PROFILE)){const v=at(data,profilePath(key));if(v!==undefined)try{preferences[key]=preferenceValue(key,v)}catch{}}
  return {profileInitialized:true,preferences}
 }
 // Expose saved well-formed values only. Never infer a goal from defaults.
 const goals={};for(const [k,[unit]] of Object.entries(GOALS)){const v=at(data,goalPath(k));if(goalValue(k,v))goals[k]={value:v,unit}}
 return {goals}
}
export function buildSetupPlan(data,c,today){
 const kind=setupType(c.type),key=kind==='profile'?c.preference:c.goal,path=kind==='profile'?profilePath(key):goalPath(key);
 if(kind==='profile'&&at(data,['preferences','basecampSetup','version'])!==1)fail('profile_setup_required',409);
 const old=at(data,path);
 // Reject malformed, unsupported or unusually large existing values rather
 // than leaking them in a preview. No whole-map writes.
 let previous=null;
 if(old!==undefined){
  if(kind==='profile'){try{previous=preferenceValue(key,old)}catch{fail('unsupported_planner',409)}}
  else{if(!goalValue(key,old))fail('unsupported_planner',409);previous=old}
 }
 if(JSON.stringify(previous)===JSON.stringify(c.value))fail('already_exists',409);
 return {field:'native',summary:{type:c.type,action:kind==='profile'?'Update profile preference':'Update goal',date:today,list:kind==='profile'?'Profile & interests':'My goals',setting:key,previousValue:previous,newValue:c.value,...(kind==='goals'?{unit:GOALS[key][0]}:{})},writes:[{path:['data',...path],operation:'value',value:encode(c.value)}]}
}
