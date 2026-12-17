import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,doc,getDocFromServer,runTransaction,FieldPath,serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {mountSetup} from './releases/6.0.43/setup-flow.js';
const app=initializeApp({apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",storageBucket:"basecamp-app-beta.firebasestorage.app",messagingSenderId:"252782198398",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"}),auth=getAuth(app),db=getFirestore(app);
mountSetup({auth,db,doc,getDocFromServer,runTransaction,FieldPath,serverTimestamp,onAuthStateChanged,deviceStorage:()=>localStorage});
