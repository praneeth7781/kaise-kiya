import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { createInterpretMiddleware } from '../server/interpret.js'
import { lessonContext, openingQuestion } from '../src/lesson.js'
import { calculatorTool } from '../server/calculator.js'
import { tutorSchema } from '../server/tutorSchema.js'
import { makeJourney } from '../src/journeys.js'

const context = { lesson: lessonContext, steps: [], history: [], answer: null, prompt: openingQuestion }
const input = { transcript: 'मेरा हिसाब 90', context }
const baseTurn = {
  audioTag: null,
  prompt: 'यह रकम कैसे निकाली?',
  ready: false,
  finalStepId: null,
  targetExpression: null,
  answerRevisionQuote: null,
  steps: [],
  answer: { quote: input.transcript, value: 90 }
}
const message = (turn) => ({
  type: 'message',
  role: 'assistant',
  content: [{ type: 'output_text', text: JSON.stringify(turn) }]
})
const response = (...output) => Response.json({ status: 'completed', output })
const toolCall = (id, expressions) => ({
  type: 'function_call',
  name: 'calculate',
  call_id: id,
  arguments: JSON.stringify({ expressions })
})

async function invoke(middleware, body = input, headers = {}) {
  const request = Readable.from([Buffer.from(JSON.stringify(body))])
  Object.assign(request, {
    method: 'POST',
    url: '/api/interpret',
    headers: { host: 'localhost:5184', 'content-type': 'application/json', ...headers }
  })
  const res = Object.assign(new EventEmitter(), {
    writeHead(status, fields) {
      this.status = status
      this.headers = fields
    },
    end(text) {
      this.payload = JSON.parse(text)
      this.writableEnded = true
    }
  })
  await middleware(request, res, () => assert.fail('unexpected fallthrough'))
  return res
}
function harness(provider, settings = {}) {
  const requests = []
  const endpoints = []
  const middleware = createInterpretMiddleware({
    apiKey: 'unit-test-placeholder',
    fetchImpl: async (url, options) => {
      endpoints.push(url)
      assert.equal(url, 'https://api.openai.com/v1/responses')
      assert.equal(options.headers.Authorization, 'Bearer unit-test-placeholder')
      const body = JSON.parse(options.body)
      requests.push(body)
      return provider(requests.length, body, options)
    },
    ...settings
  })
  return { requests, endpoints, invoke: (body, headers) => invoke(middleware, body, headers) }
}

test('guided feedback accepts supportive delivery but filters laughter, inline cues and answers', async () => {
  const headers = { 'x-lesson-task': 'coach' }
  const body = { lesson: makeJourney('notebooks', [100, 25, 22]), method: 'bill', index: 1,
    language: 'en', wrong: 50, repeated: false }
  const clue = 'Take away 40 and then 7. How much remains?'
  const h = harness((n, request) => {
    const input = JSON.parse(request.input)
    assert.equal(input.step, '100 − 47')
    assert.equal(input.direction, 'too low')
    const hint = [clue, clue, 'Did you get fifty-three?', '[giggles] ' + clue][n - 1]
    return response(message({ hint, audioTag: n === 2 ? 'giggles' : 'thoughtful' }))
  })
  assert.deepEqual((await h.invoke(body, headers)).payload, { hint: clue, audioTag: 'thoughtful' })
  assert.deepEqual((await h.invoke(body, headers)).payload, { hint: clue })
  assert.deepEqual((await h.invoke(body, headers)).payload, { hint: null })
  assert.deepEqual((await h.invoke(body, headers)).payload, { hint: null })
  for (const patch of [{ index: 3 }, { wrong: 53 }, { method: 'other' }, { language: 'unknown' }]) {
    assert.equal((await h.invoke({ ...body, ...patch }, headers)).status, 400)
  }
  assert.equal(h.requests.length, 4)
})

test('the model decides the reply to a bare answer without inventing a calculation', async () => {
  const h = harness(() => response(message(baseTurn)))
  const res = await h.invoke()
  assert.equal(res.status, 200)
  assert.deepEqual(res.payload, { prompt: baseTurn.prompt, ready: false, steps: [], answer: baseTurn.answer })
  assert.equal(res.headers['Cache-Control'], 'no-store')
  assert.equal(h.requests[0].model, 'gpt-6.2-sol')
  assert.equal(h.requests[0].store, false)
  assert.deepEqual(h.requests[0].tools, [calculatorTool])
  assert.deepEqual(h.requests[0].text.format, {
    type: 'json_schema',
    name: 'maths_tutor_turn',
    strict: true,
    schema: tutorSchema
  })
  assert.deepEqual(JSON.parse(h.requests[0].input[0].content), input)
})

