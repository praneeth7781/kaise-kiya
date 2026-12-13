import { languageFor, translator } from './languages.js'
import { spokenEquation } from './coaching.js'
import { readNumbers } from './numbers.js'
import { findPromptClip } from './promptClips.js'
import { openRecorder } from './recorder.js'

function words(segments) {
  return segments.map(segment => segment[0].transcript).join(' ')
}

function recognitionDetails(segments, language) {
  const alternatives = []
  const uncertainNumbers = []
  const turnNumbers = segments.length > 1 ? readNumbers(words(segments), language) : []
  let offset = 0
  for (const [index, [top, ...others]] of segments.entries()) {
    const numbers = readNumbers(top.transcript, language)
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
      const otherNumbers = readNumbers(other.transcript, language)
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
      const start = offset + n.start
      const end = offset + n.end
      const whole = turnNumbers.find(t => t.start <= start && t.end >= end && (t.start < start || t.end > end))
      if (whole) {
        if (uncertainNumbers.at(-1)?.start !== whole.start)
          uncertainNumbers.push({ word: whole.raw, start: whole.start, end: whole.end, alternatives: [] })
      } else uncertainNumbers.push({ word: n.raw, start, end, alternatives: [...options] })
    }
    offset += top.transcript.length + 1
  }
  return { uncertainNumbers, alternatives }
}

export function watchVoiceMode(onChange, browser = window) {
  let provider = null
  let timer
  let pending
  async function refresh() {
    clearTimeout(timer)
    pending?.abort()
    if (browser.document.hidden || !browser.navigator.onLine) return
    const controller = new AbortController()
    pending = controller
    let next = null
    try {
      const response = await browser.fetch('/api/speech', {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])
      })
      if (response.ok) {
        const mode = await response.json()
        if (mode.enabled === true && ['sarvam', 'elevenlabs'].includes(mode.provider)) next = mode.provider
      }
    } catch {}
    if (controller.signal.aborted) return
    if (provider !== next) {
      provider = next
      onChange(next)
    }
    timer = setTimeout(refresh, 30000)
  }
  refresh()
  browser.document.addEventListener('visibilitychange', refresh)
  browser.addEventListener('online', refresh)
  return () => {
    clearTimeout(timer)
    pending?.abort()
    browser.document.removeEventListener('visibilitychange', refresh)
    browser.removeEventListener('online', refresh)
  }
}

