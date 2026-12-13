import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createSpeechMiddleware } from '../server/speech.js'

const prompt = { language: 'hi', text: '48 + 48 कितना हुआ?' }

async function invoke(speech, body = prompt, headers = {}, method = 'POST') {
  const request = {
    url: '/api/speech', method, body,
    headers: { host: 'localhost', 'content-type': 'application/json', ...headers }
  }
  const response = Object.assign(new EventEmitter(), {
    setHeader() {},
    writeHead(status, fields) { this.status = status; this.headers = fields },
    end(data) { this.data = data }
  })
  await speech(request, response)
  return response
}

test('Sarvam receives spoken maths and a server-selected voice, and returns uncached MP3', async () => {
  const calls = []
  const speech = createSpeechMiddleware({ apiKey: 'secret', enabled: () => true, fetchImpl: async (url, options) => {
    calls.push({ url, key: options.headers['api-subscription-key'], ...JSON.parse(options.body) })
    return Response.json({ audios: [Buffer.from('mp3').toString('base64')] })
  } })
  const res = await invoke(speech)
  assert.equal(res.status, 200)
  assert.equal(res.headers['Content-Type'], 'audio/mpeg')
  assert.equal(res.headers['Cache-Control'], 'no-store')
  assert.equal(res.data.toString(), 'mp3')
  await invoke(speech, { language: 'en', text: 'What is 3 × 48?' })
  await invoke(speech, { language: 'te', text: '3 × 48 ఎంత?' })
  assert.deepEqual(calls.map(c => c.language_code), ['hi-IN', 'en-IN', 'te-IN'])
  assert.deepEqual(calls.map(c => c.text), ['अड़तालीस जोड़ अड़तालीस कितना हुआ?', 'What is 3 times 48?', 'మూడు సార్లు నలభై ఎనిమిది ఎంత?'])
  for (const call of calls) {
    assert.equal(call.key, 'secret')
    assert.equal(call.url, 'https://api.sarvam.ai/text-to-speech')
    assert.equal(call.speaker, call.language_code === 'te-IN' ? 'kavitha_te_conversation' : 'roopa_hi_companion')
    assert.equal(call.model, 'bulbul:v4-flash')
    assert.equal(call.output_audio_codec, 'mp3')
  }
})

test('invalid requests and missing credentials never consume credits', async () => {
  let calls = 0
  const speech = createSpeechMiddleware({ apiKey: 'secret', enabled: () => true, fetchImpl: () => { calls++ } })
  assert.equal((await invoke(createSpeechMiddleware())).status, 503)
  assert.equal((await invoke(speech, prompt, {origin: 'https://example.org'})).status, 403)
  assert.equal((await invoke(speech, prompt, {'content-type':'text/plain'})).status, 415)
  for (const body of [null, {}, {...prompt, language:'fr'}, {...prompt, text:' '}, {...prompt, text:'x'.repeat(501)}])
    assert.equal((await invoke(speech, body)).status, 400)
  assert.equal((await invoke(speech, {...prompt, text:'x'.repeat(2049)})).status, 413)
  assert.equal(calls, 0)
})

test('the server enforces live changes before synthesis even if a client still thinks speech is enabled', async () => {
  let calls = 0
  let flag = false
  const speech = createSpeechMiddleware({
    apiKey: 'secret',
    enabled() {
      if (flag === null) throw new Error('Flag service unavailable')
      return flag
    },
    fetchImpl: async () => {
      calls++
      return Response.json({ audios: ['bXAz'] })
    }
  })
  const status = async () => JSON.parse((await invoke(speech, null, {}, 'GET')).data)
  assert.deepEqual(await status(), {enabled: false})
  assert.equal((await invoke(speech, {...prompt, enabled: true})).status, 403)
  flag = true
  assert.deepEqual(await status(), {enabled: true})
  assert.equal((await invoke(speech)).status, 200)
  flag = false
  assert.equal((await invoke(speech)).status, 403)
  flag = null
  assert.deepEqual(await status(), {enabled: false})
  assert.equal((await invoke(speech)).status, 403)
  assert.equal(calls, 1)
})

test('provider errors stay private and attempts are bounded', async () => {
  let calls = 0
  const speech = createSpeechMiddleware({ apiKey: 'secret', enabled: () => true, fetchImpl: async () => {
    calls++
    return new Response('private provider response', {status: 403})
  } })
  for (let n = 0; n < 30; n++) {
    const res = await invoke(speech)
    assert.equal(res.status, 502)
    assert.deepEqual(JSON.parse(res.data), {error: {code: 'provider_unavailable'}})
  }
  assert.equal((await invoke(speech)).status, 429)
  assert.equal(calls, 30)
})

test('slow synthesis is aborted', async () => {
  const speech = createSpeechMiddleware({
    apiKey: 'secret', enabled: () => true, timeoutMs: 5,
    fetchImpl: (_, {signal}) => new Promise((_, reject) => signal.addEventListener('abort', reject))
  })
  assert.equal((await invoke(speech)).status, 504)
})
