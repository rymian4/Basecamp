import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contextSnapshot} from './native-context.mjs';
const date='2026-12-19';
const payload=(category,records)=>({category,date,readOnly:true,records});
test('context snapshot projects each supported domain, strips hidden keys and obvious sensitive strings',()=>{
 for(const [category,records,expected] of [
  ['life',{tasks:[{title:'Email someone@example.invalid',status:'open',notes:'private',id:'private'}],oneOffOpen:1},{tasks:[{title:'[redacted]',status:'open'}],oneOffOpen:1}],
  ['nutrition',{meals:[{name:'Test meal',status:'logged',protein:10,recipe:{secret:'private'}}],loggedTotals:{calories:{value:null,recordedMeals:0}}},{meals:[{name:'Test meal',status:'logged',protein:10}],loggedTotals:{calories:{value:null,recordedMeals:0}}}],
  ['wellness',{readings:{steps:{value:6000,unit:'steps',source:'synced'},private:{value:123}}},{readings:{steps:{value:6000,unit:'steps',source:'synced'}}}]
 ])assert.deepEqual(contextSnapshot({category,date},payload(category,records)).records,expected);
});
test('context rejects wrong category or date, unknown modes, excessive payloads and malformed ranges',()=>{
 assert.throws(()=>contextSnapshot({category:'fitness',date},payload('life',{})),e=>e.code==='native_context_invalid');
 assert.throws(()=>contextSnapshot({category:'fitness',date:'2026-12-20'},payload('fitness',{})));
 assert.throws(()=>contextSnapshot({category:'calendar',date},payload('calendar',{})));
 assert.throws(()=>contextSnapshot({category:'fitness',date},payload('fitness',{exercises:Array.from({length:61},()=>({name:'x'}))})),e=>e.code==='native_context_too_large');
 assert.throws(()=>contextSnapshot({category:'fitness',date,endDate:'2026-12-31'},payload('fitness',{})));
});
