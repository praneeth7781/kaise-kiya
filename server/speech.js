import { isLanguage } from '../src/languages.js'
import { spokenEquation } from '../src/coaching.js'
import { audioTags, deliveries } from '../src/audioTags.js'
import { selectDelivery } from './delivery.js'
import { readJson, reply, checkJsonPost } from './http.js'

export const defaultVoiceProvider = 'elevenlabs'

async function sarvamSpeech(text, language, env, signal, fetchImpl) {
  const response = await fetchImpl('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': env.SARVAM_API_KEY, 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      text,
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
  return Buffer.from(audios[0], 'base64')
}

async function elevenLabsSpeech(text, language, env, signal, fetchImpl) {
  const voice = env.ELEVENLABS_VOICE_ID?.trim() || 'vP4YcPOd8aNphx4gydLK'
  const response = await fetchImpl('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voice) + '?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ text, language_code: language, model_id: 'eleven_v3' })
  })
  if (!response.ok) throw new Error('ElevenLabs HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}

function localFlags(env) {
  const provider = env.VOICE_PROVIDER || defaultVoiceProvider
  const enabled = provider === 'elevenlabs' ? env.ELEVENLABS_ENABLED : env.SARVAM_ENABLED
  return { provider, enabled: enabled === 'true' }
}

export function createSpeechMiddleware({ env = {}, readFlags = () => localFlags(env), fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  const keys = { sarvam: env.SARVAM_API_KEY?.trim(), elevenlabs: env.ELEVENLABS_API_KEY?.trim() }
  const configured = keys.sarvam || keys.elevenlabs
  async function active() {
    if (!configured) return false
    try {
      const { provider, enabled } = await readFlags()
      if (provider !== 'sarvam' && provider !== 'elevenlabs') return false
      return keys[provider] && enabled === true ? provider : false
    } catch { return null }
  }

  let resetAt = 0
  let requests = 0
  return async function speech(request, response, next) {
    if (request.url?.split('?')[0] !== '/api/speech') return next()
    if (request.method === 'GET') {
      const provider = await active()
      if (provider === null) return reply(response, 503, { enabled: false })
      response.setHeader('Vercel-CDN-Cache-Control', 'public, max-age=15')
      return reply(response, 200, provider ? { enabled: true, provider } : { enabled: false })
    }
    const fail = (status, code) => reply(response, status, { error: { code } })
    if (!checkJsonPost(request, response, fail, 'GET, POST')) return
    if (!configured) return fail(503, 'not_configured')

    let body
    try {
      body = await readJson(request, 2048)
    } catch (error) {
      return fail(error.status === 413 ? 413 : 400, 'invalid_request')
    }
    const { language, text, audioTag, moment } = body || {}
    if (!isLanguage(language) || typeof text !== 'string' || !text.trim() || text.length > 500 ||
        (moment != null && (typeof moment !== 'string' || !Object.hasOwn(deliveries, moment) || audioTag != null)) ||
        /[\[\]]/.test(text) || (audioTag != null && !audioTags.includes(audioTag)))
      return fail(400, 'invalid_request')

    const provider = await active()
    if (!provider) return fail(403, 'disabled')
    if (body.provider !== undefined && body.provider !== provider) return fail(409, 'provider_changed')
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
      const render = provider === 'elevenlabs' ? elevenLabsSpeech : sarvamSpeech
      const tag = provider === 'elevenlabs' && (audioTag || await selectDelivery(body, env, fetchImpl, controller.signal))
      if (controller.signal.aborted) return fail(504, 'provider_timeout')
      const cue = tag ? `[${tag}] ` : ''
      const audio = await render(cue + spokenEquation(text, language), language, env, controller.signal, fetchImpl)
      if (!audio.length) throw new Error('Empty audio')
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
