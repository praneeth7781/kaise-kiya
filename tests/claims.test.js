import assert from 'node:assert/strict'
import test from 'node:test'
import { createSession, gradeTurn, lessonContext } from '../src/claims.js'
import { claimEnvelopeProblem, validateClaimEnvelope } from '../src/claimSchema.js'

function claim(id, quote, overrides = {}) {
  return {
    id,
    quote,
    meaning: 'बच्चे का हिसाब',
    kind: 'calculation',
    operation: null,
    quantities: [],
    statedResult: null,
    resultQuote: null,
    scope: 'intermediate',
    target: null,
    ambiguity: null,
    ...overrides
  }
}
function qty(value, unit, evidence, source = 'spoken', ref = null) {
  return { value, unit, evidence, source, ref }
}
const rate = () => qty(48, 'rate', '', 'lesson')
const kg = () => qty(3, 'kg', '', 'lesson')
const money = (n, text = String(n)) => qty(n, 'money', text)
const ref = (n, id, unit = 'money') => qty(n, unit, '', 'step', id)
const stated = (value, words = String(value)) => ({ statedResult: value, resultQuote: words })
const answer = (id, value, quote = String(value)) =>
  claim(id, quote, { kind: 'answer', scope: 'final', ...stated(value) })
function doubled(total = 96) {
  return claim('double', `48 को डबल किया तो ${total} हुए`, {
    operation: 'multiply',
    quantities: [qty(2, 'kg', 'डबल', 'implied'), rate()],
    ...stated(total)
  })
}
function added(total = null, prior = 'double', base = 96) {
  return claim('add', `फिर 48 जोड़े${total === null ? '' : ' तो ' + total + ' हुए'}`, {
    operation: 'add',
    scope: 'final',
    quantities: [ref(base, prior), money(48)],
    ...(total === null ? {} : stated(total))
  })
}
const turn = (state, ...claims) => gradeTurn(state, claims.map((c) => c.quote).join('। '), { claims })
const start = (...claims) => turn(createSession(), ...claims)
const equations = (s) => s.steps.map((step) => step.equation)
function rounded(amount = 6, final = null, per = true) {
  const price = claim('price', 'तीन किलो 50 के हिसाब से 150', {
    operation: 'multiply',
    quantities: [kg(), qty(50, 'rate', '50')],
    ...stated(150)
  })
  const gap = claim('gap', 'हर किलो 2 रुपये कम थे', {
    operation: 'multiply',
    quantities: [kg(), qty(2, 'rate', '2')]
  })
  const subtract = claim('subtract', `फिर ${amount} घटाए${final === null ? '' : ' तो ' + final + ' मिले'}`, {
    operation: 'subtract',
    quantities: [ref(150, 'price'), money(amount)],
    scope: 'final',
    ...(final === null ? {} : stated(final))
  })
  return per ? [price, gap, subtract] : [price, subtract]
}

