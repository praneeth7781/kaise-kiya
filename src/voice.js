import { readNumbers } from './numbers.js'
import { findPromptClip, promptClips } from './promptClips.js'

const micErrors = {
  'not-allowed': 'माइक की अनुमति दें, फिर दोबारा कोशिश करें।',
  'service-not-allowed': 'इस ब्राउज़र में आवाज़ पहचानने की अनुमति नहीं है।',
  'audio-capture': 'माइक नहीं मिल रहा। माइक जाँचकर फिर कोशिश करें।',
  'language-not-supported': 'इस फ़ोन पर हिन्दी में आवाज़ पहचानने की सुविधा उपलब्ध नहीं है।',
  network: 'आवाज़ पहचानने के लिए इंटरनेट जाँचें और फिर कोशिश करें।',
}
const micRetry = 'आवाज़ साफ़ नहीं सुनाई दी। माइक दबाकर फिर बोलें।'
const noMic = 'इस पेज पर माइक उपलब्ध नहीं है। आप अपना जवाब लिख सकते हैं।'
const noAudio = 'आवाज़ नहीं चल पाई। फ़ोन की हिन्दी आवाज़ जाँचकर फिर सुनें।'

function words(segments) {
  return segments.map(segment => segment[0].transcript).join(' ')
}

function recognitionDetails(segments) {
  const alternatives = []
  const uncertainNumbers = []
  let offset = 0
  for (const [index, [top, ...others]] of segments.entries()) {
    const numbers = readNumbers(top.transcript)
    const contenders = new Map()
    // Confidence belongs to the whole fragment. A short, single-number
    // fragment can be repeated without guessing which word failed in a sentence.
    if (!others.length && numbers.length === 1 && top.confidence > 0 && top.confidence <= 0.25) {
      const number = numbers[0]
      const context = top.transcript.slice(0, number.start) + ' ' + top.transcript.slice(number.end)
      if ((context.match(/[\p{L}\p{M}]+/gu) || []).length <= 3) contenders.set(0, new Set())
    }
    for (const other of others) {
      // Some engines return 0 for every confidence, including the top match.
      if (top.confidence > 0 && other.confidence > 0 && top.confidence - other.confidence > 0.18) continue
      const otherNumbers = readNumbers(other.transcript)
      if (otherNumbers.length !== numbers.length) continue
      const differences = numbers.flatMap((n, i) => n.value === otherNumbers[i].value ? [] : [i])
      if (differences.length !== 1) continue
      const i = differences[0]
      if (!contenders.has(i)) contenders.set(i, new Set())
      contenders.get(i).add(otherNumbers[i].raw)
      alternatives.push(segments.map((s, j) => j === index ? other.transcript : s[0].transcript).join(' '))
    }
    for (const [i, options] of contenders) {
      const n = numbers[i]
      uncertainNumbers.push({ word: n.raw, start: offset + n.start, end: offset + n.end, alternatives: [...options] })
    }
    offset += top.transcript.length + 1
  }
  return { uncertainNumbers, alternatives }
}

