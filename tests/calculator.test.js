import assert from 'node:assert/strict'
import test from 'node:test'
import { calculate, runCalculator } from '../server/calculator.js'
import { checkedTurn } from '../server/tutorSchema.js'
import { lessonContext, openingQuestion } from '../src/lesson.js'

test('the calculator evaluates a bounded arithmetic grammar with precedence, parentheses and decimals', () => {
  for (const [input, value] of [
    ['(40 + 8) * 3', 144],
    ['48 / 2 × 6', 144],
    ['2 + 3 * 4', 14],
    ['6 − -2', 8],
    ['0.3 / 0.1', 3],
    ['6/2/3', 1],
    ['1.5 × 48 + 1.5 × 48', 144],
    ['? − 48 − 48 − 48', null],
    ['(3+1)/(2-2)', null]
  ])
    assert.equal(calculate(input).result, value, input)
  for (const input of [
    '2**5',
    '(4+3',
    '4+3)',
    '2(3+4)',
    '2e4+1',
    'NaN',
    'process.exit()',
    '48',
    '',
    '1+'.repeat(60) + '1',
    '1000000000*2',
    '1 + "2"',
    '1===1',
    '1,000+1',
    '[48,48]',
    'constructor+3'
  ])
    assert.throws(() => calculate(input), undefined, input)
})
test('tool errors are data for the model and never become successful calculation evidence', () => {
  const proofs = new Map()
  const out = runCalculator(JSON.stringify({ expressions: ['3*48', '4+', '2+2'] }), proofs)
  assert.equal(out.calculations[1].result, undefined)
  assert.equal(proofs.size, 2)
  assert.equal(proofs.get('3 × 48').result, 144)
  assert.ok(runCalculator('{"bad":0}', proofs).error)
  assert.ok(runCalculator(JSON.stringify({ expressions: Array(33).fill('1+1') }), proofs).error)
})
const context = { lesson: lessonContext, steps: [], answer: null, history: [], prompt: openingQuestion }
const child = 'मैंने 40 और 8 करके 3 किलो के 144 निकाले'
const successful = {
  audioTag: 'excited',
  prompt: 'तुमने दाम को बाँट कर फिर पूरी रकम निकाली!',
  ready: true,
  finalStepId: 'split',
  targetExpression: '48*3',
  answerRevisionQuote: null,
  answer: { quote: child, value: 144 },
  steps: [
    {
      id: 'split',
      quote: child,
      meaning: 'दाम को हिस्सों में बाँट कर तीन किलो का जोड़',
      correctionQuote: null,
      expression: '(40+8)*3',
      statedResult: 144,
      statedResultQuote: '144',
      status: 'verified',
      answerQuote: null
    }
  ]
}
test('completing a novel method needs fresh tool evidence for its exact expression and independent goal', () => {
  const proofs = new Map()
  runCalculator(JSON.stringify({ expressions: ['(40+8)*3', '2*48'] }), proofs)
  const submit = (next) => checkedTurn(next, { transcript: child, context }, proofs)
  assert.throws(() => submit(successful), /independently interpreted/)
  assert.throws(() => submit({ ...successful, targetExpression: '2*48' }), /calculator-verified total/)
  runCalculator(JSON.stringify({ expressions: ['48*3'] }), proofs)
  const verified = submit(successful)
  assert.equal(verified.ready, true)
  assert.equal(verified.audioTag, 'excited')
  assert.deepEqual(
    verified.steps.map((s) => s.equation),
    ['(40 + 8) × 3 = 144']
  )
  assert.equal(verified.targetExpression, undefined)
  assert.throws(
    () => submit({ ...successful, steps: [{ ...successful.steps[0], expression: '3*48' }] }),
    /Call calculate/
  )
  assert.throws(() => submit({ ...successful, steps: [] }), /calculator-verified total/)
})
test('the server rejects ungrounded words, changed spoken digits, and model mistakes in verified arithmetic', () => {
  const proofs = new Map()
  runCalculator(JSON.stringify({ expressions: ['(40+8)*3', '48*3'] }), proofs)
  const submit = (row) => checkedTurn({ ...successful, steps: [row] }, { transcript: child, context }, proofs)
  assert.throws(() => submit({ ...successful.steps[0], quote: 'नहीं कहा' }), /steps\[0\]\.quote changed/)
  assert.throws(() => submit({ ...successful.steps[0], correctionQuote: 'अब ठीक किया' }), /steps\[0\]\.correctionQuote changed/)
  assert.throws(() => submit({ ...successful.steps[0], statedResult: 150 }), /explicitly stated/)
  assert.throws(
    () => submit({ ...successful.steps[0], statedResult: 40, statedResultQuote: '40' }),
    /differs from the calculator/
  )
  assert.throws(() => submit({ ...successful.steps[0], expression: '?' }), /unknown operation/)
  assert.throws(() => submit({ ...successful.steps[0], status: 'error' }), /calculator-verified total/)
})
test('previously checked steps cannot vanish or be silently rewritten', () => {
  const proofs = new Map()
  runCalculator(JSON.stringify({ expressions: ['(40+8)*3', '48*3', '40*3'] }), proofs)
  const verified = checkedTurn(successful, { transcript: child, context }, proofs)
  const input = { transcript: 'हूँ', context: { ...context, steps: verified.steps, history: [child] } }
  assert.throws(() => checkedTurn({ ...successful, steps: [] }, input, proofs), /Preserve all earlier/)
  assert.throws(
    () =>
      checkedTurn(
        {
          ...successful,
          steps: [{ ...successful.steps[0], expression: '40*3', statedResult: null, statedResultQuote: null }]
        },
        input,
        proofs
      ),
    /Retain earlier verified work/
  )
})

