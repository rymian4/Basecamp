import {mountSetup} from './setup-flow.js';
import {demoSession,DEMO_UID} from './demo-store.js';
const session=demoSession(sessionStorage);
const auth={currentUser:session.read()?{uid:DEMO_UID,email:'demo@example.test',emailVerified:true}:null};
mountSetup({auth,session,deviceStorage:()=>session.device});
