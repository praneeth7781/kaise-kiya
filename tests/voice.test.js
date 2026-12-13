import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { stat } from 'node:fs/promises'
import { createVoice, watchVoiceMode } from '../src/voice.js'
import { promptClips } from '../src/promptClips.js'

function harness(overrides = {}, language) {
  const mics = [], submissions = [], errors = [], listening = [], spoken = [], previews = []
  const speechErrors = [], playback = []
  let synthesisCancels = 0
  const hindi = { lang: 'hi-IN' }
  class Recognition {
    constructor() { mics.push(this) }
    start() { this.onstart?.() }
    stop() { this.stopped = true }
    abort() { this.aborted = true }
    hear(...alternatives) { this.onresult({ results: [alternatives] }) }
  }
  const voice = createVoice({
    language,
    onListening: value => listening.push(value),
    onInterim: text => previews.push(text),
    onTranscript: (text, details) => submissions.push({ text, ...details }),
    onError: (message, partial) => errors.push({ message, partial }),
    onSpeechError: message => speechErrors.push(message),
    onSpeaking: value => playback.push(value),
  }, {
    webkitSpeechRecognition: Recognition,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text } },
    speechSynthesis: { getVoices: () => [{lang: 'en-US'}, hindi], speak: u => spoken.push(u), cancel() { synthesisCancels++ } },
    ...overrides,
  })
  return { voice, mics, submissions, errors, listening, spoken, previews, speechErrors, playback,
    get synthesisCancels() { return synthesisCancels } }
}

const match = (transcript, confidence = 0.9) => ({ transcript, confidence })

function phone(language = 'en') {
  const messages = []
  const page = new EventTarget()
  const state = harness({
    crypto: globalThis.crypto,
    webkit: { messageHandlers: { kaiseSpeech: { postMessage: message => messages.push(message) } } },
    addEventListener: page.addEventListener.bind(page),
    removeEventListener: page.removeEventListener.bind(page)
  }, language)
  const emit = (event, value = '', id = messages.at(-1).id) =>
    page.dispatchEvent(new CustomEvent('kaise-speech', { detail: { id, event, value } }))
  return { ...state, messages, emit }
}

test('iPhone uses a fresh native turn after playback and ignores the previous transcript', async () => {
  const { voice, submissions, errors, messages, emit, mics, spoken } = phone()
  voice.start()
  const first = messages[0]
  assert.equal(first.language, 'en-IN')
  emit('ready')
  emit('words', 'I doubled 48')
  emit('words', 'I doubled 48 and got 96 then added 48 and got 144')
  voice.stop()
  assert.equal(messages.at(-1).action, 'stop')
  emit('end')
  await voice.speak('How would you write that step?')
  spoken[0].onend()
  voice.start()
  assert.notEqual(messages.at(-1).id, first.id)
  emit('ready')
  emit('words', '144', first.id)
  emit('end', '', first.id)
  emit('words', '48 plus')
  voice.stop()
  emit('words', '48 plus 48')
  emit('end')
  assert.deepEqual(submissions.map(s => s.text), ['I doubled 48 and got 96 then added 48 and got 144', '48 plus 48'])
  assert.deepEqual(mics, [])
  assert.deepEqual(errors, [])
})

test('native silence releases the mic, a Hindi retry can finish automatically, and cancellation drops late events', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const { voice, messages, emit, errors, submissions } = phone('hi')
  voice.start(true)
  assert.equal(messages[0].language, 'hi-IN')
  emit('ready')
  t.mock.timers.tick(15001)
  assert.equal(messages.at(-1).action, 'abort')
  assert.equal(errors.length, 1)
  voice.start(true)
  emit('ready')
  emit('words', 'तीन गुणा दो')
  t.mock.timers.tick(3801)
  assert.equal(messages.at(-1).action, 'stop')
  t.mock.timers.tick(2501)
  assert.equal(submissions[0].text, 'तीन गुणा दो')
  voice.start()
  voice.destroy()
  emit('words', 'छह')
  emit('end')
  assert.equal(submissions.length, 1)
})

