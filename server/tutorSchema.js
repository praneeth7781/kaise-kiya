import { isLanguage, languages } from '../src/languages.js'
import { validLesson, product, isStep, isAnswer } from '../src/lesson.js'
import { calculate } from './calculator.js'
import { audioTags, deliveries, supportTags } from '../src/audioTags.js'

const text = { type: 'string' }
const nullableText = { type: ['string', 'null'] }
const nullableNumber = { type: ['number', 'null'] }
const record = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false
})
const step = record({
  id: text,
  quote: text,
  meaning: text,
  correctionQuote: nullableText,
  expression: text,
  statedResult: nullableNumber,
  statedResultQuote: nullableText,
  status: { type: 'string', enum: ['verified', 'error', 'unclear', 'retracted'] },
  answerQuote: nullableText
})
export const tutorSchema = record({
  prompt: text,
  audioTag: { ...nullableText, enum: [...audioTags, null] },
  ready: { type: 'boolean' },
  finalStepId: nullableText,
  targetExpression: nullableText,
  answerRevisionQuote: nullableText,
  steps: { type: 'array', items: step },
  answer: { anyOf: [record({ quote: text, value: { type: 'number' } }), { type: 'null' }] }
})

export function schemaFor(language) {
  if (!language) return tutorSchema
  const others = Object.keys(languages).filter(code => code !== language)
  return record({ ...tutorSchema.properties, translations: record(Object.fromEntries(others.map(code => [code, text]))) })
}

export const scripts = {
  hi: value => /[अ-ह]/u.test(value) && !/\p{Script=Telugu}/u.test(value),
  te: value => /[అ-హ]/u.test(value) && !/\p{Script=Devanagari}/u.test(value),
  en: value => /[a-z]/i.test(value) && !/[\p{Script=Devanagari}\p{Script=Telugu}]/u.test(value)
}

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const only = (value, keys) => object(value) && Object.keys(value).every((key) => keys.includes(key))
const short = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max
const same = (a, b) => a !== null && b !== null && Math.abs(a - b) < 1e-8

export function validTutorRequest(body) {
  if (
    !only(body, ['context', 'transcript', 'voiceMode', 'wantAudio', 'language']) ||
    (Object.hasOwn(body, 'language') && !isLanguage(body.language)) ||
    !short(body.transcript, 4000) ||
    (Object.hasOwn(body, 'voiceMode') && !['openai', 'device'].includes(body.voiceMode)) ||
    (Object.hasOwn(body, 'wantAudio') && typeof body.wantAudio !== 'boolean')
  )
    return false
  const c = body.context
  return (
    only(c, ['lesson', 'steps', 'answer', 'prompt', 'history']) &&
    validLesson(c.lesson) &&
    short(c.prompt, 1200) &&
    isAnswer(c.answer) &&
    Array.isArray(c.steps) &&
    c.steps.length <= 32 &&
    c.steps.every(isStep) &&
    new Set(c.steps.map((s) => s.id)).size === c.steps.length &&
    Array.isArray(c.history) &&
    c.history.length <= 8 &&
    c.history.every((s) => short(s, 4000)) &&
    c.history.join('').length <= 10000
  )
}

function matches(value, schema) {
  if (schema.anyOf) return schema.anyOf.some((s) => matches(value, s))
  if (schema.enum && !schema.enum.includes(value)) return false
  if (value === null) return schema.type === 'null' || (Array.isArray(schema.type) && schema.type.includes('null'))
  if (schema.type === 'object')
    return (
      only(value, schema.required) &&
      schema.required.every((k) => Object.hasOwn(value, k) && matches(value[k], schema.properties[k]))
    )
  if (schema.type === 'array') return Array.isArray(value) && value.every((v) => matches(v, schema.items))
  return [schema.type].flat().includes(typeof value) && (typeof value !== 'number' || Number.isFinite(value))
}
function requireTurn(ok, message) {
  if (!ok) throw new Error(message)
}

function groundedQuotes(transcript, context) {
  const sources = [
    transcript,
    ...context.history,
    ...context.steps.flatMap((s) => [s.quote, s.correctionQuote, s.answerQuote]),
    context.answer?.quote
  ].filter((s) => typeof s === 'string')
  return (quote) => short(quote, 4000) && sources.some((s) => s.includes(quote))
}

