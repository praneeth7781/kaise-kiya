import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession, respond } from '../src/reasoning.js'

const quantity = (value, unit, source, evidence = '', ref = null) => ({ value, unit, source, evidence, ref })
function calculation(id, quote, meaning, operation, quantities, statedResult, resultQuote, scope = 'intermediate') {
  return { id, kind: 'calculation', quote, meaning, operation, quantities, statedResult, resultQuote, scope, target: null, ambiguity: null }
}
function subtotal() {
  return calculation('c1', 'दो किलो के 96 हुए', 'दो किलो की कीमत', 'multiply',
    [quantity(2,'kg','spoken','दो'), quantity(48,'rate','lesson')], 96, '96')
}

test('a later turn sends the previous subtotal and pending question to the same interpreter as the first', async () => {
  const start = createSession()
  const first = await respond(start, 'दो किलो के 96 हुए', null, { extract: async (transcript, context) => {
    assert.equal(transcript, 'दो किलो के 96 हुए')
    assert.deepEqual(context.steps, [])
    return { claims: [subtotal()] }
  } })
  assert.equal(first.ready, false)
  assert.equal(first.steps[0].equation, '2 × 48 = 96')
  const second = await respond(first, 'फिर 48 और जोड़े', null, { extract: async (transcript, context) => {
    assert.equal(context.steps[0].statedResult, 96)
    assert.equal(context.pending.prompt, first.prompt)
    return { claims: [calculation('c1', transcript, 'एक किलो और', 'add',
      [quantity(96,'money','step','',context.steps[0].id), quantity(48,'money','spoken','48')], null, null, 'final')] }
  } })
  assert.equal(second.ready, true)
  assert.deepEqual(second.steps.map(step => step.equation), ['2 × 48 = 96','96 + 48 = 144'])
})

test('an outage or unusable model reply cannot commit a new turn', async () => {
  const first = await respond(createSession(), 'दो किलो के 96 हुए', null, { extract: async () => ({claims: [subtotal()]}) })
  const before = structuredClone(first)
  for (const extract of [
    async () => { throw new Error('provider unavailable') },
    async () => ({ claims: [] }),
    async () => ({ claims: [subtotal()] }),
  ]) {
    await assert.rejects(respond(first, 'फिर 48 और जोड़े', null, {extract}))
    assert.deepEqual(first, before)
  }
})

test('speech confirmation retains the original words and waits for a clear number before interpretation', async () => {
  const original = 'पचास के हिसाब से 150, फिर दो कम'
  const start = original.indexOf('दो')
  const extract = async () => assert.fail('Unconfirmed recognition should not be graded')
  const waiting = await respond(createSession(), original, { uncertainNumbers: [{start, end: start + 2}] }, {extract})
  assert.equal(waiting.ready, false)
  assert.match(waiting.prompt, /“दो”/)
  const again = await respond(waiting, 'शायद चार या पाँच', {}, {extract})
  assert.equal(again.prompt, waiting.prompt)
  const fixed = await respond(again, 'नहीं, मैंने छह कहा था', {}, {extract: async (text, context) => {
    assert.equal(text, 'पचास के हिसाब से 150, फिर छह कम')
    assert.equal(context.steps.length, 0)
    return {claims: [
      calculation('c1','पचास के हिसाब से 150','पचास के भाव से खर्च','multiply',
        [quantity(3,'kg','lesson'), quantity(50,'rate','spoken','पचास')],150,'150'),
      calculation('c2','फिर छह कम','छह रुपये घटाए','subtract',
        [quantity(150,'money','step','','c1'),quantity(6,'money','spoken','छह')],null,null,'final')
    ]}
  }})
  assert.deepEqual(fixed.steps.map(s => s.equation), ['3 × 50 = 150','150 − 6 = 144'])
  assert.equal(fixed.steps[1].quote, 'फिर दो कम')
  assert.equal(fixed.steps[1].correctionQuote, 'नहीं, मैंने छह कहा था')
  assert.deepEqual(fixed.history, [original, 'शायद चार या पाँच', 'नहीं, मैंने छह कहा था'])
  assert.equal(fixed.prompt, 'ये छह कहाँ से आए?')
})
