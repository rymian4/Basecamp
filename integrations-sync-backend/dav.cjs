'use strict';
// Narrow Apple CalDAV adapter. External destinations are never client supplied.
const {createHash}=require('node:crypto');
const {SaxesParser}=require('saxes');
const DAV='DAV:',CAL='urn:ietf:params:xml:ns:caldav',APPLE='http://apple.com/ns/ical/';
const ROOT='https://caldav.icloud.com/';
const MAX_XML=1024*1024,MAX_CALENDARS=60;
class ProbeError extends Error{constructor(code,message,details){super(message);this.code=code;this.details=details}}
const invalidResponse=()=>new ProbeError('unavailable','Apple returned an unsupported calendar response.');
function appleURL(value,base=ROOT){
 let u;try{u=new URL(value,base)}catch{throw invalidResponse()}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!/^((p[0-9]{1,5}-)?caldav)\.icloud\.com$/.test(u.hostname)||u.href.length>2048)throw invalidResponse();
 return u.href
}
function parseXML(text){
 if(typeof text!=='string'||Buffer.byteLength(text)>MAX_XML||/<!DOCTYPE|<!ENTITY/i.test(text))throw invalidResponse();
 let root,stack=[],count=0,failed=false;
 const p=new SaxesParser({xmlns:true});
 p.on('doctype',()=>{failed=true});
 p.on('error',()=>{failed=true});
 p.on('opentag',tag=>{
  if(++count>18000||stack.length>40)throw invalidResponse();
  // Only retain the standard unqualified CalDAV component name attribute.
  const component=tag.uri===CAL&&tag.local==='comp'?Object.values(tag.attributes).find(a=>a.local==='name'&&!a.uri)?.value:undefined;
  const n={name:tag.local,uri:tag.uri,text:'',children:[],...(typeof component==='string'?{component:component.toUpperCase()}: {})};
  if(stack.length)stack.at(-1).children.push(n);else if(root)throw invalidResponse();else root=n;
  stack.push(n)
 });
 p.on('text',t=>{if(stack.length)stack.at(-1).text+=t});
 p.on('cdata',t=>{if(stack.length)stack.at(-1).text+=t});
 p.on('closetag',()=>stack.pop());
 try{p.write(text).close()}catch{throw invalidResponse()}
 if(failed||!root||root.uri!==DAV||root.name!=='multistatus'||stack.length)throw invalidResponse();
 return root
}
const children=(n,uri,name)=>(n?.children||[]).filter(c=>c.uri===uri&&c.name===name);
const child=(n,uri,name)=>children(n,uri,name)[0];
function properties(response){
 const list=[];
 for(const stat of children(response,DAV,'propstat'))if(/^HTTP\/\d(?:\.\d)? 200(?: |$)/.test(child(stat,DAV,'status')?.text.trim()||''))list.push(...(child(stat,DAV,'prop')?.children||[]));
 return list
}
const prop=(r,u,n)=>properties(r).find(x=>x.uri===u&&x.name===n);
const textProp=(r,u,n)=>prop(r,u,n)?.text.trim();
function extractHref(r,u,n,base){
 const href=child(prop(r,u,n),DAV,'href')?.text.trim();if(!href)throw invalidResponse();return appleURL(href,base)
}
function displayName(value){return String(value||'Calendar').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,100)||'Calendar'}
const opaqueId=url=>createHash('sha256').update(url).digest('hex');
const xml=(tag,contents)=>'<?xml version="1.0" encoding="UTF-8"?><'+tag+' xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:A="http://apple.com/ns/ical/">'+contents+'</'+tag+'>';
const findBody=props=>xml('D:propfind','<D:prop>'+props+'</D:prop>');
function credentials(email,password){return 'Basic '+Buffer.from(email+':'+password,'utf8').toString('base64')}
async function boundedBody(response){
 const size=Number(response.headers.get('content-length'));if(Number.isFinite(size)&&size>MAX_XML){await response.body?.cancel();throw invalidResponse()}
 if(!response.body)throw invalidResponse();
 const reader=response.body.getReader(),chunks=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_XML){await reader.cancel();throw invalidResponse()}chunks.push(Buffer.from(value))}}
 catch(e){if(e instanceof ProbeError)throw e;throw new ProbeError('unavailable','Apple did not return a complete response.')}
 finally{reader.releaseLock()}
 return Buffer.concat(chunks).toString('utf8')
}
function createAppleAdapter({fetcher=fetch,clock=()=>Date.now()}={}){
 async function request(method,url,body,depth,auth,signal){
  const stage=method==='REPORT'?'event-read':'calendar-discovery';
  const diagnostic=(reason,status)=>({stage,reason,...(Number.isInteger(status)&&status>=100&&status<=599?{status}:{})});
  if(!['PROPFIND','REPORT'].includes(method)||![0,1].includes(depth))throw invalidResponse();
  let destination=appleURL(url);
  for(let redirects=0;redirects<=3;redirects++){
   let response;
   try{response=await fetcher(destination,{method,headers:{Authorization:auth,'Content-Type':'application/xml; charset=utf-8',Accept:'application/xml, text/xml',Depth:String(depth)},body,redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])})}catch{throw new ProbeError('unavailable','Apple could not be reached. Try again later.',diagnostic('network-or-timeout'))}
   if([301,302,307,308].includes(response.status)){
    const location=response.headers.get('location');await response.body?.cancel();
    if(!location||redirects===3)throw invalidResponse();destination=appleURL(location,destination);continue
   }
   if(response.status===401||response.status===403){await response.body?.cancel();throw new ProbeError('permission-denied','Apple rejected the request.',diagnostic('provider-denied',response.status))}
   if(response.status!==207){await response.body?.cancel();throw new ProbeError('unavailable','Apple calendar access is not available right now.',diagnostic('provider-http',response.status))}
   try{return {tree:parseXML(await boundedBody(response)),url:destination}}catch{throw new ProbeError('unavailable','Apple returned an unsupported or incomplete calendar response.',diagnostic('unsupported-response',response.status))}
  }
  throw invalidResponse()
 }
 const firstResponse=t=>{const r=children(t,DAV,'response');if(r.length!==1)throw invalidResponse();return r[0]};
 async function discover(auth,signal){
  const root=await request('PROPFIND',ROOT,findBody('<D:current-user-principal/>'),0,auth,signal);
  const principal=extractHref(firstResponse(root.tree),DAV,'current-user-principal',root.url);
  const pr=await request('PROPFIND',principal,findBody('<C:calendar-home-set/>'),0,auth,signal);
  const home=extractHref(firstResponse(pr.tree),CAL,'calendar-home-set',pr.url);
  const list=await request('PROPFIND',home,findBody('<D:resourcetype/><D:displayname/><C:supported-calendar-component-set/><A:calendar-color/>'),1,auth,signal);
  const responses=children(list.tree,DAV,'response'),found=new Map();
  for(const r of responses){
   if(!child(prop(r,DAV,'resourcetype'),CAL,'calendar'))continue;
   const components=prop(r,CAL,'supported-calendar-component-set');
   if(components&&!children(components,CAL,'comp').some(c=>c.component==='VEVENT'))continue;
   const raw=child(r,DAV,'href')?.text.trim();if(!raw)continue;
   // An Apple calendar may be on a different approved iCloud shard.
   const url=appleURL(raw,list.url),id=opaqueId(url);
   found.set(id,{id,url,name:displayName(textProp(r,DAV,'displayname'))});
   if(found.size>MAX_CALENDARS)throw new ProbeError('resource-exhausted','Too many calendars for this initial test.');
  }
  return [...found.values()]
 }
 // Calendar actions are deliberately separate from existing read-only sync.
 const {normalizeCommand,makeEvent,simpleEvent,updateEvent,dayInZone,HASH}=require('./calendar-events.cjs');
 const conflict=()=>new ProbeError('aborted','Calendar or event changed. Read it again and request a new preview.');
 const childResource=(source,raw)=>{
  const base=new URL(source),url=new URL(appleURL(raw,source));
  if(!base.pathname.endsWith('/')||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw invalidResponse();
  const leaf=url.pathname.slice(base.pathname.length);
  if(!leaf||leaf.includes('/')||/%(?:2f|5c|2e|25|00)/i.test(leaf)||!leaf.endsWith('.ics'))throw invalidResponse();
  return url.href
 };
 async function prepareCalendar({email,password,command,timeZone,operationId}){
  const c=normalizeCommand(command,timeZone,clock());
  if(!/^[a-f0-9]{32}$/.test(operationId))throw invalidResponse();
  const auth=credentials(email,password),signal=AbortSignal.timeout(25000);
  const source=(await discover(auth,signal)).find(s=>s.id===c.calendarId);
  if(!source)throw conflict();
  let url,previousValue=null,body=null,etag=null,rawHash=null;
  if(c.type==='create_calendar_event'){
   url=childResource(source.url,'basecamp-'+operationId+'.ics');
   body=makeEvent(c,'basecamp-'+operationId+'@basecamp',clock())
  }else{
   const {start,end}=require('./range.cjs').boundedWindow(c.date,1,clock());
   const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.000Z$/,'Z');
   const report=xml('C:calendar-query','<D:prop><D:getetag/><C:calendar-data/></D:prop><C:filter><C:comp-filter name="VCALENDAR"><C:comp-filter name="VEVENT"><C:time-range start="'+stamp(start)+'" end="'+stamp(end)+'"/></C:comp-filter></C:comp-filter></C:filter>');
   const r=await request('REPORT',source.url,report,1,auth,signal);
   if(r.url!==source.url)throw conflict();
   const matches=[];
   for(const item of children(r.tree,DAV,'response')){
    const raw=child(item,DAV,'href')?.text.trim();if(!raw)continue;
    const target=appleURL(raw,r.url);
    if(opaqueId(target)===c.eventId)matches.push({item,url:childResource(source.url,target)})
   }
   if(matches.length!==1)throw conflict();
   ({url}=matches[0]);const item=matches[0].item;
   etag=textProp(item,DAV,'getetag');if(typeof etag!=='string'||!/^"[^"\x00-\x20\x7f]{1,160}"$/.test(etag))throw conflict();
   const raw=prop(item,CAL,'calendar-data')?.text,parsed=simpleEvent(raw,timeZone,clock());
   previousValue=parsed.value;rawHash=HASH(raw);
   const startDay=previousValue.allDay?previousValue.start:dayInZone(Date.parse(previousValue.start),timeZone);
   if(startDay!==c.date)throw conflict();
   if(c.type==='update_calendar_event')body=updateEvent(parsed,c,clock());
  }
  const newValue=c.type==='cancel_calendar_event'?null:{title:c.title,allDay:c.allDay,start:c.start,end:c.end};
  const preview={action:c.type==='create_calendar_event'?'Create event':c.type==='update_calendar_event'?'Edit event':'Cancel event',calendar:source.name,calendarId:source.id,timeZone,date:c.date||(c.allDay?c.start:dayInZone(Date.parse(c.start),timeZone)),previousValue,newValue};
  return {preview,proof:{resource:opaqueId(url),etag,rawHash},internal:{url,body,auth,signal}}
 }
 async function previewCalendar(args){const {preview,proof}=await prepareCalendar(args);return {preview,proof}}
 async function commitCalendar(args,expected,recheck){
  const prepared=await prepareCalendar(args);
  if(JSON.stringify(prepared.preview)!==JSON.stringify(expected.preview)||JSON.stringify(prepared.proof)!==JSON.stringify(expected.proof))throw conflict();
  await recheck();
  const {url,body,auth}=prepared.internal,creating=args.command.type==='create_calendar_event',deleting=args.command.type==='cancel_calendar_event';
  const headers={Authorization:auth,...(creating?{'If-None-Match':'*'}:{'If-Match':prepared.proof.etag}),...(!deleting?{'Content-Type':'text/calendar; charset=utf-8'}:{})};
  // Never follow write redirects, retry an unknown outcome, or send an invitation.
  let res;try{res=await fetcher(url,{method:deleting?'DELETE':'PUT',headers,...(!deleting?{body}:{}),redirect:'manual',signal:AbortSignal.timeout(10000)})}catch{throw new ProbeError('unknown-outcome','Check Apple Calendar before trying again.')}
  await res.body?.cancel().catch(()=>{});
  if(res.status===412||res.status===404||res.status===409)throw conflict();
  if(res.status===401||res.status===403)throw new ProbeError('permission-denied','Apple denied the calendar write.');
  if(!(creating?[201]:deleting?[200,204]:[200,204]).includes(res.status))throw new ProbeError('unknown-outcome','Check Apple Calendar before trying again.');
  return {state:'saved',action:prepared.preview,eventId:prepared.proof.resource}
 }
 const publicSource=({id,name})=>({id,name,provider:'apple'});
 async function listCalendars({email,password}){
  const signal=AbortSignal.timeout(30000);return (await discover(credentials(email,password),signal)).map(publicSource)
 }
 async function readCalendars({email,password,calendarIds,timeZone,from,days}){
  const window=from===undefined&&days===undefined?null:require('./range.cjs').boundedWindow(from,days,clock());
  const auth=credentials(email,password),signal=AbortSignal.timeout(60000),sources=await discover(auth,signal);
  const selected=calendarIds.map(id=>sources.find(x=>x.id===id));if(selected.some(s=>!s))throw new ProbeError('failed-precondition','Calendar list changed. Discover calendars again.');
  const now=new Date(clock());if(!Number.isFinite(now.valueOf()))throw invalidResponse();
  const start=window?.start||new Date(now);if(!window){start.setUTCHours(0,0,0,0);start.setUTCDate(start.getUTCDate()-1)}
  const end=window?.end||new Date(start);if(!window)end.setUTCDate(end.getUTCDate()+9);
  const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.000Z$/,'Z');
  // RFC 4791: calendar-query is in the CalDAV namespace, not DAV.
  const bounds='start="'+stamp(start)+'" end="'+stamp(end)+'"';
  const report=expanded=>xml('C:calendar-query','<D:prop><D:getetag/>'+(expanded?'<C:calendar-data><C:expand '+bounds+'/></C:calendar-data>':'<C:calendar-data/>')+'</D:prop><C:filter><C:comp-filter name="VCALENDAR"><C:comp-filter name="VEVENT"><C:time-range '+bounds+'/></C:comp-filter></C:comp-filter></C:filter>');
  const {parseCalendarSnapshot}=await import('./snapshot.mjs');
  const result=[];let total=0;
  // Fetch only selected collections. No PUT, POST, DELETE, scheduling, or edits.
  for(const source of selected){
   let r,expanded=true;
   try{r=await request('REPORT',source.url,report(true),1,auth,signal)}catch(error){
    // Only explicit unsupported-query responses warrant one ordinary read retry.
    // Never retry auth denial, timeout, invalid redirects, or malformed data.
    if(error?.details?.reason!=='provider-http'||![400,422,501].includes(error.details.status))throw error;
    expanded=false;r=await request('REPORT',source.url,report(false),1,auth,signal)
   }
   const warnings={recurring:0,unsupported:0,cancelled:0,duplicate:0};const events=[];const seen=new Set();
   for(const item of children(r.tree,DAV,'response')){
    const data=prop(item,CAL,'calendar-data')?.text;if(!data)continue;
    const remoteHref=child(item,DAV,'href')?.text.trim();
    if(!remoteHref){warnings.unsupported++;continue}
    const resource=opaqueId(appleURL(remoteHref,r.url));if(seen.has(resource)){warnings.duplicate++;continue}seen.add(resource);
    try{
     const parsed=parseCalendarSnapshot(data,{expanded,timeZone,range:{start:start.valueOf(),end:end.valueOf()}});
     for(const k of Object.keys(warnings))warnings[k]+=parsed.warnings[k];
     for(const e of parsed.events){events.push({...e,id:resource+':'+e.id});if(++total>600)throw new ProbeError('resource-exhausted','Too many events for this initial test. Select fewer calendars.')}
    }catch(e){if(e instanceof ProbeError)throw e;warnings.unsupported++}
   }
   result.push({...publicSource(source),events,warnings,expansion:expanded?'requested':'ordinary-read'})
  }
  return {sources:result,range:{start:start.toISOString(),end:end.toISOString(),...(window?{from,days}:{})},mode:'one-time-read'}
 }
 return {listCalendars,readCalendars,previewCalendar,commitCalendar}
}
module.exports={createAppleAdapter,ProbeError,appleURL,parseXML};
