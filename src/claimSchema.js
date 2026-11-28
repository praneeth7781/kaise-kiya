import { readNumbers } from './numbers.js'

export const openingQuestion = 'आम अड़तालीस रुपये किलो हैं। तीन किलो आम के कितने रुपये होंगे?'
export const lessonContext = Object.freeze({ rate: 48, kilograms: 3, currency: 'INR', item: 'mangoes', question: openingQuestion })

const string = { type: 'string' }
const number = { type: 'number' }
const optionalString = { type: ['string', 'null'] }
const optionalNumber = { type: ['number', 'null'] }
const choice = (...values) => ({ type: values.includes(null) ? ['string', 'null'] : 'string', enum: values })
const record = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const list = items => ({ type: 'array', items })

export const maxClaimQuantities = 16

const quantity = record({
  value: number,
  unit: choice('kg', 'rate', 'money', 'scalar'),
  source: choice('spoken', 'lesson', 'implied', 'step'),
  evidence: string,
  ref: optionalString,
})

const claim = record({
  id: string,
  kind: choice('calculation', 'answer', 'correction', 'unclear'),
  quote: string,
  meaning: string,
  operation: choice('add', 'repeat_add', 'subtract', 'multiply', 'divide', null),
  quantities: list(quantity),
  statedResult: optionalNumber,
  resultQuote: optionalString,
  scope: choice('intermediate', 'final', 'unknown'),
  target: optionalString,
  ambiguity: optionalString,
})

export const claimSchema = record({ claims: list(claim) })

function matches(value, schema) {
  if (schema.enum && !schema.enum.includes(value)) return false
  if (value === null) return Array.isArray(schema.type) && schema.type.includes('null')
  if (schema.type === 'array') return Array.isArray(value) && value.every(item => matches(item, schema.items))
  if (schema.type === 'object') {
    return typeof value === 'object' && !Array.isArray(value)
      && Object.keys(value).length === schema.required.length
      && schema.required.every(key => Object.hasOwn(value, key) && matches(value[key], schema.properties[key]))
  }
  const types = Array.isArray(schema.type) ? schema.type : [schema.type]
  return types.includes(typeof value) && (typeof value !== 'number' || Number.isFinite(value))
}

const repetitionMarker = /^\s*[-–]?\s*(?:बार|दफा|दफे|मर्तबा|मरतबा|times?|baar|bar|dafa|dafaa|martaba)(?![\p{L}\p{M}\p{N}])/iu

function hasCountPhrase(quote, count) {
  const numbers = readNumbers(count.evidence)
  if (numbers.length !== 1 || numbers[0].value !== count.value) return false
  const evidence = numbers[0]
  return readNumbers(quote).some(n => {
    const start = n.start - evidence.start
    if (n.value !== count.value || n.raw !== evidence.raw || start < 0 ||
        quote.slice(start, start + count.evidence.length) !== count.evidence) return false
    const tail = quote.slice(n.end).normalize('NFD').replace(/\u093c/g, '')
    const marker = repetitionMarker.exec(tail)
    if (!marker) return false
    const left = quote.slice(0, n.start)
    const right = tail.slice(marker[0].length)
    return !/(?<![\p{L}\p{M}\p{N}])(?:या|or)\s*$/iu.test(left) && !/^\s*(?:या|or)\s/iu.test(right)
  })
}

function repeatProblem(item) {
  if (!['calculation', 'correction'].includes(item.kind) || item.ambiguity !== null)
    return 'Repeated addition must be an unambiguous calculation or correction.'
  const [amount, count] = item.quantities
  if (item.quantities.length !== 2 || amount.unit !== 'money' || amount.source === 'implied')
    return 'Repeated addition requires one grounded money amount followed by a spoken scalar count.'
  if (count.unit !== 'scalar' || count.source !== 'spoken' || !Number.isInteger(count.value) ||
      count.value < 2 || count.value > maxClaimQuantities || !hasCountPhrase(item.quote, count))
    return 'Ground the repeat count in a verbatim count phrase with an integer from 2 through 16.'
  return null
}

export function claimEnvelopeProblem(value, transcript) {
  if (typeof transcript !== 'string' || !matches(value, claimSchema)) return 'Malformed claim schema.'
  const { claims } = value
  if (!claims.length || claims.length > 24) return 'Expected between one and 24 claims.'
  if (new Set(claims.map(item => item.id)).size !== claims.length) return 'Duplicate claim identifiers.'
  const grounded = text => Boolean(text?.trim()) && transcript.includes(text)
  for (const item of claims) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(item.id)) return 'Invalid claim identifier.'
    if (!grounded(item.quote)) return 'Claim quote must be a verbatim span of the transcript.'
    if (!item.meaning.trim()) return 'Missing claim meaning.'
    if (item.statedResult === null && item.resultQuote !== null) return 'Result quote has no stated result.'
    if (item.statedResult !== null && (!grounded(item.resultQuote) || !item.quote.includes(item.resultQuote)))
      return 'Stated result needs a verbatim result quote inside its claim quote.'
    if (item.statedResult !== null && !readNumbers(item.resultQuote).some(n => Math.abs(n.value - item.statedResult) < 1e-8))
      return 'The stated numeric result must match a number in its verbatim result quote.'
    if (item.kind === 'calculation' && (item.operation === null || item.quantities.length < 2))
      return 'Calculation needs an operation and its operands.'
    if (item.kind === 'unclear' && !item.ambiguity?.trim()) return 'Unclear claim needs its ambiguity identified.'
    if (item.quantities.length > maxClaimQuantities) return 'Too many quantities in a claim.'
    for (const q of item.quantities) {
      if (q.source === 'step' ? !q.ref : q.ref !== null) return 'Only a step quantity may have a reference, and it must have one.'
      if (['spoken', 'implied'].includes(q.source) && !grounded(q.evidence)) return 'Operand evidence must be verbatim transcript text.'
    }
    if (item.operation === 'repeat_add') {
      const problem = repeatProblem(item)
      if (problem) return problem
    }
  }
  return null
}

export function validateClaimEnvelope(value, transcript) {
  return claimEnvelopeProblem(value, transcript) === null
}
