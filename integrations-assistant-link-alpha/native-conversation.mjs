// Temporary browser-supplied conversation context is not authorization.
// No saved-record answers, previews, command IDs or transcripts are persisted.
import * as z from 'zod/v4';
import {OAuthError} from './oauth.mjs';
const sensitive=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|https?:\/\/|\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b|\bAIza[A-Za-z0-9_-]{30,}\b|\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b|\b(?:password|api key|access token|client secret)\s*[:=]|-----BEGIN [A-Z ]*PRIVATE KEY-----|[\x00-\x09\x0b-\x1f\x7f]/i;
const text=z.string().trim().min(1).max(800).refine(x=>!sensitive.test(x));
export const conversationSchema=z.array(z.strictObject({user:text,assistant:text})).max(4).refine(x=>Buffer.byteLength(JSON.stringify(x))<=4800);
export function approvedConversation(r,history){
 if(history===undefined)return undefined;
 if(!r.conversation)throw new OAuthError('native_conversation_permission_required',403);
 const v=conversationSchema.safeParse(history);
 if(!v.success)throw new OAuthError('invalid_request',400);
 return v.data.length?v.data:undefined
}
