import { validTutorRequest } from './tutorSchema.js'
import { tutorTurn } from './tutor.js'
import { synthesizePrompt } from './speech.js'

const maxBytes = 65536

function reply(response, status, body) {
  if (response.destroyed || response.writableEnded) return
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  })
  response.end(JSON.stringify(body))
}

export function createInterpretMiddleware({
  apiKey,
  model = 'gpt-6-luna',
  fetchImpl = fetch,
  timeoutMs = 40000,
  synthesize = synthesizePrompt
} = {}) {
  let inFlight = 0
  return async function interpret(request, response, next) {
    if (request.url?.split('?')[0] !== '/api/interpret') return next()
    const fail = (status, code) => reply(response, status, { error: { code } })
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST')
      return fail(405, 'method_not_allowed')
    }
    const origin = request.headers.origin
    if (origin) {
      try {
        if (new URL(origin).host !== request.headers.host) return fail(403, 'foreign_origin')
      } catch {
        return fail(403, 'foreign_origin')
      }
    }
    if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return fail(415, 'expected_json')
    if (Number(request.headers['content-length']) > maxBytes) return fail(413, 'request_too_large')
    if (!apiKey?.trim()) return fail(503, 'not_configured')
    if (inFlight >= 8) return fail(429, 'busy')
    inFlight++
    const controller = new AbortController()
    const disconnected = () => controller.abort()
    response.on('close', disconnected)
    let deadline
    try {
      let body
      try {
        if ('body' in request) {
          body = request.body
          if (Buffer.byteLength(JSON.stringify(body)) > maxBytes) return fail(413, 'request_too_large')
        } else {
          const chunks = []
          let length = 0
          for await (const chunk of request) {
            length += chunk.length
            if (length > maxBytes) return fail(413, 'request_too_large')
            chunks.push(chunk)
          }
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        }
      } catch {
        return fail(400, 'invalid_request')
      }
      if (!validTutorRequest(body)) return fail(400, 'invalid_request')
      deadline = setTimeout(() => controller.abort(), timeoutMs)
      const options = { apiKey, model, fetchImpl, signal: controller.signal }
      const turn = await tutorTurn(body, options)
      clearTimeout(deadline)
      const synthesizeAudio = body.voiceMode === undefined ? body.wantAudio : body.voiceMode === 'openai'
      if (synthesizeAudio && !controller.signal.aborted) {
        try {
          const audio = await synthesize(turn.prompt, options)
          if (audio) turn.audio = audio
        } catch {
          /* Text remains usable when optional audio is unavailable. */
        }
      }
      return reply(response, 200, turn)
    } catch (error) {
      if (controller.signal.aborted) return fail(504, 'provider_timeout')
      if (error.status && error.code) return fail(error.status, error.code)
      return fail(502, 'provider_unavailable')
    } finally {
      clearTimeout(deadline)
      response.off('close', disconnected)
      inFlight--
    }
  }
}
