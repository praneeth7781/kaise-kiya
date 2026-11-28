import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { stat } from 'node:fs/promises'
import { createVoice } from '../src/voice.js'
import { promptClips } from '../src/promptClips.js'

function harness(overrides = {}) {
  const mics = [], submissions = [], errors = [], listening = [], spoken = [], previews = []
  const speechErrors = []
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
  }, {
    webkitSpeechRecognition: Recognition,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text } },
    speechSynthesis: { getVoices: () => [hindi], speak: u => spoken.push(u), cancel() {} },
    ...overrides,
  })
  return { voice, mics, submissions, errors, listening, spoken, previews, speechErrors }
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

test('the answer-only reply and replay use the Hindi recording even with a Hindi device voice', () => {
  const players = []
  class Audio {
    constructor(src) { this.src = src; players.push(this) }
    async play() { this.onplaying() }
    pause() { this.paused = true }
  }
  const {voice, spoken, speechErrors} = harness({ Audio })
  voice.speak('कैसे किया?')
  voice.speak('कैसे किया?')
  assert.deepEqual(players.map(player => player.src), ['/audio/how.mp3', '/audio/how.mp3'])
  assert.equal(players[0].paused, true)
  players[0].onerror()
  assert.equal(spoken.length, 0)
  players[1].onended()
  assert.deepEqual(speechErrors, [])
  voice.destroy()
})

test('a failed recording can use Hindi synthesis once; dynamic text preserves the child’s words', async () => {
  const players = []
  class Audio {
    constructor(src) { this.src = src; players.push(this) }
    async play() { this.onplaying() }
    pause() { this.paused = true }
  }
  const absent = harness({ speechSynthesis: null, Audio })
  absent.voice.speak('कैसे किया? पहले क्या सोचा?')
  assert.equal(players.at(-1).src, '/audio/explain.mp3')
  absent.voice.speak('तुमने कहा “I doubled the first amount”। तीन किलो के 144 रुपये हुए!')
  assert.equal(absent.speechErrors.length, 1)
  assert.equal(players.length, 1)
  absent.voice.speak('एक संख्या साफ़ नहीं सुनाई दी। “दो” की जगह कौन सी संख्या कही थी?', null, true)
  assert.equal(players.at(-1).src, '/audio/unclear-number.mp3')
  absent.voice.start()
  assert.equal(players.at(-1).paused, true)
  absent.voice.destroy()
  const failed = harness({ Audio })
  const prompt = 'छियानवे में अड़तालीस जोड़ें तो कितना होगा?'
  failed.voice.speak(prompt)
  assert.equal(players.at(-1).src, '/audio/retry-add.mp3')
  const original = players.at(-1)
  original.onerror()
  original.onerror()
  assert.deepEqual(failed.spoken.map(u => u.text), [prompt])
  failed.spoken[0].onerror()
  assert.equal(failed.speechErrors.length, 1)
  assert.equal(players.at(-1), original)
  const dynamic = 'तुमने कहा “phir 48 jode”। तीन किलो के 144 रुपये हुए!'
  failed.voice.speak(dynamic)
  assert.equal(failed.spoken.at(-1).text, dynamic)
  failed.spoken.at(-1).onerror()
  assert.equal(failed.speechErrors.length, 2)
  assert.equal(players.at(-1), original)
  failed.voice.destroy()
  const english = harness({ speechSynthesis: {getVoices: () => [{lang:'en-US'}], speak: () => assert.fail('wrong language')} })
  english.voice.speak('इस कदम में 4 और 8 कहाँ से आए?')
  assert.equal(english.speechErrors.length, 1)
  english.voice.destroy()
  for (const name of Object.values(promptClips)) {
    const file = new URL('../public/audio/' + name + '.mp3', import.meta.url)
    assert.ok((await stat(file)).size > 1000, name)
  }
})

test('generated Hindi audio wins over a device voice, replays, and cancels on the next mic tap', () => {
  const players = []
  class Audio {
    constructor(src) { this.src = src; players.push(this) }
    async play() { this.onplaying() }
    pause() { this.paused = true }
  }
  const {voice, spoken, speechErrors} = harness({Audio})
  const text = 'तुमने दो किलो के बाद एक और किलो कैसे गिना?'
  const mp3 = 'SUQzBAAAAAA='
  voice.speak(text, mp3)
  voice.speak(text, mp3)
  assert.deepEqual(players.map(p => p.src), Array(2).fill('data:audio/mpeg;base64,' + mp3))
  assert.equal(players[0].paused, true)
  players[0].onerror()
  assert.equal(spoken.length, 0)
  players[1].onerror()
  assert.equal(spoken[0].text, text)
  assert.equal(spoken[0].lang, 'hi-IN')
  voice.speak(text, mp3)
  voice.start()
  assert.equal(players[2].paused, true)
  players[2].onerror()
  assert.equal(spoken.length, 1)
  assert.deepEqual(speechErrors, [])
  voice.destroy()
})
