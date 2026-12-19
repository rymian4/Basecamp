import {onRequest} from 'firebase-functions/v2/https';
import {handler} from './mcp.mjs';
import {createFunctionHandler} from './function-http.mjs';
// Public invocation of synthetic sample records only. Dedicated role-free
// service account created for 12.4.0; no Firebase Admin initialization.
export const basecampChatGPTProbe=onRequest({
 region:'us-central1',invoker:'public',ingressSettings:'ALLOW_ALL',cors:false,
 serviceAccount:'basecamp-chatgpt-probe@basecamp-app-beta.iam.gserviceaccount.com',
 memory:'256MiB',cpu:1,minInstances:0,maxInstances:1,concurrency:8,timeoutSeconds:20
},createFunctionHandler(handler));
