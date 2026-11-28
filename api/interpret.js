import { createInterpretMiddleware } from '../server/interpret.js'

const interpret = createInterpretMiddleware({
  apiKey: process.env.OPENAI_API_KEY,
  model: process.env.OPENAI_MODEL || undefined,
})

export default function handler(request, response) {
  return interpret(request, response, () => {
    response.writeHead(404, { 'Cache-Control': 'no-store' })
    response.end()
  })
}