test('bare answers request the method and never unlock paper', () => {
  const state = start(answer('answer', 144))
  assert.equal(state.prompt, 'कैसे किया?')
  assert.deepEqual(equations(state), [])
  assert.equal(state.ready, false)
})
test('the same addition with right and wrong stated totals diverges; correction preserves the earlier line', () => {
  const correct = start(doubled(), added(144))
  assert.equal(correct.ready, true)
  assert.deepEqual(equations(correct), ['2 × 48 = 96', '96 + 48 = 144'])
  const wrong = start(doubled(), added(90))
  assert.equal(wrong.ready, false)
  assert.deepEqual(equations(wrong), ['2 × 48 = 96', '96 + 48 = ?'])
  assert.equal(wrong.steps[1].statedResult, 90)
  assert.equal(wrong.prompt, '96 में 48 जोड़ने पर कितना होता है?')
  const repaired = turn(wrong, answer('a', 144))
  assert.equal(repaired.ready, true)
  assert.equal(repaired.steps[1].correctionQuote, '144')
  assert.deepEqual(repaired.steps[0], wrong.steps[0])
})
test('a separate total before, after, or one turn before the method is checked independently', () => {
  const total = answer('a', 90, 'मेरा हिसाब 90')
  for (const state of [
    start(total, doubled(), added()),
    start(doubled(), added(), total),
    turn(start(total), doubled(), added())
  ]) {
    assert.equal(state.ready, false)
    assert.equal(state.steps[1].statedResult, 90)
    assert.equal(state.steps[1].answerQuote, total.quote)
    assert.equal(state.prompt, '96 में 48 जोड़ने पर कितना होता है?')
    assert.equal(turn(state, answer('new', 144)).ready, true)
  }
})
test('an explicit same-turn revision is distinguished from two conflicting uncorrected totals', () => {
  const correction = claim('fix', 'नहीं, 144 कह रहा हूँ', {
    kind: 'correction',
    target: 'a',
    scope: 'final',
    ...stated(144)
  })
  assert.equal(start(answer('a', 90), correction, doubled(), added()).ready, true)
  assert.equal(start(answer('a', 90), answer('b', 144), doubled(), added()).ready, false)
  const reworked = start(doubled(), added(90), { ...correction, target: 'add' })
  assert.equal(reworked.ready, true)
  assert.equal(reworked.steps[1].correctionQuote, correction.quote)
  assert.match(reworked.steps[1].quote, /90/)
})
test('two kilos are an intermediate cost; follow-up references the stable prior claim id', () => {
  const partial = start(doubled())
  assert.equal(partial.ready, false)
  assert.equal(partial.prompt, 'दो किलो के 96 रुपये हुए। तीन किलो तक कैसे पहुँचोगे?')
  const context = lessonContext(partial)
  const next = turn(partial, added(144, context.steps[0].id))
  assert.deepEqual(equations(next), ['2 × 48 = 96', '96 + 48 = 144'])
  assert.equal(next.ready, true)
})
test('a wrong subtotal is the first question even when the dependent addition is internally consistent', () => {
  const state = start(doubled(90), added(138, 'double', 90))
  assert.equal(state.steps[0].statedResult, 90)
  assert.equal(state.prompt, 'अड़तालीस को डबल करें तो कितना होगा?')
  const revised = turn(state, answer('fix', 96))
  assert.equal(revised.prompt, '96 में 48 जोड़ने पर कितना होता है?')
  assert.equal(revised.steps[1].statedResult, 138)
})
test('repeated subtraction asks about operation choice before asking for arithmetic', () => {
  const sub = claim('s', 'मैंने तीन बार अड़तालीस घटाए।', {
    operation: 'subtract',
    quantities: Array.from({ length: 3 }, () => money(48, 'अड़तालीस')),
    ambiguity: 'किस संख्या से शुरू किया?'
  })
  const state = start(sub)
  assert.equal(state.pending.type, 'operation')
  assert.equal(state.steps[0].equation, '? − 48 − 48 − 48 = ?')
  assert.equal(state.steps[0].expectedResult, null)
  assert.match(state.prompt, /जोड़ेंगे या घटाएँगे/)
})
test('rounding verifies the three-kilo discount, the subtraction, and an explanation supplied later', () => {
  assert.equal(start(...rounded()).ready, true)
  assert.equal(start(...rounded(2)).prompt, 'एक किलो पर दो रुपये कम हुए। तीन किलो पर कितने कम होंगे?')
  const wrong = start(...rounded(6, 146))
  assert.equal(wrong.steps[2].statedResult, 146)
  assert.equal(wrong.prompt, 'डेढ़ सौ में से छह घटाएँ तो कितना होगा?')
  const pending = start(...rounded(6, null, false))
  assert.equal(pending.prompt, 'ये छह कहाँ से आए?')
  assert.equal(turn(pending, rounded()[1]).ready, true)
})
test('split-price distributive reasoning is validated by units and source references', () => {
  const a = claim('forty', 'मैंने पहले 40 के हिसाब से तीन किलो गिने', {
    operation: 'multiply',
    quantities: [kg(), qty(40, 'rate', '40')]
  })
  const b = claim('eight', 'बाकी 8 रुपये हर किलो के लिए भी तीन बार लिये', {
    operation: 'multiply',
    quantities: [kg(), qty(8, 'rate', '8')]
  })
  const c = claim('sum', 'दोनों रकम जोड़ दीं', {
    operation: 'add',
    quantities: [ref(120, 'forty'), ref(24, 'eight')],
    scope: 'final'
  })
  const state = start(a, b, c)
  assert.equal(state.ready, true)
  assert.deepEqual(equations(state), ['3 × 40 = 120', '3 × 8 = 24', '120 + 24 = 144'])
})
test('an unrelated product that equals 144 and a disconnected prior sum do not unlock practice', () => {
  const product = claim('p', '12 बार 12, 144', {
    operation: 'multiply',
    quantities: [qty(12, 'kg', '12'), qty(12, 'rate', '12')],
    scope: 'final',
    ...stated(144)
  })
  assert.equal(start(product).ready, false)
  const aside = claim('aside', '2 और 4 हैं 6', { operation: 'add', quantities: [money(2), money(4)], ...stated(6) })
  assert.equal(start(aside, doubled(), added()).ready, false)
})
test('earlier ambiguity stays first until its explicit correction resolves it', () => {
  const unclear = claim('unclear', 'पहले आधी रकम', { kind: 'unclear', ambiguity: 'किस रकम का आधा लिया?' })
  const state = start(unclear, doubled(90))
  assert.match(state.prompt, /पहले आधी रकम.*किस संख्या/)
  assert.equal(turn(state, answer('a', 144)).prompt, state.prompt)
})
test('ungrounded responses, dropped spoken totals, and forged references reject without mutating state', () => {
  const state = createSession()
  assert.throws(() => gradeTurn(state, '48 डबल', { claims: [doubled()] }))
  assert.throws(() =>
    gradeTurn(state, 'मेरा हिसाब 90। ' + doubled().quote + '। ' + added().quote, { claims: [doubled(), added()] })
  )
  assert.throws(() => start(doubled(), added(144, 'unknown')))
  assert.throws(() => start(doubled(), added(144, 'double', 95)))
  assert.deepEqual(state, createSession())
})

