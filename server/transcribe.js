import { reply } from './http.js'

// Apple's speech recognition has no Telugu, so the app records Telugu answers
// itself and sends them here. Sarvam turns the recording into text.
export const transcribeLanguages = { te: 'te-IN' }
export const maxAudioBytes = 1200000 // About 35 seconds of 16 kHz mono 16-bit WAV.

async function readAudio(request) {
  if (Buffer.isBuffer(request.body)) {
    if (request.body.length > maxAudioBytes) throw Object.assign(new Error(), { status: 413 })
    return request.body
  }
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > maxAudioBytes) throw Object.assign(new Error(), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function isWave(audio) {
  return audio.length > 44 && audio.toString('ascii', 0, 4) === 'RIFF' && audio.toString('ascii', 8, 12) === 'WAVE'
}

async function sarvamTranscript(audio, language, key, signal, fetchImpl) {
  const form = new FormData()
  form.append('file', new Blob([audio], { type: 'audio/wav' }), 'answer.wav')
  form.append('model', 'saarika:v2.5')
  form.append('language_code', transcribeLanguages[language])
  const response = await fetchImpl('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: { 'api-subscription-key': key },
    body: form,
    signal
  })
  if (!response.ok) throw new Error('Sarvam HTTP ' + response.status)
  const { transcript } = await response.json()
  return typeof transcript === 'string' ? transcript.trim() : ''
}

export function createTranscribeMiddleware({ env = {}, fetchImpl = fetch, timeoutMs = 12000 } = {}) {
  const key = env.SARVAM_API_KEY?.trim()
  let resetAt = 0
  let requests = 0
  return async function transcribe(request, response, next) {
    const url = new URL(request.url || '/', 'http://localhost')
    if (url.pathname !== '/api/transcribe') return next()
    const fail = (status, code) => reply(response, status, { error: { code } })
    if (request.method === 'GET') return reply(response, 200, { enabled: Boolean(key), languages: Object.keys(transcribeLanguages) })
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST')
      return fail(405, 'method_not_allowed')
    }
    const origin = request.headers.origin
    if (origin) {
      try {
        if (new URL(origin).host !== request.headers.host) return fail(403, 'foreign_origin')
      } catch { return fail(403, 'foreign_origin') }
    }
    if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'audio/wav') return fail(415, 'expected_wav')
    const language = url.searchParams.get('language')
    if (!Object.hasOwn(transcribeLanguages, language)) return fail(400, 'unsupported_language')
    if (Number(request.headers['content-length']) > maxAudioBytes) return fail(413, 'request_too_large')
    if (!key) return fail(503, 'not_configured')

    let audio
    try {
      audio = await readAudio(request)
    } catch (error) {
      return fail(error.status === 413 ? 413 : 400, 'invalid_request')
    }
    if (!isWave(audio)) return fail(400, 'invalid_request')

    if (Date.now() >= resetAt) {
      requests = 0
      resetAt = Date.now() + 60000
    }
    if (++requests > 40) return fail(429, 'busy')

    const controller = new AbortController()
    const abort = () => controller.abort()
    response.once('close', abort)
    const deadline = setTimeout(abort, timeoutMs)
    try {
      const text = await sarvamTranscript(audio, language, key, controller.signal, fetchImpl)
      return reply(response, 200, { text })
    } catch {
      if (response.destroyed) return
      return fail(controller.signal.aborted ? 504 : 502, controller.signal.aborted ? 'provider_timeout' : 'provider_unavailable')
    } finally {
      clearTimeout(deadline)
      response.off?.('close', abort)
    }
  }
}
