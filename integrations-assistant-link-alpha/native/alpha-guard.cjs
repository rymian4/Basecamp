'use strict';
// Pure action-plan adapter: no Firebase, provider, network or quota capability.
class GuardError extends Error { constructor(code,message){super(message);this.code=code;} }
module.exports={GuardError};
