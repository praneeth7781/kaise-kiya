import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLesson, validLesson, product } from '../src/lesson.js'
import { hindiNumber, readNumbers } from '../src/numbers.js'
import { methods, planFor, nextQuestions, voiceCommand } from '../src/coaching.js'
import { changeMethod, currentPrompt, giveHint, nextStage, startRun, takeTurn, validRun } from '../src/practice.js'
import { loadBooks, recommendation, recordRun, spokenStory } from '../src/workbook.js'
import { calculate, runCalculator } from '../server/calculator.js'
import { checkedTurn } from '../server/tutorSchema.js'
import { lessonDelivery, teachingDelivery } from '../src/audioTags.js'
import { makeJourney } from '../src/journeys.js'

const mango = makeLesson('mangoes', 48, 3)
const rounding = 'तीन किलो पचास के भाव से डेढ़ सौ, हर किलो दो रुपये सस्ता है, इसलिए कुल छह घटाए।'
const doubling = '48 ka double 96 hua phir 48 jode toh 144 hue'

test('guided subtraction responds to the attempt, a request for help and a correction separately', async () => {
  const bill = changeMethod(startRun(makeJourney('notebooks', [100, 25, 22])), 'bill')
  const change = await local(bill, '47')
  const wrong = await local(change, '50')
  assert.match(currentPrompt(wrong, 'en'), /50 is too low.*50 plus 47 makes 97/)
  assert.match(currentPrompt(await local(change, '60'), 'en'), /60 is too high/)
  const help = await local(wrong, 'I don’t know.')
  assert.match(currentPrompt(help, 'en'), /40 from 100.*7 more/)
  assert.doesNotMatch(currentPrompt(help, 'en'), /53/)
  assert.equal(lessonDelivery(wrong).moment, 'retry')
  assert.equal(lessonDelivery(help).moment, 'repeatedDifficulty')
  assert.equal(help.coach.index, 1)
  assert.equal(help.retries, 1)
  assert.equal(help.hints, 1)
  assert.equal(nextStage(help), help)
  assert.ok((await local(help, '53')).session.ready)
  for (const phrase of ["I don't know", 'I am stuck', 'pata nahi', 'मुझे नहीं पता', 'నాకు తెలియదు'])
    assert.equal(voiceCommand(phrase), 'hint')
})

test('a generated clue cannot advance work and a failed clue still gives local feedback', async t => {
  const run = changeMethod(startRun(makeJourney('notebooks', [100, 35, 20])), 'wallet')
  const options = { language: 'en', signal: new AbortController().signal }
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? Response.json({ hint: 'Try counting up from 35. How far is it to 100?', audioTag: 'thoughtful', ready: true })
    : Response.error())
  const wrong = await takeTurn(run, '60', {}, options)
  assert.match(currentPrompt(wrong, 'en'), /60 is too low.*counting up/)
  assert.doesNotMatch(currentPrompt(wrong, 'hi'), /counting up/)
  assert.equal(wrong.session.ready, false)
  assert.deepEqual(lessonDelivery(wrong, 'en'), { audioTag: 'thoughtful' })
  assert.equal(lessonDelivery(wrong, 'hi').audioTag, undefined)
  const stuck = await takeTurn(wrong, 'I am stuck', {}, options)
  assert.match(currentPrompt(stuck, 'en'), /30 from 100.*5 more/)
  const correct = await takeTurn(stuck, '65', {}, options)
  assert.equal(correct.coach.index, 1)
  assert.equal(calls, 2)
  assert.doesNotMatch(currentPrompt(correct, 'en'), /too low|counting up/)
})
const local = (run, text, details) => takeTurn(run, text, details, { tutor: () => assert.fail(text + ' called the model') })
async function turns(run, ...texts) {
  for (const text of texts) run = await local(run, text)
  return run
}

test('delivery describes the active task and never reuses praise for a new question or mistake', async () => {
  const start = startRun(mango)
  assert.equal(lessonDelivery(start).moment, 'question')
  assert.equal(lessonDelivery(await local(start, '144')).moment, 'explainMethod')
  const solved = await local(start, doubling)
  assert.equal(lessonDelivery(solved).moment, 'solved')
  assert.equal(lessonDelivery({ ...solved, retries: 1 }).moment, 'recovered')
  const session = { ...solved.session, localChecks: false, audioTag: 'excited' }
  const run = { ...solved, session }
  assert.deepEqual(lessonDelivery(run), { audioTag: 'excited' })
  assert.deepEqual(lessonDelivery({ ...run, notation: { pending: true } }), { moment: 'writeStep' })
  assert.deepEqual(lessonDelivery({ ...run, notation: { pending: true, feedback: 'result' } }), { moment: 'retry' })
  assert.deepEqual(lessonDelivery({ ...run, pendingNumber: true }), {})
  assert.equal(teachingDelivery({ phase: 'explain', feedback: 'hint' }).moment, 'needsHelp')
  assert.equal(teachingDelivery({ phase: 'explain', feedback: 'choice' }).moment, 'retry')
  assert.equal(teachingDelivery({ phase: 'done' }).moment, 'childTaughtChiku')
})