export function createVoice(callbacks = {}, browser = window) {
  const language = languageFor(callbacks.language)
  const t = translator(language)
  const locale = language + '-IN'
  const apple = browser.webkit?.messageHandlers?.kaiseSpeech
  const micErrors = {
    'not-allowed': apple ? t('iPhone की सेटिंग्स में Kaise Kiya के लिए माइक चालू करो।',
      'Allow the microphone for Kaise Kiya in iPhone Settings.',
      'iPhone సెట్టింగ్స్‌లో Kaise Kiya కోసం మైక్‌కి అనుమతి ఇవ్వండి.') :
      t('माइक की अनुमति दें, फिर दोबारा कोशिश करें।', 'Allow microphone access, then try again.', 'మైక్‌కి అనుమతి ఇచ్చి మళ్లీ ప్రయత్నించండి.'),
    'service-not-allowed': apple ? t('iPhone की सेटिंग्स में Kaise Kiya के लिए Speech Recognition चालू करो।',
      'Allow Speech Recognition for Kaise Kiya in iPhone Settings.',
      'iPhone సెట్టింగ్స్‌లో Kaise Kiya కోసం Speech Recognition ఆన్ చేయండి.') :
      t('इस ब्राउज़र में आवाज़ पहचानने की अनुमति नहीं है।', 'This browser doesn’t allow speech recognition.', 'ఈ బ్రౌజర్‌లో మాటలు గుర్తించడానికి అనుమతి లేదు.'),
    interrupted: t('आवाज़ पहचानना रुक गया। माइक दबाकर फिर बोलो।',
      'Speech recognition stopped. Tap the mic to try again.',
      'మాటలు గుర్తించడం ఆగింది. మైక్ నొక్కి మళ్లీ చెప్పు.'),
    'audio-capture': t('माइक नहीं मिल रहा। माइक जाँचकर फिर कोशिश करें।', 'Check your microphone and try again.', 'మైక్ సరిచూసి మళ్లీ ప్రయత్నించు.'),
    'language-not-supported': t('इस फ़ोन पर हिन्दी में आवाज़ पहचानने की सुविधा उपलब्ध नहीं है।',
      'English speech recognition isn’t available on this device.',
      'ఈ పరికరంలో తెలుగు మాటలను గుర్తించే సౌకర్యం లేదు. జవాబు రాయవచ్చు.'),
    network: t('आवाज़ पहचानने के लिए इंटरनेट जाँचें और फिर कोशिश करें।', 'Check your internet connection and try speaking again.', 'ఇంటర్నెట్ కనెక్షన్ సరిచూసి మళ్లీ చెప్పు.'),
  }
  const micRetry = t('आवाज़ साफ़ नहीं सुनाई दी। माइक दबाकर फिर बोलें।', 'I didn’t catch that. Tap the mic and try again.', 'సరిగా వినిపించలేదు. మైక్ నొక్కి మళ్లీ చెప్పు.')
  const noMic = t('इस पेज पर माइक उपलब्ध नहीं है। आप अपना जवाब लिख सकते हैं।', 'The mic is unavailable. You can type your answer.', 'మైక్ అందుబాటులో లేదు. జవాబు రాయవచ్చు.')
  const noAudio = t('आवाज़ नहीं चल पाई। “फिर से सुनें” दबाओ।', 'Audio couldn’t play. Tap “Listen again”.', 'ఆడియో ప్లే కాలేదు. “మళ్లీ విను” నొక్కు.')
  const noVoice = t('फ़ोन में हिन्दी आवाज़ नहीं मिली। “फिर से सुनें” दबाओ।',
    'No English voice found. Enable one on your device and tap “Listen again”.',
    'తెలుగు వాయిస్ దొరకలేదు. పరికరంలో తెలుగు వాయిస్ ఆన్ చేసి “మళ్లీ విను” నొక్కు.')
  const deviceTimeout = t('आवाज़ शुरू होने में देर हुई। “फिर से सुनें” दबाओ।',
    'Audio took too long to start. Tap “Listen again”.',
    'ఆడియో మొదలవడానికి ఆలస్యమైంది. “మళ్లీ విను” నొక్కు.')
  const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
  // Apple has no Telugu recognition, so Telugu answers are recorded here and
  // transcribed on the server. Hindi and English keep using the device.
  const recordsOnServer = language === 'te' && Boolean(browser.navigator?.mediaDevices?.getUserMedia &&
    (browser.AudioContext || browser.webkitAudioContext) && browser.fetch && browser.Blob)
  const supported = Boolean(recordsOnServer || apple || Recognition) && browser.isSecureContext !== false
  const synthesis = browser.speechSynthesis
  function deviceVoice() {
    try {
      const voices = synthesis?.getVoices() || []
      const tag = voice => voice.lang.replace('_', '-').toLowerCase()
      const matches = voices.filter(voice => tag(voice).split('-')[0] === language)
      const exact = matches.filter(voice => tag(voice) === locale.toLowerCase())
      return exact.find(voice => voice.localService) || exact[0] || matches[0]
    } catch { return null }
  }
  deviceVoice() // Begin loading the device's voices before the first tap.
  let session = null
  let retrySegments = []
  let utterance = null
  let audio = null
  let pending = null
  let provider = null
  const replays = new Map()
  let speechDeadline

  function cancelSpeech() {
    pending?.controller.abort()
    pending = null
    if (!utterance && !audio) return
    clearTimeout(speechDeadline)
    if (audio) {
      const previous = audio
      audio = null
      previous.pause()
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
    clearTimeout(current.silence)
    clearTimeout(current.noWords)
    current.disconnect?.()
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
    if (segments.length) callbacks.onTranscript?.(words(segments), recognitionDetails(segments, language))
    else callbacks.onError?.(micRetry, '')
  }

  function update(current, partial) {
    current.partial = partial
    callbacks.onInterim?.(words(capture(current)))
    clearTimeout(current.silence)
    if (!partial.length) return
    clearTimeout(current.noWords)
    if (current.autoStop && !current.finishing) {
      current.silence = setTimeout(() => {
        if (session === current) stop()
      }, 3800)
    }
  }

  function listenOnPhone(current) {
    const id = browser.crypto.randomUUID()
    const send = action => apple.postMessage({ id, action, language: locale })
    const receive = ({ detail }) => {
      if (session !== current || detail?.id !== id) return
      const { event, value } = detail
      if (event === 'ready') {
        clearTimeout(current.noWords)
        current.noWords = setTimeout(() => fail(current, micRetry), 15000)
        callbacks.onListening?.(true)
      } else if (event === 'words' && value?.trim()) {
        update(current, [[{ transcript: value.trim(), confidence: 0 }]])
      } else if (event === 'end') finish(current)
      else if (event === 'error') fail(current, micErrors[value] || micRetry)
    }
    current.mic = { stop: () => send('stop'), abort: () => send('abort') }
    current.disconnect = () => browser.removeEventListener('kaise-speech', receive)
    browser.addEventListener('kaise-speech', receive)
    send('start')
  }

  function listen(current) {
    if (session !== current) return
    try {
      if (recordsOnServer) listenWithServer(current)
      else if (apple) listenOnPhone(current)
      else listenInBrowser(current)
    } catch (error) {
      if (session === current) fail(current, micErrors[error?.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture'])
    }
  }

  function listenWithServer(current) {
    const active = () => session === current
    const recorder = openRecorder(browser, {
      onSpeech() {
        if (!active()) return
        clearTimeout(current.noWords)
      },
      onQuiet() { if (active() && current.autoStop && !current.finishing) stop() },
      onLimit() { if (active() && !current.finishing) stop() },
    })
    const controller = new AbortController()
    let opened = false
    let sent = false
    async function send() {
      if (!opened || sent) return
      sent = true
      const wav = recorder.finish()
      if (!wav) return active() && fail(current, micRetry)
      try {
        const response = await browser.fetch('/api/transcribe?language=' + language, {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: wav,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
        })
        if (!response.ok) throw new Error('Transcription unavailable')
        const { text } = await response.json()
        if (!active()) return
        if (typeof text === 'string' && text.trim()) current.partial = [[{ transcript: text.trim(), confidence: 0 }]]
        finish(current)
      } catch {
        if (active()) fail(current, micErrors.network)
      }
    }
    current.stopWait = 17000
    current.mic = {
      stop: send,
      abort() {
        controller.abort()
        recorder.abort()
      },
    }
    recorder.ready.then(() => {
      if (!active()) return recorder.abort()
      opened = true
      if (current.finishing) return send()
      clearTimeout(current.noWords)
      current.noWords = setTimeout(() => fail(current, micRetry), 15000)
      callbacks.onListening?.(true)
    }, error => {
      if (active()) fail(current, micErrors[error?.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture'])
    })
  }

  function listenInBrowser(current) {
    const mic = new Recognition()
    current.mic = mic
    mic.lang = locale
    mic.continuous = true
    mic.interimResults = true
    mic.maxAlternatives = 3
    const started = Date.now()
    const active = () => session === current && current.mic === mic
    mic.onstart = () => {
      if (active() && current.finishing) stopMic(current)
    }
    mic.onresult = event => {
      if (!active()) return
      const partial = Array.from(event.results, result =>
        Array.from(result, match => ({ transcript: match.transcript.trim(), confidence: match.confidence }))
      ).filter(matches => matches[0]?.transcript)
      update(current, partial)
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
    mic.start()
  }

  function start(autoStop = false) {
    if (session) return
    cancelSpeech()
    if (!supported) return callbacks.onError?.(noMic, '')
    const current = { completed: retrySegments, partial: [], rapidEnds: 0, finishing: false, mic: null, autoStop }
    session = current
    retrySegments = []
    callbacks.onInterim?.(words(session.completed))
    callbacks.onListening?.(true, Boolean(apple || recordsOnServer))
    current.noWords = setTimeout(() => fail(current, micErrors['audio-capture']), 30000)
    listen(current)
  }

  function stop() {
    const current = session
    if (!current || current.finishing) return
    current.finishing = true
    clearTimeout(current.restart)
    clearTimeout(current.noWords)
    if (!current.mic) return finish(current)
    // stop() allows a delayed final result. Some engines omit the end event.
    current.stopDeadline = setTimeout(() => {
      if (session === current) finish(current)
    }, current.stopWait || 2500)
    stopMic(current)
  }

  function stopMic(current) {
    try { current.mic.stop() } catch { finish(current) }
  }

  async function speak(text, kind = 'fixed', { onDone, audioTag, moment } = {}) {
    const script = JSON.stringify({ text, language, provider, ...(provider === 'elevenlabs' && { audioTag, moment }) })
    if (!text || pending?.script === script) return
    if (session) cancelListening()
    cancelSpeech()
    const paperText = language === 'hi' && kind === 'fixed' ? text.replace(/4\s*[×x]\s*39/gi, 'चार गुणा उनतालीस') : text
    const clip = language !== 'te' && findPromptClip(paperText)
    const hearingFallback = language === 'hi' && kind === 'hearing' && !clip && findPromptClip(text, true)

    function bundled(name) {
      return (import.meta.env?.BASE_URL || '/') + 'audio/' + name + '.mp3'
    }

    function play(src, onFailure) {
      let player
      try {
        player = new browser.Audio(src)
      } catch { return onFailure() }
      audio = player
      player.onplaying = () => { if (audio === player) callbacks.onSpeaking?.(true) }
      player.onended = () => {
        if (audio !== player) return
        audio = null
        callbacks.onSpeaking?.(false)
        onDone?.()
      }
      player.onerror = () => {
        if (audio !== player) return
        audio = null
        callbacks.onSpeaking?.(false)
        onFailure()
      }
      try { player.play().catch(player.onerror) } catch { player.onerror() }
    }

    function speakText(onFailure = reason => callbacks.onSpeechError?.(reason)) {
      const voice = deviceVoice()
      if (!voice || !browser.SpeechSynthesisUtterance) return onFailure(noVoice)
      let next
      try {
        const speech = language === 'te' ? spokenEquation(text, language) : clip === 'paper' ? paperText : text
        next = new browser.SpeechSynthesisUtterance(speech)
        next.lang = voice.lang.replace('_', '-')
        next.rate = 0.92
        next.voice = voice
      } catch { return onFailure(noAudio) }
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
        onDone?.()
      }
      next.onerror = () => {
        if (utterance !== next) return
        clearTimeout(speechDeadline)
        utterance = null
        callbacks.onSpeaking?.(false)
        onFailure(noAudio)
      }
      speechDeadline = setTimeout(() => {
        if (utterance !== next) return
        utterance = null
        callbacks.onSpeaking?.(false)
        synthesis.cancel()
        onFailure(deviceTimeout)
      }, 2200)
      try { synthesis.speak(next) } catch { next.onerror() }
    }

    function speakLocally() {
      const fallback = clip || hearingFallback
      if (!fallback) return speakText()
      return speakText(() => play(bundled(fallback), () => callbacks.onSpeechError?.(noAudio)))
    }

    if (provider === 'sarvam' && clip) return play(bundled(clip), () => speakText())
    if (!provider || kind === 'hearing' || kind === 'notebook') return speakLocally()
    if (replays.has(script)) return play(replays.get(script), speakLocally)
    if (!browser.fetch || browser.navigator?.onLine === false) return speakLocally()

    const controller = new AbortController()
    pending = { controller, script }
    const timeout = setTimeout(() => controller.abort(), 6000)
    let src
    try {
      const response = await browser.fetch('/api/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: script,
        signal: controller.signal
      })
      if (!response.ok) throw new Error('Speech unavailable')
      const blob = await response.blob()
      if (pending?.controller !== controller) return
      src = URL.createObjectURL(blob)
    } catch {
      if (pending?.controller !== controller) return
      return speakLocally()
    } finally {
      clearTimeout(timeout)
      if (pending?.controller === controller) pending = null
    }
    if (replays.size >= 12) {
      const oldest = replays.keys().next().value
      URL.revokeObjectURL(replays.get(oldest))
      replays.delete(oldest)
    }
    replays.set(script, src)
    play(src, speakLocally)
  }

  function onHidden() {
    if (!browser.document?.hidden) return
    if (session) fail(session, t('माइक रुक गया। फिर से माइक दबाकर बोलें।', 'The mic stopped. Tap it to try again.', 'మైక్ ఆగింది. మళ్లీ నొక్కి చెప్పు.'))
    cancelSpeech()
  }
  browser.document?.addEventListener('visibilitychange', onHidden)

  return {
    supported, start, stop, speak, cancelSpeech, cancelListening,
    setProvider(next) {
      if (provider === next) return
      cancelSpeech()
      provider = next
    },
    destroy() {
      cancelListening()
      cancelSpeech()
      for (const src of replays.values()) URL.revokeObjectURL(src)
      replays.clear()
      browser.document?.removeEventListener('visibilitychange', onHidden)
    },
  }
}
