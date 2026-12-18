// Loaded only inside the trusted private calendar document. Never imported by
// the Alpha shell, opaque demo planner or Intelligence.
export async function createCalendarTransport(){
 const [appSdk,authSdk,fnSdk]=await Promise.all(['app','auth','functions'].map(name=>import('https://www.gstatic.com/firebasejs/11.10.0/firebase-'+name+'.js')));
 const app=appSdk.initializeApp({apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"},'basecamp-life-calendar');
 const auth=authSdk.initializeAuth(app,{persistence:authSdk.inMemoryPersistence,popupRedirectResolver:authSdk.browserPopupRedirectResolver});
 const endpoint=fnSdk.httpsCallable(fnSdk.getFunctions(app,'us-central1'),'basecampAppleCalendarSync',{timeout:125000});
 return {auth:{observe:fn=>authSdk.onAuthStateChanged(auth,fn),google:()=>authSdk.signInWithPopup(auth,new authSdk.GoogleAuthProvider()),email:(e,p)=>authSdk.signInWithEmailAndPassword(auth,e,p),signout:()=>authSdk.signOut(auth)},call:async payload=>(await endpoint(payload)).data}
}