test('a damaged checkpoint does not prevent another learner from resuming', async () => {
  const run = await local(changeMethod(startRun(mango), 'double'), '96')
  const data = recordRun(loadBooks(), run)
  data.books[1] = null
  data.books[2].saved = { ...run, coach: { ...run.coach, rows: [null] } }
  const restored = loadBooks(JSON.parse(JSON.stringify(data)))
  assert.deepEqual(restored.books[0].saved, run)
  assert.deepEqual(restored.books[1], { saved: null, history: [] })
  assert.equal(restored.books[2].saved, null)
})

test('only resumable coaching, number confirmations and notation are loaded', async () => {
  const run = startRun(mango)
  const hearing = await local(run, '48', { uncertainNumbers: [{ start: 0, end: 2 }] })
  assert.ok(validRun(hearing))
  hearing.session.hearing.spans = []
  assert.equal(validRun(hearing), false)
  assert.equal(validRun({ ...run, session: { ...run.session, localChecks: true } }), false)
  assert.equal(validRun({ ...run, notation: { pending: true, written: ['shown'] } }), false)
  const guided = changeMethod(run, 'double')
  guided.coach.plan = []
  assert.equal(validRun(guided), false)
})

test('overflowing numbers do not become saved mistakes or advance a guided answer', async () => {
  const run = changeMethod(startRun(mango), 'double')
  for (const text of ['9'.repeat(4000), '९'.repeat(350) + ' sorry 96', '౯'.repeat(350) + '/2']) {
    const next = await local(run, text)
    assert.equal(next.coach.index, 0)
    assert.deepEqual(next.errors, [])
    assert.equal((await local(next, '96')).coach.index, 1)
  }
})

test('English recognition can split a spoken total into hundreds and units without changing an addition', async () => {
  const words = 'I double 48 and got 96 then I added 48 and got 100 and 38'
  const attempt = await local(startRun(mango), words)
  assert.equal(attempt.session.answer.value, 138)
  assert.equal(attempt.session.ready, false)
  assert.equal((await local(attempt, '100 and 44')).session.ready, true)
  assert.deepEqual(readNumbers('Add 100 and 38', 'en').map(n => n.value), [100, 38])
  assert.deepEqual(readNumbers('I got 200 and 14 more came in', 'en').map(n => n.value), [200, 14])
})

test('rounding from the market to an independently solved exercise, with a wrong checkpoint and reload', async () => {
  const story = await local(startRun(mango), rounding)
  assert.equal(story.session.prompt, 'छह रुपये ज़्यादा गिन लिए थे, तो वो घटा दिए।')
  const guided = nextStage(story)
  assert.equal(guided.method, 'round')
  assert.match(currentPrompt(guided), /चार गुणा उनतालीस.*अड़तालीस.*पचास/)
  const saved = JSON.parse(JSON.stringify(await turns(guided, 'चालीस', '160', '1')))
  assert.equal(validRun(saved), true)
  assert.equal(saved.coach.index, 2)
  assert.equal(saved.retries, 1)
  assert.equal(nextStage(saved), saved)
  const solo = nextStage(await turns(saved, 'चार', '156'))
  assert.deepEqual(solo.solo, makeLesson('practice', 29, 6))
  const guessed = await local(solo, '174')
  assert.equal(guessed.session.ready, false)
  assert.equal((await local(solo, '6 × 29 = 174')).session.ready, false)
  const solved = await local(guessed, '6*30-6*1=174')
  const done = nextStage(solved)
  assert.equal(done.phase, 'done')
  assert.equal(done.attempts[2].method, 'round')
  const data = recordRun(loadBooks(), done)
  assert.equal(data.books[0].saved, null)
  assert.equal(data.books[1].history.length, 0)
  assert.equal(recommendation(data.books[0]).level, 1)
  assert.ok(!JSON.stringify(data).includes(rounding))
})

