'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// The original 5.x planner still needs to interoperate with the current chat client.
const prod=fs.readFileSync('classic.html','utf8'),chat=fs.readFileSync('intelligence-actions.html','utf8');
const between=(s,a,b)=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start,a);return s.slice(start+a.length,end);};
const code=between(prod,'// INTELLIGENCE_LAUNCH_START','// INTELLIGENCE_LAUNCH_END');
assert.ok(prod.includes('App build 5.3.18.22'));
assert.ok(prod.includes('openBasecampLaunchSection(window.location.search);'));
assert.ok(!/fetch\(|localStorage|Firestore|transaction|confirmCall|savePlanner/.test(code));
const calls=[];
const showTab=(...a)=>calls.push(['showTab',...a]),openListGroceries=()=>calls.push(['openListGroceries']),openListsOverview=()=>calls.push(['openListsOverview']),openProgress=(...a)=>calls.push(['openProgress',...a]);
const open=new Function('showTab','openListGroceries','openListsOverview','openProgress',code+';return openBasecampLaunchSection;')(showTab,openListGroceries,openListsOverview,openProgress);
const routes={
 train:['showTab','workouts'],nutrition:['showTab','menu'],groceries:['openListGroceries'],
 tasks:['showTab','todos','upcoming'],habits:['showTab','todos','habits'],life:['openListsOverview'],
 health:['openProgress','health'],goals:['openProgress','goals']
};
const actionSets=chat.match(/const WORKOUT_ACTIONS=new Set\(\[[^\n]+\]\);\s*const MEAL_ACTIONS=new Set\(\[[^\n]+\]\);/)[0];
const helpers=new Function(actionSets+between(chat,'// PLANNER_LINKS_START','// PLANNER_LINKS_END')+';return {plannerUrl,plannerDestinationForAction,SCOPES_TO_PLANNER,PLANNER_DESTINATIONS,WORKOUT_ACTIONS,MEAL_ACTIONS};')();
assert.deepEqual(Object.keys(helpers.PLANNER_DESTINATIONS).sort(),Object.keys(routes).sort());
for(const [key,expected] of Object.entries(routes)){
 const url=new URL(helpers.plannerUrl(key),'https://example.test/Basecamp/intelligence-actions.html');
 assert.equal(url.origin,'https://example.test');assert.equal(url.pathname,'/Basecamp/index.html');
 assert.deepEqual([...url.searchParams.entries()],[['bc-open',key],['build','6.0.0']]);
 calls.length=0;open(url.search);assert.deepEqual(calls,[expected],key);
}
for(const invalid of ['', '?build=5.3.18.22','?build=6.0.0','?bc-open=__proto__','?bc-open=constructor','?bc-open=../secrets','?bc-open=https://outside.test','?bc-open=habits&bc-open=train','?bc-open=%3Cscript%3E']){
 calls.length=0;open(invalid);assert.deepEqual(calls,[['showTab','home']],invalid);
}
for(const type of helpers.WORKOUT_ACTIONS)assert.equal(helpers.plannerDestinationForAction(type),'train',type);
for(const type of helpers.MEAL_ACTIONS)assert.equal(helpers.plannerDestinationForAction(type),'nutrition',type);
const actionNames=chat.match(/const ACTION_NAMES=(\{[^\n]+\});/)[1];
const actionKeys=Object.keys(new Function('return ('+actionNames+')')());
for(const type of actionKeys)assert.ok(helpers.plannerUrl(helpers.plannerDestinationForAction(type)),type);
for(const type of ['constructor','anything','__proto__',null]){assert.equal(helpers.plannerDestinationForAction(type),null);assert.equal(helpers.plannerUrl(type),null);}
assert.deepEqual(helpers.SCOPES_TO_PLANNER,{fitness:'train',nutrition:'nutrition',activity:'health',life:'life',goals:'goals'});
// Parse classic inline scripts (the module uses static imports and is unchanged).
for(const m of prod.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))if(!/type=["']module|src=/.test(m[1]))new vm.Script(m[2]);
console.log('PASS: classic navigation contract with current planner links, all action/scope destinations, safe relative URLs, invalid link fallback, normal Home boot, classic script syntax.');
