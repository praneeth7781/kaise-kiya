import { openingQuestion, lessonContext as lesson, claimEnvelopeProblem } from './claimSchema.js'
import { readNumbers } from './numbers.js'

export { openingQuestion }
const charge = lesson.rate * lesson.kilograms
const operators = { add: '+', subtract: '−', multiply: '×', divide: '÷' }
const same = (left, right) => Math.abs(left - right) < 1e-8
const number = (value) => (Number.isFinite(value) ? String(Number(value.toFixed(6))) : '?')

export function createSession() {
  return {
    prompt: openingQuestion,
    steps: [],
    claims: [],
    history: [],
    lastUtterance: '',
    ready: false,
    pending: null,
    answer: null
  }
}

export function lessonContext(session) {
  const recent = session.steps.slice(-24)
  const focus = session.steps.find(step => step.id === session.pending?.id)
  if (focus && !recent.includes(focus)) recent.unshift(focus)
  return {
    lesson,
    steps: recent.map((step) => {
      const claim = session.claims.find((record) => record.id === step.id)
      return {
        id: step.id,
        quote: step.quote,
        correctionQuote: step.correctionQuote || null,
        meaning: claim.meaning,
        operation: claim.operation,
        quantities: claim.quantities,
        statedResult: step.statedResult,
        computedResult: step.expectedResult,
        scope: claim.scope,
        status: step.status
      }
    }),
    pending: session.pending && { ...session.pending, prompt: session.prompt },
    answer: session.answer
  }
}

function requireClaim(condition, reason) {
  if (!condition) throw new Error('Invalid interpretation: ' + reason)
}
function includesValue(text, value) {
  return readNumbers(text).some((item) => same(item.value, value))
}
function normalizeAnswer(claim) {
  if (claim.kind !== 'answer' || !claim.quantities.length) return claim
  const [amount] = claim.quantities
  requireClaim(
    claim.operation === null && claim.quantities.length === 1 && amount.unit === 'money' &&
    amount.source === 'spoken' && claim.quote.includes(amount.evidence) && includesValue(amount.evidence, amount.value) &&
    readNumbers(claim.quote).every(n => same(n.value, amount.value)) &&
    (claim.statedResult === null || same(claim.statedResult, amount.value)),
    'ambiguous or unsupported answer amount'
  )
  return {...claim, quantities: [], statedResult: amount.value, resultQuote: claim.resultQuote ?? amount.evidence}
}
function checkEvidence(envelope, transcript) {
  const problem = claimEnvelopeProblem(envelope, transcript)
  requireClaim(problem === null, problem)
  const claims = envelope.claims.map(normalizeAnswer)
  const evidenceSpans = []
  const earlierOperands = []
  for (const claim of claims) {
    const covered = new Set()
    const start = transcript.indexOf(claim.quote)
    evidenceSpans.push({ start, end: start + claim.quote.length, covered })
    if (claim.kind === 'calculation') {
      requireClaim(
        claim.quantities.some((q) => q.source !== 'lesson') ||
          claim.quantities.every((q) => includesValue(claim.quote, q.value)),
        'no operand supported by child or prior step'
      )
      const numericOnly = readNumbers(claim.quote).reduceRight(
        (text, n) => text.slice(0, n.start) + ' ' + text.slice(n.end),
        claim.quote
      )
      requireClaim(
        readNumbers(claim.quote).length > 1 || !/^([\s\p{P}₹]|रुपये|रुपए|रुपया|rupees?|rs)*$/iu.test(numericOnly),
        'a bare amount contains no operation'
      )
    }
    if (claim.statedResult !== null) covered.add(claim.statedResult)
    if (claim.kind === 'answer')
      requireClaim(claim.statedResult !== null && !claim.operation && !claim.quantities.length, 'invalid answer')
    if (claim.kind === 'unclear') {
      for (const n of readNumbers(claim.quote)) covered.add(n.value)
    }
    for (const q of claim.quantities) {
      requireClaim(Number.isFinite(q.value) && Math.abs(q.value) <= 1000000, 'quantity out of range')
      if (q.source === 'spoken') {
        const local = claim.quote.includes(q.evidence)
        const alreadyGrounded = earlierOperands.some(previous =>
          previous.start < start && previous.unit === q.unit && same(previous.value, q.value) &&
          previous.quote.includes(q.evidence) &&
          (previous.evidence.includes(q.evidence) || q.evidence.includes(previous.evidence))
        )
        requireClaim(
          (local || alreadyGrounded) && includesValue(q.evidence, q.value),
          'spoken quantity lacks evidence'
        )
        if (local) earlierOperands.push({start, quote: claim.quote, evidence: q.evidence, unit: q.unit, value: q.value})
      } else if (q.source === 'lesson') {
        requireClaim(
          (q.value === lesson.rate && ['rate', 'money'].includes(q.unit)) ||
            (q.value === lesson.kilograms && ['kg', 'scalar'].includes(q.unit)),
          'quantity absent from lesson'
        )
      } else if (q.source === 'implied') {
        requireClaim(
          claim.quote.includes(q.evidence) &&
            ([1, 2, 3, lesson.rate].includes(q.value) || includesValue(q.evidence, q.value)),
          'unsupported implicit quantity'
        )
      }
      covered.add(q.value)
    }
  }
  requireClaim(
    readNumbers(transcript).every(
      (n) =>
        n.value <= 3 || evidenceSpans.some((s) => n.start >= s.start && n.end <= s.end && s.covered.has(n.value))
    ),
    'unaccounted spoken number'
  )
  return claims
}

