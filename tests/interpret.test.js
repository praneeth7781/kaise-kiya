import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { createInterpretMiddleware } from '../server/interpret.js'
import { claimSchema, lessonContext } from '../src/claimSchema.js'
import { createSession, gradeTurn, lessonContext as contextFor } from '../src/claims.js'

const input = { transcript: 'मेरा हिसाब 90', context: { lesson: lessonContext, steps: [], pending: null, answer: null } }
const extracted = { claims: [{
  id: 'c1', kind: 'answer', quote: 'मेरा हिसाब 90', meaning: 'बच्चे ने कुल 90 रुपये बताए।',
  operation: null, quantities: [], statedResult: 90, resultQuote: '90', scope: 'final', target: null, ambiguity: null,
}] }
const textOutput = data => ({ status: 'completed', output: [{
  type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(data) }],
}] })

async function invoke(middleware, body = input, headers = {}) {
  const request = Readable.from([Buffer.from(JSON.stringify(body))])
  Object.assign(request, { method: 'POST', url: '/api/interpret', headers: { host: 'localhost:5184', 'content-type': 'application/json', ...headers } })
  const response = Object.assign(new EventEmitter(), {
    writeHead(status, responseHeaders) { this.status = status; this.headers = responseHeaders },
    end(text) { this.payload = JSON.parse(text); this.writableEnded = true },
  })
  await middleware(request, response, () => assert.fail('API request routed to static content'))
  return response
}

test('interpreter sends strict Responses schema and returns grounded child claims', async () => {
  let sent
  const middleware = createInterpretMiddleware({
    apiKey: 'unit-test-placeholder', model: 'configured-model',
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses')
      assert.equal(options.headers.Authorization, 'Bearer unit-test-placeholder')
      sent = JSON.parse(options.body)
      return Response.json(textOutput(extracted))
    },
  })
  const response = await invoke(middleware)
  assert.equal(response.status, 200)
  assert.equal(response.headers['Cache-Control'], 'no-store')
  assert.deepEqual(response.payload, extracted)
  assert.deepEqual(JSON.parse(sent.input[0].content), input)
  assert.equal(sent.store, false)
  assert.equal(sent.model, 'configured-model')
  assert.deepEqual(sent.text.format, { type: 'json_schema', name: 'kaise_kiya_claims', strict: true, schema: claimSchema })
})

test('server rejects extra data, oversized input and foreign requests before contacting a provider', async () => {
  const middleware = createInterpretMiddleware({ apiKey: 'test', fetchImpl: () => assert.fail('unexpected upstream call') })
  assert.equal((await invoke(middleware, { ...input, audio: 'unused' })).status, 400)
  assert.equal((await invoke(middleware, { ...input, context: { ...input.context, steps: [{ id: 's1', userProfile: {} }] } })).status, 400)
  assert.equal((await invoke(middleware, input, { origin: 'https://elsewhere.example' })).status, 403)
  assert.equal((await invoke(middleware, input, { 'content-length': 999999 })).status, 413)
  const missing = await invoke(createInterpretMiddleware({ apiKey: '' }))
  assert.equal(missing.status, 503)
  assert.equal(missing.payload.error.code, 'not_configured')
})

test('second turns accept the real grader context, including earlier answers and subtotals', async () => {
  const subtotalText = 'दो किलो के छियानवे रुपये हुए।'
  const subtotal = { claims: [{
    id: 'c1', kind: 'calculation', quote: subtotalText, meaning: 'दो किलो की कीमत 96 रुपये।',
    operation: 'multiply', quantities: [
      { value: 2, unit: 'kg', source: 'spoken', evidence: 'दो', ref: null },
      { value: 48, unit: 'rate', source: 'lesson', evidence: '', ref: null },
    ],
    statedResult: 96, resultQuote: 'छियानवे', scope: 'intermediate', target: null, ambiguity: null,
  }] }
  const first = gradeTurn(createSession(), input.transcript, extracted)
  const second = gradeTurn(first, subtotalText, subtotal)
  assert.equal(first.answer.value, 90)
  assert.equal(second.steps[0].equation, '2 × 48 = 96')
  const contexts = []
  const middleware = createInterpretMiddleware({ apiKey: 'test', fetchImpl: async (_, options) => {
    contexts.push(JSON.parse(JSON.parse(options.body).input[0].content).context)
    return Response.json(textOutput(extracted))
  } })
  for (const session of [first, second]) {
    const res = await invoke(middleware, { transcript: input.transcript, context: contextFor(session) })
    assert.equal(res.status, 200)
  }
  assert.deepEqual(contexts[1], contextFor(second))
  assert.equal(contexts[1].pending.id, second.steps[0].id)
  assert.equal(contexts[1].lesson.question, 'आम अड़तालीस रुपये किलो हैं। तीन किलो आम के कितने रुपये होंगे?')
})