test('a model cannot turn a bare answer into multiplication using the lesson operands', () => {
  const fabricated = claim('fabricated', '144 रुपये', {
    scope: 'final',
    operation: 'multiply',
    quantities: [kg(), rate()],
    ...stated(144)
  })
  assert.throws(() => start(fabricated), /operand|bare/)
  assert.throws(() => start({ ...fabricated, quantities: [qty(3, 'kg', '144', 'implied'), rate()] }), /bare/)
})
test('money already known from two kilos is retained without mistaking its amount for a discount', () => {
  const first = claim('a', 'दो किलो के छियानवे रुपये हुए', {
    operation: 'multiply',
    quantities: [qty(2, 'kg', 'दो किलो'), rate()],
    ...stated(96, 'छियानवे')
  })
  assert.deepEqual(equations(start(first)), ['2 × 48 = 96'])
})

test('one-kilo prices and counts have the corresponding money interpretation', () => {
  const direct = claim('direct', 'तीन गुना अड़तालीस', {
    operation: 'multiply',
    scope: 'final',
    quantities: [qty(3, 'scalar', 'तीन'), qty(48, 'rate', 'अड़तालीस')]
  })
  assert.equal(start(direct).ready, true)
  const twice = { ...doubled(), quantities: [qty(2, 'scalar', 'डबल', 'implied'), rate()] }
  assert.equal(start(twice, added(144)).ready, true)
  const three = claim('three', '48 तीन बार जोड़ा', {
    operation: 'add',
    scope: 'final',
    quantities: Array.from({ length: 3 }, () => qty(48, 'rate', '48'))
  })
  assert.equal(start(three).ready, true)
  const sets = claim('sets', '2 किलो 96', {
    operation: 'multiply',
    quantities: [qty(2, 'kg', '2'), qty(48, 'money', '', 'lesson')],
    ...stated(96)
  })
  assert.equal(start(sets, added(144, 'sets')).ready, true)
})
test('an intermediate amount is distinguished from a final price', () => {
  const subtotal = { ...answer('estimate', 96), scope: 'intermediate' }
  assert.match(start(subtotal).prompt, /96.*कैसे मिले/)
  assert.equal(turn(start(subtotal), doubled(), added(144)).ready, true)
})

test('partial products covering the lesson may be combined in interleaved order', () => {
  const one = claim('p', '2 किलो पर 40 रुपये वाला हिस्सा', {
    operation: 'multiply',
    quantities: [qty(2, 'kg', '2'), qty(40, 'rate', '40')]
  })
  const two = claim('q', 'एक किलो के 48 भी मिला दिये', { operation: 'add', quantities: [ref(80, 'p'), money(48)] })
  const three = claim('r', '2 किलो का 8 रुपये वाला हिस्सा', {
    operation: 'multiply',
    quantities: [qty(2, 'kg', '2'), qty(8, 'rate', '8')]
  })
  const four = claim('end', 'आखिर में उसे पहले वाली रकम में जोड़ दिया', {
    operation: 'add',
    quantities: [ref(128, 'q'), ref(16, 'r')],
    scope: 'final'
  })
  assert.equal(start(one, two, three, four).ready, true)
})

