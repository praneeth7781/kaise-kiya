import { hindiNumber as say, readNumbers } from './numbers.js'
import { makeLesson, product } from './lesson.js'

export const methods = {
  round: 'पास की दहाई से',
  double: 'डबल करके',
  split: 'दहाई और इकाई अलग करके',
  add: 'बार-बार जोड़कर',
  groups: 'बराबर हिस्सों से'
}

export function identifyMethod(steps, { rate, quantity }) {
  const rows = steps.filter(step => step.status === 'verified')
  const maths = rows.map(step => step.equation.split('=')[0].trim())
  const words = rows.map(step => step.correctionQuote || step.quote).join(' ')
  const hasProduct = n => maths.some(expression => {
    const factors = expression.split(/[() +−÷]/u).filter(token => token && token !== '×')
    return factors.includes(String(n)) && factors.includes(String(quantity)) && expression.includes('×')
  })
  const tens = rate - rate % 10
  if (maths.some(expression => expression.includes('−')) ||
      (rate !== tens && hasProduct(tens + 10))) return 'round'
  if (rate !== tens && (hasProduct(tens) || maths.some(eq => eq.includes(tens + ' + ' + rate % 10)))) return 'split'
  if (/डबल|दुगु?न|दोगुना|double|dug[nau]|doguna/iu.test(words) ||
      maths.some(eq => [rate + ' × 2', '2 × ' + rate, rate + ' + ' + rate].includes(eq)) ||
      maths.some(eq => eq === rate * 2 + ' + ' + rate)) return 'double'
  if (maths.some(eq => eq.includes(' + ')) || /बार जोड़|बार जोड़|times add|बार मिल/iu.test(words)) return 'add'
  return 'groups'
}

export function nextQuestions(story, method, level, round) {
  const classic = story.item === 'mangoes' && story.rate === 48 && story.quantity === 3 && !round
  const base = classic ? 39 : [29, 39, 49, 59, 69][(story.rate + round + level) % 5]
  const guided = makeLesson('practice', base === story.rate ? base - 10 : base, 4)
  const count = method === 'double' ? (level > 0 ? 8 : 4) :
    method === 'add' ? 3 + level : [6, 7, 8][level]
  const choices = method === 'round' ? [29, 19, 49, 59, 28, 38, 69, 79] :
    [24, 32, 46, 23, 37, 62, 54, 17]
  const pool = choices.filter(n => n !== story.rate && n !== guided.rate)
  const solo = makeLesson('practice', pool[(round + level * 2) % pool.length], count)
  return { guided, solo }
}

function step(expression, value, prompt, hint) {
  return { expression, value, prompt, hint }
}

// Every prompt has a numeric checkpoint. The next operation stays hidden until that checkpoint is met.
export function planFor(lesson, method) {
  const { rate: n, quantity: q } = lesson
  const total = product(lesson)
  const times = say(q) + ' बार '
  const tens = Math.floor(n / 10) * 10
  if (method === 'round' && n !== tens) {
    const up = tens + 10
    const extra = up - n
    return [
      step(n + ' →', up, say(n) + ' को बढ़ाकर पास का कौन सा आसान नंबर लें?', say(tens) + ' के बाद दस और गिनो।'),
      step(q + ' × ' + up, q * up, times + say(up) + ' कितने हुए?', say(up / 10) + ' को ' + say(q) + ' से गुणा करके आखिर में एक शून्य लगाओ।'),
      step(q + ' × ' + extra, q * extra, 'हर बार ' + say(extra) + ' ज़्यादा गिने। कुल कितने ज़्यादा हुए?', say(extra) + ' को ' + say(q) + ' बार जोड़कर देखो।'),
      step(q * up + ' − ' + q * extra, total, 'अब जो ज़्यादा गिने थे वो हटा दो। कितने बचे?', say(q * up) + ' में से ' + say(q * extra) + ' घटाओ।')
    ]
  }
  if (method === 'split' && n !== tens) {
    const ones = n - tens
    return [
      step(q + ' × ' + tens, q * tens, say(n) + ' को ' + say(tens) + ' और ' + say(ones) + ' में बाँट लो। ' + times + say(tens) + ' कितने हुए?', say(tens / 10) + ' का पहाड़ा बोलकर आखिर में एक शून्य लगाओ।'),
      step(q + ' × ' + ones, q * ones, 'अब ' + times + say(ones) + ' कितने हुए?', say(ones) + ' को ' + say(q) + ' बार जोड़ो।'),
      step(q * tens + ' + ' + q * ones, total, 'दोनों को मिलाओ तो कितना हुआ?', say(q * tens) + ' में ' + say(q * ones) + ' जोड़कर देखो।')
    ]
  }
  const plan = []
  let groups = 1
  while (groups < q) {
    const double = method === 'double' && groups * 2 <= q
    const part = double ? groups * n : n
    const subtotal = n * groups
    const question = double ? say(subtotal) + ' का डबल कितना हुआ?' :
      say(subtotal) + ' में ' + say(n) + ' और जोड़ो। कितने हुए?'
    const hint = double ? say(subtotal) + ' को उसी में एक बार और जोड़ो।' :
      'पहले दहाइयाँ जोड़ो, फिर इकाइयाँ।'
    plan.push(step(subtotal + ' + ' + part, subtotal + part, question, hint))
    groups += double ? groups : 1
  }
  return plan
}

