// Calendar interpretation is explicit per connection; existing owner grants use Denver.
export const DEFAULT_ZONE='America/Denver';
export function normalizeZone(v){
 if(typeof v!=='string'||v.length>80||!(/^[A-Za-z][A-Za-z0-9_+/-]*$/).test(v))return null;
 try{return new Intl.DateTimeFormat('en-US',{timeZone:v}).resolvedOptions().timeZone}catch{return null}
}
