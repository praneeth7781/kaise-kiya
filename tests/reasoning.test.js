import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession, openingQuestion, respond } from '../src/reasoning.js'

const quote = 'दो किलो के 96 हुए'
const subtotal = {
  id: 's1', quote, meaning: 'दो किलो की कीमत', equation: '2 × 48 = 96',
  statedResult: 96, expectedResult: 96, status: 'verified', correctionQuote: null, answerQuote: null,
}
const partial = { steps: [subtotal], answer: null, ready: false, prompt: 'एक किलो और लेने पर कितना लगेगा?', audio: 'sample' }

test('the tutor controls the actual reply and receives earlier work without any audio', async () => {
  const first = await respond(createSession(), quote, null, { tutor: async (transcript, context) => {
    assert.equal(transcript, quote)
    assert.deepEqual(context.steps, [])
    assert.equal(context.lesson.question, openingQuestion)
    return partial
  } })
  assert.equal(first.audio, 'sample')
  assert.equal(first.replyVoiceMode, 'openai')
  assert.equal(first.prompt, partial.prompt)
  assert.equal(first.ready, false)
  const words = 'फिर 48 और जोड़े'
  const added = { ...subtotal, id: 's2', quote: words, meaning: 'एक किलो और', equation: '96 + 48 = 144', statedResult: null, expectedResult: 144 }
  const finished = { prompt: 'तुमने तीसरे किलो के लिए अड़तालीस और जोड़े।', ready: true, steps: [subtotal, added], answer: null }
  const next = await respond(first, words, null, { tutor: async (transcript, context) => {
    assert.equal(transcript, words)
    assert.deepEqual(context, { lesson: { rate: 48, kilograms: 3, currency: 'INR', item: 'mangoes', question: openingQuestion },
      history: [quote], prompt: partial.prompt, steps: [subtotal], answer: null })
    return finished
  } })
  assert.equal(next.audio, null)
  assert.equal(next.prompt, finished.prompt)
  assert.equal(next.ready, true)
  assert.deepEqual(next.steps, finished.steps)
})

test('speech and typing send the selected reply voice with the same text-only lesson request', async t => {
  const input = 'answer is 96'
  const reply = { prompt: 'तुमने छियानवे कैसे निकाले?', ready: false, steps: [], answer: { quote: input, value: 96 } }
  const send = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/interpret')
    assert.equal(options.method, 'POST')
    const body = JSON.parse(options.body)
    assert.deepEqual(Object.keys(body).sort(), ['context', 'transcript', 'voiceMode'])
    assert.equal(body.transcript, input)
    return Response.json(body.voiceMode === 'openai' ? { ...reply, audio: 'recording' } : reply)
  })
  for (const mode of ['openai', 'device']) {
    for (const source of [undefined, { uncertainNumbers: [] }]) {
      const next = await respond(createSession(), input, source, { voiceMode: mode })
      const sent = JSON.parse(send.mock.calls.at(-1).arguments[1].body)
      assert.equal(sent.voiceMode, mode)
      assert.equal(next.replyVoiceMode, mode)
      assert.equal(next.audio, mode === 'openai' ? 'recording' : null)
      assert.deepEqual(next.steps, [])
      assert.equal(next.ready, false)
      assert.equal(next.prompt, reply.prompt)
      assert.equal(next.answer.value, 96)
    }
  }
})

test('unavailable or malformed feedback leaves the last successful turn intact for retry', async () => {
  const first = await respond(createSession(), quote, null, { tutor: async () => partial })
  const before = structuredClone(first)
  for (const tutor of [
    async () => { throw new Error('unavailable') },
    async () => ({ ...partial, prompt: '' }),
    async () => ({ ...partial, steps: [{ quote: 'missing fields' }] }),
    async () => ({ ...partial, ready: 'yes' }),
  ]) {
    await assert.rejects(respond(first, 'फिर 48 और जोड़े', null, { tutor }))
    assert.deepEqual(first, before)
  }
})

test('only the missing-key API response identifies an unconfigured tutor', async t => {
  const send = t.mock.method(globalThis, 'fetch')
  for (const [response, expectedCode] of [
    [Response.json({ error: { code: 'not_configured' } }, { status: 503 }), 'not_configured'],
    [Response.json({ error: { code: 'provider_auth' } }, { status: 503 }), 'provider_auth'],
    [new Response('Service unavailable', { status: 503 }), undefined],
    [new Response(null, { status: 429 }), undefined],
  ]) {
    send.mock.mockImplementation(async () => response)
    await assert.rejects(respond(createSession(), quote), error =>
      error.message === 'Interpretation unavailable' && error.code === expectedCode)
  }
})

test('confirmation keeps the original misheard phrase and the child’s repair', async () => {
  const original = '150 में से दो कम'
  const start = original.indexOf('दो')
  const tutor = async () => assert.fail('Unconfirmed recognition reached the tutor')
  const waiting = await respond(createSession(), original, { uncertainNumbers: [{start, end: start + 2}] }, {tutor})
  assert.equal(waiting.ready, false)
  assert.match(waiting.prompt, /“दो”/)
  const again = await respond(waiting, 'चार या पाँच', {}, { tutor })
  assert.equal(again.prompt, waiting.prompt)
  const repair = 'नहीं, मैंने छह कहा था'
  const fixed = await respond(again, repair, {}, { tutor: async (text, context) => {
    assert.equal(text, '150 में से छह कम')
    assert.equal(context.steps.length, 0)
    const step = { ...subtotal, quote: 'छह कम', meaning: 'छह घटाए', equation: '150 − 6 = 144', statedResult: null, expectedResult: 144 }
    return { ...partial, steps: [step], prompt: 'छह रुपये क्यों घटाए?' }
  } })
  assert.equal(fixed.prompt, 'छह रुपये क्यों घटाए?')
  assert.equal(fixed.steps[0].quote, 'दो कम')
  assert.equal(fixed.steps[0].correctionQuote, repair)
  assert.deepEqual(fixed.history, [original, 'चार या पाँच', repair])
})