test('iPhone permission failures lead to actionable instructions and can be retried', () => {
  const { voice, emit, errors } = phone()
  voice.start()
  emit('error', 'not-allowed')
  assert.match(errors[0].message, /microphone.*iPhone Settings/)
  voice.start()
  emit('error', 'service-not-allowed')
  assert.match(errors[1].message, /Speech Recognition.*iPhone Settings/)
})

test('blocked or stalled browser recognition releases the mic for another turn', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let blocked = true
  const { voice, errors, listening } = harness({ SpeechRecognition: class {
    constructor() { if (blocked) throw new DOMException('Blocked', 'NotAllowedError') }
    start() {}
    abort() {}
  } }, 'en')
  voice.start()
  assert.match(errors[0].message, /Allow microphone/)
  blocked = false
  voice.start()
  t.mock.timers.tick(30000)
  assert.deepEqual(listening, [true, false, true, false])
  assert.equal(errors.length, 2)
  voice.start()
  voice.cancelListening()
  t.mock.timers.tick(30000)
  assert.equal(errors.length, 2)
})

test('a late start after stop cannot leave the mic stuck finishing', () => {
  const { voice, mics, listening, errors } = harness()
  voice.start()
  voice.stop()
  mics[0].stop = () => { throw new Error('Already stopped') }
  mics[0].onstart()
  assert.deepEqual(listening, [true, false])
  assert.equal(errors.length, 1)
})

test('thinking pauses keep a turn open; a late final replaces its interim result after stop', async () => {
  const { voice, mics, submissions, listening, previews } = harness()
  voice.start()
  assert.equal(mics[0].lang, 'hi-IN')
  assert.equal(mics[0].continuous, true)
  mics[0].hear(match('डबल किया'))
  mics[0].onerror({ error: 'no-speech' })
  mics[0].onend()
  assert.deepEqual(submissions, [])
  await delay(240)
  mics[1].hear(match('फिर forty'))
  voice.stop()
  assert.equal(mics[1].stopped, true)
  mics[1].hear(match('फिर forty-eight और'))
  mics[1].onend()
  assert.deepEqual(previews.slice(-2), ['डबल किया फिर forty', 'डबल किया फिर forty-eight और'])
  assert.deepEqual(submissions, [{ text: 'डबल किया फिर forty-eight और', uncertainNumbers: [], alternatives: [] }])
  assert.deepEqual(listening, [true, false])
})

test('close numeric alternatives flag only the differing span, including its location after a pause', async () => {
  const { voice, mics, submissions } = harness()
  const first = 'पचास के हिसाब से डेढ़ सौ'
  voice.start()
  mics[0].hear(match(first))
  mics[0].onend()
  await delay(240)
  mics[1].hear(match('फिर दो कम', 0.63), match('फिर छह कम', 0.60))
  voice.stop()
  mics[1].onend()
  const { text, alternatives, uncertainNumbers } = submissions[0]
  assert.equal(text, first + ' फिर दो कम')
  assert.deepEqual(alternatives, [first + ' फिर छह कम'])
  assert.equal(uncertainNumbers.length, 1)
  const number = uncertainNumbers[0]
  assert.equal(text.slice(number.start, number.end), 'दो')
  assert.deepEqual(number.alternatives, ['छह'])
})

test('alternate readings of a spoken total recheck the entire number only when values differ', () => {
  for (const [alternative, expected] of [['138', []], ['130', ['100 and 38']]]) {
    const { voice, mics, submissions } = harness({}, 'en')
    voice.start()
    mics[0].hear(match('I got 100 and 38'), match('I got ' + alternative))
    voice.stop()
    mics[0].onend()
    assert.deepEqual(submissions[0].uncertainNumbers.map(n => n.word), expected)
  }
})

test('a pause inside a number keeps the whole number together for spoken correction', () => {
  const { voice, mics, submissions } = harness({}, 'en')
  voice.start()
  mics[0].onresult({results: [
    [match('I added 48 and got 100 and')],
    [match('38', 0.88), match('30', 0.84)]
  ]})
  voice.stop()
  mics[0].onend()
  const { text, uncertainNumbers } = submissions[0]
  assert.equal(uncertainNumbers.length, 1)
  const { start, end } = uncertainNumbers[0]
  assert.equal(text.slice(0,start) + '138' + text.slice(end), 'I added 48 and got 138')
})