test('the same story takes different paths and a change of method affects the next question', async () => {
  const guided = nextStage(await local(startRun(mango), doubling))
  assert.equal(guided.method, 'double')
  assert.match(currentPrompt(guided), /डबल/)
  const independent = nextStage(await turns(guided, '78', '156'))
  assert.deepEqual(independent.solo, makeLesson('practice', 24, 4))
  const firstTry = await local(independent, '24 का डबल किया, 48 फिर उसका डबल 86 आया।')
  assert.equal(firstTry.session.ready, false)
  assert.equal(nextStage(await local(firstTry, '96')).attempts[2].method, 'double')
  const switched = changeMethod(guided, 'split')
  const solo = nextStage(await turns(switched, '120', '36', '156'))
  assert.equal(solo.attempts[1].hints, 0)
  assert.equal(solo.attempts[1].switches, 1)
  assert.equal(solo.method, 'split')
  assert.deepEqual(solo.solo, makeLesson('practice', 24, 6))
  const helped = giveHint(solo)
  const done = nextStage(await turns(helped, '120', '24', '144'))
  assert.equal(done.attempts[2].hints, 1)
  assert.equal(recommendation(recordRun(loadBooks(), done).books[0]).level, 0)
})

test('a wrong stated total cannot advance and a correction retains the earlier words', async () => {
  const wrong = await local(startRun(mango), '48 का डबल हुआ 96 फिर 48 जोड़ने से 138 हुए')
  assert.equal(wrong.session.ready, false)
  assert.equal(wrong.session.steps.at(-1).equation, '96 + 48 = ?')
  assert.equal(wrong.retries, 1)
  const fixed = await local(wrong, 'एक सौ चवालीस')
  assert.equal(fixed.session.ready, true)
  assert.match(fixed.session.steps.at(-1).quote, /138/)
  assert.equal(fixed.session.steps.at(-1).correctionQuote, 'एक सौ चवालीस')
})

test('hint checkpoints and ambiguous speech work without any API calls', async () => {
  const run = giveHint(startRun(mango))
  assert.equal(run.hints, 1)
  const ambiguous = await local(run, '50', { uncertainNumbers: [{ start: 0, end: 2 }] })
  assert.equal(ambiguous.coach.index, 0)
  assert.match(currentPrompt(ambiguous), /साफ़/)
  const solved = await turns(ambiguous, 'पचास', 'डेढ़ सौ', 'छह', '144')
  assert.equal(solved.session.ready, true)
  assert.equal(solved.retries, 0)
  assert.equal(voiceCommand('डबल करके सिखाओ।'), 'double')
  assert.equal(voiceCommand('अगला सवाल'), 'next')
  assert.equal(voiceCommand('हिंट दो'), 'hint')
  assert.equal(voiceCommand('फिर से सुनाओ'), 'repeat')
})

test('custom voice questions are bounded and canonical on both sides', () => {
  assert.deepEqual(spokenStory('पैंतीस रुपये की चार कॉपियाँ', 'mangoes'), makeLesson('notebooks', 35, 4))
  assert.deepEqual(spokenStory('5 tickets at nineteen rupees', 'notebooks'), makeLesson('tickets', 19, 5))
  assert.equal(spokenStory('4 या 5 कॉपी 20 रुपये की', 'mangoes'), null)
  assert.equal(validLesson({ ...mango, question: 'बदला हुआ सवाल' }), false)
  assert.equal(makeLesson(['tickets'], 15, 3), null)
  assert.equal(makeLesson('tickets', 10, 4), null)
  assert.equal(validRun({ ...startRun(mango), phase: 'solo' }), false)
})

test('all allowed rates, group counts and methods have valid checkpoints and fresh practice', () => {
  for (let rate = 11; rate <= 99; rate++) {
    for (let quantity = 2; quantity <= 9; quantity++) {
      const lesson = makeLesson('tickets', rate, quantity)
      for (const method of Object.keys(methods)) {
        const plan = planFor(lesson, method)
        for (const step of plan) {
          if (!step.expression.endsWith('→')) assert.equal(calculate(step.expression).result, step.value)
          assert.equal(readNumbers(hindiNumber(step.value))[0].value, step.value)
        }
        assert.equal(plan.at(-1).value, product(lesson))
        const { guided, solo } = nextQuestions(lesson, method, quantity % 3, rate)
        assert.ok(validLesson(guided) && validLesson(solo))
        assert.equal(new Set([lesson.rate, guided.rate, solo.rate]).size, 3)
      }
    }
  }
})

test('a model cannot pick its own lower target or supply an unstated notebook answer', () => {
  const transcript = '48 का डबल किया'
  const checks = new Map()
  runCalculator(JSON.stringify({ expressions: ['48*2'] }), checks)
  const turn = {
    audioTag: null,
    prompt: 'तुमने डबल किया।', ready: true, finalStepId: 'a', targetExpression: '48*2', answerRevisionQuote: null, answer: null,
    steps: [{ id: 'a', quote: transcript, meaning: 'डबल किया', expression: '48*2', correctionQuote: null,
      status: 'verified', statedResult: null, statedResultQuote: null, answerQuote: null }]
  }
  const check = lesson => checkedTurn(turn, { transcript, context: { lesson, history: [], steps: [] } }, checks)
  assert.throws(() => check(mango), /verified total/)
  assert.throws(() => check(makeLesson('practice', 48, 2)), /missing final number/)
})