test('an extraction with a misquoted result gets one repair before the child sees feedback', async () => {
  const transcript = 'मैंने अड़तालीस को तीन बार जोड़ा तो एक सौ चौंतीस आए।'
  const claim = {
    id: 'c1', kind: 'calculation', quote: transcript, meaning: 'अड़तालीस तीन बार जोड़े।',
    operation: 'repeat_add', quantities: [
      { value: 48, unit: 'money', source: 'spoken', evidence: 'अड़तालीस', ref: null },
      { value: 3, unit: 'scalar', source: 'spoken', evidence: 'तीन बार', ref: null },
    ],
    statedResult: 134, resultQuote: 'एक सौ चौंतीस', scope: 'final', target: null, ambiguity: null,
  }
  const requests = []
  const signals = []
  const middleware = createInterpretMiddleware({ apiKey: 'test', fetchImpl: async (_, options) => {
    requests.push(JSON.parse(options.body))
    signals.push(options.signal)
    const result = requests.length === 1 ? {...claim, resultQuote: '134 रुपये'} : claim
    return Response.json(textOutput({ claims: [result] }))
  } })
  const response = await invoke(middleware, { ...input, transcript })
  assert.equal(requests.length, 2)
  assert.equal(signals[1], signals[0])
  assert.deepEqual(requests[1].input, requests[0].input)
  assert.deepEqual(requests[1].text, requests[0].text)
  assert.match(requests[1].instructions, /previous extraction failed validation/)
  assert.equal(response.status, 200)
  const next = gradeTurn(createSession(), transcript, response.payload)
  assert.equal(next.steps[0].equation, '48 + 48 + 48 = ?')
  assert.equal(next.steps[0].statedResult, 134)
  assert.equal(next.prompt, 'अड़तालीस तीन बार जोड़ें तो कितना होगा?')
  assert.equal(next.ready, false)
})

test('refusal, incomplete output, unsupported claims, and outages cannot yield a success', async () => {
  for (const [data, expectedCalls] of [
    [{ status: 'incomplete', output: [] }, 1],
    [{ status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'refusal', refusal: 'refused' }] }] }, 1],
    [textOutput({ claims: [{ ...extracted.claims[0], quote: 'unspoken claim' }] }), 2],
    [textOutput({ ...extracted, ready: true }), 2],
  ]) {
    let calls = 0
    const response = await invoke(createInterpretMiddleware({ apiKey: 'test', fetchImpl: async () => {
      calls++
      return Response.json(data)
    } }))
    assert.equal(calls, expectedCalls)
    assert.equal(response.status, 502)
    assert.equal(response.payload.error.code, 'invalid_interpretation')
  }
  for (const [upstream, status, code] of [[401, 503, 'provider_auth'], [429, 429, 'provider_busy'], [503, 502, 'provider_unavailable']]) {
    const response = await invoke(createInterpretMiddleware({ apiKey: 'test', fetchImpl: async () => new Response('private provider details', {status: upstream}) }))
    assert.equal(response.status, status)
    assert.deepEqual(response.payload, { error: { code } })
  }
})

test('slow providers time out without generating a local substitute', async () => {
  const middleware = createInterpretMiddleware({
    apiKey: 'test', timeoutMs: 10, fetchImpl: (_, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('stopped')), { once: true })
    }),
  })
  const res = await invoke(middleware)
  assert.equal(res.status, 504)
  assert.deepEqual(res.payload, { error: { code: 'provider_timeout' } })
})
