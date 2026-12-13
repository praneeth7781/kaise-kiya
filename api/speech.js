import { flagsClient, Reason } from '@vercel/flags-core'
import { createSpeechMiddleware, defaultVoiceProvider } from '../server/speech.js'

const speech = createSpeechMiddleware({
  env: process.env,
  async readFlags() {
    const flags = await flagsClient.bulkEvaluate([
      { key: 'voice-provider', defaultValue: defaultVoiceProvider },
      { key: 'sarvam-voice', defaultValue: false },
      { key: 'elevenlabs-voice', defaultValue: false }
    ])
    const selector = flags['voice-provider']
    const provider = selector.value
    const gate = flags[provider + '-voice']
    if (selector.reason === Reason.ERROR || !gate || gate.reason === Reason.ERROR)
      throw new Error('Voice flag unavailable')
    return { provider, enabled: gate.value }
  }
})

export default function handler(request, response) {
  return speech(request, response, () => response.writeHead(404).end())
}