function calculate(op, values) {
  if (values.length < 2 || values.some((v) => !Number.isFinite(v))) return null
  const f = {
    add: (a, b) => a + b,
    subtract: (a, b) => a - b,
    multiply: (a, b) => a * b,
    divide: (a, b) => a / b
  }[op]
  if (!f) return null
  const result = values.reduce(f)
  return Number.isFinite(result) ? result : null
}

// A monetary amount can be traced to a rate and a quantity of mangoes.
// Equal rates combine weights; equal weights combine parts of the price.
function rectangles(rate, kg, adjusted = false) {
  return [{ rate, kg, adjusted }]
}
function unique(shapes) {
  const result = new Map()
  for (const shape of shapes) {
    if (!Number.isFinite(shape.rate) || !Number.isFinite(shape.kg)) continue
    const key = number(shape.rate) + '/' + number(shape.kg)
    if (!result.has(key) || shape.adjusted) result.set(key, shape)
  }
  return [...result.values()].slice(0, 64)
}
// Partial products can be added in any order, including interleaved price and weight splits.
function regroup(pieces) {
  const seen = new Set()
  function merge(parts) {
    if (parts.length === 1) return parts
    const key = parts
      .map((p) => number(p.rate) + '/' + number(p.kg))
      .sort()
      .join(',')
    if (seen.has(key) || seen.size >= 256) return []
    seen.add(key)
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        const a = parts[i],
          b = parts[j],
          alternatives = []
        if (same(Math.abs(a.rate), Math.abs(b.rate)))
          alternatives.push(...rectangles(Math.abs(a.rate), Math.sign(a.rate) * a.kg + Math.sign(b.rate) * b.kg))
        if (same(a.kg, b.kg)) alternatives.push(...rectangles(a.rate + b.rate, a.kg))
        for (const joined of alternatives) {
          const rest = parts.filter((_, index) => index !== i && index !== j)
          const solution = merge([...rest, joined])
          if (solution.some((shape) => same(shape.rate, lesson.rate) && same(shape.kg, lesson.kilograms)))
            return solution
        }
      }
    return []
  }
  return pieces.length <= 12 ? merge(pieces) : []
}
function combine(left, right, op) {
  const value = calculate(op, [left.value, right.value])
  const plain = (unit, anchored = false) => ({ value, unit, anchored, shapes: [] })
  if (value === null) return plain(null)
  if (op === 'add' || op === 'subtract') {
    const priceOrMoney = (q) => ['rate', 'money'].includes(q.unit)
    const canAddPrices = priceOrMoney(left) && priceOrMoney(right)
    if (left.unit !== right.unit && !canAddPrices) return plain(null)
    if (!canAddPrices) return plain(left.unit, left.anchored || right.anchored)
    const shapes = []
    for (const a of left.shapes)
      for (const b of right.shapes) {
        const adjusted = a.adjusted && b.adjusted
        if (same(a.rate, b.rate)) shapes.push(...rectangles(a.rate, calculate(op, [a.kg, b.kg]), adjusted))
        if (same(a.kg, b.kg)) shapes.push(...rectangles(calculate(op, [a.rate, b.rate]), a.kg, adjusted))
      }
    const leftParts = left.parts || left.shapes.slice(0, 1)
    const rightParts = right.parts || right.shapes.slice(0, 1)
    const parts =
      leftParts.length && rightParts.length
        ? [...leftParts, ...rightParts.map((p) => ({ ...p, rate: op === 'subtract' ? -p.rate : p.rate }))]
        : []
    if (parts.length > 2 && same(value, charge)) shapes.push(...regroup(parts))
    return {
      ...plain(left.unit === 'rate' && right.unit === 'rate' ? 'rate' : 'money', left.anchored || right.anchored),
      shapes: unique(shapes),
      parts
    }
  }
  if (op === 'multiply') {
    const rate = [left, right].find(
      (q) =>
        q.unit === 'rate' || (q.unit === 'money' && q.shapes.some((s) => same(s.kg, 1) && same(s.rate, q.value)))
    )
    const weight = [left, right].find((q) => q.unit === 'kg')
    if (rate && weight)
      return { ...plain('money'), shapes: rectangles(rate.value, weight.value, rate.anchored && weight.anchored) }
    if (left.unit === 'scalar') return scale(right, left.value, value)
    if (right.unit === 'scalar') return scale(left, right.value, value)
  } else if (op === 'divide') {
    if (right.unit === 'scalar') return scale(left, 1 / right.value, value)
    if (left.unit === right.unit) return plain('scalar')
    if (left.unit === 'money' && right.unit === 'kg') return plain('rate', left.shapes.length > 0)
    if (left.unit === 'money' && right.unit === 'rate') return plain('kg', left.shapes.length > 0)
  }
  return plain(null)
}
function scale(q, factor, value) {
  const shapes = q.shapes.flatMap((s) => [
    ...rectangles(s.rate, s.kg * factor, s.adjusted),
    ...rectangles(s.rate * factor, s.kg, s.adjusted)
  ])
  return { unit: q.unit, value, anchored: q.anchored, shapes: unique(shapes) }
}
function literal(q) {
  const anchored =
    (q.unit === 'rate' && q.value === lesson.rate) || (q.unit === 'kg' && q.value === lesson.kilograms)
  const shapes = q.unit === 'rate' || (q.unit === 'money' && q.value === lesson.rate) ? rectangles(q.value, 1) : []
  return { value: q.value, unit: q.unit, anchored, shapes }
}

