'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_MODEL, PROMPTS, buildRequest, extractText, requestSample } = require('./openai-provider.cjs');

const ok = { status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Sample steps: 5,120.' }] }] };
const config = { apiKey: 'fake-unit-test-key' };

test('all four preset prompts use server-defined synthetic context, no storage, bounded output and no tools', () => {
  for (const [id, question] of Object.entries(PROMPTS)) {
    const body = buildRequest(id);
    const input = JSON.parse(body.input);
    assert.equal(input.question, question);
    assert.equal(input.sample.steps, 5120);
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 350);
    assert.equal(body.model, DEFAULT_MODEL);
    assert.equal(body.tools, undefined);
  }
});
test('rejects arbitrary text, object payload and inherited keys before any call', async () => {
  for (const prompt of ['my private info', '__proto__', 'toString', { promptId: 'today', privateData: 'example' }, null]) {
    await assert.rejects(() => requestSample(prompt, { ...config, fetchImpl: () => assert.fail('unexpected fetch') }), { code: 'invalid-request' });
  }
});
test('missing key is safe', async () => {
  await assert.rejects(() => requestSample('today', { apiKey: '', fetchImpl: () => assert.fail('unexpected fetch') }), { code: 'not-configured' });
});
test('successful Responses request and parsing', async () => {
  const result = await requestSample('steps', { ...config, fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.headers.Authorization, 'Bearer fake-unit-test-key');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(JSON.parse(options.body), buildRequest('steps'));
    return { ok: true, json: async () => ok };
  } });
  assert.deepEqual(result, { text: 'Sample steps: 5,120.', mode: 'live-sample', model: DEFAULT_MODEL });
});
test('incomplete and empty responses are errors, not fake successful answers', () => {
  assert.throws(() => extractText({ ...ok, status: 'incomplete' }), { code: 'incomplete' });
  assert.throws(() => extractText({ status: 'completed', output: [] }), { code: 'empty-response' });
});
test('maps HTTP errors without leaking provider error payloads', async () => {
  for (const [status, code] of [[401, 'provider-auth'], [403, 'provider-auth'], [429, 'rate-limited'], [500, 'provider-unavailable']]) {
    await assert.rejects(() => requestSample('today', { ...config, fetchImpl: async () => ({ ok: false, status, json: () => assert.fail('should not read error body') }) }), { code });
  }
});
test('classifies network, malformed and timeout errors, with no sensitive error text', async () => {
  for (const [error, code] of [[Error('fake-unit-test-key'), 'provider-unavailable'], [new DOMException('private error', 'TimeoutError'), 'timeout']]) {
    await assert.rejects(() => requestSample('today', { ...config, fetchImpl: async () => { throw error; } }), e => e.code === code && !e.message.includes(error.message));
  }
  await assert.rejects(() => requestSample('today', { ...config, fetchImpl: async () => ({ ok: true, json: async () => { throw new SyntaxError('sensitive raw payload'); } }) }), { code: 'provider-unavailable' });
});