function checkCompletion(result, steps, checks, ids, lesson) {
  if (result.ready) {
    const last = steps.find((s) => s.id === result.finalStepId)
    requireTurn(
      short(result.targetExpression, 200),
      'Check the lesson target separately with calculate before marking ready.'
    )
    const target = checks.get(calculate(result.targetExpression).expression)
    requireTurn(
      target && target.result !== null,
      'Call calculate for the independently interpreted lesson target.'
    )
    requireTurn(
      same(target.result, product(lesson)) &&
        last?.status === 'verified' &&
        same(last.expectedResult, target.result) &&
        steps.every((s) => s.status === 'verified' || s.status === 'retracted') &&
        (!result.answer || same(result.answer.value, target.result)),
      'A completed method needs a calculator-verified total for this problem and no unresolved error.'
    )
    if (lesson.item === 'practice') {
      requireTurn(same(result.answer?.value, product(lesson)) || same(last.statedResult, product(lesson)),
        'For notebook practice ask for the missing final number. Keep the last row unclear until the child gives it.')
    }
  } else {
    requireTurn(/[?？]$/u.test(result.prompt.trim()), 'End with a short question about the first unresolved step. Ask the child to check the relevant operation or explain what is missing.')
    requireTurn(result.targetExpression === null, 'Leave targetExpression null until ready.')
    requireTurn(
      result.finalStepId === null || ids.has(result.finalStepId),
      'The final step ID must identify an existing row.'
    )
  }
}

