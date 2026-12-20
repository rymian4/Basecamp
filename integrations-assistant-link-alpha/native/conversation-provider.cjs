function hasObviousSensitiveContent(text) {
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text) ||
    /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b/.test(text) ||
    /\bAIza[A-Za-z0-9_-]{30,}\b/.test(text) ||
    /\b\d{3}-\d{2}-\d{4}\b/.test(text) ||
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text);
}
module.exports={hasObviousSensitiveContent};
