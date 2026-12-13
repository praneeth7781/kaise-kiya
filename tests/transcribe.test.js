import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { createTranscribeMiddleware } from '../server/transcribe.js'
import { encodeWav, downsample } from '../src/recorder.js'
import { createVoice } from '../src/voice.js'

const host = 'maths.example'
const wav = Buffer.from(encodeWav(new Float32Array(1600).fill(0.2)))

async function call(handler, { method = 'POST', url = '/api/transcribe?language=te', headers = {}, body = wav } = {}) {
  const request = Object.assign(new EventEmitter(), { method, url, body, headers: {
    host, origin: 'https://' + host, 'content-type': 'audio/wav', ...headers,
  } })
  const response = Object.assign(new EventEmitter(), {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    writeHead(status) { this.status = status },
    end(content) { this.payload = content ? JSON.parse(content) : undefined; this.writableEnded = true },
  })
  await handler(request, response, () => { response.status = 404 })
  return response
}

test('Telugu recordings go to Sarvam and come back as text', async () => {
  const sent = []
  const handler = createTranscribeMiddleware({
    env: { SARVAM_API_KEY: 'test-key' },
    fetchImpl: async (url, options) => {
      sent.push({ url, options })
      return Response.json({ transcript: ' ముప్పై ఐదు ' })
    }
  })
  const ok = await call(handler)
  assert.equal(ok.status, 200)
  assert.deepEqual(ok.payload, { text: 'ముప్పై ఐదు' })
  assert.equal(sent[0].url, 'https://api.sarvam.ai/speech-to-text')
  assert.equal(sent[0].options.headers['api-subscription-key'], 'test-key')
  assert.equal(sent[0].options.body.get('language_code'), 'te-IN')
  assert.equal(sent[0].options.body.get('model'), 'saarika:v2.5')
  assert.equal((await sent[0].options.body.get('file').arrayBuffer()).byteLength, wav.length)

  assert.deepEqual((await call(handler, { method: 'GET' })).payload, { enabled: true, languages: ['te'] })
  assert.equal((await call(handler, { url: '/api/speech' })).status, 404)
})

test('the transcribe endpoint refuses other languages, other sites, other formats and a missing key', async () => {
  const handler = createTranscribeMiddleware({ env: { SARVAM_API_KEY: 'k' }, fetchImpl: async () => assert.fail('no call') })
  assert.equal((await call(handler, { url: '/api/transcribe?language=hi' })).status, 400)
  assert.equal((await call(handler, { headers: { origin: 'https://elsewhere.example' } })).status, 403)
  assert.equal((await call(handler, { headers: { 'content-type': 'application/json' } })).status, 415)
  assert.equal((await call(handler, { body: Buffer.from('not a wave file at all, just some text bytes here') })).status, 400)
  assert.equal((await call(handler, { method: 'PUT' })).status, 405)
  const keyless = createTranscribeMiddleware({ env: {} })
  assert.equal((await call(keyless)).status, 503)
  assert.deepEqual((await call(keyless, { method: 'GET' })).payload, { enabled: false, languages: ['te'] })
})

test('a failing or slow Sarvam reports a gateway error', async () => {
  const broken = createTranscribeMiddleware({ env: { SARVAM_API_KEY: 'k' }, fetchImpl: async () => new Response('', { status: 500 }) })
  assert.equal((await call(broken)).status, 502)
  const slow = createTranscribeMiddleware({ env: { SARVAM_API_KEY: 'k' }, timeoutMs: 10,
    fetchImpl: (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))) })
  assert.equal((await call(slow)).status, 504)
})

test('recordings are 16 kHz mono WAV', () => {
  const samples = downsample([new Float32Array(4800).fill(0.5), new Float32Array(4800).fill(-0.5)], 48000)
  assert.equal(samples.length, 3200)
  const file = Buffer.from(encodeWav(samples))
  assert.equal(file.toString('ascii', 0, 4), 'RIFF')
  assert.equal(file.readUInt32LE(24), 16000)
  assert.equal(file.readUInt16LE(22), 1)
  assert.equal(file.length, 44 + 3200 * 2)
})

