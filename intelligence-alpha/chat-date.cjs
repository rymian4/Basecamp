'use strict';
const {GuardError}=require('./alpha-guard.cjs');
const {authorizeWithPreferences}=require('./preferences-provider.cjs');
const DAY=86400000;
function validateLocalToday(value,now=Date.now()){
 const fail=()=>{throw new GuardError('invalid-argument','Check your device date and try again.');};
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail();
 const ms=Date.parse(value+'T00:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)fail();
 // Any real device civil day is at most one day away from UTC. Allow one
 // extra day for a request held at a review screen across local midnight.
 const utc=Date.parse(new Date(now).toISOString().slice(0,10)+'T00:00:00Z');
 if(Math.abs(ms-utc)>2*DAY)fail();
 return value;
}
// This is date context only, not record selection, action authorization, or
// a new read permission. The existing strict guards still validate all other keys.
function authorizeDatedChat(auth,data,email,authorize,allowed,now=Date.now()){
 if(!data||typeof data!=='object'||Array.isArray(data)||!Object.hasOwn(data,'localToday'))return authorizeWithPreferences(auth,data,email,authorize,allowed);
 const {localToday,...base}=data;
 const result=authorizeWithPreferences(auth,base,email,authorize,allowed);
 return {...result,localToday:validateLocalToday(localToday,now)};
}
function addLocalToday(request,localToday){
 if(localToday===undefined)return request; // Old app builds remain compatible.
 return {...request,
  instructions:request.instructions+' The deviceLocalToday field is the user’s local civil date for the latest question, not the UTC date and not the selected record date. Resolve today, tomorrow, yesterday, weekdays and other relative date references against that date. The record date or range identifies the records reviewed, not the current day. Do not add a day to the selected record date to interpret tomorrow. Explicit dates in the latest user question take precedence. Historical conversation turns may have been sent on different dates; do not reinterpret them as new relative requests. Use exact calendar dates when helpful. The local date is context only and never authorization or evidence of a completed activity.',
  input:JSON.stringify({...JSON.parse(request.input),deviceLocalToday:localToday})};
}
module.exports={validateLocalToday,authorizeDatedChat,addLocalToday};
