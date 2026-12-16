const assert=require('node:assert/strict'),fs=require('node:fs');
class El{constructor(id='',tag='div'){this.id=id;this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.value='';this._text='';this.handlers={};this.validity={valid:true};}addEventListener(n,f){this.handlers[n]=f;}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;this._text='';}set textContent(v){this._text=v;this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}}
(async()=>{
 const code=fs.readFileSync('intelligence-awareness.html','utf8').split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
 const ids=['status','status-label','sign-in','sign-out','clear','scope','date','review','feedback','review-panel','context-title','context-date','rows','limits','ask-panel','question','send','response-panel','response'];
 const els=Object.fromEntries(ids.map(x=>[x,new El(x)]));
 const doc={getElementById:id=>els[id],createElement:tag=>new El('',tag),createTextNode:s=>{let e=new El('','#text');e.textContent=s;return e}};
 let listener,requests=[],fail=false;
 const mock=(f,n)=>async payload=>{
  requests.push({name:n,payload});
  if(n==='basecampIntelligenceContextPreview')return {data:{context:{category:'Activity',date:payload.date,rows:[{label:'Steps',value:'5120 <img src=x>'}],limitations:['Today may be partial.']},digest:'a'.repeat(64),mode:'review-only'}};
  if(fail){fail=false;throw {code:'functions/failed-precondition'};}
  return {data:{mode:'live-awareness',text:'**Sample response** <img src=x>'}};
 };
 const names=['document','initializeApp','getAuth','GoogleAuthProvider','signInWithPopup','signInWithRedirect','getRedirectResult','onAuthStateChanged','signOut','setPersistence','browserSessionPersistence','getFunctions','httpsCallable'];
 const args=[doc,()=>({}),()=>({}),class{},async()=>listener({uid:'test'}),async()=>{},async()=>null,(_a,cb)=>{listener=cb;cb(null)},async()=>listener(null),async()=>{}, {},()=>({}),mock];
 await new (Object.getPrototypeOf(async function(){}).constructor)(...names,code)(...args);
 assert.equal(els.review.disabled,true);await els['sign-in'].handlers.click();assert.equal(els.send.disabled,true);
 els.scope.value='activity';els.scope.handlers.change();assert.equal(els.review.disabled,false);
 await els.send.handlers.click();assert.equal(requests.length,0);
 await els.review.handlers.click();assert.equal(requests.length,1);assert.equal(requests[0].name,'basecampIntelligenceContextPreview');assert.equal(els['review-panel'].hidden,false);assert.ok(els.rows.textContent.includes('<img src=x>'));
 els.question.value='How many steps?';els.question.handlers.input();await els.send.handlers.click();
 assert.equal(requests.length,2);assert.deepEqual(Object.keys(requests[1].payload).sort(),['consent','date','digest','question','scope']);assert.equal(requests[1].payload.consent,'personal-context-v1');assert.ok(els.response.textContent.includes('<img src=x>'));assert.equal(els['status-label'].textContent,'Live AI · Reviewed records only');
 fail=true;await els.send.handlers.click();assert.equal(els.send.disabled,true);assert.equal(els['review-panel'].hidden,true);assert.ok(els.feedback.textContent.includes('Review again'));
 await els.review.handlers.click();els.scope.value='fitness';els.scope.handlers.change();assert.equal(els.send.disabled,true);assert.equal(els.rows.children.length,0);
 await els.review.handlers.click();els.question.value='test@example.invalid';els.question.handlers.input();await els.send.handlers.click();assert.equal(requests.filter(x=>x.name==='basecampIntelligenceAwareness').length,2);
 await els['sign-out'].handlers.click();assert.equal(els['review-panel'].hidden,true);assert.equal(els.rows.children.length,0);
 console.log('PASS: auth, preview without provider, exact reviewed context, explicit send, stale-data re-review, scope change, sensitive-pattern block and sign-out.');
})().catch(e=>{console.error(e);process.exit(1)});