test('language changes preserve the current checkpoint, hints and original words across reloads', async () => {
  const start = startRun(mango)
  assert.match(currentPrompt(start, 'en'), /48 rupees.*3 kilos/)
  const text = 'I doubled 48 to get 96 then added 48 so I got 144'
  const story = await takeTurn(start, text, null, { language: 'en', tutor: () => assert.fail('unexpected API call') })
  assert.match(currentPrompt(story, 'en'), /doubled/)
  assert.match(currentPrompt(story), /डबल/)
  assert.deepEqual(story.session.history, [text])
  const guided = nextStage(story)
  assert.match(currentPrompt(guided, 'en'), /4 times 39.*double/)
  const wrong = await turns(guided, 'seventy-eight', '150')
  const saved = JSON.parse(JSON.stringify(giveHint(wrong)))
  assert.ok(validRun(saved))
  assert.match(currentPrompt(saved, 'en'), /Add 78 to itself.*double 78/)
  assert.match(currentPrompt(saved, 'hi'), /अठहत्तर.*डबल/)
  assert.equal(saved.coach.rows[0].quote, 'seventy-eight')
  assert.equal(saved.retries, 1)
  const solved = await local(saved, 'एक सौ छप्पन')
  assert.match(currentPrompt(solved, 'en'), /156/)
  assert.match(currentPrompt(nextStage(solved), 'en'), /4 times 24/)
})

test('English commands, hints, corrections and number confirmations work offline', async () => {
  for (const [command, action] of Object.entries({
    'Give me a hint': 'hint', 'Teach me doubling': 'double', 'Another way': 'change',
    'Next question': 'next', 'One more question': 'next', Repeat: 'repeat'
  })) assert.equal(voiceCommand(command), action)
  assert.deepEqual(readNumbers('so do I get 45', 'en').map(n => n.value), [45])
  assert.equal(readNumbers('do so')[0].value, 200)
  const start = startRun(mango)
  const waiting = await local(start, 'I got 45', { uncertainNumbers: [{ start: 6, end: 8 }] })
  assert.match(currentPrompt(waiting, 'en'), /number.*“45”/)
  const wrong = await local(start, '48 + 48 + 48 = 145')
  assert.match(currentPrompt(giveHint(wrong), 'en'), /^Look at your last step/)
  assert.match(currentPrompt(await local(wrong, '144'), 'en'), /right now/)
  for (const method of Object.keys(methods)) {
    const plan = planFor(mango, method, 'en')
    assert.deepEqual(plan.map(s => s.value), planFor(mango, method).map(s => s.value))
    for (const step of plan) assert.doesNotMatch(step.hint + step.prompt, /\p{Script=Devanagari}/u)
  }
})

test('switching a saved tutor reply uses its translation and sends the displayed prompt on the next turn', async t => {
  const english = 'How much does one more kilo cost?'
  const telugu = 'ఇంకో కిలో ధర ఎంత?'
  const hindi = 'एक किलो और लेने पर कितने रुपये लगेंगे?'
  const requests = []
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const request = JSON.parse(options.body)
    requests.push(request)
    const translations = { hi: hindi, en: english, te: telugu }
    const prompt = translations[request.language]
    delete translations[request.language]
    return Response.json({
      ready: false, steps: [], answer: null,
      prompt, translations
    })
  })
  const words = 'I worked out the price for two kilos'
  const first = await takeTurn(startRun(mango), words, null, { language: 'en' })
  const saved = JSON.parse(JSON.stringify(first))
  assert.ok(validRun(saved))
  assert.equal(currentPrompt(saved, 'en'), english)
  assert.equal(currentPrompt(saved, 'hi'), hindi)
  assert.equal(currentPrompt(saved, 'te'), telugu)
  assert.equal(requests.length, 1)
  const next = await takeTurn(saved, 'फिर एक किलो लिया', null, { language: 'hi' })
  assert.deepEqual(requests.map(r => r.language), ['en', 'hi'])
  assert.equal(requests[1].context.prompt, hindi)
  assert.deepEqual(requests[1].context.history, [words])
  assert.equal(currentPrompt(next, 'en'), english)
  const third = await takeTurn(next, 'ఇంకో కిలో కలిపాను', null, { language: 'te' })
  assert.equal(requests[2].context.prompt, telugu)
  assert.equal(currentPrompt(third, 'hi'), hindi)
  assert.equal(currentPrompt(third, 'en'), english)
  assert.equal(currentPrompt(third, 'te'), telugu)
})
