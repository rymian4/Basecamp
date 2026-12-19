import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connection,overview,listTasks} from './fixtures.mjs';
test('sample data explicitly fictional, fixed date, no linked account/writes, deterministic isolated copy',()=>{
 const status=connection();assert.equal(status.mode,'synthetic-demo');assert.equal(status.sampleDate,'2030-01-15');
 assert.equal(status.accountLinked,false);assert.equal(status.writesEnabled,false);
 for(const section of ['all','fitness','nutrition','life']){
  const a=overview(section);assert.equal(a.mode,'synthetic-demo');assert.equal(a.accountLinked,false);
  if(section!=='all')assert.deepEqual(Object.keys(a).filter(k=>['fitness','nutrition','life'].includes(k)),[section]);
 }
 assert.equal(overview('life').life.openTasks,2);assert.equal(overview('life').life.completedTasks,1);
 const copy=listTasks('all');copy.tasks[0].title='Changed';assert.equal(listTasks('all').tasks[0].title,'Return library book');
 assert.deepEqual(listTasks('completed').tasks.map(t=>t.id),['sample-task-2']);
 for(const v of ['__proto__','health',{},null]){assert.throws(()=>overview(v));assert.throws(()=>listTasks(v))}
});