test('a confident stated arithmetic error is delivered intact', () => {
  const { voice, mics, submissions } = harness()
  voice.start()
  const text = 'छियानवे में अड़तालीस जोड़कर नब्बे मिले'
  mics[0].hear(match(text, 0.98), match('छियानवे में अड़तालीस जोड़कर एक सौ चवालीस मिले', 0.20))
  voice.stop()
  mics[0].onend()
  assert.deepEqual(submissions, [{ text, uncertainNumbers: [], alternatives: [] }])
})

test('a single very uncertain numeric fragment asks for just that number', () => {
  const { voice, mics, submissions } = harness()
  voice.start()
  mics[0].onresult({ results: [
    [match('पचास के हिसाब से डेढ़ सौ', 0.95)],
    [match('फिर दो कम', 0.18)],
  ] })
  voice.stop()
  mics[0].onend()
  const heard = submissions[0]
  assert.equal(heard.uncertainNumbers.length, 1)
  const number = heard.uncertainNumbers[0]
  assert.equal(heard.text.slice(number.start, number.end), 'दो')
  assert.equal(heard.text, 'पचास के हिसाब से डेढ़ सौ फिर दो कम')
})

test('missing confidence and longer fragments do not implicate a specific number', () => {
  for (const result of [
    {transcript: 'फिर दो कम'}, match('फिर दो कम', 0),
    match('छियानवे में अड़तालीस जोड़कर नब्बे मिले', 0.18),
    match('मैंने पहले अपने मन में दो रुपये कम सोचे थे', 0.18),
  ]) {
    const { voice, mics, submissions } = harness()
    voice.start()
    mics[0].hear(result)
    voice.stop()
    mics[0].onend()
    assert.deepEqual(submissions[0].uncertainNumbers, [], result.transcript)
  }
})

test('interrupted speech retains its words on retry; cancellation discards them', () => {
  const { voice, mics, errors, submissions, previews } = harness()
  voice.start()
  mics[0].hear(match('मैंने डबल किया'))
  mics[0].onerror({ error: 'network' })
  assert.equal(errors[0].partial, 'मैंने डबल किया')
  assert.deepEqual(submissions, [])
  voice.start()
  assert.equal(previews.at(-1), 'मैंने डबल किया')
  voice.cancelListening()
  assert.equal(mics[1].aborted, true)
  voice.start()
  assert.equal(previews.at(-1), '')
  mics[2].onerror({ error: 'not-allowed' })
  assert.match(errors.at(-1).message, /अनुमति/)
})

test('missing recognition provides a fallback while Hindi replay still works', () => {
  const { voice, spoken, errors } = harness({ webkitSpeechRecognition: null })
  assert.equal(voice.supported, false)
  voice.start()
  assert.match(errors[0].message, /लिख/)
  voice.speak('4 × 39। अपनी कॉपी में हल करो।')
  assert.equal(spoken[0].text, 'चार गुणा उनतालीस। अपनी कॉपी में हल करो।')
  assert.equal(spoken[0].lang, 'hi-IN')
  assert.equal(spoken[0].voice.lang, 'hi-IN')
  voice.destroy()
})


function makePlayers() {
  const players = []
  class Audio {
    constructor(src) { this.src = src; players.push(this) }
    async play() { this.onplaying() }
    pause() { this.paused = true }
  }
  return {Audio, players}
}

test('fixed lesson and hearing prompts use their bundled clips', async () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  voice.setProvider('sarvam')
  for (const [prompt, file, kind] of [
    ['आम अड़तालीस रुपये किलो हैं। तीन किलो आम के कितने रुपये होंगे?', 'mango-question'],
    ['कैसे किया?', 'how'],
    ['एक संख्या साफ़ नहीं सुनाई दी। वह संख्या फिर कहो।', 'unclear-number', 'hearing'],
    ['चार गुणा उनतालीस। अपनी कॉपी में हल करो।', 'paper'],
    ['शाबाश! आज का अभ्यास पूरा हुआ।', 'finished'],
  ]) {
    voice.speak(prompt, kind)
    const player = players.at(-1)
    assert.equal(player.src, '/audio/' + file + '.mp3')
    player.onended()
  }
  assert.deepEqual(spoken, [])
  assert.deepEqual(speechErrors, [])
  voice.destroy()
  for (const name of Object.values(promptClips)) {
    const file = new URL('../public/audio/' + name + '.mp3', import.meta.url)
    assert.ok((await stat(file)).size > 1000, name)
  }
})

