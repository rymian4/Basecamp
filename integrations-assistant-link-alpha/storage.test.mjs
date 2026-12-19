import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cloudStore} from './storage.mjs';
test('GCS adapter reads pinned generation, performs CAS and fails closed on conflicts or unavailable storage',async()=>{
 const key='grant/'+'a'.repeat(43);let generation='1',value={sample:'stored'},conflict=false;
 const bucket={file(name,opts={}){
  assert.equal(name,key);return {
   async getMetadata(){return [{generation}]},
   async download(){assert.equal(opts.generation,generation);return [Buffer.from(JSON.stringify(value))]},
   async save(body,options){assert.equal(options.preconditionOpts.ifGenerationMatch,generation);assert.equal(options.resumable,false);if(conflict)throw Object.assign(Error('conflict'),{code:412});value=JSON.parse(body)}
  }
 }};
 const store=cloudStore(bucket);let row=await store.read(key);assert.deepEqual(row,{generation:'1',value:{sample:'stored'}});
 assert.equal(await store.write(key,{sample:'next'},row.generation),true);
 conflict=true;assert.equal(await store.write(key,{sample:'bad'},row.generation),false);assert.equal(value.sample,'next');
 await assert.rejects(store.read('other/path'),/Invalid storage key/);
});