function evaluate(records) {
  const rows = new Map()
  const calculations = records.filter((record) => record.kind === 'calculation')
  const known = new Map()
  // A later explanation can establish the origin of a previously quoted amount.
  for (let pass = 0; pass <= calculations.length; pass++) {
    let changed = false
    for (const record of calculations) {
      const inputs = record.quantities.map((q) => {
        if (q.source === 'step') {
          const previous = rows.get(q.ref)
          requireClaim(previous, 'unknown or forward step reference')
          const value = previous.statedResult ?? previous.expectedResult
          const unit = q.unit === 'money' && previous.proof.shapes.length ? 'money' : previous.proof.unit
          return {
            ...previous.proof,
            unit,
            value,
            parts: same(value, previous.expectedResult) ? previous.proof.parts : [],
            shapes: same(value, previous.expectedResult) ? previous.proof.shapes : []
          }
        }
        const result = literal(q)
        if (result.unit === 'money' && !result.shapes.length) {
          result.shapes = [...(known.get(number(q.value)) || new Map()).values()]
            .filter((item) => !item.origins.has(record.id))
            .map((item) => item.shape)
        }
        return result
      })
      const values = inputs.map((q) => q.value)
      const expectedResult = calculate(record.operation, values)
      const proof = inputs.reduce((a, b) => combine(a, b, record.operation))
      const wrong =
        record.statedResult !== null && (expectedResult === null || !same(expectedResult, record.statedResult))
      const equation =
        values.map(number).join(' ' + operators[record.operation] + ' ') +
        ' = ' +
        (wrong || expectedResult === null ? '?' : number(expectedResult))
      const row = {
        id: record.id,
        quote: record.originalQuote || record.quote,
        correctionQuote: record.correctionQuote,
        equation,
        statedResult: record.statedResult,
        expectedResult,
        operands: values,
        proof,
        inputs,
        status: wrong ? 'error' : 'ok'
      }
      rows.set(record.id, row)
      if (!wrong && ['rate', 'money'].includes(proof.unit) && proof.shapes.length && expectedResult !== null) {
        const key = number(expectedResult)
        if (!known.has(key)) known.set(key, new Map())
        const entries = known.get(key)
        for (const shape of proof.shapes) {
          const keyShape = number(shape.rate) + '/' + number(shape.kg)
          if (entries.has(keyShape)) continue
          entries.set(keyShape, {
            shape,
            origins: new Set([
              record.id,
              ...record.quantities.filter((q) => q.source === 'step').map((q) => q.ref)
            ])
          })
          changed = true
        }
      }
    }
    if (!changed) break
  }
  return [...rows.values()]
}

