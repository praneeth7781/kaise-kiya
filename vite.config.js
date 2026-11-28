import { defineConfig, loadEnv } from 'vite'
import { createInterpretMiddleware } from './server/interpret.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['OPENAI_API_KEY', 'OPENAI_MODEL'])
  function install(server) {
    server.middlewares.use(createInterpretMiddleware({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || undefined }))
  }
  return { plugins: [{ name: 'lesson-interpreter', configureServer: install, configurePreviewServer: install }] }
})
