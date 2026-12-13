import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createSpeechMiddleware } from '../server/speech.js'

const sarvam = { VOICE_PROVIDER: 'sarvam', SARVAM_API_KEY: 'secret', SARVAM_ENABLED: 'true' }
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
  const speech = createSpeechMiddleware({ env: sarvam, fetchImpl: async (url, options) => {
    calls.push({ url, key: options.headers['api-subscription-key'], ...JSON.parse(options.body) })
    return Response.json({ audios: [Buffer.from('mp3').toString('base64')] })
  } })
  const res = await invoke(speech, { ...prompt, audioTag: 'curious' })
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

test('ElevenLabs receives spoken maths and only its own key, and returns binary MP3', async () => {
  const env = { ...sarvam, VOICE_PROVIDER: 'elevenlabs', ELEVENLABS_ENABLED: 'true',
    ELEVENLABS_API_KEY: 'eleven-key' }
  const calls = []
  const audio = Buffer.from([0xff, 0xfb, 0x90, 0x00])
  const speech = createSpeechMiddleware({ env, fetchImpl: async (url, options) => {
    calls.push({ url, headers: options.headers, ...JSON.parse(options.body) })
    return new Response(audio, { headers: { 'Content-Type': 'audio/mpeg' } })
  } })
  const status = await invoke(speech, null, {}, 'GET')
  assert.deepEqual(JSON.parse(status.data), { enabled: true, provider: 'elevenlabs' })
  const res = await invoke(speech, { ...prompt, provider: 'elevenlabs', voice: 'untrusted' })
  assert.equal(res.status, 200)
  assert.equal(res.headers['Content-Type'], 'audio/mpeg')
  assert.equal(res.headers['Cache-Control'], 'no-store')
  assert.deepEqual(res.data, audio)
  await invoke(speech, { language: 'en', text: 'What is 3 × 48?' })
  await invoke(speech, { language: 'te', text: '3 × 48 ఎంత?' })
  assert.deepEqual(calls.map(c => c.language_code), ['hi', 'en', 'te'])
  assert.deepEqual(calls.map(c => c.text), ['अड़तालीस जोड़ अड़तालीस कितना हुआ?', 'What is 3 times 48?', 'మూడు సార్లు నలభై ఎనిమిది ఎంత?'])
  for (const call of calls) {
    assert.equal(call.url, 'https://api.elevenlabs.io/v1/text-to-speech/vP4YcPOd8aNphx4gydLK?output_format=mp3_44100_128')
    assert.equal(call.headers['xi-api-key'], 'eleven-key')
    assert.equal(call.headers['api-subscription-key'], undefined)
    assert.equal(call.model_id, 'eleven_v3')
  }
  env.ELEVENLABS_VOICE_ID = 'my-voice'
  await invoke(speech)
  assert.equal(calls.at(-1).url, 'https://api.elevenlabs.io/v1/text-to-speech/my-voice?output_format=mp3_44100_128')
})

test('ElevenLabs receives only validated cues before the spoken equation', async () => {
  const calls = []
  const speech = createSpeechMiddleware({
    env: { ELEVENLABS_API_KEY: 'test', ELEVENLABS_ENABLED: 'true' },
    fetchImpl: async (_, options) => {
      calls.push(JSON.parse(options.body).text)
      return new Response('mp3')
    }
  })
  for (const audioTag of ['giggles', 'sarcastic', 'curious']) {
    await invoke(speech, { ...prompt, audioTag })
    assert.equal(calls.at(-1), `[${audioTag}] अड़तालीस जोड़ अड़तालीस कितना हुआ?`)
  }
  for (const extra of [{ text: '[shouts] Hi' }, { audioTag: 'giggles] [shouts' }, { audioTag: ['excited'] }])
    assert.equal((await invoke(speech, { ...prompt, ...extra })).status, 400)
  assert.equal(calls.length, 3)
})

