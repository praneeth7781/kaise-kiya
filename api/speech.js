import { flagsClient, Reason } from '@vercel/flags-core'
import { createSpeechMiddleware } from '../server/speech.js'

const speech = createSpeechMiddleware({
  apiKey: process.env.SARVAM_API_KEY,
  async enabled() {
    const result = await flagsClient.evaluate('sarvam-voice', false)
    if (result.reason === Reason.ERROR) throw new Error('Voice flag unavailable')
    return result.value
  }
})

export default function handler(request, response) {
  return speech(request, response, () => response.writeHead(404).end())
}
