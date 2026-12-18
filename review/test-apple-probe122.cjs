'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('Apple probe reports safe stage and HTTP status without provider messages or credentials',async()=>{
 const {safeError}=await import('../integrations-alpha/apple-probe-ui.mjs');
 const detail={stage:'event-read',reason:'provider-http',status:400};
 assert.match(safeError({code:'functions/unavailable',details:detail,message:'private account name'},'read'),/Apple event read.*HTTP 400/);
 assert.doesNotMatch(safeError({code:'unavailable',details:{...detail,reason:'secret password'},message:'private provider data'},'read'),/secret password|private provider data|not be deployed/);
 assert.match(safeError({},'read'),/discovery succeeded/);
 assert.match(safeError({},'availability'),/endpoint may not be deployed/);
});
