// Reuse Basecamp's validated setup editor against the current sample's isolated
// storage. No Firebase auth, network calls, or real account data.
import {mountSetup} from '../releases/6.1.10/setup-flow.js';
import {activeProfile} from './connections.mjs?v=12.6.1';
import {createAlphaSession} from './store.mjs';
const uid=activeProfile(sessionStorage),session=createAlphaSession(sessionStorage,uid);
const auth={currentUser:session.read()?{uid,email:'sample@example.invalid',emailVerified:true}:null};
mountSetup({auth,session,deviceStorage:()=>session.device});
