import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import test from 'node:test'
import { lessonContext } from '../src/claimSchema.js'

const input = { transcript: 'नब्बे रुपये', context: { lesson: lessonContext, steps: [], pending: null, answer: null } }
const claims = { claims: [{
  id: 'c1', kind: 'answer', quote: input.transcript, meaning: 'बच्चे ने 90 रुपये बताए।',
  operation: null, quantities: [], statedResult: 90, resultQuote: 'नब्बे', scope: 'final', target: null, ambiguity: null,
}] }
const host = 'maths.example'

async function invoke(handler, { method = 'POST', url = '/api/interpret', headers = {}, readBody = () => input, stream } = {}) {
  const request = stream || {}
  Object.assign(request, { method, url, headers: {
    host, origin: 'https://' + host, 'content-type': 'application/json; charset=utf-8', ...headers,
  } })
  if (!stream) Object.defineProperty(request, 'body', { get: readBody })
  const response = Object.assign(new EventEmitter(), {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    writeHead(status, fields) {
      this.status = status
      for (const [name, value] of Object.entries(fields)) this.setHeader(name, value)
    },
    end(content) {
      this.payload = content ? JSON.parse(content) : undefined
      this.writableEnded = true
    },
  })
  await handler(request, response)
  return response
}

test('Vercel Node entry point preserves routing, JSON limits and interpreter responses', async t => {
  process.env.OPENAI_API_KEY = 'local-adapter-test'
  process.env.OPENAI_MODEL = 'local-model'
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.json({
    status: 'completed', output: [{ type: 'message', role: 'assistant',
      content: [{ type: 'output_text', text: JSON.stringify(claims) }] }],
  }))
  const { default: handler } = await import('../api/interpret.js')

  let reads = 0
  const success = await invoke(handler, { url: '/api/interpret?turn=1', readBody: () => { reads++; return input } })
  assert.equal(reads, 1)
  assert.equal(success.status, 200)
  assert.deepEqual(success.payload, claims)
  assert.equal(success.headers['cache-control'], 'no-store')
  assert.equal(success.headers['x-content-type-options'], 'nosniff')
  assert.match(success.headers['content-type'], /application\/json/)
  const [url, options] = upstream.mock.calls[0].arguments
  assert.equal(url, 'https://api.openai.com/v1/responses')
  assert.equal(options.method, 'POST')
  assert.equal(options.headers.Authorization, 'Bearer local-adapter-test')
  const payload = JSON.parse(options.body)
  assert.equal(payload.model, 'local-model')
  assert.equal(payload.store, false)
  assert.deepEqual(JSON.parse(payload.input[0].content), input)

  const streamed = Readable.from([Buffer.from(JSON.stringify(input))])
  assert.equal((await invoke(handler, {stream: streamed})).status, 200)

  const before = upstream.mock.callCount()
  const neverRead = () => assert.fail('rejected request accessed body')
  for (const url of ['/api/interpret/', '/api/interpret.js', '/api/other']) {
    assert.equal((await invoke(handler, {url, readBody: neverRead})).status, 404)
  }
  const methodRejected = await invoke(handler, {method: 'GET', readBody: neverRead})
  assert.equal(methodRejected.status, 405)
  assert.equal(methodRejected.headers.allow, 'POST')
  for (const [headers, status] of [
    [{origin: 'https://other.example'}, 403], [{'content-type': 'text/plain'}, 415], [{'content-length': '65537'}, 413],
  ]) {
    assert.equal((await invoke(handler, {headers, readBody: neverRead})).status, status)
  }
  const malformed = await invoke(handler, {readBody: () => { throw new SyntaxError('malformed JSON') }})
  assert.equal(malformed.status, 400)
  assert.deepEqual(malformed.payload, {error: {code: 'invalid_request'}})
  for (const headers of [{}, {'content-length': '2'}]) {
    const oversized = await invoke(handler, {headers, readBody: () => ({...input, transcript: 'अ'.repeat(22000)})})
    assert.equal(oversized.status, 413)
  }
  assert.equal(upstream.mock.callCount(), before)

  upstream.mock.mockImplementation(async () => new Response('private upstream details', {status: 401}))
  const denied = await invoke(handler)
  assert.equal(denied.status, 503)
  assert.deepEqual(denied.payload, {error: {code: 'provider_auth'}})

  delete process.env.OPENAI_API_KEY
  delete process.env.OPENAI_MODEL
  const { default: unconfigured } = await import('../api/interpret.js?test-unconfigured')
  const missing = await invoke(unconfigured)
  assert.equal(missing.status, 503)
  assert.deepEqual(missing.payload, {error: {code: 'not_configured'}})
})