const quotedNumber = 'एक संख्या साफ़ नहीं सुनाई दी। “दो” की जगह कौन सी संख्या कही थी?'

test('hearing confirmations read the uncertain number and ignore stale speech errors', () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  voice.speak(quotedNumber, 'hearing')
  const current = spoken[0]
  assert.equal(current.text, quotedNumber)
  assert.equal(current.voice.lang, 'hi-IN')
  current.onstart()
  voice.cancelSpeech()
  current.onerror()
  assert.equal(spoken.length, 1)
  assert.deepEqual(players, [])
  assert.deepEqual(speechErrors, [])
  voice.destroy()
})

test('a missing, failed or stalled Hindi voice falls back once for a quoted hearing confirmation', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  for (const failure of ['missing', 'error', 'timeout']) {
    const {Audio, players} = makePlayers()
    const state = harness(failure === 'missing' ? {Audio, speechSynthesis: null} : {Audio})
    state.voice.speak(quotedNumber, 'hearing')
    if (failure === 'error') state.spoken[0].onerror()
    if (failure === 'timeout') t.mock.timers.tick(2201)
    const fallback = players[0]
    assert.equal(fallback.src, '/audio/unclear-number.mp3')
    assert.deepEqual(state.speechErrors, [])
    state.spoken[0]?.onerror()
    fallback.onerror()
    fallback.onerror()
    assert.equal(state.speechErrors.length, 1)
    assert.match(state.speechErrors[0], /फिर से सुनें/)
    assert.equal(state.spoken.length, failure === 'missing' ? 0 : 1)
    assert.equal(players.length, 1)
    state.voice.destroy()
  }
})

test('a failed fixed recording falls back to a Hindi device voice once', () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  voice.setProvider('sarvam')
  const prompt = 'छियानवे में अड़तालीस जोड़ें तो कितना होगा?'
  voice.speak(prompt)
  const player = players[0]
  player.onerror()
  player.onerror()
  assert.deepEqual(spoken.map(u => u.text), [prompt])
  spoken[0].onerror()
  assert.equal(speechErrors.length, 1)
  assert.match(speechErrors[0], /फिर से सुनें/)
  assert.equal(players.length, 1)
  voice.destroy()
})

test('replay tries the same complete tutor reply after failure and ignores stale callbacks', () => {
  const {Audio, players} = makePlayers()
  const state = harness({Audio})
  const {voice, spoken, speechErrors, playback} = state
  const text = 'तुमने “एक और forty-eight” कहा। 4 × 39 से यह कैसे अलग है?'
  voice.speak(text, 'tutor')
  const first = spoken[0]
  first.onerror()
  assert.match(speechErrors[0], /फिर से सुनें/)
  voice.speak(text, 'tutor')
  assert.deepEqual(spoken.map(reply => reply.text), [text, text])
  const replay = spoken[1]
  assert.equal(replay.voice.lang, 'hi-IN')
  replay.onstart()
  first.onerror()
  first.onend()
  assert.equal(playback.at(-1), true)
  voice.start()
  assert.equal(state.synthesisCancels, 1)
  assert.equal(playback.at(-1), false)
  replay.onerror()
  assert.equal(speechErrors.length, 1)
  assert.deepEqual(players, [])
  voice.destroy()
})

test('exact tutor matches reuse the same bundled Sarvam clip on replay', () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken} = harness({Audio})
  voice.setProvider('sarvam')
  const text = '96 में 48 जोड़ने पर कितना होता है?'
  voice.speak(text, 'tutor')
  voice.speak(text, 'fixed')
  assert.equal(players[0].paused, true)
  players[0].onerror()
  assert.deepEqual(players.map(p => p.src), Array(2).fill('/audio/retry-add-numbers.mp3'))
  assert.deepEqual(spoken, [])
  voice.destroy()
})