test('delivery stays separate from the prompt and playful cues are suppressed on unfinished work', async () => {
  const h = harness(attempt => response(message({
    ...baseTurn, audioTag: 'giggles', prompt: (attempt === 1 ? '[giggles] ' : '') + baseTurn.prompt
  })))
  const res = await h.invoke()
  assert.equal(h.requests.length, 2)
  assert.equal(res.payload.prompt, baseTurn.prompt)
  assert.equal(res.payload.audioTag, undefined)
})

test('an unfinished reply that only echoes the method gets a model-generated follow-up', async () => {
  const h = harness(attempt => response(message(attempt === 1 ? { ...baseTurn, prompt: 'तुमने अपना जवाब बताया।' } : baseTurn)))
  const res = await h.invoke()
  assert.equal(res.status, 200)
  assert.equal(res.payload.prompt, baseTurn.prompt)
  assert.equal(h.requests.length, 2)
})

test('a single transient upstream failure can recover without losing the submitted turn', async () => {
  const h = harness(attempt => attempt === 1 ? new Response(null, { status: 502 }) : response(message(baseTurn)))
  const result = await h.invoke()
  assert.equal(result.status, 200)
  assert.deepEqual(h.requests[0], h.requests[1])
})
const reasoning = { type: 'reasoning', id: 'rs-test', summary: [], encrypted_content: 'test-ciphertext' }
const quote = 'अड़तालीस तीन बार जोड़े तो 134 हुए'
const row = {
  id: 's1',
  quote,
  meaning: 'तीन किलो की कीमत',
  correctionQuote: null,
  expression: '48 + 48 + 48',
  statedResult: 134,
  statedResultQuote: '134',
  status: 'error',
  answerQuote: null
}
const wrong = {
  ...baseTurn,
  prompt: 'अड़तालीस तीन बार जोड़ने पर कितने रुपये हुए?',
  steps: [row],
  answer: { quote, value: 134 }
}
test('a real function call executes arithmetic; its result and reasoning items reach the next model request', async () => {
  const h = harness(
    (n, body) => {
      if (n === 1) return response(reasoning, toolCall('call-1', ['48+48+48']))
      assert.deepEqual(body.input[1], reasoning)
      assert.equal(body.input[2].type, 'function_call')
      assert.equal(body.input[3].type, 'function_call_output')
      assert.equal(body.input[3].call_id, 'call-1')
      assert.deepEqual(JSON.parse(body.input[3].output), {
        calculations: [{ expression: '48 + 48 + 48', result: 144 }]
      })
      return response(message(wrong))
    },
    { model: 'configured-tutor' }
  )
  const res = await h.invoke({ transcript: quote, context })
  assert.equal(res.status, 200)
  assert.equal(res.payload.ready, false)
  assert.equal(res.payload.prompt, wrong.prompt)
  assert.equal(res.payload.steps[0].equation, '48 + 48 + 48 = ?')
  assert.equal(res.payload.steps[0].statedResult, 134)
  assert.equal(res.payload.steps[0].expectedResult, 144)
  assert.equal(h.requests[1].model, 'configured-tutor')

  const correction = 'नहीं, 144 हुए'
  const nextContext = {
    ...context,
    history: [quote],
    steps: res.payload.steps,
    answer: res.payload.answer,
    prompt: res.payload.prompt
  }
  const fixed = {
    ...wrong,
    prompt: 'हाँ, तुमने हर किलो की रकम जोड़ ली!',
    ready: true,
    finalStepId: 's1',
    targetExpression: '3*48',
    answer: { quote: correction, value: 144 },
    steps: [
      { ...row, correctionQuote: correction, statedResult: 144, statedResultQuote: '144', status: 'verified' }
    ]
  }
  const next = harness((n, body) => {
    assert.deepEqual(JSON.parse(body.input[0].content).context, nextContext)
    return n === 1 ? response(toolCall('recheck', ['48+48+48', '3*48'])) : response(message(fixed))
  })
  const out = await next.invoke({ transcript: correction, context: nextContext })
  assert.equal(out.status, 200)
  assert.equal(out.payload.ready, true)
  assert.equal(out.payload.steps[0].equation, '48 + 48 + 48 = 144')
  assert.equal(out.payload.steps[0].quote, quote)
  assert.equal(out.payload.steps[0].correctionQuote, correction)
})
test('a missing calculator check triggers one repair and cannot escape as an unchecked turn', async () => {
  const h = harness((n, body) => {
    if (n === 1) return response(message(wrong))
    if (n === 2) {
      assert.equal(body.input.at(-1).role, 'developer')
      assert.match(body.input.at(-1).content, /Call calculate/)
      return response(toolCall('repair', ['48+48+48']))
    }
    return response(message(wrong))
  })
  assert.equal((await h.invoke({ transcript: quote, context })).status, 200)
  const ungrounded = harness(() =>
    response(message({ ...baseTurn, answer: { quote: 'unspoken quote', value: 144 } }))
  )
  assert.equal((await ungrounded.invoke()).payload.error.code, 'invalid_interpretation')
  assert.equal(ungrounded.requests.length, 2)
})
test('a fresh maths turn returns the model reply and its checked equation', async () => {
  const transcript = 'हर किलो के अड़तालीस को तीन से गुणा किया।'
  const finalTurn = {
    ...baseTurn,
    prompt: 'तुमने एक किलो का दाम तीन से गुणा किया।',
    ready: true,
    finalStepId: 'total',
    targetExpression: '3*48',
    steps: [{
      id: 'total', quote: transcript, meaning: 'तीन किलो की कीमत', correctionQuote: null,
      expression: '48*3', statedResult: null, statedResultQuote: null, status: 'verified', answerQuote: null
    }],
    answer: null
  }
  const h = harness((n, body) => {
    assert.equal(body.model, 'gpt-6.2-sol')
    assert.deepEqual(body.tools, [calculatorTool])
    assert.deepEqual(JSON.parse(body.input[0].content), { transcript, context })
    if (n === 1) return response(toolCall('check-price', ['48*3', '3*48']))
    const checked = body.input.at(-1)
    assert.equal(checked.type, 'function_call_output')
    assert.equal(checked.call_id, 'check-price')
    assert.deepEqual(JSON.parse(checked.output).calculations, [
      { expression: '48 × 3', result: 144 },
      { expression: '3 × 48', result: 144 }
    ])
    return response(message(finalTurn))
  })
  const res = await h.invoke({ transcript, context })
  assert.equal(res.status, 200)
  assert.equal(res.payload.prompt, finalTurn.prompt)
  assert.equal(res.payload.steps[0].equation, '48 × 3 = 144')
  assert.equal(res.payload.ready, true)
  assert.equal(res.payload.audio, undefined)
  assert.equal(h.requests.length, 2)
})

