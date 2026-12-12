import { paths, journeyPlan, journeyAt, journeyMethod, journeyLabels, formula } from './journeys.js'
import { hindiNumber as say, readNumbers } from './numbers.js'
import { makeLesson, product } from './lesson.js'

export const methods = {
  round: 'पास की दहाई से',
  double: 'डबल करके',
  split: 'दहाई और इकाई अलग करके',
  add: 'बार-बार जोड़कर',
  groups: 'बराबर हिस्सों से'
}

export const allMethods = { ...methods, ...journeyLabels('hi') }

export function approaches(lesson) {
  if (lesson.kind) return paths[lesson.kind].methods
  return Object.keys(methods).filter(id => id !== 'groups' && (lesson.rate % 10 || !['round','split'].includes(id)))
}

export function identifyMethod(steps, lesson) {
  if (lesson.kind) return journeyMethod(lesson, steps)
  const { rate, quantity } = lesson
  const rows = steps.filter(step => step.status === 'verified')
  const maths = rows.map(step => step.equation.split('=')[0].replace(/[()\s]/g, ''))
  const productOf = (a, b) => maths.some(expression => expression.split(/[+−]/)
    .some(term => term === a + '×' + b || term === b + '×' + a))
  const tens = rate - rate % 10
  const up = tens + 10
  if (rate !== tens && productOf(up, quantity)) return 'round'
  if (rate !== tens && (productOf(tens, quantity) || maths.includes(tens + '+' + rate % 10))) return 'split'
  if (quantity > 2 && maths.includes(Array(quantity).fill(rate).join('+'))) return 'add'
  if (productOf(rate, 2) || productOf(rate * (quantity / 2), 2) || maths.includes(rate + '+' + rate) ||
      maths.includes(rate * 2 + '+' + rate)) return 'double'
  if (rate !== tens && maths.includes(up * quantity + '−' + (up - rate) * quantity)) return 'round'
  if (maths.some(eq => eq.includes('+'))) return 'add'
  return 'groups'
}

export function nextQuestions(story, method, level, round) {
  if (story.kind) return {
    guided: journeyAt(story.kind, round, level, 1),
    solo: journeyAt(story.kind, round, level, 2)
  }
  const classic = story.item === 'mangoes' && story.rate === 48 && story.quantity === 3 && !round
  const seed = story.rate + round * 7 + level * 5
  const nearTen = method === 'round'
  const base = classic ? 39 : (2 + seed % (3 + level)) * 10 + (nearTen ? 9 : 2 + seed % 6)
  const guided = makeLesson('practice', base === story.rate ? base + 10 : base, 4)
  const count = method === 'double' ? (level > 0 ? 8 : 4) :
    method === 'add' ? 3 + level : [6, 7, 8][level]
  const ones = classic ? (nearTen ? 9 : 4) : nearTen ? 9 - seed % 2 : 2 + (seed + 3) % 6
  let rate = (classic ? 2 : 1 + (seed + 1) % (4 + level * 2)) * 10 + ones
  while (rate === story.rate || rate === guided.rate) rate = rate >= 90 ? 10 + ones : rate + 10
  const solo = makeLesson('practice', rate, count)
  return { guided, solo }
}

function step(expression, value, prompt, hint) {
  return { expression, value, prompt, hint }
}

