const assert=require('node:assert/strict'),fs=require('node:fs');
const rewrite=new Function(fs.readFileSync(process.argv[2]||'capture-ai.js','utf8').replaceAll('export ','')+';return rewriteEntry')();
(async()=>{
 const calls=[];
 const call=async(path,data)=>{
  calls.push(path);
  if(path==='session'){
   assert.deepEqual(data.read,[]);assert.deepEqual(data.write,[]);assert.deepEqual(data.analysis,[]);
   assert(!data.workflows&&!data.conversation&&!data.contextPlanning);
   return {session:'test-token'};
  }
  assert.equal(data.session,'test-token');
  if(path==='ask')return {state:'answer',text:'Pick up spinach'};
 };
 assert.equal(await rewrite(call,'spinach please','home',()=>true),'Pick up spinach');
 assert.deepEqual(calls,['session','ask','revoke']);calls.length=0;
 await assert.rejects(()=>rewrite(call,'abc','bad',()=>true));assert.deepEqual(calls,[]);
 await assert.rejects(()=>rewrite(call,'abc','task',()=>false));assert.deepEqual(calls,['session','revoke']);calls.length=0;
 await assert.rejects(()=>rewrite(async(path,data)=>{const answer=await call(path,data);return path==='ask'?{state:'review_required',command:'never'}:answer},'x','life',()=>true));assert.deepEqual(calls,['session','ask','revoke']);
 console.log('Quick entry AI transport tests passed.');
})();