test('Device reports an absent Hindi voice, synthesis failure, and startup timeout distinctly', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  const text = 'तुमने दो किलो के बाद एक और किलो कैसे गिना?'
  const {Audio, players} = makePlayers()
  const noHindi = harness({Audio, speechSynthesis: {getVoices: () => [{lang:'en-US'}], speak: () => assert.fail('wrong language')}})
  noHindi.voice.speak(text, 'tutor')
  assert.match(noHindi.speechErrors[0], /हिन्दी आवाज़ नहीं मिली.*फिर से सुनें/)
  noHindi.voice.destroy()
  const state = harness({Audio})
  const {voice, spoken, speechErrors} = state
  voice.speak(text, 'tutor')
  spoken[0].onerror()
  assert.match(speechErrors[0], /आवाज़ नहीं चल पाई.*फिर से सुनें/)
  voice.speak(text, 'tutor')
  t.mock.timers.tick(2201)
  assert.match(speechErrors[1], /आवाज़ शुरू होने में देर हुई.*फिर से सुनें/)
  assert.equal(state.synthesisCancels, 1)
  spoken[1].onerror()
  voice.speak(text, 'tutor')
  voice.cancelSpeech()
  t.mock.timers.tick(2201)
  spoken[2].onerror()
  assert.equal(speechErrors.length, 2)
  assert.deepEqual(players, [])
  voice.destroy()
})

test('English selects English recognition, playback and errors even with Hindi voices present', () => {
  const { voice, mics, errors, spoken } = harness({}, 'en')
  voice.start()
  assert.equal(mics[0].lang, 'en-IN')
  mics[0].onerror({ error: 'not-allowed' })
  assert.match(errors[0].message, /microphone access/)
  voice.speak('What is double 39?')
  assert.equal(spoken[0].voice.lang, 'en-US')
  assert.equal(spoken[0].lang, 'en-US')
  voice.destroy()

  const missing = harness({ speechSynthesis: { getVoices: () => [{ lang: 'hi-IN' }] } }, 'en')
  missing.voice.speak('What is double 39?')
  assert.match(missing.speechErrors[0], /No English voice/)
  missing.voice.destroy()
})

test('dynamic replies use Sarvam once, including replay, in the selected language', async () => {
  for (const language of ['hi', 'en']) {
    const {Audio, players} = makePlayers()
    const calls = []
    const fetch = async (url, options) => {
      calls.push([url, options.method, JSON.parse(options.body)])
      return new Response('mp3', {headers: {'Content-Type': 'audio/mpeg'}})
    }
    const {voice, spoken, playback} = harness({Audio, fetch}, language)
    voice.setProvider('sarvam')
    const text = language === 'hi' ? 'अच्छा, फिर क्या किया?' : 'How did you get there?'
    const first = voice.speak(text, 'tutor')
    await voice.speak(text, 'fixed')
    await first
    assert.equal(playback.at(-1), true)
    players[0].onended()
    assert.equal(playback.at(-1), false)
    await voice.speak(text)
    assert.deepEqual(calls, [['/api/speech', 'POST', {text, language, provider: 'sarvam'}]])
    assert.match(players[0].src, /^blob:/)
    assert.equal(players[1].src, players[0].src)
    assert.deepEqual(spoken, [])
    voice.destroy()
    assert.equal(players[1].paused, true)
  }
})

test('only ElevenLabs caches distinct deliveries, and failed synthesis speaks plain text', async () => {
  const { Audio, players } = makePlayers()
  const calls = []
  const { voice, spoken } = harness({ Audio, fetch: async (_, options) => {
    const body = JSON.parse(options.body)
    calls.push(body)
    return body.audioTag === 'giggles' ? new Response(null, { status: 503 }) : new Response('mp3')
  } }, 'en')
  const text = 'I get it!'
  voice.setProvider('sarvam')
  await voice.speak(text, 'tutor', { audioTag: 'excited' })
  voice.setProvider('elevenlabs')
  for (const audioTag of ['excited', undefined, 'excited', 'giggles'])
    await voice.speak(text, 'tutor', { audioTag })
  assert.deepEqual(calls.map(c => c.audioTag), [undefined, 'excited', undefined, 'giggles'])
  assert.ok(calls.every(c => c.text === text))
  assert.notEqual(players[1].src, players[2].src)
  assert.equal(players[1].src, players[3].src)
  assert.equal(spoken[0].text, text)
  voice.destroy()
})

