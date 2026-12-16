const assert=require('node:assert/strict');const fs=require('node:fs');
class El{
 constructor(id='',tag='div'){this.id=id;this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.value='';this._text='';this.handlers={};this.scrollTop=0;this.scrollHeight=100;}
 addEventListener(name,fn){this.handlers[name]=fn;}
 append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this;}}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 querySelectorAll(s){assert.equal(s,'.turn');return this.children.filter(e=>(e.className||'').startsWith('turn '));}
 set textContent(x){this._text=x;this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
}
(async()=>{
 const src=fs.readFileSync('intelligence-conversation.html','utf8').split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
 const ids=['status','status-label','sign-in','sign-out','new-chat','enable','consent-notice','active-notice','disable','question','send','characters','feedback','log','intro','intro-copy','composer'];
 const els=Object.fromEntries(ids.map(x=>[x,new El(x)]));els.log.append(els.intro);
 const buttons=['What’s on today?','What’s my workout today?','What meals are planned today?','How many steps today?'].map(x=>{let b=new El('', 'button');b.textContent=x;return b});
 const doc={getElementById:id=>els[id],querySelectorAll:()=>buttons,createElement:tag=>new El('',tag),createTextNode:text=>{const n=new El('','#text');n.textContent=text;return n}};
 let listener,requests=[],failNext=false;
 const mockCall=async data=>{requests.push(data);if(failNext){failNext=false;throw {code:'functions/resource-exhausted'};}return {data:{mode:'live-conversation',text:'**Sample reply** <img src=x onerror=alert(1)>'}}};
 const names=['document','initializeApp','getAuth','GoogleAuthProvider','signInWithPopup','signInWithRedirect','getRedirectResult','onAuthStateChanged','signOut','setPersistence','browserSessionPersistence','getFunctions','httpsCallable'];
 const values=[doc,()=>({}),()=>({}),class{},async()=>listener({uid:'test'}),async()=>{},async()=>null,(_auth,cb)=>{listener=cb;cb(null)},async()=>listener(null),async()=>{}, {},()=>({}),()=>mockCall];
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 await new AsyncFunction(...names,src)(...values);
 assert.equal(els.question.disabled,true);
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 async function submit(text){els.question.value=text;els.question.handlers.input();els.composer.handlers.submit({preventDefault(){}});await tick();}
 await submit('no consent');assert.equal(requests.length,0);
 await els['sign-in'].handlers.click();assert.equal(els.question.disabled,true);
 await submit('still no consent');assert.equal(requests.length,0);
 els.enable.handlers.click();assert.equal(els.question.disabled,false);assert.equal(els['consent-notice'].hidden,true);
 await submit('How many steps today?');assert.equal(requests.length,1);assert.equal(requests[0].consent,'sample-conversation-v1');assert.equal(requests[0].scope,'sample');assert.equal(requests[0].messages.length,1);
 assert.equal(els['status-label'].textContent,'Live AI · Conversation verified');
 // Assistant content is text and strong markup, never a live image element.
 const reply=els.log.children.find(e=>e.className==='turn assistant');assert.equal(reply.children[0].children[0].tag,'strong');assert.ok(reply.textContent.includes('<img'));
 await submit('How many are left?');assert.equal(requests[1].messages.length,3);assert.equal(requests[1].messages[1].role,'assistant');
 await submit('my address is test@example.invalid');assert.equal(requests.length,2);assert.ok(els.feedback.textContent.includes('Remove emails'));
 failNext=true;await submit('Try another sample question');assert.equal(els.question.value,'Try another sample question');assert.equal(requests.length,3);
 await submit('Try again');assert.equal(requests[3].messages.length,5);assert.equal(requests[3].messages.filter(m=>m.text==='Try another sample question').length,0);
 els['new-chat'].handlers.click();await submit('Fresh chat');assert.equal(requests[4].messages.length,1);
 for(let i=0;i<7;i++)await submit('Next sample question '+i);
 assert.ok(requests.every(r=>r.messages.length<=9&&r.messages.reduce((sum,m)=>sum+m.text.length,0)<=8000));
 els.disable.handlers.click();assert.equal(els.question.disabled,true);assert.equal(els.log.querySelectorAll('.turn').length,0);await submit('No consent again');assert.equal(requests.length,12);
 await els['sign-out'].handlers.click();assert.equal(els.enable.disabled,true);assert.equal(els['sign-in'].hidden,false);
 console.log('PASS: login + opt-in gating, follow-up history, private-pattern rejection, text-only formatting, retry, clear, bounded context and consent withdrawal.');
})().catch(e=>{console.error(e);process.exit(1)});
