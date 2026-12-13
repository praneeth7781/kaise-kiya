import { translator } from './languages.js'
import { calculate } from '../server/calculator.js'
import { formula, paths, journeyPlan } from './journeys.js'
import { spokenEquation } from './coaching.js'
import { readLine } from './notation.js'
import { product } from './lesson.js'
import { readNumbers, hindiNumber as say } from './numbers.js'

function shortNumber(text, numbers) {
  if (numbers.length !== 1) return null
  const [{ start, end, value }] = numbers
  const other = (text.slice(0, start) + ' ' + text.slice(end)).trim()
  const words = other.split(/[\s।.!?₹]+/u).filter(Boolean)
  return words.every(word => /^(రూపాయలు|రూపాయలే|వచ్చాయి|వచ్చింది|అవుతుంది|మొత్తం|నా|జవాబు|సమాధానం|रुपये|रुपए|हुए|हुआ|है|आए|आया|जवाब|मेरे|हिसाब|से|मेरा|my|the|answer|is|rupees|rs|hai|hue)$/iu.test(word)) ? value : null
}

function checkedRow(id, quote, expression, statedResult) {
  const proof = calculate(expression)
  const correct = statedResult === null || statedResult === proof.result
  return {
    id, quote, meaning: 'तुम्हारा हिसाब',
    equation: proof.expression + ' = ' + (correct ? proof.result : '?'),
    statedResult, expectedResult: proof.result, status: correct ? 'verified' : 'error',
    correctionQuote: null, answerQuote: null
  }
}

function expressionRows(text, line, n, q) {
  if (!/^[\d+×−]+(?:=\d+)?$/.test(line)) return null
  const [expr, result] = line.split('=')
  const up = Math.ceil(n / 10) * 10
  const tens = Math.floor(n / 10) * 10
  const expressions = [
    n + '×' + q, q + '×' + n, Array(q).fill(n).join('+'),
    q + '×' + up + '−' + q + '×' + (up - n),
    up + '×' + q + '−' + (up - n) + '×' + q,
    q + '×' + tens + '+' + q + '×' + (n - tens),
    tens + '×' + q + '+' + (n - tens) + '×' + q
  ]
  if (!expressions.includes(expr)) return null
  return [checkedRow('expression', text, expr, result === undefined ? null : Number(result))]
}