test('local delivery context affects ElevenLabs replays only', async () => {
  const { Audio } = makePlayers()
  const calls = []
  const { voice } = harness({ Audio, fetch: async (_, options) => {
    calls.push(JSON.parse(options.body))
    return new Response('mp3')
  } }, 'en')
  for (const provider of ['sarvam', 'elevenlabs']) {
    voice.setProvider(provider)
    for (const moment of ['solved', 'recovered', 'recovered'])
      await voice.speak('That works!', 'tutor', { moment })
  }
  assert.deepEqual(calls.map(c => c.moment), [undefined, 'solved', 'recovered'])
  voice.destroy()
})

test('ElevenLabs uses its own voice for fixed prompts and never replays Sarvam audio', async () => {
  const {Audio, players} = makePlayers()
  const calls = []
  const {voice, spoken} = harness({Audio, fetch: async (_, options) => {
    calls.push(JSON.parse(options.body))
    return new Response('mp3')
  }})
  const text = 'फिर क्या सोचा?'
  voice.setProvider('sarvam')
  await voice.speak(text)
  voice.setProvider('elevenlabs')
  await voice.speak(text)
  await voice.speak(text)
  await voice.speak('कैसे किया?')
  assert.deepEqual(calls.map(c => c.provider), ['sarvam', 'elevenlabs', 'elevenlabs'])
  assert.notEqual(players[0].src, players[1].src)
  assert.equal(players[1].src, players[2].src)
  assert.match(players[3].src, /^blob:/)
  await voice.speak(quotedNumber, 'hearing')
  await voice.speak(text, 'notebook')
  assert.deepEqual(spoken.map(s => s.text), [quotedNumber, text])
  assert.equal(calls.length, 3)
  voice.destroy()
})

test('offline ElevenLabs prompts can still play bundled recordings without a device voice', async () => {
  const {Audio, players} = makePlayers()
  const {voice} = harness({Audio, navigator: {onLine: false}, speechSynthesis: null})
  voice.setProvider('elevenlabs')
  await voice.speak('कैसे किया?')
  assert.equal(players[0].src, '/audio/how.mp3')
  voice.destroy()
})

test('mic, mute and destroy cancel pending speech without playing stale audio or device fallback', async () => {
  for (const action of ['start', 'cancelSpeech', 'destroy']) {
    const {Audio, players} = makePlayers()
    const result = Promise.withResolvers()
    let signal
    const fetch = (_, options) => { signal = options.signal; return result.promise }
    const {voice, spoken} = harness({Audio, fetch})
    voice.setProvider('sarvam')
    const turn = voice.speak('ये कैसे निकाला?', 'tutor')
    voice[action]()
    assert.equal(signal.aborted, true)
    result.resolve(new Response('mp3'))
    await turn
    assert.deepEqual(players, [])
    assert.deepEqual(spoken, [])
    voice.destroy()
  }
})

test('device fallback works on failure and skips cloud speech offline and for quoted words', async () => {
  let calls = 0
  const navigator = {onLine: true}
  const fetch = async () => { calls++; return new Response(null, {status: 503}) }
  const {voice, spoken} = harness({fetch, navigator})
  voice.setProvider('sarvam')
  const lines = ['ये कैसे निकाला?', quotedNumber, 'मैंने डबल किया', 'आगे क्या किया?']
  await voice.speak(lines[0], 'tutor')
  await voice.speak(lines[1], 'hearing')
  await voice.speak(lines[2], 'notebook')
  navigator.onLine = false
  await voice.speak(lines[3], 'tutor')
  assert.equal(calls, 1)
  assert.deepEqual(spoken.map(s => s.text), lines)
  voice.destroy()
})

