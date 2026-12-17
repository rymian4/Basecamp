'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('beta.html','utf8');
const code=source.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*;$/gm,'');
const ids=[...source.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
function harness(){
 const nodes=new Map(),calls=[],auth={currentUser:null},handlers=[];
 for(const id of ids)nodes.set(id,{id,hidden:['signed','tour','finish'].includes(id),checked:false,disabled:false,textContent:'',children:[],classList:{toggle(){}},replaceChildren(...v){this.children=v},append(v){this.children.push(v)}});
 let callable=async()=>({data:{ready:true}});
 function account(uid,email,provider='google.com',emailVerified=true){auth.currentUser=uid?{uid,email,emailVerified,providerData:[{providerId:provider}]}:null;for(const fn of handlers)fn(auth.currentUser)}
 const context={authSdk:{},mountEmailAuth:()=>({render(){}}),supportedUser:u=>!!(u?.uid&&u.emailVerified===true&&u.providerData.some(p=>['google.com','password'].includes(p.providerId))),document:{getElementById:id=>nodes.get(id),createElement:()=>({textContent:'',className:'',append(){}})},window:{scrollTo(){}},initializeApp:()=>({}),getAuth:()=>auth,getFunctions:()=>({}),httpsCallable:(_f,name)=>async payload=>{calls.push({name,payload});return callable(payload)},onAuthStateChanged:(_a,fn)=>{handlers.push(fn)},GoogleAuthProvider:function(){},signInWithPopup:async()=>{},signOut:async()=>account(null),console};
 Object.assign(context.authSdk,{getAuth:context.getAuth,onAuthStateChanged:context.onAuthStateChanged,GoogleAuthProvider:context.GoogleAuthProvider,signInWithPopup:context.signInWithPopup,signOut:context.signOut});
 new vm.Script(code).runInNewContext(context);
 return {nodes,calls,account,respond:f=>callable=f,click:id=>nodes.get(id).onclick?.(),ack:()=>{nodes.get('ack').checked=true;nodes.get('ack').onchange()},show:id=>!nodes.get(id).hidden};
}
test('welcome preview is available without sign-in or server access; never opens an unenrolled account',async()=>{
 const h=harness();h.account(null);
 h.click('preview');assert.equal(h.show('tour'),true);
 for(let n=0;n<5;n++)h.click('next');
 assert.equal(h.show('welcome'),true);assert.equal(h.show('finish'),false);assert.equal(h.calls.length,0);
});
test('sign in, notice acknowledgement, checked invitation, ready account without mandatory tour',async()=>{
 const h=harness();h.account('one','one@example.invalid');assert.equal(h.nodes.get('activate').disabled,true);
 h.ack();assert.equal(h.nodes.get('activate').disabled,false);
 await h.click('activate');assert.equal(h.show('finish'),true);assert.equal(h.show('tour'),false);
 assert.equal(h.calls[0].name,'basecampBetaOpen');assert.equal(JSON.stringify(h.calls[0].payload),'{"acknowledged":true}');
 h.click('again');assert.equal(h.show('tour'),true);h.click('skip');assert.equal(h.show('finish'),true);
 h.account('two','two@example.invalid');assert.equal(h.show('finish'),false);assert.equal(h.nodes.get('account').textContent,'Signed in as two@example.invalid');
});
test('denied invitation or failed connection cannot show finish',async()=>{
 const h=harness();h.account('one','one@example.invalid');h.ack();h.respond(async()=>{throw Object.assign(Error('denied'),{code:'functions/permission-denied'})});
 await h.click('activate');assert.equal(h.show('finish'),false);assert.match(h.nodes.get('status').textContent,/not on the invitation list/);
});
test('late response from switched account cannot open planner',async()=>{
 const h=harness();h.account('one','one@example.invalid');h.ack();let resolve;h.respond(()=>new Promise(r=>resolve=r));
 const pending=h.click('activate');h.account('two','two@example.invalid');resolve({data:{ready:true}});await pending;
 assert.equal(h.show('finish'),false);assert.equal(h.show('welcome'),true);
});

test('password accounts cannot acknowledge or enroll until email verification',async()=>{
 const h=harness();h.account('one','one@example.invalid','password',false);h.ack();assert.equal(h.nodes.get('signed').hidden,true);assert.equal(h.nodes.get('activate').disabled,true);await h.click('activate');assert.equal(h.calls.length,0);
 h.account('one','one@example.invalid','password',true);assert.equal(h.nodes.get('signed').hidden,false);assert.equal(h.nodes.get('activate').disabled,false);await h.click('activate');assert.equal(h.show('finish'),true);assert.equal(h.calls.length,1);
});
test('unsupported providers cannot enroll',async()=>{
 const h=harness();h.account('one','one@example.invalid','phone',true);h.ack();await h.click('activate');assert.equal(h.calls.length,0);assert.equal(h.show('finish'),false);
});