import { isLanguage } from '../src/languages.js'
import { spokenEquation } from '../src/coaching.js'
import { readJson, reply, checkJsonPost } from './http.js'

export async function renderSpeech(text, language, apiKey, signal, fetchImpl = fetch) {
  const response = await fetchImpl('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      text: spokenEquation(text, language),
      language_code: language + '-IN',
      model: 'bulbul:v4-flash',
      speaker: language === 'te' ? 'kavitha_te_conversation' : 'roopa_hi_companion',
      pitch: 0.12,
      pace: 0.95,
      speech_sample_rate: 24000,
      output_audio_codec: 'mp3'
    })
  })
  if (!response.ok) throw new Error('Sarvam HTTP ' + response.status)
  const { audios } = await response.json()
  const audio = Buffer.from(audios[0], 'base64')
  if (!audio.length) throw new Error('Empty audio')
  return audio
}

export function createSpeechMiddleware({ apiKey, enabled = () => false, fetchImpl, timeoutMs = 5000 } = {}) {
  async function active() {
    if (!apiKey?.trim()) return false
    try { return await enabled() === true } catch { return null }
  }

  let resetAt = 0
  let requests = 0
  return async function speech(request, response, next) {
    if (request.url?.split('?')[0] !== '/api/speech') return next()
    if (request.method === 'GET') {
      const mode = await active()
      if (mode === null) return reply(response, 503, { enabled: false })
      response.setHeader('Vercel-CDN-Cache-Control', 'public, max-age=15')
      return reply(response, 200, { enabled: mode })
    }
    const fail = (status, code) => reply(response, status, { error: { code } })
    if (!checkJsonPost(request, response, fail, 'GET, POST')) return
    if (!apiKey?.trim()) return fail(503, 'not_configured')

    let body
    try {
      body = await readJson(request, 2048)
    } catch (error) {
      return fail(error.status === 413 ? 413 : 400, 'invalid_request')
    }
    const { language, text } = body || {}
    if (!isLanguage(language) || typeof text !== 'string' || !text.trim() || text.length > 500)
      return fail(400, 'invalid_request')

    if (!(await active())) return fail(403, 'disabled')
    if (response.destroyed) return
    if (Date.now() >= resetAt) {
      requests = 0
      resetAt = Date.now() + 60000
    }
    if (++requests > 30) return fail(429, 'busy')

    const controller = new AbortController()
    const abort = () => controller.abort()
    response.once('close', abort)
    const deadline = setTimeout(abort, timeoutMs)
    try {
      const audio = await renderSpeech(text, language, apiKey, controller.signal, fetchImpl)
      if (response.destroyed) return
      response.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': audio.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      })
      response.end(audio)
    } catch {
      if (controller.signal.aborted) return fail(504, 'provider_timeout')
      return fail(502, 'provider_unavailable')
    } finally {
      clearTimeout(deadline)
      response.off('close', abort)
    }
  }
}
