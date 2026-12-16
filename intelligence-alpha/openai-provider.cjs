'use strict';

// Server-only provider for Alpha 10.3. Never import this module into a browser.
// The caller MUST authenticate, authorize and enforce a persistent quota first.
const DEFAULT_MODEL = 'gpt-6.1-terra';
const SAMPLE = Object.freeze({
  day: 'Tuesday (fictional example)', workout: 'Easy walk, mobility, upper-body session',
  meals: 'Oatmeal and berries; hummus wrap; apple; rice and roasted vegetables',
  steps: 5120, stepsGoal: 8000, tasks: 'Water plants; pick up groceries',
});
const PROMPTS = Object.freeze({
  today: "What's on today?",
  workout: "What's my workout today?",
  meals: "What meals are planned today?",
  steps: "How many steps today?",
});
const INSTRUCTIONS = [
  'You are Basecamp Intelligence in a synthetic-data-only alpha test.',
  'Answer only from the supplied fictional sample snapshot.',
  'Start with the answer, stay concise, and identify the information as sample data.',
  'Never claim access to real user information, execute actions, or give individualized medical or diet advice.',
  'If the snapshot does not answer something, say it is unavailable.',
].join(' ');

class ProviderError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
  }
}
function invalid() {
  return new ProviderError('invalid-request', 'Select a supported sample prompt.');
}
function buildRequest(promptId, model = DEFAULT_MODEL) {
  if (typeof promptId !== 'string' || !Object.hasOwn(PROMPTS, promptId)) throw invalid();
  return {
    model,
    instructions: INSTRUCTIONS,
    input: JSON.stringify({ sample: SAMPLE, question: PROMPTS[promptId] }),
    reasoning: { effort: 'none' },
    max_output_tokens: 350,
    store: false
  };
}
function extractText(response) {
  if (!response || response.status !== 'completed' || !Array.isArray(response.output)) {
    throw new ProviderError('incomplete', 'Intelligence could not complete its answer. Please try again.');
  }
  const text = response.output
    .filter(item => item?.type === 'message' && item.role === 'assistant')
    .flatMap(item => Array.isArray(item.content) ? item.content : [])
    .filter(part => part?.type === 'output_text' && typeof part.text === 'string')
    .map(part => part.text)
    .join('\n').trim();
  if (!text) throw new ProviderError('empty-response', 'Intelligence returned no answer. Please try again.');
  return text;
}
async function requestResponse(body, { apiKey = process.env.OPENAI_API_KEY, fetchImpl = globalThis.fetch, timeoutMs = 15000, mode = 'live-sample' } = {}) {
  const model = body.model;
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw new ProviderError('not-configured', 'Intelligence is not configured yet.');
  }
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
    if (!response.ok) {
      if (response.status === 429) throw new ProviderError('rate-limited', 'Intelligence is temporarily unavailable or its usage limit was reached.');
      if (response.status === 401 || response.status === 403) throw new ProviderError('provider-auth', 'Intelligence needs its provider configuration checked.');
      throw new ProviderError('provider-unavailable', 'Intelligence is temporarily unavailable.');
    }
    return { text: extractText(await response.json()), mode, model };
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    // Do not expose provider bodies, credentials, request content or raw exception messages.
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new ProviderError('timeout', 'Intelligence took too long. Please try again.');
    }
    throw new ProviderError('provider-unavailable', 'Intelligence is temporarily unavailable.');
  }
}
async function requestSample(promptId, options = {}) {
  return requestResponse(buildRequest(promptId, options.model), options);
}
module.exports = { DEFAULT_MODEL, SAMPLE, PROMPTS, ProviderError, buildRequest, extractText, requestSample, requestResponse };
