import { createTranscribeMiddleware } from '../server/transcribe.js'

const transcribe = createTranscribeMiddleware({ env: process.env })

export default function handler(request, response) {
  return transcribe(request, response, () => response.writeHead(404).end())
}
