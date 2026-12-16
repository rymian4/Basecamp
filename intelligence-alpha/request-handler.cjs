'use strict';
function makeHandler({validate,authorizeEmail,reserve,callProvider,mapError}) {
 return async request=>{
  try{
   const payload=validate(request.auth,request.data,authorizeEmail());
   // Persistent quota reservation must precede any billable operation.
   await reserve(request.auth);
   return await callProvider(payload);
  }catch(error){throw mapError(error);}
 };
}
module.exports={makeHandler};