// Every prompt has a numeric checkpoint. The next operation stays hidden until that checkpoint is met.
export function planFor(lesson, method, language = 'hi') {
  const en = language === 'en'
  if (lesson.kind) return journeyPlan(lesson, method, language)
  const { rate: n, quantity: q } = lesson
  const total = product(lesson)
  const times = say(q) + ' बार '
  const tens = Math.floor(n / 10) * 10
  if (method === 'round' && n !== tens) {
    const up = tens + 10
    const extra = up - n
    return [
      step(n + ' →', up,
        en ? `What’s the next multiple of ten after ${n}?` : say(n) + ' को बढ़ाकर पास का कौन सा आसान नंबर लें?',
        en ? `Count ten more from ${tens}.` : say(tens) + ' के बाद दस और गिनो।'),
      step(q + ' × ' + up, q * up,
        en ? `What is ${q} times ${up}?` : times + say(up) + ' कितने हुए?',
        en ? `Multiply ${up / 10} by ${q}, then put a zero at the end.` : say(up / 10) + ' को ' + say(q) + ' से गुणा करके आखिर में एक शून्य लगाओ।'),
      step(q + ' × ' + extra, q * extra,
        en ? `We counted ${extra} extra in each group. How many extra did we count altogether?` : 'हर बार ' + say(extra) + ' ज़्यादा गिने। कुल कितने ज़्यादा हुए?',
        en ? `Add ${q} lots of ${extra}.` : say(extra) + ' को ' + say(q) + ' बार जोड़कर देखो।'),
      step(q * up + ' − ' + q * extra, total,
        en ? 'Take away the extra amount. How much is left?' : 'अब जो ज़्यादा गिने थे वो हटा दो। कितने बचे?',
        en ? `Subtract ${q * extra} from ${q * up}.` : say(q * up) + ' में से ' + say(q * extra) + ' घटाओ।')
    ]
  }
  if (method === 'split' && n !== tens) {
    const ones = n - tens
    return [
      step(q + ' × ' + tens, q * tens,
        en ? `Split ${n} into ${tens} and ${ones}. What is ${q} times ${tens}?` : say(n) + ' को ' + say(tens) + ' और ' + say(ones) + ' में बाँट लो। ' + times + say(tens) + ' कितने हुए?',
        en ? `Multiply ${tens / 10} by ${q}, then put a zero at the end.` : say(tens / 10) + ' का पहाड़ा बोलकर आखिर में एक शून्य लगाओ।'),
      step(q + ' × ' + ones, q * ones,
        en ? `Now what is ${q} times ${ones}?` : 'अब ' + times + say(ones) + ' कितने हुए?',
        en ? `Add ${q} lots of ${ones}.` : say(ones) + ' को ' + say(q) + ' बार जोड़ो।'),
      step(q * tens + ' + ' + q * ones, total,
        en ? 'What do you get when you add the two parts?' : 'दोनों को मिलाओ तो कितना हुआ?',
        en ? `Add ${q * tens} and ${q * ones}.` : say(q * tens) + ' में ' + say(q * ones) + ' जोड़कर देखो।')
    ]
  }
  const plan = []
  let groups = 1
  while (groups < q) {
    const double = method === 'double' && groups * 2 <= q
    const part = double ? groups * n : n
    const subtotal = n * groups
    const question = double
      ? (en ? `What is double ${subtotal}?` : say(subtotal) + ' का डबल कितना हुआ?')
      : (en ? `Add ${n} to ${subtotal}. What do you get?` : say(subtotal) + ' में ' + say(n) + ' और जोड़ो। कितने हुए?')
    const hint = double
      ? (en ? `Add ${subtotal} to itself.` : say(subtotal) + ' को उसी में एक बार और जोड़ो।')
      : (en ? 'Add the tens first, then the ones.' : 'पहले दहाइयाँ जोड़ो, फिर इकाइयाँ।')
    plan.push(step(subtotal + ' + ' + part, subtotal + part, question, hint))
    groups += double ? groups : 1
  }
  return plan
}

export function coachingStart(lesson, method, previous) {
  return { method, plan: planFor(lesson, method), index: 0, mode: previous ? 'intro' : 'step', rows: [] }
}

export function coachPrompt(lesson, coach, previous, language) {
  const { method, index, mode } = coach
  const en = language === 'en'
  if (!mode && !en && coach.prompt) return coach.prompt
  const current = (en ? planFor(lesson, method, language) : coach.plan)[index]
  if (!current) {
    const value = product(lesson)
    return en ? `Yes, it’s ${value}. You’ve finished all the steps!` : 'हाँ, ' + say(value) + ' हुए। तुमने सारे कदम पूरे कर लिए।'
  }
  if (mode === 'hint' || coach.wrong != null) return current.hint + ' ' + current.prompt
  if (mode === 'number') return (en ? 'Just give the answer for this step. ' : 'बस इस कदम का जवाब बोलो। ') + current.prompt
  if (mode !== 'intro' || !previous) return current.prompt
  if (lesson.kind) {
    const title = journeyLabels(language)[method]
    const maths = spokenEquation(formula(lesson), language)
    return en ? maths + '. Use your method again. ' + title + '. ' + current.prompt :
      maths + '। पहले वाला तरीका आज़माओ। ' + title + '। ' + current.prompt
  }
  const old = previous.lesson.rate
  const rounded = previous.equations.flatMap(eq => eq.split('=')[0].match(/\d+/g) || []).map(Number)
    .find(value => value > old && value % 10 === 0 && value - old < 10)
  const intro = en ? {
    round: rounded ? `Last time you rounded ${old} up to ${rounded}.` : 'Last time you started with an easier number.',
    double: 'You doubled last time. Try that again.',
    split: `Last time you split ${old} into tens and ones.`,
    add: 'You used repeated addition last time. Try that again.',
    groups: 'Let’s add equal groups this time.'
  } : {
    round: rounded ? 'तुमने ' + say(old) + ' की जगह ' + say(rounded) + ' लिए थे।' : 'पिछली बार तुमने पहले एक आसान दाम लिया था।',
    double: 'तुमने पिछली बार डबल करके हिसाब लगाया था। यहाँ भी वैसे ही करो।',
    split: 'तुमने ' + say(old) + ' को तोड़कर हिसाब किया था।',
    add: 'तुमने पहले बार-बार जोड़ा था। यहाँ भी वैसे ही करो।',
    groups: 'इस बार बराबर हिस्से जोड़कर देखते हैं।'
  }
  const question = en ? `${lesson.quantity} times ${lesson.rate}. ` : say(lesson.quantity) + ' गुणा ' + say(lesson.rate) + '। '
  return question + intro[method] + ' ' + current.prompt
}

