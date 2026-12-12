import { calculate } from '../server/calculator.js'
import { product } from './lesson.js'
import { readNumbers, hindiNumber as say } from './numbers.js'

function shortNumber(text, numbers) {
  if (numbers.length !== 1) return null
  const [{ start, end, value }] = numbers
  const other = (text.slice(0, start) + ' ' + text.slice(end)).trim()
  const words = other.split(/[\s।.!?₹]+/u).filter(Boolean)
  return words.every(word => /^(रुपये|रुपए|हुए|हुआ|है|आए|आया|जवाब|मेरे|हिसाब|से|मेरा|my|the|answer|is|rupees|rs|hai|hue)$/iu.test(word)) ? value : null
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

function expressionRows(text, n, q) {
  const cleaned = text.replace(/[०-९]/g, c => String('०१२३४५६७८९'.indexOf(c))).replace(/\s/g, '').replace(/[xX*]/g, '×').replaceAll('-', '−')
  if (!/^[\d+×−]+(?:=\d+)?$/.test(cleaned)) return null
  const [expr, result] = cleaned.split('=')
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
  if (/नहीं|नही|गलत|शायद|या फिर|बदले|nahi|rather|instead|wrong|plus|\b(?:not|never|didn['’]t|maybe|or)\b|[?=+×÷−]/iu.test(text)) return null
  const values = numbers.map(number => number.value)
  const [first, second, third, fourth] = values
  const add = /जोड़|जोड़|जोड|jod|add/iu
  const double = /डबल|दुगु?न|दोगुना|double/iu
  const subtract = /घटा|घटाय|कम किए|minus|subtract/iu
  const splitAt = index => numbers[index].start
  function afterDouble(fallback) {
    const end = numbers[1].end
    const connector = text.slice(end, splitAt(2)).search(/फिर|\b(?:phir|then|(?:and\s+)?(?:i\s+)?add(?:ed)?)\b/iu)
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
  if (values.length === 3 && first === n && second === q && /बार|\btimes\b/i.test(text) && add.test(text) &&
      !double.test(text) && !subtract.test(text)) {
    return [checkedRow('repeat', text, Array(q).fill(n).join(' + '), third)]
  }
  const offset = first === q ? 1 : 0
  const [base, subtotal, perUnit, correction, total] = values.slice(offset)
  if ((values.length - offset === 4 || values.length - offset === 5) &&
      base > n && base % 10 === 0 && base <= 100 && subtotal === q * base && perUnit === base - n &&
      correction === perUnit * q && /हर|एक किलो|per |each /iu.test(text) &&
      subtract.test(text.slice(splitAt(offset + 3))) && !add.test(text)) {
    const middle = text.slice(0, splitAt(offset + 2))
    const cut = Math.max(middle.lastIndexOf('हर'), middle.lastIndexOf('एक किलो'), middle.lastIndexOf('per '), middle.lastIndexOf('each '))
    if (cut < numbers[offset + 1].end) return null
    const last = splitAt(offset + 3)
    const connector = text.slice(cut, last).match(/(?:इसलिए|तो|फिर|so|then)\s*(?:कुल\s*)?$/iu)
    const adjustment = connector ? cut + connector.index : last
    return [
      checkedRow('estimate', text.slice(0, cut).trim(), q + ' × ' + base, subtotal),
      checkedRow('extra', text.slice(cut, adjustment).trim(), q + ' × ' + perUnit, null),
      checkedRow('correct', text.slice(adjustment), subtotal + ' − ' + correction, total ?? null)
    ]
  }
  return null
}

export function localTurn(lesson, text, session, language) {
  if (session.hearing) return null
  const numbers = readNumbers(text, language)
  const bare = shortNumber(text, numbers)
  const prior = session.steps.at(-1)
  if (bare !== null && prior?.status === 'error' && session.localChecks &&
      prior.expectedResult === product(lesson) && session.steps.slice(0, -1).every(row => row.status === 'verified')) {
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
  if (bare !== null) return { ...next, answer: { quote: text, value: bare }, prompt: 'ये कैसे निकाला?', promptEn: 'How did you work that out?' }
  const { rate: n, quantity: q } = lesson
  const steps = expressionRows(text, n, q) || spokenRows(text, numbers, n, q)
  if (!steps) return null
  const last = steps.at(-1)
  const value = last.statedResult
  if (last.expectedResult !== product(lesson)) return null
  if (session.answer && (session.answer.value !== product(lesson) || (value !== null && value !== session.answer.value))) return null
  if (lesson.item === 'practice') {
    if (steps.length === 1 && /^\d+ × \d+ =/u.test(last.equation)) {
      return { ...next, answer: value === null ? null : { quote: text, value }, prompt: 'इस गुणा को तुमने मन में कैसे किया?', promptEn: 'How did you multiply those numbers in your head?' }
    }
    if (value === null && !session.answer) return null
  }
  const ready = steps.every(row => row.status === 'verified')
  const checked = { ...next, ready, steps, localChecks: true, awaitingMethod: false,
    answer: value === null ? session.answer : { quote: text, value } }
  return { ...checked, prompt: localFeedback(lesson, checked, 'hi') }
}

export function localFeedback(lesson, { ready, steps }, language) {
  const en = language === 'en'
  const last = steps.at(-1)
  const n = lesson.rate
  if (!ready) {
    if (last.id === 'more') return en ? `Add ${n} to ${2 * n}. What do you get?` :
      say(2 * n) + ' में ' + say(n) + ' और जोड़ो। कितने हुए?'
    return en ? 'Check your last step again. What do you get?' : 'आखिरी कदम फिर से जाँचो। कितना हुआ?'
  }
  if (last.correctionQuote) return en ? 'Yes, that’s right now.' : 'हाँ, अब हिसाब सही है।'
  if (last.id === 'correct') {
    const extra = steps[1].expectedResult
    const money = lesson.item !== 'practice'
    return en ? `You counted ${extra}${money ? ' rupees' : ''} too much, so you subtracted it.` :
      say(extra) + (money ? ' रुपये' : '') + ' ज़्यादा गिन लिए थे, तो वो घटा दिए।'
  }
  if (last.id === 'more') return en ? 'You doubled the number, then added it once more.' : 'तुमने पहले डबल किया, फिर एक बार और जोड़ दिया।'
  if (last.id === 'twice') return en ? 'Doubling twice gives you four equal groups.' : 'तुमने दो बार डबल किया, तो चार बार जोड़ने जितना हुआ।'
  return en ? `Yes, that gives you ${product(lesson)}.` : 'हाँ, ऐसे ' + say(product(lesson)) + ' हुए।'
}
