import { defineConfig, loadEnv } from 'vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createFamilyMiddleware } from './server/family.js'
import { createInterpretMiddleware } from './server/interpret.js'

const offline = {
  name: 'offline-practice',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const assets = Object.keys(bundle).filter(name => name.startsWith('assets/')).map(name => '/' + name)
    const manifest = readFileSync('public/manifest.webmanifest', 'utf8')
    const icons = JSON.parse(manifest).icons.map(icon => icon.src)
    const files = ['/', '/favicon.svg', '/manifest.webmanifest', '/icons/apple-touch-icon.png', ...icons,
      '/mango-crate.webp', '/audio/mango-question.mp3', '/audio/finished.mp3', ...assets]
    const worker = readFileSync(new URL('./src/offline.js', import.meta.url), 'utf8')
    const version = createHash('sha256').update(worker + files.join())
    for (const path of files) {
      if (path === '/') version.update(readFileSync('index.html'))
      else if (!path.startsWith('/assets/')) version.update(readFileSync('public' + path))
    }
    const hash = version.digest('hex').slice(0, 16)
    const source = 'const cacheName = "kaise-kiya-' + hash + '"\nconst files = ' + JSON.stringify(files) + '\n' + worker
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['OPENAI_API_KEY', 'OPENAI_MODEL', 'FAMILY_DATABASE_URL'])
  function install(server) {
    server.middlewares.use(createFamilyMiddleware(env.FAMILY_DATABASE_URL))
    server.middlewares.use(createInterpretMiddleware({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || undefined }))
  }
  return { plugins: [offline, { name: 'lesson-interpreter', configureServer: install, configurePreviewServer: install }] }
})