test('visible tabs pick up server voice changes, stop polling when hidden and default to browser on failure', async t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  const browser = new EventTarget()
  browser.document = new EventTarget()
  browser.navigator = {onLine: true}
  let provider = 'sarvam'
  let checks = 0
  browser.fetch = async () => {
    checks++
    if (provider === null) throw new Error('Offline')
    return Response.json({enabled: true, provider})
  }
  const modes = []
  const stop = watchVoiceMode(value => modes.push(value), browser)
  const settle = () => new Promise(resolve => setImmediate(resolve))
  await settle()
  t.mock.timers.tick(30000)
  await settle()
  assert.deepEqual(modes, ['sarvam'])
  provider = 'elevenlabs'
  t.mock.timers.tick(30000)
  await settle()
  assert.equal(checks, 3)
  browser.document.hidden = true
  browser.document.dispatchEvent(new Event('visibilitychange'))
  t.mock.timers.tick(60000)
  assert.equal(checks, 3)
  provider = null
  browser.document.hidden = false
  browser.document.dispatchEvent(new Event('visibilitychange'))
  await settle()
  assert.deepEqual(modes, ['sarvam', 'elevenlabs', null])
  stop()
  browser.dispatchEvent(new Event('online'))
  t.mock.timers.tick(60000)
  assert.equal(checks, 4)
})

test('browser mode is the default and bypasses Sarvam, including cached replies', async () => {
  const {Audio, players} = makePlayers()
  let calls = 0
  const fetch = async () => { calls++; return new Response('mp3') }
  const {voice, spoken} = harness({Audio, fetch})
  const text = 'फिर क्या सोचा?'
  await voice.speak('कैसे किया?')
  await voice.speak(text, 'tutor')
  assert.equal(calls, 0)
  assert.deepEqual(players, [])
  voice.setProvider('sarvam')
  await voice.speak(text, 'tutor')
  voice.setProvider(null)
  assert.equal(players[0].paused, true)
  await voice.speak(text)
  assert.deepEqual(spoken.map(line => line.text), ['कैसे किया?', text, text])
  voice.setProvider('sarvam')
  await voice.speak(text)
  assert.equal(players[1].src, players[0].src)
  assert.equal(calls, 1)
  voice.destroy()
})

test('changing providers aborts a pending reply and leaves the microphone alone', async () => {
  const result = Promise.withResolvers()
  const {Audio, players} = makePlayers()
  let signal
  const {voice, spoken, mics} = harness({Audio, fetch: (_, options) => {
    signal = options.signal
    return result.promise
  }})
  voice.setProvider('sarvam')
  const turn = voice.speak('पहले क्या सोचा?', 'tutor')
  voice.setProvider('elevenlabs')
  assert.equal(signal.aborted, true)
  result.resolve(new Response('mp3'))
  await turn
  assert.deepEqual(players, [])
  assert.deepEqual(spoken, [])
  voice.start()
  voice.setProvider('sarvam')
  assert.ok(!mics[0].aborted)
  voice.destroy()
})

test('Telugu uses te-IN on the web and iPhone, and never falls back to a Hindi voice', () => {
  const native = phone('te')
  native.voice.start()
  assert.equal(native.messages[0].language, 'te-IN')
  native.emit('error', 'language-not-supported')
  assert.match(native.errors[0].message, /తెలుగు/)
  native.voice.speak('మళ్లీ చెప్పు', 'hearing')
  assert.match(native.speechErrors[0], /తెలుగు/)
  native.voice.destroy()

  const spoken = []
  const { voice, mics } = harness({ speechSynthesis: {
    getVoices: () => [{ lang: 'hi-IN' }, { lang: 'te_IN' }],
    speak: utterance => spoken.push(utterance), cancel() {}
  } }, 'te')
  voice.start()
  assert.equal(mics[0].lang, 'te-IN')
  voice.speak('4 × 39')
  assert.equal(spoken[0].lang, 'te-IN')
  assert.equal(spoken[0].text, 'నాలుగు సార్లు ముప్పై తొమ్మిది')
  voice.destroy()
})
