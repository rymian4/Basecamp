'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'../releases/6.0.52/email-auth.js'),'utf8');
const {supportedUser,mountEmailAuth}=new Function(helper.replace(/^export /gm,'')+';return {supportedUser,mountEmailAuth}')();
const account=(provider='password',emailVerified=true,uid='fixture-person')=>({uid,email:'person@example.invalid',emailVerified,providerData:[{providerId:provider}]});
function harness(allowCreate=true){
 const elements=new Map(),events=[],auth={currentUser:null};
 const host={hidden:false,set innerHTML(v){for(const m of v.matchAll(/data-email-ui="([^"]+)"/g)){const e={hidden:false,value:'',disabled:false,textContent:'',focus(){},addEventListener(type,fn){this[type]=fn}};elements.set(m[1],e)}},querySelector(s){return elements.get(s.match(/"([^"]+)"/)[1])||null}};
 const el=id=>elements.get(id),status=(message,error)=>events.push(['status',message,error]),verified=u=>{events.push(['verified',u.uid]);ui.render(u)};
 const sdk={createUserWithEmailAndPassword:async(a,e,p)=>{events.push(['create',e]);a.currentUser=account('password',false);ui.render(a.currentUser);return {user:a.currentUser}},signInWithEmailAndPassword:async(a,e,p)=>{events.push(['signin',e]);a.currentUser=account();ui.render(a.currentUser);return {user:a.currentUser}},sendEmailVerification:async u=>events.push(['send',u.uid]),sendPasswordResetEmail:async(a,e)=>events.push(['reset',e]),reload:async u=>events.push(['reload',u.uid]),getIdToken:async(u,force)=>{events.push(['token',force]);return 'never-log-token'}};
 const ui=mountEmailAuth(host,auth,sdk,{allowCreate,status,onVerified:verified});
 ui.render(null);
 const click=async id=>el(id).click(),submit=async()=>el('form').submit({preventDefault(){}});
 const input=()=>{el('email').value='person@example.invalid';el('password').value='safe-fixture-secret'};
 return {auth,ui,el,host,events,sdk,input,click,submit};
}
test('only supported verified identities open their planner',()=>{
 assert.equal(supportedUser(account('google.com')),true);assert.equal(supportedUser(account()),true);
 for(const u of [null,account('password',false),account('google.com',false),account('anonymous'),account('phone'),{uid:'user',emailVerified:true}])assert.equal(supportedUser(u),false);
});
test('beta registration verifies email before opening; verification refreshes ID token first',async()=>{
 const h=harness();await h.click('open');await h.click('toggle');h.input();await h.submit();
 assert.equal(h.el('password').value,'');assert.equal(h.el('verify').hidden,false);assert.equal(h.el('entry').hidden,true);
 assert.ok(h.events.some(e=>e[0]==='send'));assert.ok(!h.events.some(e=>e[0]==='verified'));
 await h.click('check');assert.ok(!h.events.some(e=>e[0]==='verified'));assert.ok(h.events.some(e=>e[1]?.includes?.('not verified yet')));
 h.sdk.reload=async u=>{h.events.push(['reload',u.uid]);u.emailVerified=true};
 await h.click('check');assert.deepEqual(h.events.slice(-3),[['reload','fixture-person'],['token',true],['verified','fixture-person']]);
 assert.equal(h.host.hidden,true);assert.ok(!JSON.stringify(h.events).includes('safe-fixture-secret'));
});
test('returning sign-in stays separate from sign-up and password reset is generic',async()=>{
 const h=harness(false);assert.equal(h.el('toggle'),undefined);await h.click('open');h.input();
 h.sdk.sendPasswordResetEmail=async()=>{throw {code:'auth/user-not-found',message:'sensitive provider payload'}};
 await h.click('reset');assert.ok(h.events.at(-1)[1].includes('If an account'));assert.ok(!JSON.stringify(h.events).includes('sensitive provider payload'));
 h.input();await h.submit();assert.equal(h.el('password').value,'');assert.equal(h.host.hidden,true);assert.ok(h.events.some(e=>e[0]==='signin'));
});
test('switching identity during verification prevents that stale account opening',async()=>{
 const h=harness();h.auth.currentUser=account('password',false);h.ui.render(h.auth.currentUser);
 h.sdk.reload=async u=>{u.emailVerified=true;h.auth.currentUser=account('password',true,'different');h.ui.render(h.auth.currentUser)};
 await h.click('check');assert.ok(!h.events.some(e=>e[0]==='token'||e[0]==='verified'));
});
test('UI integration retains Google and verification gate; rules retain own UID plus membership checks',()=>{
 const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
 const beta=read('beta.html'),main=read('index.html'),connected=read('releases/6.0.52/alpha-connected.js'),rules=read('review/beta-firestore/firestore.rules');
 assert.match(beta,/allowCreate:true/);assert.match(beta,/!supportedUser\(user\)/);assert.match(beta,/signInWithPopup/);assert.match(main,/id="email-auth"/);
 assert.match(connected,/const eligible=supportedUser/);assert.match(connected,/onVerified:account/);assert.match(connected,/signInWithPopup/);
 assert.match(rules,/request.auth.uid == userId/);assert.match(rules,/request.auth.token.email_verified == true/);assert.match(rules,/sign_in_provider in \['google.com', 'password'\]/);assert.match(rules,/basecampBetaMembers/);
});
