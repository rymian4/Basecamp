import {polishSettings} from './settings-polish.mjs?v=12.6.0';
import {installCalendarHome} from './calendar-home.mjs?v=12.2.9';
// Alpha 12.3.3 sandbox only. No credentials, authorization URLs, or live API calls.
export const ALPHA_VERSION='12.3.3';
export const MODE='mock';
export const PROFILES=Object.freeze(['sample-a','sample-b']);
const PREFIX='basecamp.sandbox.integrations.v12:';
const ACTIVE=PREFIX+'active-profile';
import {PROVIDERS} from './providers.mjs';
export {PROVIDERS};
const has=(o,k)=>Object.hasOwn(o,k);
function requireProfile(id){if(!PROFILES.includes(id))throw Error('Unknown test profile');return id}
function requireProvider(id){if(!has(PROVIDERS,id)||PROVIDERS[id].availability!=='mock')throw Error('Integration is not available in this alpha');return PROVIDERS[id]}
function allowedScopes(provider,scopes){
 const valid=requireProvider(provider).scopes.map(s=>s.id);
 if(!Array.isArray(scopes)||!scopes.length||scopes.length>valid.length||scopes.some(v=>typeof v!=='string'||!valid.includes(v))||new Set(scopes).size!==scopes.length)throw Error('Choose valid test permissions');
 return valid.filter(s=>scopes.includes(s));
}
const clone=v=>JSON.parse(JSON.stringify(v));
function write(storage,key,value){storage.setItem(key,value);if(storage.getItem(key)!==value)throw Error('Test storage unavailable')}
export function activeProfile(storage){const id=storage.getItem(ACTIVE);return PROFILES.includes(id)?id:PROFILES[0]}
export function selectProfile(storage,id){write(storage,ACTIVE,requireProfile(id))}
export function profileStorage(storage,id){
 const prefix=PREFIX+requireProfile(id)+':';
 return {getItem:key=>storage.getItem(prefix+key),setItem:(key,value)=>write(storage,prefix+key,String(value)),removeItem:key=>storage.removeItem(prefix+key),reset(){
  const keys=[];for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(prefix))keys.push(key)}
  for(const key of keys)storage.removeItem(key);
 }};
}
const blank=owner=>({version:1,mode:MODE,owner,revision:0,connections:{}});
function positiveTime(n){return typeof n==='number'&&Number.isFinite(n)&&n>=0}
function normalized(owner,raw){
 if(raw===null)return blank(owner);
 const s=JSON.parse(raw);
 if(s?.version!==1||s.mode!==MODE||s.owner!==owner||!Number.isSafeInteger(s.revision)||s.revision<0||!s.connections||typeof s.connections!=='object'||Array.isArray(s.connections))throw Error('Invalid test connection state');
 const clean=blank(owner);clean.revision=s.revision;
 for(const [id,r] of Object.entries(s.connections)){
  requireProvider(id);
  if(!r||r.mode!==MODE||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>s.revision||!positiveTime(r.connectedAt))throw Error('Invalid test connection');
  const entry={mode:MODE,revision:r.revision,scopes:allowedScopes(id,r.scopes),connectedAt:r.connectedAt};
  if(r.check!==undefined){
   if(!r.check||!positiveTime(r.check.at)||!['ok','error'].includes(r.check.status))throw Error('Invalid connection check');
   entry.check={at:r.check.at,status:r.check.status};
  }
  clean.connections[id]=entry;
 }
 return clean;
}
export function createMockAdapters(){
 // Fixture counts are only health checks for the interface and not a
 // representation of the real stores, inventory, calendars or accounts.
 return Object.freeze({
  calendar:Object.freeze({async check({scopes}){if(!scopes.includes('calendar.events.read'))throw Error('Missing test permission');return true}}),
  kroger:Object.freeze({async check({scopes}){if(!scopes.some(s=>s==='stores.read'||s==='products.read'))throw Error('Missing test permission');return true}})
 });
}
export function createConnectionService({storage,profile,clock=()=>Date.now(),adapters=createMockAdapters()}){
 requireProfile(profile);const device=profileStorage(storage,profile),key='connections';
 const load=()=>normalized(profile,device.getItem(key));
 function persist(state){device.setItem(key,JSON.stringify(state))}
 const now=()=>{const time=clock();if(!positiveTime(time))throw Error('Invalid timestamp');return time};
 function nextRevision(s){if(!Number.isSafeInteger(s.revision+1))throw Error('Test revision exhausted');return ++s.revision}
 function status(id){requireProvider(id);const r=load().connections[id];return r?clone({...r,status:'connected'}):{status:'disconnected',mode:MODE,scopes:[]}}
 function connect(id,scopes){
  const granted=allowedScopes(id,scopes),s=load(),revision=nextRevision(s);
  // Each explicit grant replaces the preceding grant and invalidates pending checks.
  s.connections[id]={mode:MODE,revision,scopes:granted,connectedAt:now()};persist(s);return status(id)
 }
 function disconnect(id){requireProvider(id);const s=load();if(!has(s.connections,id))return status(id);nextRevision(s);delete s.connections[id];persist(s);return status(id)}
 async function check(id){
  requireProvider(id);const before=status(id);if(before.status!=='connected')throw Error('Connect this test provider first');
  let result='error';
  try{if(await adapters[id]?.check({scopes:[...before.scopes],profile}))result='ok'}catch{}
  const s=load(),current=s.connections[id];
  // A delayed test response must never resurrect a disconnected or replaced grant.
  if(!current||current.revision!==before.revision||current.connectedAt!==before.connectedAt)return {stale:true,status:status(id)};
  current.check={at:now(),status:result};persist(s);return {stale:false,status:status(id)}
 }
 return Object.freeze({profile,status,connect,disconnect,check});
}
export function addIntegrationSettings(html){
 function once(from,to){if(html.split(from).length!==2)throw Error('Unexpected Alpha planner template');html=html.replace(from,to)}
 once('<section class="v6-settings-group"><h3>Intelligence</h3>','<section class="v6-settings-group"><h3>Connections</h3><button type="button" id="bc-integrations-alpha" aria-haspopup="dialog">Calendar &amp; other integrations</button></section><section class="v6-settings-group"><h3>Intelligence</h3><button type="button" id="bc-assistant-preference">Preferred assistant</button><button type="button" id="bc-assistant-settings">Connected assistants</button>');
 once('function connectEditor(send){','function connectEditor(send){\n document.getElementById("bc-integrations-alpha").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();send({type:"integrations-open"})};\n document.getElementById("bc-assistant-preference").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();send({type:"assistant-preference-open"})};\n document.getElementById("bc-assistant-settings").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();send({type:"assistant-settings-open"})};');
 once('<div id="v6-life-modules">','<div id="v6-life-modules"><div class="home-card bc-life-calendar-card" id="bc-alpha-calendar-card"><div class="home-card-head"><h3>Calendar &amp; schedule</h3><button type="button" class="home-link" id="bc-alpha-calendar-open" aria-haspopup="dialog">Open calendar →</button></div><div data-bc-cal-life><p class="muted">Open Calendars to connect or enable your seven-day agenda.</p></div></div>');
 once('function connectEditor(send){','function connectEditor(send){\n document.getElementById("bc-alpha-calendar-open").onclick=()=>send({type:"calendar-open"});');
 once('App build 6.1.10','Alpha 12.6.0 · 6.1.10 base');
 return installCalendarHome(polishSettings(html))
}