test('only the selected and enabled provider can spend credits, even after a switch', async () => {
  const env = { ...sarvam, ELEVENLABS_API_KEY: 'eleven-key', ELEVENLABS_ENABLED: 'true' }
  let calls = 0
  const fetchImpl = () => { calls++ }
  const speech = createSpeechMiddleware({ env, fetchImpl })
  const status = async () => JSON.parse((await invoke(speech, null, {}, 'GET')).data)
  assert.deepEqual(await status(), { enabled: true, provider: 'sarvam' })
  delete env.VOICE_PROVIDER
  assert.deepEqual(await status(), { enabled: true, provider: 'elevenlabs' })
  assert.equal((await invoke(speech, { ...prompt, provider: 'sarvam' })).status, 409)
  env.ELEVENLABS_ENABLED = 'false'
  assert.deepEqual(await status(), { enabled: false })
  assert.equal((await invoke(speech)).status, 403)
  const missingKey = createSpeechMiddleware({ env: { ...sarvam, VOICE_PROVIDER: 'elevenlabs', ELEVENLABS_ENABLED: 'true' }, fetchImpl })
  assert.equal((await invoke(missingKey)).status, 403)
  env.VOICE_PROVIDER = 'unknown'
  assert.deepEqual(await status(), { enabled: false })
  assert.equal((await invoke(speech)).status, 403)
  assert.equal(calls, 0)
})

test('invalid requests and missing credentials never consume credits', async () => {
  let calls = 0
  const speech = createSpeechMiddleware({ env: sarvam, fetchImpl: () => { calls++ } })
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
    env: sarvam,
    readFlags() {
      if (flag === null) throw new Error('Flag service unavailable')
      return { provider: 'sarvam', enabled: flag }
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
  assert.deepEqual(await status(), {enabled: true, provider: 'sarvam'})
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
  const speech = createSpeechMiddleware({ env: sarvam, fetchImpl: async () => {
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
    env: sarvam, timeoutMs: 5,
    fetchImpl: (_, {signal}) => new Promise((_, reject) => signal.addEventListener('abort', reject))
  })
  assert.equal((await invoke(speech)).status, 504)
})

test('Sol can direct local speech but cannot rewrite lines or make light of a child’s mistake', async () => {
  const calls = [], directed = []
  const env = { OPENAI_API_KEY: 'sol', ELEVENLABS_API_KEY: 'eleven', ELEVENLABS_ENABLED: 'true' }
  const speech = createSpeechMiddleware({ env, fetchImpl: async (url, options) => {
    const body = JSON.parse(options.body)
    if (url.includes('elevenlabs.io')) {
      calls.push(body.text)
      return new Response('mp3')
    }
    directed.push(JSON.parse(body.input))
    assert.equal(body.store, false)
    const text = ['giggles', 'giggles', 'reassuring', 'plain', '[shouts] Bad!'][directed.length - 1]
    if (!text) throw new Error('offline')
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ text }] }] })
  } })
  const line = { language: 'en', text: 'Let’s look again.' }
  for (const moment of ['childTaughtChiku', 'retry', 'retry', 'question', 'solved', 'needsHelp'])
    assert.equal((await invoke(speech, { ...line, moment })).status, 200)
  assert.deepEqual(calls, ['[giggles] ' + line.text, line.text, '[reassuring] ' + line.text, line.text, line.text, line.text])
  assert.deepEqual(directed[1], { moment: 'retry', line: line.text })
  for (const bad of [{ moment: '__proto__' }, { moment: ['solved'] }, { moment: 'retry', audioTag: 'giggles' }])
    assert.equal((await invoke(speech, { ...line, ...bad })).status, 400)
  await invoke(speech, { ...line, audioTag: 'thoughtful' })
  delete env.OPENAI_API_KEY
  await invoke(speech, { ...line, moment: 'question' })
  assert.deepEqual(calls.slice(-2), ['[thoughtful] ' + line.text, line.text])
  assert.equal(directed.length, 6)
})
