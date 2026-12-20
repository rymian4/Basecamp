import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {choiceKey,validateChoices,presetChoices,selectedPreset,loadChoices,saveChoices,forgetChoices} from '../integrations-alpha/intelligence-preferences.mjs';
const choices={version:1,read:['life','fitness','wellness'],write:['life'],analysis:['fitness','wellness'],workflows:true};
const fakeStorage=()=>{const rows=new Map();return {rows,getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)}};
test('device choices are versioned, isolated by hashed account and removable; no live session or record persisted',async()=>{
 const a=await choiceKey('fixture-owner',webcrypto),b=await choiceKey('fixture-other',webcrypto),s=fakeStorage();
 assert.notEqual(a,b);assert.equal(a,await choiceKey('fixture-owner',webcrypto));assert.ok(!a.includes('fixture-owner'));
 assert.equal(loadChoices(s,a),null);assert.equal(saveChoices(s,a,choices),true);assert.deepEqual(loadChoices(s,a),choices);assert.equal(loadChoices(s,b),null);
 assert.deepEqual(Object.keys(JSON.parse(s.rows.get(a))).sort(),Object.keys(choices).sort());
 assert.equal(forgetChoices(s,a),true);assert.equal(loadChoices(s,a),null);
});
test('device choices reject malformed, injected, unsupported or invalid dependent permissions',()=>{
 const s=fakeStorage();
 for(const x of [{...choices,session:'live-token'},{...choices,read:['life'],analysis:['wellness']},{...choices,read:['life','life']},{...choices,write:['wellness']},{...choices,analysis:['calendar']},{...choices,version:2},{...choices,workflows:'true'}]){
  assert.equal(validateChoices(x),null);assert.equal(saveChoices(s,'test',x),false);
 }
 s.setItem('test','{"version":1,"read":"invalid"}');assert.equal(loadChoices(s,'test'),null);
 s.setItem('test','x'.repeat(3001));assert.equal(loadChoices(s,'test'),null);
});
test('storage failures do not automatically grant permissions or prevent sign-in',async()=>{
 const s={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};
 assert.equal(loadChoices(s,'x'),null);assert.equal(saveChoices(s,'x',choices),false);assert.equal(forgetChoices(s,'x'),false);
 assert.equal(await choiceKey(undefined,webcrypto),null);assert.equal(await choiceKey('x',null),null);
});
test('context planning choices require dependent permissions and preserve legacy opt-out',()=>{
 const s=fakeStorage(),p={...choices,write:['life','fitness'],contextPlanning:true};
 assert.equal(saveChoices(s,'x',p),true);assert.deepEqual(loadChoices(s,'x'),p);
 assert.equal(validateChoices(choices).contextPlanning,undefined);
 assert.equal(validateChoices({...choices,contextPlanning:true}),null);
 assert.equal(validateChoices({...p,contextPlanning:'true'}),null);
 assert.equal(validateChoices({...p,analysis:['wellness']}),null);
});
test('conversation selection is optional, boolean and never contains conversation messages',()=>{
 assert.deepEqual(validateChoices({...choices,conversation:true}),{...choices,conversation:true});
 assert.equal(validateChoices({...choices,conversation:[{user:'private',assistant:'reply'}]}),null);
 assert.equal(validateChoices({...choices,conversation:true,history:[]}),null);
});

test('presets are fresh valid explicit category envelopes and custom changes are detected',()=>{
 const full=presetChoices('full'),read=presetChoices('read'),clear=presetChoices('clear');
 for(const [key,choice] of [['full',full],['read',read],['clear',clear]]){assert.deepEqual(validateChoices(choice),choice);assert.equal(selectedPreset(choice),key)}
 assert.equal(full.read.length,13);assert.equal(full.write.length,12);assert.equal(full.analysis.length,4);
 assert.ok(!full.write.includes('wellness'));assert.ok(full.read.includes('calendar'));assert.equal(full.contextPlanning,true);
 assert.equal(selectedPreset({...full,analysis:full.analysis.filter(k=>k!=='wellness')}),null);
 full.read.pop();assert.equal(presetChoices('full').read.length,13);
 assert.deepEqual(read.write,[]);assert.deepEqual(read.analysis,[]);assert.equal(clear.contextPlanning,false);
 assert.equal(presetChoices('unknown'),null);
});
