export function reply(response, status, body) {
  if (response.destroyed || response.writableEnded) return
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  })
  response.end(JSON.stringify(body))
}

export async function readJson(request, maxBytes) {
  if ('body' in request) {
    const body = request.body
    if (Buffer.byteLength(JSON.stringify(body)) > maxBytes) throw Object.assign(new Error(), { status: 413 })
    return body
  }
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > maxBytes) throw Object.assign(new Error(), { status: 413 })
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function checkJsonPost(request, response, fail, allow = 'POST') {
  if (request.method !== 'POST') {
    response.setHeader('Allow', allow)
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
  return true
}
