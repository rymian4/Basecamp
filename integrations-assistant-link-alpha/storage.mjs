// Dedicated alpha bucket; auth state only, never planner records.
export const BUCKET='basecamp-assistant-link-252782198398';
const safe=(name,read=false)=>{if(!(read?/^(code|grant|invite)\/[A-Za-z0-9_-]{43}$/:/^(code|grant)\/[A-Za-z0-9_-]{43}$/).test(name))throw Error('Invalid storage key');return name};
export function cloudStore(bucket){
 return {
  async read(name){
   const file=bucket.file(safe(name,true));
   try{
    const [meta]=await file.getMetadata();
    const generation=String(meta.generation);
    // Read exactly the generation that will be used for CAS.
    const [bytes]=await bucket.file(name,{generation}).download();
    if(bytes.length>16384)throw Error('Oversized link state');
    return {generation,value:JSON.parse(bytes.toString('utf8'))}
   }catch(e){if(Number(e.code)===404||Number(e.code)===412)return null;throw e}
  },
  async write(name,value,generation){
   const file=bucket.file(safe(name));
   try{await file.save(JSON.stringify(value),{resumable:false,contentType:'application/json',metadata:{cacheControl:'private, no-store'},preconditionOpts:{ifGenerationMatch:generation}});return true}
   catch(e){if(Number(e.code)===412)return false;throw e}
  }
 }
}