// Fast paths require an operation cue and all of its operands in order. Ambiguous turns go to the tutor.
function spokenRows(text, numbers, n, q) {
  if (/కాదు|లేదు|వద్దు|తప్పు|బదులు|లేదా|బహుశా|కాకుండా|नहीं|नही|गलत|शायद|या फिर|बदले|nahi|rather|instead|wrong|plus|\b(?:not|never|didn['’]t|maybe|or)\b|[?=+×÷−]/iu.test(text)) return null
  const values = numbers.map(number => number.value)
  const [first, second, third, fourth] = values
  const add = /కలిప|కూడగా|జోడిం|जोड़|जोड़|जोड|jod|add/iu
  const double = /రెట్టింపు|డబుల్|डबल|दुगु?न|दोगुना|double/iu
  const subtract = /తీసేశ|తీసివే|తగ్గిం|తీసాన|घटा|घटाय|कम किए|minus|subtract/iu
  const splitAt = index => numbers[index].start
  function afterDouble(fallback) {
    const end = numbers[1].end
    const connector = text.slice(end, splitAt(2)).search(/తర్వాత|తరువాత|మళ్లీ|फिर|\b(?:phir|then|(?:and\s+)?(?:i\s+)?add(?:ed)?)\b/iu)
    return connector < 0 ? fallback : end + connector
  }
  if (q === 4 && values.length === 3 && first === n && second === n * 2 &&
      double.test(text.slice(0, splitAt(1))) && double.test(text.slice(splitAt(1), splitAt(2))) &&
      !add.test(text) && !subtract.test(text)) {
    const cut = afterDouble(numbers[1].end)
    return [
      checkedRow('double', text.slice(0, cut).trim(), n + ' × 2', second),
      checkedRow('twice', text.slice(cut).trim(), second + ' × 2', third)
    ]
  }
  if (q === 3 && (values.length === 3 || values.length === 4) &&
      first === n && second === n * 2 && third === n &&
      double.test(text.slice(0, splitAt(1))) && add.test(text.slice(numbers[1].end)) && !subtract.test(text)) {
    const cut = afterDouble(splitAt(2))
    return [
      checkedRow('double', text.slice(0, cut).trim(), n + ' × 2', second),
      checkedRow('more', text.slice(cut), second + ' + ' + n, fourth ?? null)
    ]
  }
  if (values.length === 3 && first === n && second === q && /సార్లు|बार|\btimes\b/i.test(text) && add.test(text) &&
      !double.test(text) && !subtract.test(text)) {
    return [checkedRow('repeat', text, Array(q).fill(n).join(' + '), third)]
  }
  const offset = first === q ? 1 : 0
  const [base, subtotal, perUnit, correction, total] = values.slice(offset)
  if ((values.length - offset === 4 || values.length - offset === 5) &&
      base > n && base % 10 === 0 && base <= 100 && subtotal === q * base && perUnit === base - n &&
      correction === perUnit * q && /ప్రతి|हर|एक किलो|per |each /iu.test(text) &&
      subtract.test(text.slice(splitAt(offset + 3))) && !add.test(text)) {
    const middle = text.slice(0, splitAt(offset + 2))
    const cut = Math.max(middle.lastIndexOf('ప్రతి'), middle.lastIndexOf('हर'), middle.lastIndexOf('एक किलो'), middle.lastIndexOf('per '), middle.lastIndexOf('each '))
    if (cut < numbers[offset + 1].end) return null
    const last = splitAt(offset + 3)
    const connector = text.slice(cut, last).match(/(?:అందుకే|కాబట్టి|అందువల్ల|इसलिए|तो|फिर|so|then)\s*(?:कुल\s*)?$/iu)
    const adjustment = connector ? cut + connector.index : last
    return [
      checkedRow('estimate', text.slice(0, cut).trim(), q + ' × ' + base, subtotal),
      checkedRow('extra', text.slice(cut, adjustment).trim(), q + ' × ' + perUnit, null),
      checkedRow('correct', text.slice(adjustment), subtotal + ' − ' + correction, total ?? null)
    ]
  }
  return null
}

function journeyTurn(lesson, text, session, language, bare) {
  const clean = s => s.replace(/\s/g, '')
  const lines = text.split(/\s*(?:[;,।\n]|\bthen\b|फिर|తర్వాత|తరువాత)\s*/i).filter(Boolean)
  const parts = lines.map(line => readLine(line, language).split('='))
  const previous = session.steps
  const prior = previous.at(-1)
  if (previous.length && !session.journeyMethod) return null
  const repair = prior?.status === 'error'
  if (repair && bare !== null) parts.splice(0, parts.length, [clean(prior.equation.split('=')[0]), String(bare)])
  if (!parts.length || parts.some(p => p.length !== 2 || !/^\d+$/.test(p[1]))) return null
  const direct = clean(formula(lesson))
  const complete = (steps, method, final) => {
    const last = steps.at(-1)
    const ready = final && last.status === 'verified'
    const checked = { ...session, history: [...session.history, text], lastUtterance: text, ready, steps,
      localChecks: true, showHint: false, awaitingMethod: false, journeyMethod: method,
      answer: final ? { quote: text, value: last.statedResult } : null }
    return { ...checked, prompt: localFeedback(lesson, checked, 'hi') }
  }
  if (!previous.length && parts.length === 1 && parts[0][0] === direct && lesson.kind !== 'sweets' && lesson.item !== 'practice') {
    return complete([checkedRow('expression', text, direct, Number(parts[0][1]))], null, true)
  }
  for (const method of paths[lesson.kind].methods) {
    const plan = journeyPlan(lesson, method)
    const resume = session.journeyMethod === method && clean(plan[0].expression) !== parts[0][0]
    const steps = resume ? previous.slice(0, previous.length - Number(repair)) : []
    if (steps.length + parts.length > plan.length ||
        !parts.every(([expr],i) => clean(plan[steps.length + i].expression) === expr)) continue
    for (const [i,[expr,value]] of parts.entries()) {
      const row = checkedRow('line' + steps.length, lines[i], expr, Number(value))
      if (repair && prior.id === row.id) {
        row.quote = prior.quote
        row.correctionQuote = text
      }
      steps.push(row)
      if (row.status === 'error') break
    }
    return complete(steps, method, steps.length === plan.length)
  }
  return null
}

export function localTurn(lesson, text, session, language) {
  if (session.hearing) return null
  const numbers = readNumbers(text, language)
  if (!numbers.length) return null
  const bare = shortNumber(text, numbers)
  if (lesson.kind) {
    const journey = journeyTurn(lesson, text, session, language, bare)
    if (journey) return journey
  }
  const prior = session.steps.at(-1)
  if (bare !== null && prior?.status === 'error' && session.localChecks &&
      !session.journeyMethod && prior.expectedResult === product(lesson) && session.steps.slice(0, -1).every(row => row.status === 'verified')) {
    const row = checkedRow(prior.id, prior.quote, prior.equation.split('=')[0], bare)
    const ready = row.status === 'verified'
    const corrected = {
      ...session, ready, showHint: false,
      answer: { quote: text, value: bare }, lastUtterance: text, history: [...session.history, text],
      steps: [...session.steps.slice(0, -1), { ...row, correctionQuote: text }]
    }
    return { ...corrected, prompt: localFeedback(lesson, corrected, 'hi') }
  }
  if (session.steps.length || (session.history.length && !session.awaitingMethod)) return null
  const next = { ...session, history: [...session.history, text], lastUtterance: text, awaitingMethod: true }
  if (bare !== null) return { ...next, answer: { quote: text, value: bare }, prompt: 'ये कैसे निकाला?', promptEn: 'How did you work that out?', promptTe: 'జవాబు ఎలా వచ్చింది?' }
  const { rate: n, quantity: q } = lesson
  const line = readLine(text, language)
  const [lhs, result] = line.split('=')
  const direct = lesson.kind ? (lesson.kind === 'sweets' || lesson.item === 'practice') && lhs === formula(lesson).replace(/ /g, '') :
    lhs === n + '×' + q || lhs === q + '×' + n
  if (direct && line.split('=').length <= 2 && (result == null || /^\d+$/.test(result))) {
    const answer = result == null ? session.answer : { quote: text, value: Number(result) }
    return { ...next, answer, prompt: 'ये कैसे निकाला? अपना तरीका बताओ।', promptEn: 'How did you work that out? Tell me your steps.', promptTe: 'లెక్క ఎలా చేశావు? ఒక్కో దశ చెప్పు.' }
  }
  if (lesson.kind) return null
  const steps = expressionRows(text, line, n, q) || spokenRows(text, numbers, n, q)
  if (!steps) return null
  const last = steps.at(-1)
  const value = last.statedResult
  if (last.expectedResult !== product(lesson)) return null
  if (session.answer && (session.answer.value !== product(lesson) || (value !== null && value !== session.answer.value))) return null
  if (value === null && !session.answer && (lesson.item === 'practice' || steps.length === 1)) {
    return { ...next, prompt: 'इस हिसाब से कुल कितने हुए?', promptEn: 'What total did you get using that calculation?', promptTe: 'ఈ లెక్క ప్రకారం మొత్తం ఎంత వచ్చింది?' }
  }
  const ready = steps.every(row => row.status === 'verified')
  const checked = { ...next, ready, steps, localChecks: true, awaitingMethod: false,
    answer: value === null ? session.answer : { quote: text, value } }
  return { ...checked, prompt: localFeedback(lesson, checked, 'hi') }
}

export function localFeedback(lesson, { ready, steps }, language) {
  const t = translator(language)
  const last = steps.at(-1)
  const n = lesson.rate
  if (!ready) {
    if (last.status === 'verified') return t('यहाँ तक सही है। फिर क्या किया?', 'That step works. What did you do next?', 'ఇక్కడి వరకు సరైనదే. తర్వాత ఏం చేశావు?')
    if (last.id === 'more') return t(say(2 * n) + ' में ' + say(n) + ' और जोड़ो। कितने हुए?', `Add ${n} to ${2 * n}. What do you get?`, `${2 * n}కి ${n} కలిపితే ఎంత?`)
    const expression = last.equation.split('=')[0].trim()
    const words = spokenEquation(expression, language)
    return t('इस कदम को फिर से देखो। ' + words + ' कितना होगा?', 'Check that step. What is ' + words + '?', `ఆ దశను మళ్లీ చూడు. ${words} ఎంత?`)
  }
  if (last.correctionQuote) return t('हाँ, अब हिसाब सही है।', 'Yes, that’s right now.', 'అవును, ఇప్పుడు సరిపోయింది.')
  if (last.id === 'correct') {
    const extra = steps[1].expectedResult
    const money = lesson.item !== 'practice'
    return t(say(extra) + (money ? ' रुपये' : '') + ' ज़्यादा गिन लिए थे, तो वो घटा दिए।',
      `You counted ${extra}${money ? ' rupees' : ''} too much, so you subtracted it.`,
      `${extra}${money ? ' రూపాయలు' : ''} ఎక్కువ లెక్కించి, ఆ తర్వాత అంతే తీసేశావు.`)
  }
  if (last.id === 'more') return t('तुमने पहले डबल किया, फिर एक बार और जोड़ दिया।',
    'You doubled the number, then added it once more.',
    'ముందు రెట్టింపు చేశావు. తర్వాత ఆ సంఖ్యను ఇంకోసారి కలిపావు.')
  if (last.id === 'twice') return t('तुमने दो बार डबल किया, तो चार बार जोड़ने जितना हुआ।',
    'Doubling twice gives you four equal groups.',
    'రెండుసార్లు రెట్టింపు చేస్తే నాలుగు సమాన గుంపులు వస్తాయి.')
  return t('हाँ, ऐसे ' + say(product(lesson)) + ' हुए।', `Yes, that gives you ${product(lesson)}.`, `అవును, మొత్తం ${product(lesson)} వచ్చింది.`)
}
