import { reply, readJson } from './http.js'
import { validTutorRequest } from './tutorSchema.js'
import { tutorTurn } from './tutor.js'
import { extract, validExtraction } from './extract.js'

export function createInterpretMiddleware({
  apiKey,
  model = 'gpt-6.2-sol',
  fetchImpl = fetch,
  timeoutMs = 40000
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
    const task = request.headers['x-lesson-task']
    const maxBytes = task === 'photo' ? 910000 : 65536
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
        body = await readJson(request, maxBytes)
      } catch (error) {
        return error.status === 413 ? fail(413, 'request_too_large') : fail(400, 'invalid_request')
      }
      if (!(task ? validExtraction(task, body) : validTutorRequest(body))) return fail(400, 'invalid_request')
      deadline = setTimeout(() => controller.abort(), timeoutMs)
      const options = { apiKey, model, fetchImpl, signal: controller.signal }
      const turn = task ? await extract(task, body, options) : await tutorTurn(body, options)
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