function ask(session, type, id, prompt) {
  session.pending = { type, id }
  session.ready = false
  session.prompt = prompt
  return session
}
function question(record, step) {
  const values = step.operands
  const expression = values.map(number).join(' ' + operators[record.operation] + ' ')
  if (record.operation === 'add') {
    if (values.length === 2) return `${number(values[0])} में ${number(values[1])} जोड़ने पर कितना होता है?`
    if (values.every((v) => v === lesson.rate) && values.length === 3) return 'अड़तालीस तीन बार जोड़ें तो कितना होगा?'
  }
  if (record.operation === 'multiply') {
    if (values.includes(48) && values.includes(2)) return 'अड़तालीस को डबल करें तो कितना होगा?'
    if (values.includes(3) && values.includes(2)) return 'एक किलो पर दो रुपये कम हुए। तीन किलो पर कितने कम होंगे?'
    if (values.includes(3) && values.includes(50)) return 'पचास के हिसाब से तीन किलो के कितने रुपये होंगे?'
    if (values.includes(3) && values.includes(48)) return 'तीन गुना अड़तालीस कितना होगा?'
  }
  if (record.operation === 'subtract' && values[0] === 150 && values[1] === 6)
    return 'डेढ़ सौ में से छह घटाएँ तो कितना होगा?'
  return expression + ' कितना होगा?'
}
function markError(step) {
  step.status = 'error'
  step.equation = step.equation.split(' = ')[0] + ' = ?'
}
function complete(step) {
  return (
    step.expectedResult !== null &&
    same(step.expectedResult, charge) &&
    step.proof.shapes.some(
      (shape) => (same(shape.kg, lesson.kilograms) && same(shape.rate, lesson.rate)) || shape.adjusted
    )
  )
}
function review(session) {
  const rows = evaluate(session.claims)
  session.steps = rows
  const recordFor = (row) => session.claims.find((c) => c.id === row.id)
  const answers = session.claims.filter((c) => c.kind === 'answer' && c.scope !== 'intermediate')
  const unresolved = session.claims.filter((c) => c.ambiguity || c.kind === 'unclear')
  const answer = answers.find((c) => !same(c.statedResult, charge)) || answers.at(-1)
  session.answer = answer
    ? { id: answer.id, value: answer.statedResult, quote: answer.correctionQuote ?? answer.quote }
    : null
  const inferredFinal = rows.findLast((s) => complete(s)) || rows.findLast((s) => recordFor(s).scope === 'final')
  const askUnclear = (claim) =>
    ask(session, 'clarify', claim.id, '“' + claim.quote + '” वाले कदम में किस संख्या की बात कर रहे हो?')
  for (const step of rows) {
    const record = recordFor(step)
    const earlier = unresolved.find((c) => session.claims.indexOf(c) < session.claims.indexOf(record))
    if (earlier) return askUnclear(earlier)
    const [first, second] = step.inputs
    if (
      record.operation === 'subtract' &&
      step.operands.length >= 2 &&
      step.operands.every((v) => v === lesson.rate || v === 0) &&
      step.expectedResult <= 0
    ) {
      markError(step)
      const repeatedAmount = step.operands.length === lesson.kilograms &&
        record.quantities.every(q => q.evidence === record.quantities[0].evidence) &&
        readNumbers(record.quote).filter(n => n.value === lesson.rate).length === 1
      if ((record.ambiguity || repeatedAmount) && step.operands.every(value => value === lesson.rate)) {
        step.equation = '? − ' + step.operands.map(number).join(' − ') + ' = ?'
        step.expectedResult = null
      }
      return ask(session, 'operation', step.id, 'तीन किलो की कीमत के लिए अड़तालीस तीन बार जोड़ेंगे या घटाएँगे?')
    }
    if (record.operation === 'subtract' && first?.shapes && second?.unit === 'money') {
      const estimate = first.shapes.find((s) => same(s.kg, lesson.kilograms) && s.rate > lesson.rate)
      if (estimate && !second.shapes.some((s) => same(s.kg, lesson.kilograms)) && second.shapes.length === 0) {
        const gap = estimate.rate - lesson.rate
        if (!same(second.value, gap * estimate.kg)) {
          markError(step)
          return ask(
            session,
            'discount',
            step.id,
            gap === 2
              ? 'एक किलो पर दो रुपये कम हुए। तीन किलो पर कितने कम होंगे?'
              : `एक किलो पर ${number(gap)} रुपये कम हुए। तीन किलो पर कितने कम होंगे?`
          )
        }
        if (step.status !== 'error')
          return ask(
            session,
            'origin',
            step.id,
            second.value === 6 ? 'ये छह कहाँ से आए?' : `ये ${number(second.value)} रुपये कहाँ से आए?`
          )
      }
    }
    if (record.ambiguity) return askUnclear(record)
    if (step.status === 'error') return ask(session, 'result', step.id, question(record, step))
    if (!step.proof.unit) {
      markError(step)
      return ask(session, 'meaning', step.id, 'इस कदम में कौन सी रकम या कितने किलो लिए?')
    }
  }
  if (inferredFinal && answer && !same(answer.statedResult, inferredFinal.expectedResult)) {
    markError(inferredFinal)
    inferredFinal.statedResult = answer.statedResult
    inferredFinal.answerQuote = answer.quote
    return ask(session, 'total', inferredFinal.id, question(recordFor(inferredFinal), inferredFinal))
  }
  if (unresolved.length) return askUnclear(unresolved[0])
  const finished = rows.findLast(complete)
  if (finished) {
    const disconnected = rows.find(
      (row) =>
        row !== finished &&
        !complete(row) &&
        !rows.some(
          (other) =>
            other !== row &&
            (recordFor(other).quantities.some((q) => q.ref === row.id) ||
              other.inputs.some((input) => input.unit === row.proof.unit && same(input.value, row.expectedResult)))
        )
    )
    if (disconnected)
      return ask(session, 'meaning', disconnected.id, 'इस कदम का इस्तेमाल तीन किलो की कीमत में कहाँ किया?')
    const unfinishedFinal = rows.find((s) => recordFor(s).scope === 'final' && !complete(s))
    if (unfinishedFinal) return ask(session, 'meaning', unfinishedFinal.id, 'इस कदम से तीन किलो की कीमत कैसे मिली?')
    session.pending = null
    session.ready = true
    const rounded =
      recordFor(finished).operation === 'subtract' &&
      finished.operands[0] === 150 &&
      finished.operands[1] === 6 &&
      finished.inputs[1].shapes.some((x) => x.kg === 3 && x.rate === 2)
    session.prompt = rounded
      ? 'तुमने पचास के भाव से गिना, फिर हर किलो के दो रुपये कम किए। तीन किलो के 144 रुपये हुए!'
      : 'तुमने कहा “' + finished.quote + '”। तीन किलो के 144 रुपये हुए!'
    return session
  }
  const intermediate = session.claims.findLast((c) => c.kind === 'answer' && c.scope === 'intermediate')
  if (!rows.length && !answer && intermediate)
    return ask(session, 'next', intermediate.id, `ये ${number(intermediate.statedResult)} रुपये कैसे मिले?`)
  if (!rows.length && answer) return ask(session, 'method', answer.id, 'कैसे किया?')
  const last = rows.at(-1)
  if (last?.proof.shapes.some((s) => s.rate === lesson.rate && s.kg === 2)) {
    return ask(session, 'next', last.id, 'दो किलो के 96 रुपये हुए। तीन किलो तक कैसे पहुँचोगे?')
  }
  if (last?.expectedResult === charge || (last && recordFor(last).scope === 'final')) {
    return ask(session, 'meaning', last.id, 'इस कदम को एक किलो के भाव और तीन किलो से कैसे जोड़ोगे?')
  }
  return ask(session, 'next', last?.id || null, 'फिर तीन किलो की पूरी कीमत कैसे निकाली?')
}