function telugu({ reply = { text: 'ముప్పై ఏడు' }, status = 200 } = {}) {
  const processors = [], uploads = [], submissions = [], errors = [], listening = []
  const tracks = [{ stopped: false, stop() { this.stopped = true } }]
  class Context {
    sampleRate = 48000
    destination = {}
    resume() { return Promise.resolve() }
    close() { this.closed = true; return Promise.resolve() }
    createMediaStreamSource() { return { connect() {} } }
    createScriptProcessor() {
      const processor = { connect() {}, disconnect() {} }
      processors.push(processor)
      return processor
    }
  }
  const native = []
  const voice = createVoice({
    language: 'te',
    onListening: (value, starting) => listening.push([value, starting]),
    onTranscript: text => submissions.push(text),
    onError: message => errors.push(message),
  }, {
    AudioContext: Context,
    Blob,
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => tracks }) } },
    webkit: { messageHandlers: { kaiseSpeech: { postMessage: message => native.push(message) } } },
    fetch: async (url, options) => {
      uploads.push({ url, options })
      return Response.json(reply, { status })
    },
  })
  const speak = level => processors.at(-1).onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(4096).fill(level) } })
  return { voice, speak, uploads, submissions, errors, listening, tracks, native }
}

test('Telugu on iPhone records the answer and sends it for transcription instead of Apple recognition', async () => {
  const { voice, speak, uploads, submissions, listening, tracks, native } = telugu()
  assert.equal(voice.supported, true)
  voice.start()
  assert.deepEqual(listening[0], [true, true])
  await delay(0)
  assert.equal(listening.at(-1)[0], true)
  assert.ok(!listening.at(-1)[1])
  speak(0.2)
  speak(0.2)
  speak(0)
  voice.stop()
  await delay(0)
  await delay(0)
  assert.equal(native.length, 0)
  assert.equal(uploads[0].url, '/api/transcribe?language=te')
  assert.equal(uploads[0].options.headers['Content-Type'], 'audio/wav')
  assert.equal(tracks[0].stopped, true)
  assert.deepEqual(submissions, ['ముప్పై ఏడు'])
  assert.equal(listening.at(-1)[0], false)
})

test('silence, an empty transcript and a failed upload each ask the child to try again', async () => {
  const quiet = telugu()
  quiet.voice.start()
  await delay(0)
  quiet.speak(0)
  quiet.voice.stop()
  await delay(0)
  assert.equal(quiet.uploads.length, 0)
  assert.match(quiet.errors[0], /సరిగా వినిపించలేదు/)

  const empty = telugu({ reply: { text: '' } })
  empty.voice.start()
  await delay(0)
  empty.speak(0.3); empty.speak(0.3)
  empty.voice.stop()
  await delay(0); await delay(0)
  assert.match(empty.errors[0], /సరిగా వినిపించలేదు/)

  const down = telugu({ status: 502 })
  down.voice.start()
  await delay(0)
  down.speak(0.3); down.speak(0.3)
  down.voice.stop()
  await delay(0); await delay(0)
  assert.match(down.errors[0], /ఇంటర్నెట్/)
  assert.equal(down.submissions.length, 0)
})

test('Hindi on iPhone still uses Apple recognition when recording is available', () => {
  const native = []
  const voice = createVoice({ language: 'hi' }, {
    AudioContext: class {}, Blob, fetch: async () => {},
    navigator: { mediaDevices: { getUserMedia: async () => assert.fail('no recording') } },
    crypto: globalThis.crypto,
    addEventListener() {}, removeEventListener() {},
    webkit: { messageHandlers: { kaiseSpeech: { postMessage: message => native.push(message) } } },
  })
  voice.start()
  assert.equal(native[0].action, 'start')
  assert.equal(native[0].language, 'hi-IN')
  voice.cancelListening()
})
