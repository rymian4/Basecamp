// No caller-supplied path, UID, email or document identifier. The OAuth
// adapter rechecks enrollment and verified identity before returning a grant.
// Each call constructs a pinned adapter; there is no shared mutable current UID.
import {createLiveReader} from './planner-read.mjs';
import {createActionService} from './planner-actions.mjs';
import {OAuthError} from './oauth.mjs';
const uidOK=v=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
function authorize(grant,modes){
 if(!uidOK(grant?.uid)||!modes.includes(grant.status?.accountMode))throw new OAuthError('insufficient_scope',403);
 return grant.uid
}
export function createScopedReader(options){
 return async (grant,...args)=>createLiveReader({...options,ownerUid:authorize(grant,['owner','read-only','confirmed'])})(grant,...args)
}
export function createScopedActions(options){
 const service=grant=>createActionService({...options,ownerUid:authorize(grant,['owner','confirmed'])});
 return {
  async readGroceries(grant,...args){return service(grant).readGroceries(grant,...args)},
  async preview(grant,...args){return service(grant).preview(grant,...args)},
  async retireDraft(grant,...args){return service(grant).retireDraft(grant,...args)},
  async confirm(grant,...args){return service(grant).confirm(grant,...args)}
 }
}