test('a later calculation can cite the same spoken weight from an earlier clause', () => {
  const weight = qty(3, 'kg', 'तीन किलो')
  const first = claim('c1', 'तीन किलो पचास के भाव से डेढ़ सौ', {
    operation: 'multiply', quantities: [weight, qty(50, 'rate', 'पचास के भाव')], ...stated(150, 'डेढ़ सौ')
  })
  const gap = claim('c2', 'हर किलो दो रुपये सस्ता है, इसलिए कुल छह', {
    operation: 'multiply', quantities: [weight, qty(2, 'rate', 'हर किलो दो रुपये सस्ता')], ...stated(6, 'कुल छह')
  })
  const last = claim('c3', 'कुल छह घटाए', {
    operation: 'subtract', quantities: [ref(150, 'c1'), ref(6, 'c2')], scope: 'final'
  })
  const text = 'तीन किलो पचास के भाव से डेढ़ सौ, हर किलो दो रुपये सस्ता है, इसलिए कुल छह घटाए।'
  const state = gradeTurn(createSession(), text, { claims: [first, gap, last] })
  assert.equal(state.ready, true)
  assert.deepEqual(equations(state), ['3 × 50 = 150', '3 × 2 = 6', '150 − 6 = 144'])

  for (const unsupported of [qty(3, 'money', 'तीन किलो'), qty(150, 'money', 'डेढ़ सौ')]) {
    const changed = { ...gap, quantities: [unsupported, gap.quantities[1]] }
    assert.throws(() => gradeTurn(createSession(), text, { claims: [first, changed, last] }), /spoken quantity lacks evidence/)
  }
})

test('a single spoken rupee amount is a stated answer even when returned as a quantity', () => {
  for (const [value, words] of [[144, 'एक सौ चवालीस'], [90, 'नब्बे']]) {
    const amount = claim('answer', words + ' रुपये', {
      kind: 'answer', scope: 'final', quantities: [money(value, words)]
    })
    for (const extracted of [amount, {...amount, ...stated(value, words)}]) {
      assert.equal(start(extracted).prompt, 'कैसे किया?')
      const session = start(extracted, doubled(), added())
      assert.equal(session.ready, value === 144)
      assert.deepEqual(equations(session), ['2 × 48 = 96', value === 144 ? '96 + 48 = 144' : '96 + 48 = ?'])
      if (value === 90) {
        assert.equal(session.prompt, '96 में 48 जोड़ने पर कितना होता है?')
        assert.equal(session.steps[1].statedResult, 90)
      }
    }
  }
})

test('conflicting, invented, or multiple answer quantities cannot become a stated answer', () => {
  const base = claim('a', '90 या 144 रुपये', {kind:'answer', scope:'final', quantities:[money(90)]})
  for (const invalid of [
    base,
    {...base, ...stated(144)},
    {...base, quantities:[money(90), money(144)]},
    {...base, quote:'90 रुपये', quantities:[qty(90, 'money', '90', 'implied')]},
    {...base, quote:'90 रुपये', quantities:[ref(90, 'prior')]},
    {...base, quote:'90 रुपये', quantities:[qty(90, 'kg', '90')]},
    {...base, quote:'90 रुपये', quantities:[money(144, '90')]},
  ]) assert.throws(() => start(invalid), /answer amount/)
})


function repeated(quote, amount, count, result = {}) {
  return claim('repeat', quote, { operation: 'repeat_add', scope: 'final', quantities: [amount, count], ...result })
}

test('compact repeated addition checks the exact stated total and preserves the correction', () => {
  for (const [value, words] of [[144, 'एक सौ चवालीस'], [134, 'एक सौ चौंतीस']]) {
    const quote = 'मैंने अड़तालीस को तीन बार जोड़ा तो ' + words + ' आए।'
    for (const countEvidence of ['तीन बार', 'तीन']) {
      const extraction = repeated(quote, money(48, 'अड़तालीस'), qty(3, 'scalar', countEvidence), stated(value, words))
      const state = start(extraction)
      assert.equal(state.ready, value === 144)
      assert.equal(state.steps[0].statedResult, value)
      assert.equal(state.steps[0].quote, quote)
      assert.equal(state.claims[0].operation, 'add')
      assert.deepEqual(state.claims[0].quantities.map(q => q.value), [48, 48, 48])
      assert.equal(extraction.operation, 'repeat_add')
      if (value === 134) {
        assert.deepEqual(equations(state), ['48 + 48 + 48 = ?'])
        assert.equal(state.prompt, 'अड़तालीस तीन बार जोड़ें तो कितना होगा?')
        const fixed = turn(state, answer('repair', 144))
        assert.equal(fixed.steps[0].correctionQuote, '144')
        assert.equal(fixed.steps[0].quote, quote)
        assert.deepEqual(equations(fixed), ['48 + 48 + 48 = 144'])
        assert.equal(fixed.ready, true)
      }
    }
  }
})