export function coachingStart(lesson, method, previous) {
  const plan = planFor(lesson, method)
  const old = previous?.lesson.rate
  const rounded = previous?.equations.flatMap(eq => eq.split('=')[0].match(/\d+/g) || []).map(Number)
    .find(value => value > old && value % 10 === 0 && value - old < 10)
  const intro = previous ? {
    round: rounded ? 'तुमने ' + say(old) + ' की जगह ' + say(rounded) + ' लिए थे।' : 'पिछली बार तुमने पहले एक आसान दाम लिया था।',
    double: 'तुमने पिछली बार डबल करके हिसाब लगाया था। यहाँ भी वैसे ही करो।',
    split: 'तुमने ' + say(old) + ' को तोड़कर हिसाब किया था।',
    add: 'तुमने पहले बार-बार जोड़ा था। यहाँ भी वैसे ही करो।',
    groups: 'इस बार बराबर हिस्से जोड़कर देखते हैं।'
  }[method] : ''
  const question = previous ? say(lesson.quantity) + ' गुणा ' + say(lesson.rate) + '। ' : ''
  return { method, plan, index: 0, prompt: question + (intro + ' ' + plan[0].prompt).trim(), rows: [] }
}

export function coachReply(coach, text) {
  const current = coach.plan[coach.index]
  const numbers = readNumbers(text)
  if (!numbers.length) return { ...coach, wrong: null, prompt: 'बस इस कदम का जवाब बोलो। ' + current.prompt }
  const value = numbers.at(-1).value
  if (numbers.length > 1 && !/नहीं|मतलब|nahi|sorry/iu.test(text)) {
    const operands = readNumbers(current.expression).map(n => n.value)
    const parts = numbers.slice(0, -1)
    if (parts.length > operands.length || parts.some(n => !operands.includes(n.value))) return null
    if (/[=+*×÷−]/u.test(text)) {
      const lhs = text.split('=')[0].replace(/\s/g, '').replaceAll('*', '×').replaceAll('-', '−')
      if (!text.includes('=') || lhs !== current.expression.replace(/\s/g, '')) return null
    }
  }
  if (value !== current.value) return { ...coach, wrong: value, prompt: current.hint + ' ' + current.prompt }
  const index = coach.index + 1
  const equation = current.expression + (current.expression.endsWith('→') ? ' ' : ' = ') + value
  const rows = [...coach.rows, { quote: text, equation }]
  const prompt = coach.plan[index]?.prompt || 'हाँ, ' + say(value) + ' हुए। तुमने सारे कदम पूरे कर लिए।'
  return { ...coach, index, rows, prompt, wrong: null }
}

export function voiceCommand(text) {
  const phrase = text.toLowerCase().replace(/[?।.!]/gu, '').trim()
  if (/^(डबल|double)( करके| से)?( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'double'
  if (/^(बार-बार )?जोड़कर( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'add'
  if (/^(तोड़कर|अलग करके|दहाई और इकाई अलग करके)( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'split'
  if (/^(राउंड करके|पास की दहाई से)( सिखाओ| बताओ| करो)$/u.test(phrase)) return 'round'
  if (/^(फिर से( सुनाओ| बताओ| बोलो| सुनें)?|दोबारा( बोलो| सुनाओ| बताओ)?|repeat( please)?|phir se( batao)?|repeat karo)$/u.test(phrase)) return 'repeat'
  if (/^(मुझे |थोड़ा |एक |please )?(हिंट|हिन्ट|मदद|इशारा|hint|help|समझ नहीं आया|नहीं पता|पता नहीं|कैसे करूँ|कैसे करूं|samajh nahi aaya|समझाओ)( दो| करो| चाहिए| do| please| me)?$/u.test(phrase)) return 'hint'
  if (/^(अगला( सवाल)?|आगे( चलो| बढ़ो)?|समझ (गया|गई|आ गया)|हाँ|चलो|next( question)?|aage|agla( sawal)?|एक और( सवाल)?|शुरू( करो)?|हो गया|haan|yes|done)$/u.test(phrase)) return 'next'
  if (/^(सवाल( फिर से)? सुनाओ|question|सवाल दोहराओ|मूल सवाल)$/u.test(phrase)) return 'question'
  if (/^(दूसरा तरीका|दूसरे तरीके से|तरीका बदलो|another way|try another way)$/u.test(phrase)) return 'change'
}

export function spokenEquation(equation) {
  return equation.replace(/\d+/g, value => say(Number(value)))
    .replaceAll('×', 'गुणा').replaceAll('÷', 'भाग').replaceAll('−', 'घटा')
    .replaceAll('+', 'जोड़').replaceAll('=', 'बराबर').replaceAll('→', 'की जगह').replace(/[()]/g, ' ')
}
