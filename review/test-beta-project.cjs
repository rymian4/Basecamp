'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
test('all active beta auth and callable URLs target only the new project',()=>{
 for(const path of ['index.html','alpha-connected.html','beta.html','alpha-connected.js','releases/6.0.4/alpha-connected.js','intelligence-6.0.4.html','intelligence-actions.html','intelligence-alpha.html','intelligence-context.html','intelligence-awareness.html','intelligence-conversation.html']){
  const source=read(path);
  assert.doesNotMatch(source,/meal-planner-e6f56|352648482315/,path);
  assert.match(source,/basecamp-app-beta/,path);
 }
 const beta=read('beta.html');
 assert.match(beta,/basecampBetaOpen/);assert.match(beta,/https:\/\/us-central1-basecamp-app-beta.cloudfunctions.net/);
 const index=read('index.html');assert.match(index,/releases\/6.0.4\/alpha-connected.js/);assert.doesNotMatch(index,/classic\.html/);
 assert.match(read('releases/6.0.4/intelligence-access.js'),/basecamp.intelligence.access.v1:basecamp-app-beta:/);
 assert.match(read('releases/6.0.4/alpha-connected.js'),/basecamp.pending.v6:basecamp-app-beta:/);
 assert.match(read('releases/6.0.0/alpha-connected.js'),/meal-planner-e6f56/);
});