function resolveId(id, aliases) {
  return aliases.get(id) ?? id
}
function applyCorrection(session, correction, targetId) {
  const target = session.claims.find((c) => c.id === targetId)
  requireClaim(target, 'unknown correction target')
  const operation = correction.operation ?? target.operation
  const quantities = correction.quantities.length ? correction.quantities : target.quantities
  const revisesOperation = correction.operation !== null || correction.quantities.length > 0
  requireClaim(!operation || quantities.length >= 2, 'incomplete corrected operation')
  requireClaim(revisesOperation || correction.statedResult !== null, 'empty correction')
  Object.assign(target, {
    operation,
    quantities,
    statedResult: correction.statedResult ?? (revisesOperation ? target.statedResult : null),
    resultQuote: correction.resultQuote ?? target.resultQuote,
    correctionQuote: correction.quote,
    originalQuote: target.originalQuote ?? target.quote,
    kind: operation ? 'calculation' : 'answer',
    scope: correction.scope === 'unknown' ? target.scope : correction.scope,
    ambiguity: correction.ambiguity
  })
}

export function gradeTurn(state, transcript, envelope) {
  requireClaim(typeof transcript === 'string' && transcript.trim(), 'empty transcript')
  const claims = checkEvidence(envelope, transcript)
  const session = {
    ...state,
    claims: state.claims.map(claim => ({ ...claim })),
    history: [...state.history, transcript],
    lastUtterance: transcript,
    ready: false
  }
  const aliases = new Map(claims.map((c) => [c.id, `t${session.history.length}-${c.id}`]))
  const received = []
  for (const input of claims) {
    const claim = {
      ...input,
      id: aliases.get(input.id),
      quantities: input.quantities.map((q) => ({ ...q, ref: q.ref ? resolveId(q.ref, aliases) : null }))
    }
    for (const q of claim.quantities.filter((q) => q.source === 'step')) {
      const index = session.claims.findIndex((c) => c.id === q.ref && c.kind === 'calculation')
      requireClaim(index !== -1, 'missing referenced calculation')
      const source = evaluate(session.claims.slice(0, index + 1)).find((s) => s.id === q.ref)
      requireClaim(same(q.value, source.statedResult ?? source.expectedResult), 'referenced value differs')
      if (claim.operation === 'repeat_add') {
        requireClaim(source.proof.unit === 'money' || (source.proof.unit === 'rate' && source.proof.shapes.length > 0),
          'repeated amount must reference a price or a monetary subtotal')
      }
    }
    if (claim.operation === 'repeat_add') {
      const [amount, count] = claim.quantities
      claim.operation = 'add'
      claim.quantities = Array.from({length: count.value}, () => ({...amount}))
    }
    const replyToResult =
      claim.kind === 'answer' &&
      claims.length === 1 &&
      ['result', 'total', 'discount'].includes(state.pending?.type)
    if (claim.kind === 'correction' || replyToResult) {
      const previousAnswer =
        session.claims.find((c) => c.id === state.answer?.id) ||
        session.claims.findLast((c) => c.kind === 'answer' && c.scope !== 'intermediate')
      let target = claim.target === 'answer' ? previousAnswer?.id : resolveId(claim.target, aliases)
      target ??= state.pending?.id ?? received.at(-1)?.id
      if (
        target === state.pending?.id &&
        state.pending?.type === 'total' &&
        !claim.operation &&
        !claim.quantities.length
      )
        target = previousAnswer?.id || target
      if (
        target === state.pending?.id &&
        state.pending?.type === 'discount' &&
        !claim.operation &&
        !claim.quantities.length
      ) {
        const record = session.claims.find((c) => c.id === target)
        const original = state.steps.find((s) => s.id === target)
        const delta = (original.operands[0] - charge) / lesson.kilograms
        const qty = {
          value: claim.statedResult,
          unit: 'money',
          source: 'spoken',
          evidence: claim.resultQuote,
          ref: null
        }
        const established = state.steps.some(
          (s) =>
            s.expectedResult === claim.statedResult &&
            s.proof.shapes.some((shape) => same(shape.kg, lesson.kilograms) && same(shape.rate, delta))
        )
        if (!established)
          session.claims.splice(session.claims.indexOf(record), 0, {
            ...claim,
            kind: 'calculation',
            scope: 'intermediate',
            operation: 'multiply',
            quantities: [
              { value: lesson.kilograms, unit: 'kg', source: 'lesson', evidence: '', ref: null },
              { value: delta, unit: 'rate', source: 'implied', evidence: state.prompt, ref: null }
            ]
          })
        applyCorrection(
          session,
          { ...claim, operation: 'subtract', quantities: [record.quantities[0], qty], statedResult: null },
          target
        )
      } else applyCorrection(session, claim, target)
      aliases.set(input.id, target)
    } else {
      session.claims.push(claim)
    }
    received.push(claim)
  }
  return review(session)
}