export function coachReply(coach, text, language) {
  const current = coach.plan[coach.index]
  const numbers = readNumbers(text, language)
  if (!numbers.length) return { ...coach, wrong: null, mode: 'number' }
  const value = numbers.at(-1).value
  if (numbers.length > 1 && !/नहीं|मतलब|nahi|sorry/iu.test(text)) {
    const operands = readNumbers(current.expression).map(n => n.value)
    const parts = numbers.slice(0, -1)
    if (parts.length > operands.length || parts.some(n => !operands.includes(n.value))) return null
    if (/[=+*×÷−/\-]/u.test(text)) {
      const lhs = text.split('=')[0].replace(/\s/g, '').replaceAll('*', '×').replaceAll('-', '−').replaceAll('/', '÷')
      if (!text.includes('=') || lhs !== current.expression.replace(/\s/g, '')) return null
    }
  }
  if (value !== current.value) return { ...coach, wrong: value, mode: 'hint' }
  const index = coach.index + 1
  const equation = current.expression + (current.expression.endsWith('→') ? ' ' : ' = ') + value
  const rows = [...coach.rows, { quote: text, equation }]
  return { ...coach, index, rows, mode: 'step', wrong: null }
}

export function voiceCommand(text) {
  const phrase = text.toLowerCase().replace(/[?।.!]/gu, '').trim()
  for (const [id, label] of Object.entries(journeyLabels('en'))) {
    if (phrase === label.toLowerCase() || phrase === allMethods[id]) return id
  }
  if (/^(teach me |use )?(doubling|double)$/.test(phrase)) return 'double'
  if (/^(teach me |use )?repeated addition$/.test(phrase)) return 'add'
  if (/^(teach me |use )?(splitting|split tens and ones)$/.test(phrase)) return 'split'
  if (/^(teach me |use )?(rounding|round up to the next ten)$/.test(phrase)) return 'round'
  if (/^(give me a hint|i need a hint|get a hint)$/.test(phrase)) return 'hint'
  if (/^(डबल|double)( करके| से)?( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'double'
  if (/^(बार-बार )?जोड़कर( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'add'
  if (/^(तोड़कर|अलग करके|दहाई और इकाई अलग करके)( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'split'
  if (/^(राउंड करके|पास की दहाई से)( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'round'
  if (/^(फिर से( सुनाओ| बताओ| बोलो| सुनें)?|दोबारा( बोलो| सुनाओ| बताओ)?|repeat( please)?|phir se( batao)?|repeat karo)$/u.test(phrase)) return 'repeat'
  if (/^(मुझे |थोड़ा |एक |please )?(हिंट|हिन्ट|मदद|इशारा|hint|help|समझ नहीं आया|नहीं पता|पता नहीं|कैसे करूँ|कैसे करूं|samajh nahi aaya|समझाओ)( दो| करो| चाहिए| do| please| me)?$/u.test(phrase)) return 'hint'
  if (/^(अगला( सवाल)?|आगे( चलो| बढ़ो)?|समझ (गया|गई|आ गया)|हाँ|चलो|one more question|next( question)?|aage|agla( sawal)?|एक और( सवाल)?|शुरू( करो)?|हो गया|haan|yes|done)$/u.test(phrase)) return 'next'
  if (/^(सवाल( फिर से)? सुनाओ|(repeat the |original )?question|सवाल दोहराओ|मूल सवाल)$/u.test(phrase)) return 'question'
  if (/^(दूसरा तरीका|दूसरे तरीके से|तरीका बदलो|another way|try another way)$/u.test(phrase)) return 'change'
}

export function spokenEquation(equation, language = 'hi') {
  equation = equation.replace(/−\s*\((\d+) \+ (\d+)\)/g, language === 'en' ? 'minus the sum of $1 and $2' : 'में से $1 और $2 का जोड़ घटाओ')
  if (language === 'en') return equation.replaceAll('×', ' times ').replaceAll('÷', ' divided by ')
    .replaceAll('−', ' minus ').replaceAll('+', ' plus ').replaceAll('=', ' equals ')
    .replaceAll('→', ' rounded up to ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  return equation.replace(/\d+/g, value => say(Number(value)))
    .replaceAll('×', 'गुणा').replaceAll('÷', 'भाग').replaceAll('−', 'घटा')
    .replaceAll('+', 'जोड़').replaceAll('=', 'बराबर').replaceAll('→', 'की जगह').replace(/[()]/g, ' ')
}