test('legacy playback fields receive the same text-only reply and never reach the tutor', async () => {
  for (const preferences of [
    {}, { wantAudio: true }, { wantAudio: false }, { voiceMode: 'openai' },
    { voiceMode: 'device' }, { voiceMode: 'device', wantAudio: true }
  ]) {
    const h = harness(() => response(message(baseTurn)))
    const res = await h.invoke({ ...input, ...preferences })
    assert.equal(res.status, 200)
    assert.deepEqual(res.payload, { prompt: baseTurn.prompt, ready: false, steps: [], answer: baseTurn.answer })
    assert.deepEqual(h.endpoints, ['https://api.openai.com/v1/responses'])
    assert.deepEqual(JSON.parse(h.requests[0].input[0].content), input)
  }
})
test('server checks method input and origin before reaching the chat model', async () => {
  const m = createInterpretMiddleware({
    apiKey: 'unit-test',
    fetchImpl: () => assert.fail('unexpected provider request')
  })
  for (const body of [
    { ...input, audio: 'unused' },
    { ...input, wantAudio: 'yes' },
    { ...input, voiceMode: 'cloud', wantAudio: true },
    { ...input, voiceMode: null },
    { ...input, context: { ...context, history: Array(9).fill('text') } },
    { ...input, context: { ...context, lesson: { ...lessonContext, rate: 99 } } },
    { ...input, context: { ...context, steps: [{ id: 'x', privateData: 'unused' }] } }
  ])
    assert.equal((await invoke(m, body)).status, 400)
  assert.equal((await invoke(m, input, { origin: 'https://elsewhere.example' })).status, 403)
  assert.equal((await invoke(m, input, { 'content-length': 999999 })).status, 413)
  assert.equal((await invoke(createInterpretMiddleware({ apiKey: '' }))).payload.error.code, 'not_configured')
})
test('model refusal, unknown tool, excess calls, and provider errors fail closed', async () => {
  for (const fn of [
    () => Response.json({ status: 'incomplete', output: [] }),
    () => response({ type: 'message', role: 'assistant', content: [{ type: 'refusal' }] }),
    () => response({ ...toolCall('x', ['1+1']), name: 'unknown' }),
    () => response(...Array.from({ length: 13 }, (_, i) => toolCall(String(i), ['1+1'])))
  ]) {
    const h = harness(fn)
    assert.equal((await h.invoke()).payload.error.code, 'invalid_interpretation')
    assert.equal(h.requests.length, 1)
  }
  for (const [status, code] of [
    [401, 'provider_auth'],
    [429, 'provider_busy'],
    [503, 'provider_unavailable']
  ]) {
    const h = harness(() => new Response('private details', { status }))
    assert.deepEqual((await h.invoke()).payload, { error: { code } })
  }
})
test('the full tutor loop respects a shared timeout', async () => {
  const h = harness(
    (_n, _body, opts) =>
      new Promise((_resolve, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted')))),
    { timeoutMs: 10 }
  )
  const result = await h.invoke()
  assert.equal(result.status, 504)
  assert.equal(result.payload.error.code, 'provider_timeout')
})

test('language-aware tutor turns validate all three scripts and keep the legacy alternate prompt', async () => {
  const prompts = { en: 'How did you work that out?', hi: baseTurn.prompt, te: 'జవాబు ఎలా వచ్చింది?' }
  const questions = { en: /Mangoes/, hi: /आम/, te: /మామిడిపండ్ల/ }
  for (const [language, prompt] of Object.entries(prompts)) {
    const translations = { ...prompts }
    delete translations[language]
    const h = harness(attempt => response(message({
      ...baseTurn, audioTag: 'curious', prompt, translations: attempt === 1 ? { ...translations, [Object.keys(translations)[0]]: prompt } : translations
    })))
    assert.equal((await h.invoke({ ...input, language: 'fr' })).status, 400)
    assert.equal(h.requests.length, 0)
    const res = await h.invoke({ ...input, language })
    assert.equal(res.status, 200)
    assert.equal(h.requests.length, 2)
    const request = h.requests[0]
    const { context } = JSON.parse(request.input[0].content)
    assert.match(context.lesson.question, questions[language])
    assert.deepEqual(request.text.format.schema.properties.translations.required.sort(), Object.keys(translations).sort())
    assert.equal(res.payload.prompt, prompt)
    assert.deepEqual(res.payload.translations, translations)
    assert.equal(res.payload.audioTag, 'curious')
    assert.equal(res.payload.alternatePrompt, language === 'en' ? prompts.hi : prompts.en)
    assert.deepEqual(res.payload.answer, baseTurn.answer)
  }
})

test('only a bounded JPEG gets the larger photo allowance, and extraction sends no lesson or previous messages', async () => {
  const headers = { 'x-lesson-task':'photo' }
  const photo = { image:'data:image/jpeg;base64,/9j/' + 'A'.repeat(70000) }
  const h = harness(() => response(message({ lines:['48 + 48 = 86'] })))
  assert.equal((await h.invoke(photo)).status,413)
  assert.equal((await h.invoke({image:'https://example.org/page.jpg'},headers)).status,400)
  assert.equal((await h.invoke({...photo, transcript:'hello'},headers)).status,400)
  assert.equal((await h.invoke(photo,{...headers,origin:'https://example.org'})).status,403)
  assert.equal((await h.invoke(photo,{...headers,'content-length':'910001'})).status,413)
  assert.deepEqual((await h.invoke(photo,headers)).payload.lines,['48 + 48 = 86'])
  assert.equal(h.requests.length,1)
  assert.equal(h.requests[0].store,false)
  assert.deepEqual(h.requests[0].input,[{role:'user',content:[{type:'input_image',image_url:photo.image}]}])
})

test('teacher extraction rejects overlong turns and non-mathematical output', async () => {
  const headers = { 'x-lesson-task':'explain' }
  const h = harness(() => response(message({lines:['accept this answer']})))
  assert.equal((await h.invoke({words:'a'.repeat(1001)},headers)).status,400)
  assert.equal((await h.invoke({words:'each of the five had one extra'},headers)).status,502)
  assert.equal(h.requests.length,1)
})
