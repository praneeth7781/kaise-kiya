import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createFamilyMiddleware } from './family.js'
import { createInterpretMiddleware } from './interpret.js'
import { createSpeechMiddleware } from './speech.js'
import { createTranscribeMiddleware } from './transcribe.js'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const family = createFamilyMiddleware(process.env.FAMILY_DATABASE_URL)
const speech = createSpeechMiddleware({ env: process.env })
const transcribe = createTranscribeMiddleware({ env: process.env })
const interpret = createInterpretMiddleware({ apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || undefined })
const mime = {
  '.webmanifest': 'application/manifest+json',
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
}

async function serveFile(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  let path
  try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname) }
  catch { return res.writeHead(400).end() }
  const file = resolve(dist, '.' + (path === '/' ? '/index.html' : path))
  const type = mime[extname(file)]
  if (!file.startsWith(resolve(dist) + sep) || !type || path.includes('\0')) return res.writeHead(404).end()
  try {
    const info = await stat(file)
    if (!info.isFile()) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'X-Content-Type-Options': 'nosniff' })
    if (req.method === 'HEAD') return res.end()
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  } catch { res.writeHead(404).end() }
}

try { await stat(resolve(dist, 'index.html')) }
catch { throw new Error('Build the app with npm run build before starting the production server.') }

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 5184)
const server = createServer({ requestTimeout: 30000, headersTimeout: 15000 }, (req, res) => {
  speech(req, res, () => transcribe(req, res, () => interpret(req, res, () => family(req, res, () => serveFile(req, res)))))
})
server.listen(port, host, () => console.log('Kaise Kiya? listening at http://' + host + ':' + server.address().port))