export function createVoice(callbacks = {}, browser = window) {
  const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
  const supported = Boolean(Recognition) && browser.isSecureContext !== false
  const synthesis = browser.speechSynthesis
  synthesis?.getVoices() // Begin loading the device's voices before the first tap.
  let session = null
  let retrySegments = []
  let utterance = null
  let audio = null
  let speechDeadline

  function cancelSpeech() {
    if (!utterance && !audio) return
    clearTimeout(speechDeadline)
    if (audio) {
      audio.pause()
      audio = null
    }
    if (utterance) {
      utterance = null
      synthesis.cancel()
    }
    callbacks.onSpeaking?.(false)
  }

  function release(current) {
    session = null
    clearTimeout(current.restart)
    clearTimeout(current.stopDeadline)
    if (current.mic) {
      current.mic.onstart = current.mic.onresult = current.mic.onend = current.mic.onerror = current.mic.onnomatch = null
      try { current.mic.abort() } catch { /* The service can already be closed. */ }
    }
    callbacks.onListening?.(false)
  }

  function cancelListening() {
    retrySegments = []
    if (session) release(session)
  }

  function capture(current) {
    return current.completed.concat(current.partial)
  }

  function fail(current, message) {
    retrySegments = capture(current)
    release(current)
    callbacks.onError?.(message, words(retrySegments))
  }

  function finish(current) {
    const segments = capture(current)
    release(current)
    if (segments.length) callbacks.onTranscript?.(words(segments), recognitionDetails(segments))
    else callbacks.onError?.(micRetry, '')
  }

  function listen(current) {
    if (session !== current) return
    const mic = new Recognition()
    current.mic = mic
    mic.lang = 'hi-IN'
    mic.continuous = true
    mic.interimResults = true
    mic.maxAlternatives = 3
    const started = Date.now()
    const active = () => session === current && current.mic === mic
    mic.onstart = () => {
      if (active() && current.finishing) mic.stop()
    }
    mic.onresult = event => {
      if (!active()) return
      current.partial = Array.from(event.results, result =>
        Array.from(result, match => ({ transcript: match.transcript.trim(), confidence: match.confidence }))
      ).filter(matches => matches[0]?.transcript)
      callbacks.onInterim?.(words(capture(current)))
    }
    mic.onerror = event => {
      if (!active() || event.error === 'no-speech') return
      if (current.finishing && event.error === 'aborted') finish(current)
      else fail(current, micErrors[event.error] || micRetry)
    }
    mic.onnomatch = () => { if (active()) fail(current, micRetry) }
    mic.onend = () => {
      if (!active()) return
      current.mic = null
      if (current.finishing) return finish(current)
      current.rapidEnds = !current.partial.length && Date.now() - started < 700 ? current.rapidEnds + 1 : 0
      if (current.rapidEnds >= 3) return fail(current, micRetry)
      // Android can end a recognition session during a pause. Keep this child's
      // turn open and retain its words until they tap the microphone again.
      current.completed.push(...current.partial)
      current.partial = []
      current.restart = setTimeout(() => listen(current), 200)
    }
    try { mic.start() } catch { fail(current, micRetry) }
  }

  function start() {
    if (session) return
    cancelSpeech()
    if (!supported) return callbacks.onError?.(noMic, '')
    session = { completed: retrySegments, partial: [], rapidEnds: 0, finishing: false, mic: null }
    retrySegments = []
    callbacks.onInterim?.(words(session.completed))
    callbacks.onListening?.(true)
    listen(session)
  }

  function stop() {
    const current = session
    if (!current || current.finishing) return
    current.finishing = true
    clearTimeout(current.restart)
    if (!current.mic) return finish(current)
    // stop() allows a delayed final result. Some engines omit the end event.
    current.stopDeadline = setTimeout(() => {
      if (session === current) finish(current)
    }, 2500)
    try { current.mic.stop() } catch { finish(current) }
  }

  function speak(text, recording = null, hearing = false) {
    if (!text) return
    if (session) cancelListening()
    cancelSpeech()
    const spoken = text.replace(/4\s*[×x]\s*39/gi, 'चार गुणा उनतालीस')
    const clip = findPromptClip(spoken, hearing)
    const clipUrl = clip && (import.meta.env?.BASE_URL || '/') + 'audio/' + clip + '.mp3'
    const voices = synthesis?.getVoices() || []
    const hindi = voices.find(voice => /^hi[-_]IN$/i.test(voice.lang)) || voices.find(voice => /^hi(?:[-_]|$)/i.test(voice.lang))
    const canSpeak = hindi && browser.SpeechSynthesisUtterance
    const canPlay = clip && browser.Audio
    const reportFailure = () => callbacks.onSpeechError?.(noAudio)

    function playClip(url, onFailure) {
      let player
      try {
        player = new browser.Audio(url)
      } catch { return onFailure() }
      audio = player
      player.onplaying = () => { if (audio === player) callbacks.onSpeaking?.(true) }
      player.onended = () => {
        if (audio !== player) return
        audio = null
        callbacks.onSpeaking?.(false)
      }
      player.onerror = () => {
        if (audio !== player) return
        player.onended()
        onFailure()
      }
      try { player.play().catch(player.onerror) } catch { player.onerror() }
    }

    function speakText(onFailure) {
      const next = new browser.SpeechSynthesisUtterance(spoken)
      next.lang = 'hi-IN'
      next.rate = 0.92
      next.voice = hindi
      utterance = next
      next.onstart = () => {
        if (utterance !== next) return
        clearTimeout(speechDeadline)
        callbacks.onSpeaking?.(true)
      }
      next.onend = () => {
        if (utterance !== next) return
        clearTimeout(speechDeadline)
        utterance = null
        callbacks.onSpeaking?.(false)
      }
      next.onerror = () => {
        if (utterance !== next) return
        next.onend()
        onFailure()
      }
      speechDeadline = setTimeout(() => {
        if (utterance !== next) return
        next.onend()
        synthesis.cancel()
        onFailure()
      }, 2200)
      try { synthesis.speak(next) } catch { next.onerror() }
    }

    function playOnDevice() {
      if (canPlay && (Object.hasOwn(promptClips, spoken) || !canSpeak)) {
        playClip(clipUrl, canSpeak ? () => speakText(reportFailure) : reportFailure)
      } else if (canSpeak) {
        speakText(canPlay ? () => playClip(clipUrl, reportFailure) : reportFailure)
      } else {
        reportFailure()
      }
    }

    if (typeof recording === 'string' && recording && browser.Audio) {
      playClip('data:audio/mpeg;base64,' + recording, playOnDevice)
    } else {
      playOnDevice()
    }
  }

  function onHidden() {
    if (!browser.document?.hidden) return
    if (session) fail(session, 'माइक रुक गया। फिर से माइक दबाकर बोलें।')
    cancelSpeech()
  }
  browser.document?.addEventListener('visibilitychange', onHidden)

  return {
    supported, start, stop, speak, cancelSpeech, cancelListening,
    destroy() {
      cancelListening()
      cancelSpeech()
      browser.document?.removeEventListener('visibilitychange', onHidden)
    },
  }
}