test('a compact repetition may have a different count, amount or language', () => {
  const item = repeated('I added twelve four times and got 40', money(12, 'twelve'), qty(4, 'scalar', 'four times'), stated(40))
  const state = start(item)
  assert.deepEqual(equations(state), ['12 + 12 + 12 + 12 = ?'])
  assert.equal(state.steps[0].expectedResult, 48)
  assert.equal(state.steps[0].statedResult, 40)
  assert.equal(state.ready, false)
  assert.match(state.prompt, /12 \+ 12 \+ 12 \+ 12/)
  const hindi = start(repeated('48 तीन दफ़ा जोड़े', money(48), qty(3, 'scalar', 'तीन दफ़ा')))
  assert.equal(hindi.ready, true)
  const afterVerb = start(repeated('48 जोड़े और ऐसा किया तीन बार', money(48), qty(3, 'scalar', 'तीन')))
  assert.equal(afterVerb.ready, true)
})

test('a compact repetition cannot borrow, guess or exceed its count', () => {
  const base = repeated('48 तीन बार जोड़ा', money(48), qty(3, 'scalar', 'तीन'))
  for (const invalid of [
    {...base, quantities:[money(48)]},
    {...base, quantities:[qty(3,'scalar','तीन'), money(48)]},
    {...base, quantities:[money(48), qty(3,'scalar','तीन','implied')]},
    {...base, quantities:[money(48), qty(3,'kg','तीन')]},
    {...base, quantities:[money(48), qty(2,'scalar','तीन')]},
    {...base, quantities:[money(48), qty(3,'scalar','बार')]},
    {...base, quantities:[money(48), ref(3,'earlier','scalar')]},
    {...base, quote:'48 और तीन जोड़े'},
    {...base, quote:'48 दो या तीन बार जोड़ा'},
    {...base, quote:'48 तीन बार या चार बार जोड़ा'},
    {...base, quote:'48 कुल 17 बार जोड़ा',quantities:[money(48),qty(17,'scalar','17 बार')]},
    {...base, quote:'48 कुल 1.5 बार जोड़ा',quantities:[money(48),qty(1.5,'scalar','1.5 बार')]},
    {...base, ambiguity:'कितनी बार?'}
  ]) {
    assert.equal(validateClaimEnvelope({claims:[invalid]}, invalid.quote), false, invalid.quote)
    assert.throws(() => start(invalid), /Invalid interpretation/)
  }
  const referenced = {...base, quantities: [ref(48, 'nonexistent'), base.quantities[1]]}
  assert.throws(() => start(referenced), /missing referenced calculation/)
})

test('ordinary addition and subtraction never expand upon seeing a count', () => {
  for (const [operation, symbol] of [['add', '+'], ['subtract', '−']]) {
    const normal = claim('c', '48 और 3 का हिसाब', {operation, quantities:[money(48),money(3)]})
    const [step] = start(normal).steps
    assert.deepEqual(step.operands,[48,3])
    assert.match(step.equation, new RegExp(symbol === '+' ? '\\+' : symbol))
  }
})

test('validation diagnostics are static and distinguish quote and evidence errors', () => {
  const text = 'मैंने 48 तीन बार जोड़ा तो 134 आए'
  const c = repeated(text, money(48), qty(3, 'scalar', 'तीन बार'), stated(134))
  const inspect = input => claimEnvelopeProblem({claims:[input]}, text)
  assert.equal(inspect(c), null)
  assert.match(inspect({...c, quote:'अलग कथन'}), /Claim quote must be a verbatim/)
  assert.match(inspect({...c, statedResult:null}), /Result quote has no stated result/)
  assert.match(inspect({...c, resultQuote:'नब्बे'}), /verbatim result quote/)
  assert.match(inspect({...c, statedResult:144}), /numeric result must match/)
  assert.match(inspect({...c, quantities:[money(48),qty(3,'scalar','teen baar')]}), /Operand evidence must be verbatim/)
  assert.equal(claimEnvelopeProblem({claims:[{...c, extra:true}]}, text), 'Malformed claim schema.')
})
