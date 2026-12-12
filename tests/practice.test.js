import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLesson, validLesson, product } from '../src/lesson.js'
import { hindiNumber, readNumbers } from '../src/numbers.js'
import { methods, planFor, nextQuestions, voiceCommand } from '../src/coaching.js'
import { changeMethod, currentPrompt, giveHint, nextStage, startRun, takeTurn, validRun } from '../src/practice.js'
import { loadBooks, recommendation, recordRun, spokenStory } from '../src/workbook.js'
import { calculate, runCalculator } from '../server/calculator.js'
import { checkedTurn } from '../server/tutorSchema.js'

const mango = makeLesson('mangoes', 48, 3)
const rounding = 'तीन किलो पचास के भाव से डेढ़ सौ, हर किलो दो रुपये सस्ता है, इसलिए कुल छह घटाए।'
const doubling = '48 ka double 96 hua phir 48 jode toh 144 hue'
const local = (run, text, details) => takeTurn(run, text, details, { tutor: () => assert.fail(text + ' called the model') })
async function turns(run, ...texts) {
  for (const text of texts) run = await local(run, text)
  return run
}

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
  assert.equal(solo.attempts[1].hints, 1)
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
    prompt: 'तुमने डबल किया।', ready: true, finalStepId: 'a', targetExpression: '48*2', answerRevisionQuote: null, answer: null,
    steps: [{ id: 'a', quote: transcript, meaning: 'डबल किया', expression: '48*2', correctionQuote: null,
      status: 'verified', statedResult: null, statedResultQuote: null, answerQuote: null }]
  }
  const check = lesson => checkedTurn(turn, { transcript, context: { lesson, history: [], steps: [] } }, checks)
  assert.throws(() => check(mango), /verified total/)
  assert.throws(() => check(makeLesson('practice', 48, 2)), /missing final number/)
})