export function checkedTurn(result, { transcript, context, language }, checks) {
  requireTurn(
    matches(result, schemaFor(language)) &&
      result.steps.length <= 32 &&
      short(result.prompt, 1200) &&
      /\p{L}/u.test(result.prompt),
    'Return only the required tutor snapshot, with at most 32 rows and a short prompt.'
  )
  requireTurn([result.prompt, ...Object.values(result.translations || {})].every(value => !/[\[\]]/.test(value)),
    'Keep brackets out of the prompt and translations. Use only audioTag for delivery.')
  if (language) {
    for (const [code, value] of Object.entries({ [language]: result.prompt, ...result.translations })) {
      requireTurn(short(value, 1200) && scripts[code](value) && (result.ready || /[?？]$/u.test(value.trim())),
        `Write the short ${code} reply in its own script. End with a question when unfinished.`)
    }
  }
  const grounded = groundedQuotes(transcript, context)
  const ids = new Set()
  const steps = result.steps.map((row, index) => {
    requireTurn(short(row.id, 64) && !ids.has(row.id), 'Each step needs one unique stable ID.')
    ids.add(row.id)
    requireTurn(short(row.meaning, 500), 'Keep the meaning of the step short and specific.')
    for (const field of ['quote', 'correctionQuote', 'answerQuote']) {
      if (field !== 'quote' && row[field] === null) continue
      requireTurn(grounded(row[field]),
        `steps[${index}].${field} changed the child's words. Copy one continuous passage directly from the original turn, keeping every vowel, spelling and punctuation mark. A longer exact clause is fine.`)
    }
    const previous = context.steps.find((s) => s.id === row.id)
    if (previous) {
      requireTurn(row.quote === previous.quote, 'Keep the original quote under its existing step ID.')
      if (previous.correctionQuote !== row.correctionQuote)
        requireTurn(
          row.correctionQuote && transcript.includes(row.correctionQuote),
          'Keep the child’s correction with the original quote unless they revise it in this turn.'
        )
    }
    if (row.status === 'retracted') {
      const alreadyWithdrawn = previous?.status === 'retracted' && row.correctionQuote === previous.correctionQuote
      requireTurn(
        previous &&
          previous.statedResult === row.statedResult &&
          (alreadyWithdrawn || (row.correctionQuote && transcript.includes(row.correctionQuote))),
        'Only withdraw an earlier step, retaining its original amount and the child’s exact retraction.'
      )
    }
    if (row.statedResult === null)
      requireTurn(row.statedResultQuote === null, 'Keep an unspoken result and its evidence null.')
    else {
      requireTurn(
        short(row.statedResultQuote, 4000) &&
          [row.quote, row.answerQuote, row.correctionQuote].some((q) => q?.includes(row.statedResultQuote)),
        'A stated result needs its exact words from that step, answer, or correction.'
      )
      const literal = row.statedResultQuote.trim().replace(/[०-९]/g, (c) => String('०१२३४५६७८९'.indexOf(c)))
      if (/^-?\d+(?:\.\d+)?$/.test(literal))
        requireTurn(same(Number(literal), row.statedResult), 'Keep the number the child explicitly stated.')
    }
    const unknown = row.expression.trim() === '?'
    let proof
    if (unknown) {
      requireTurn(row.status !== 'verified', 'An unknown operation cannot be verified.')
      proof = { expression: '?', result: null }
    } else {
      const key = calculate(row.expression).expression
      proof = checks.get(key)
      requireTurn(
        proof,
        'Call calculate for every notebook equation, including earlier ones, before returning the snapshot.'
      )
    }
    if (row.status === 'verified') {
      requireTurn(
        proof.result !== null && (row.statedResult === null || same(proof.result, row.statedResult)),
        'The child’s uncorrected stated result differs from the calculator. Keep it visible and ask for a correction.'
      )
    }
    const equation = proof.expression + ' = ' + (row.status === 'verified' ? proof.result : '?')
    const publicStep = {
      id: row.id,
      quote: row.quote,
      meaning: row.meaning,
      correctionQuote: row.correctionQuote,
      equation,
      statedResult: row.statedResult,
      expectedResult: proof.result,
      status: row.status,
      answerQuote: row.answerQuote
    }
    requireTurn(isStep(publicStep), 'Each notebook step needs a short meaning and valid data.')
    if (
      previous?.status === 'verified' &&
      (equation !== previous.equation || row.statedResult !== previous.statedResult)
    ) {
      requireTurn(
        row.correctionQuote && transcript.includes(row.correctionQuote),
        'Retain earlier verified work unless the child corrects it.'
      )
    }
    if (
      previous?.status === 'error' &&
      row.status === 'verified' &&
      previous.statedResult !== null &&
      !same(previous.statedResult, proof.result)
    ) {
      const corrected = [row.correctionQuote, row.answerQuote].some(
        (q) => q && transcript.includes(q) && q.includes(row.statedResultQuote)
      )
      requireTurn(
        row.statedResult !== null && corrected,
        'Resolving a stated arithmetic error requires the child’s corrected result in this turn.'
      )
    }
    return publicStep
  })
  const retained = steps.filter((row) => context.steps.some((previous) => previous.id === row.id))
  requireTurn(
    retained.length === context.steps.length && retained.every((row, i) => row.id === context.steps[i].id),
    'Preserve all earlier notebook rows in order with stable IDs.'
  )
  requireTurn(
    isAnswer(result.answer) && (!result.answer || grounded(result.answer.quote)),
    'Quote the child’s spoken answer verbatim.'
  )
  if (result.answerRevisionQuote !== null) {
    requireTurn(
      context.answer && short(result.answerRevisionQuote, 4000) && transcript.includes(result.answerRevisionQuote),
      'Any revision of a prior standalone answer must quote the child in the current turn.'
    )
  }
  if (context.answer && !result.answer) {
    const reassigned = steps.some(
      (row) =>
        row.statedResult === context.answer.value &&
        row.answerQuote === context.answer.quote &&
        (transcript.includes(row.quote) || (row.correctionQuote && transcript.includes(row.correctionQuote)))
    )
    requireTurn(
      reassigned || result.answerRevisionQuote,
      'Keep the earlier final answer, unless the child explicitly withdraws it or clarifies its use as a subtotal.'
    )
  } else if (context.answer && result.answer.value !== context.answer.value) {
    requireTurn(transcript.includes(result.answer.quote), 'Quote the new answer from the current turn.')
  }
  checkCompletion(result, steps, checks, ids, context.lesson)
  const choices = result.ready ? audioTags : steps.some(s => s.status === 'error') ? supportTags : deliveries.question
  const audioTag = choices.includes(result.audioTag) ? result.audioTag : null
  return { prompt: result.prompt, ...(audioTag && { audioTag }), ...(language && {
    translations: result.translations,
    alternatePrompt: result.translations[language === 'en' ? 'hi' : 'en']
  }),
    ready: result.ready, steps, answer: result.answer }
}