test('a child may explicitly withdraw a wrong attempt and finish with a different verified method', () => {
  const first = '48 के साथ तीन जोड़ दिए'
  const correction = 'नहीं, पहले वाला तरीका छोड़ो। 48 तीन बार जोड़ने थे, 144 हुए।'
  const old = {
    id: 'old',
    quote: first,
    meaning: 'पहला तरीका',
    correctionQuote: null,
    equation: '48 + 3 = ?',
    statedResult: null,
    expectedResult: 51,
    status: 'error',
    answerQuote: null
  }
  const input = { transcript: correction, context: { ...context, steps: [old], history: [first] } }
  const retired = {
    id: 'old',
    quote: first,
    meaning: 'बच्चे ने पहला तरीका वापस लिया।',
    expression: '48+3',
    correctionQuote: 'पहले वाला तरीका छोड़ो',
    statedResult: null,
    statedResultQuote: null,
    status: 'retracted',
    answerQuote: null
  }
  const replacement = { ...successful.steps[0], id: 'new', quote: correction, expression: '48+48+48' }
  const decision = {
    ...successful,
    steps: [retired, replacement],
    finalStepId: 'new',
    answer: { quote: correction, value: 144 }
  }
  const proofs = new Map()
  runCalculator(JSON.stringify({ expressions: ['48+3', '48+48+48', '48*3'] }), proofs)
  const result = checkedTurn(decision, input, proofs)
  assert.equal(result.ready, true)
  assert.equal(result.steps[0].equation, '48 + 3 = ?')
  assert.equal(result.steps[0].status, 'retracted')
  assert.throws(
    () => checkedTurn({ ...decision, steps: [{ ...retired, correctionQuote: null }, replacement] }, input, proofs),
    /withdraw an earlier step/
  )
  assert.throws(() => checkedTurn({ ...decision, finalStepId: 'old' }, input, proofs), /calculator-verified total/)
  assert.throws(
    () => checkedTurn(decision, { ...input, context: { ...input.context, steps: [] } }, proofs),
    /withdraw an earlier step/
  )
})
test('a prior standalone answer can become an explicitly identified subtotal or be withdrawn in the current turn', () => {
  const before = '96 रुपये'
  const now = 'वो दो किलो के थे, फिर 48 और जोड़े'
  const input = {
    transcript: now,
    context: { ...context, history: [before], answer: { quote: before, value: 96 } }
  }
  const first = {
    id: 'two',
    quote: 'वो दो किलो के थे',
    meaning: 'दो किलो की रकम',
    correctionQuote: null,
    expression: '2*48',
    statedResult: 96,
    statedResultQuote: '96',
    answerQuote: before,
    status: 'verified'
  }
  const last = {
    id: 'sum',
    quote: 'फिर 48 और जोड़े',
    meaning: 'तीसरा किलो',
    correctionQuote: null,
    expression: '96+48',
    statedResult: null,
    statedResultQuote: null,
    answerQuote: null,
    status: 'verified'
  }
  const decision = {
    ...successful,
    finalStepId: 'sum',
    answer: null,
    answerRevisionQuote: 'वो दो किलो के थे',
    steps: [first, last]
  }
  const proofs = new Map()
  runCalculator(JSON.stringify({ expressions: ['2*48', '96+48', '48*3'] }), proofs)
  const result = checkedTurn(decision, input, proofs)
  assert.equal(result.answer, null)
  assert.equal(result.ready, true)
  assert.equal(result.steps[0].answerQuote, before)
  assert.throws(
    () => checkedTurn({ ...decision, steps: [last], answerRevisionQuote: null }, input, proofs),
    /Keep the earlier final answer/
  )
  const text = 'वह जवाब छोड़ दो'
  const withdrawal = {
    audioTag: null,
    prompt: 'ठीक है, तुमने हिसाब कैसे शुरू किया?',
    ready: false,
    targetExpression: null,
    finalStepId: null,
    steps: [],
    answer: null,
    answerRevisionQuote: text
  }
  assert.equal(checkedTurn(withdrawal, { ...input, transcript: text }, proofs).answer, null)
  assert.throws(() => checkedTurn(withdrawal, input, proofs), /revision of a prior standalone answer/)
})
