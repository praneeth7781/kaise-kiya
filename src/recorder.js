// Records one spoken answer for server transcription, used where the device
// cannot recognise the language itself (Telugu on iPhone).

const targetRate = 16000
const quietAfterSpeechMs = 2200
const maxRecordingMs = 28000 // Sarvam's quick transcription takes up to 30 seconds.

export function encodeWav(samples, rate = targetRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const text = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)) }
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
  }
  return buffer
}

// Averages each block of input samples into one output sample.
export function downsample(chunks, fromRate, toRate = targetRate) {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const input = new Float32Array(length)
  let offset = 0
  for (const chunk of chunks) {
    input.set(chunk, offset)
    offset += chunk.length
  }
  if (fromRate <= toRate) return input
  const ratio = fromRate / toRate
  const output = new Float32Array(Math.floor(length / ratio))
  for (let i = 0; i < output.length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    output[i] = sum / Math.max(1, end - start)
  }
  return output
}

// Opens the microphone. Call it straight from a tap so the audio context may start.
export function openRecorder(browser, { onSpeech, onQuiet, onLimit } = {}) {
  const Context = browser.AudioContext || browser.webkitAudioContext
  const context = new Context()
  let stream = null
  let processor = null
  let closed = false
  const chunks = []
  let heard = false
  let loudChunks = 0
  let floor = 0.004
  let lastVoice = 0
  let startedAt = 0

  function close() {
    if (closed) return
    closed = true
    processor && (processor.onaudioprocess = null)
    try { processor?.disconnect() } catch { /* Already disconnected. */ }
    stream?.getTracks().forEach(track => track.stop())
    context.close?.().catch(() => {})
  }

  const ready = (async () => {
    stream = await browser.navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    })
    if (closed) {
      stream.getTracks().forEach(track => track.stop())
      throw Object.assign(new Error('Recording cancelled'), { name: 'AbortError' })
    }
    await context.resume?.()
    const source = context.createMediaStreamSource(stream)
    processor = context.createScriptProcessor(4096, 1, 1)
    startedAt = Date.now()
    processor.onaudioprocess = event => {
      if (closed) return
      const samples = new Float32Array(event.inputBuffer.getChannelData(0))
      chunks.push(samples)
      let power = 0
      for (const sample of samples) power += sample * sample
      const level = Math.sqrt(power / samples.length)
      const now = Date.now()
      if (level > Math.max(0.015, floor * 3)) {
        loudChunks++
        lastVoice = now
        if (!heard && loudChunks >= 2) {
          heard = true
          onSpeech?.()
        }
      } else {
        loudChunks = 0
        floor = floor * 0.95 + level * 0.05
        if (heard && now - lastVoice > quietAfterSpeechMs) onQuiet?.()
      }
      if (now - startedAt > maxRecordingMs) onLimit?.()
    }
    source.connect(processor)
    processor.connect(context.destination)
  })()
  ready.catch(close)

  return {
    ready,
    // Stops recording and returns a WAV, or null when nobody spoke.
    finish() {
      const rate = context.sampleRate
      close()
      if (!heard) return null
      return new browser.Blob([encodeWav(downsample(chunks, rate))], { type: 'audio/wav' })
    },
    abort: close,
  }
}
