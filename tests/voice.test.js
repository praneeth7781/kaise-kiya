import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { stat } from 'node:fs/promises'
import { createVoice } from '../src/voice.js'
import { promptClips } from '../src/promptClips.js'

function harness(overrides = {}) {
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

test('fixed lesson and hearing prompts use their bundled clips in either voice mode', async () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  for (const mode of ['openai', 'device']) {
    for (const [prompt, file, hearing] of [
      ['आम अड़तालीस रुपये किलो हैं। तीन किलो आम के कितने रुपये होंगे?', 'mango-question'],
      ['कैसे किया?', 'how'],
      ['एक संख्या साफ़ नहीं सुनाई दी। वह संख्या फिर कहो।', 'unclear-number', true],
      ['चार गुणा उनतालीस। अपनी कॉपी में हल करो।', 'paper'],
      ['शाबाश! आज का अभ्यास पूरा हुआ।', 'finished'],
    ]) {
      voice.speak(prompt, {mode, recording: 'unused', hearing})
      const player = players.at(-1)
      assert.equal(player.src, '/audio/' + file + '.mp3')
      player.onended()
    }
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

test('hearing confirmations read the uncertain number in both modes and ignore stale speech errors', () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  for (const mode of ['openai', 'device']) {
    voice.speak(quotedNumber, {mode, hearing: true, recording: 'unused'})
    const current = spoken.at(-1)
    assert.equal(current.text, quotedNumber)
    assert.equal(current.voice.lang, 'hi-IN')
    current.onstart()
    voice.cancelSpeech()
    current.onerror()
  }
  assert.equal(spoken.length, 2)
  assert.deepEqual(players, [])
  assert.deepEqual(speechErrors, [])
  voice.destroy()
})

test('a missing, failed or stalled Hindi voice falls back once for a quoted hearing confirmation', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  for (const failure of ['missing', 'error', 'timeout']) {
    const {Audio, players} = makePlayers()
    const state = harness(failure === 'missing' ? {Audio, speechSynthesis: null} : {Audio})
    state.voice.speak(quotedNumber, {hearing: true})
    if (failure === 'error') state.spoken[0].onerror()
    if (failure === 'timeout') t.mock.timers.tick(2201)
    const fallback = players[0]
    assert.equal(fallback.src, '/audio/unclear-number.mp3')
    assert.deepEqual(state.speechErrors, [])
    state.spoken[0]?.onerror()
    fallback.onerror()
    fallback.onerror()
    assert.equal(state.speechErrors.length, 1)
    assert.equal(state.spoken.length, failure === 'missing' ? 0 : 1)
    assert.equal(players.length, 1)
    state.voice.destroy()
  }
})

test('a failed fixed recording falls back to a Hindi device voice once', () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  const prompt = 'छियानवे में अड़तालीस जोड़ें तो कितना होगा?'
  voice.speak(prompt)
  const player = players[0]
  player.onerror()
  player.onerror()
  assert.deepEqual(spoken.map(u => u.text), [prompt])
  spoken[0].onerror()
  assert.equal(speechErrors.length, 1)
  assert.equal(players.length, 1)
  voice.destroy()
})

test('the same tutor reply switches from its recording to verbatim Hindi TTS and back', () => {
  const {Audio, players} = makePlayers()
  const state = harness({Audio})
  const {voice, spoken, speechErrors, playback} = state
  const text = 'तुमने “एक और forty-eight” कहा। 4 × 39 से यह कैसे अलग है?'
  const recording = 'SUQzBAAAAAA='
  voice.speak(text, {mode: 'openai', recording})
  assert.equal(players[0].src, 'data:audio/mpeg;base64,' + recording)
  voice.speak(text, {mode: 'device', recording})
  assert.equal(players[0].paused, true)
  assert.equal(players.length, 1)
  assert.equal(spoken.length, 1)
  const native = spoken[0]
  assert.equal(native.text, text)
  assert.equal(native.lang, 'hi-IN')
  assert.equal(native.voice.lang, 'hi-IN')
  native.onstart()
  players[0].onerror()
  assert.equal(playback.at(-1), true)
  voice.speak(text, {mode: 'openai', recording})
  assert.equal(state.synthesisCancels, 1)
  assert.equal(players[1].src, players[0].src)
  native.onerror()
  native.onend()
  assert.equal(playback.at(-1), true)
  voice.start()
  assert.equal(players[1].paused, true)
  assert.equal(playback.at(-1), false)
  players[1].onerror()
  assert.equal(spoken.length, 1)
  assert.deepEqual(speechErrors, [])
  voice.destroy()
})

test('unavailable or failed OpenAI recordings suggest Device without switching modes', () => {
  const {Audio, players} = makePlayers()
  const {voice, spoken, speechErrors} = harness({Audio})
  const text = 'बाकी तीन आमों की कीमत जोड़ने का तुम्हारा तरीका क्या है?'
  voice.speak(text, {mode: 'openai'})
  assert.match(speechErrors[0], /OpenAI रिकॉर्डिंग उपलब्ध नहीं.*डिवाइस/)
  voice.speak(text, {mode: 'openai', recording: 'audio'})
  const player = players.at(-1)
  player.onerror()
  player.onerror()
  assert.equal(speechErrors.length, 2)
  assert.match(speechErrors[1], /OpenAI रिकॉर्डिंग नहीं चल पाई.*डिवाइस/)
  assert.deepEqual(spoken, [])
  voice.destroy()
})

test('Device reports an absent Hindi voice, synthesis failure, and startup timeout distinctly', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  const text = 'तुमने दो किलो के बाद एक और किलो कैसे गिना?'
  const options = {mode: 'device', recording: 'must-be-ignored'}
  const {Audio, players} = makePlayers()
  const noHindi = harness({Audio, speechSynthesis: {getVoices: () => [{lang:'en-US'}], speak: () => assert.fail('wrong language')}})
  noHindi.voice.speak(text, options)
  assert.match(noHindi.speechErrors[0], /हिन्दी आवाज़ उपलब्ध नहीं/)
  noHindi.voice.destroy()
  const state = harness({Audio})
  const {voice, spoken, speechErrors} = state
  voice.speak(text, options)
  spoken[0].onerror()
  assert.match(speechErrors[0], /डिवाइस की हिन्दी आवाज़ नहीं चल पाई/)
  voice.speak(text, options)
  t.mock.timers.tick(2201)
  assert.match(speechErrors[1], /हिन्दी आवाज़ समय पर शुरू नहीं हुई/)
  assert.equal(state.synthesisCancels, 1)
  spoken[1].onerror()
  voice.speak(text, options)
  voice.cancelSpeech()
  t.mock.timers.tick(2201)
  spoken[2].onerror()
  assert.equal(speechErrors.length, 2)
  assert.deepEqual(players, [])
  voice.destroy()
})
