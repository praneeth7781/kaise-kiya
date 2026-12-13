import { translator } from './languages.js'
import { paths, journeyPlan, journeyAt, journeyMethod, journeyLabels, formula } from './journeys.js'
import { hindiNumber as say, readNumbers, teluguNumber, normalizeDigits } from './numbers.js'
import { makeLesson, product } from './lesson.js'

export const methods = {
  round: 'पास की दहाई से',
  double: 'डबल करके',
  split: 'दहाई और इकाई अलग करके',
  add: 'बार-बार जोड़कर',
  groups: 'बराबर हिस्सों से'
}

export const allMethods = { ...methods, ...journeyLabels('hi') }

export const teluguMethods = {
  ...journeyLabels('te'),
  round: 'తర్వాతి పదికి పెంచు', double: 'రెట్టింపు చేయి', split: 'పదులు, ఒకట్లు విడదీయి',
  add: 'మళ్లీ మళ్లీ కలుపు', groups: 'సమాన గుంపులుగా చెయ్యి'
}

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
  const t = translator(language)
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
        t(say(n) + ' को बढ़ाकर पास का कौन सा आसान नंबर लें?', `What’s the next multiple of ten after ${n}?`, `${n} తర్వాత వచ్చే పది గుణిజం ఏది?`),
        t(say(tens) + ' के बाद दस और गिनो।', `Count ten more from ${tens}.`, `${tens} నుంచి ఇంకో పది లెక్కించు.`)),
      step(q + ' × ' + up, q * up,
        t(times + say(up) + ' कितने हुए?', `What is ${q} times ${up}?`, `${q} సార్లు ${up} ఎంత?`),
        t(say(up / 10) + ' को ' + say(q) + ' से गुणा करके आखिर में एक शून्य लगाओ।',
          `Multiply ${up / 10} by ${q}, then put a zero at the end.`,
          `${up / 10}ని ${q}తో గుణించి చివర సున్నా పెట్టు.`)),
      step(q + ' × ' + extra, q * extra,
        t('हर बार ' + say(extra) + ' ज़्यादा गिने। कुल कितने ज़्यादा हुए?',
          `We counted ${extra} extra in each group. How many extra did we count altogether?`,
          `ప్రతి గుంపులో ${extra} ఎక్కువ లెక్కించాం. మొత్తం ఎంత ఎక్కువ లెక్కించాం?`),
        t(say(extra) + ' को ' + say(q) + ' बार जोड़कर देखो।', `Add ${q} lots of ${extra}.`, `${extra}ని ${q} సార్లు కలుపు.`)),
      step(q * up + ' − ' + q * extra, total,
        t('अब जो ज़्यादा गिने थे वो हटा दो। कितने बचे?', 'Take away the extra amount. How much is left?', 'ఎక్కువ లెక్కించినంత తీసేయి. ఎంత మిగిలింది?'),
        t(say(q * up) + ' में से ' + say(q * extra) + ' घटाओ।', `Subtract ${q * extra} from ${q * up}.`, `${q * up} నుంచి ${q * extra} తీసేయి.`))
    ]
  }
  if (method === 'split' && n !== tens) {
    const ones = n - tens
    return [
      step(q + ' × ' + tens, q * tens,
        t(say(n) + ' को ' + say(tens) + ' और ' + say(ones) + ' में बाँट लो। ' + times + say(tens) + ' कितने हुए?',
          `Split ${n} into ${tens} and ${ones}. What is ${q} times ${tens}?`,
          `${n}ని ${tens}, ${ones}గా విడదీయి. ${q} సార్లు ${tens} ఎంత?`),
        t(say(tens / 10) + ' का पहाड़ा बोलकर आखिर में एक शून्य लगाओ।',
          `Multiply ${tens / 10} by ${q}, then put a zero at the end.`,
          `${tens / 10}ని ${q}తో గుణించి చివర సున్నా పెట్టు.`)),
      step(q + ' × ' + ones, q * ones,
        t('अब ' + times + say(ones) + ' कितने हुए?', `Now what is ${q} times ${ones}?`, `ఇప్పుడు ${q} సార్లు ${ones} ఎంత?`),
        t(say(ones) + ' को ' + say(q) + ' बार जोड़ो।', `Add ${q} lots of ${ones}.`, `${ones}ని ${q} సార్లు కలుపు.`)),
      step(q * tens + ' + ' + q * ones, total,
        t('दोनों को मिलाओ तो कितना हुआ?', 'What do you get when you add the two parts?', 'రెండు భాగాలు కలిపితే ఎంత?'),
        t(say(q * tens) + ' में ' + say(q * ones) + ' जोड़कर देखो।', `Add ${q * tens} and ${q * ones}.`, `${q * tens}కి ${q * ones} కలుపు.`))
    ]
  }
  const plan = []
  let groups = 1
  while (groups < q) {
    const double = method === 'double' && groups * 2 <= q
    const part = double ? groups * n : n
    const subtotal = n * groups
    const question = double
      ? t(say(subtotal) + ' का डबल कितना हुआ?', `What is double ${subtotal}?`, `${subtotal}ని రెట్టింపు చేస్తే ఎంత?`)
      : t(say(subtotal) + ' में ' + say(n) + ' और जोड़ो। कितने हुए?', `Add ${n} to ${subtotal}. What do you get?`, `${subtotal}కి ${n} కలిపితే ఎంత?`)
    const hint = double
      ? t(say(subtotal) + ' को उसी में एक बार और जोड़ो।', `Add ${subtotal} to itself.`, `${subtotal}కి మళ్లీ ${subtotal} కలుపు.`)
      : t('पहले दहाइयाँ जोड़ो, फिर इकाइयाँ।', 'Add the tens first, then the ones.', 'ముందు పదులు, తర్వాత ఒకట్లు కలుపు.')
    plan.push(step(subtotal + ' + ' + part, subtotal + part, question, hint))
    groups += double ? groups : 1
  }
  return plan
}

export function coachingStart(lesson, method, previous) {
  return { method, plan: planFor(lesson, method), index: 0, mode: previous ? 'intro' : 'step', rows: [] }
}

export function coachPrompt(lesson, coach, previous, language = 'hi') {
  const { method, index, mode } = coach
  const t = translator(language)
  if (!mode && language === 'hi' && coach.prompt) return coach.prompt
  const current = (language === 'hi' ? coach.plan : planFor(lesson, method, language))[index]
  if (!current) {
    const value = product(lesson)
    return t('हाँ, ' + say(value) + ' हुए। तुमने सारे कदम पूरे कर लिए।', `Yes, it’s ${value}. You’ve finished all the steps!`, `అవును, ${value}. అన్ని దశలూ పూర్తి చేశావు!`)
  }
  if (mode === 'hint' || coach.wrong != null) {
    const { wrong, feedback } = coach
    const lead = wrong == null
      ? t('चलो, इसे थोड़ा आसान बनाते हैं।', 'Let’s break it down.', 'సరే, చిన్న చిన్న దశల్లో చేద్దాం.')
      : wrong < current.value
        ? t(`${say(wrong)} से ज़्यादा होगा।`, `${wrong} is too low.`, `${wrong} కంటే ఎక్కువ రావాలి.`)
        : t(`${say(wrong)} से कम होगा।`, `${wrong} is too high.`, `${wrong} కంటే తక్కువ రావాలి.`)
    if (feedback?.language === language) return lead + ' ' + feedback.hint
    const subtraction = /^(\d+) − (\d+)$/.exec(current.expression)
    if (subtraction) {
      const [, total, part] = subtraction.map(Number)
      if (wrong != null && !coach.repeated && wrong + part !== current.value) {
        return lead + ' ' + t(
          `${say(wrong)} में ${say(part)} जोड़ो तो ${say(wrong + part)} होते हैं। ${say(total)} तक पहुँचने के लिए क्या बदलोगे?`,
          `${wrong} plus ${part} makes ${wrong + part}. What number plus ${part} would make ${total}?`,
          `${wrong}కి ${part} కలిపితే ${wrong + part} వస్తుంది. ${part}కి ఎంత కలిపితే ${total} వస్తుంది?`)
      }
      const ones = part % 10
      if (part > 10 && ones) return lead + ' ' + t(
        `पहले ${say(total)} में से ${say(part - ones)} घटाओ, फिर ${say(ones)} और। कितने बचे?`,
        `Take ${part - ones} from ${total}, then take away ${ones} more. How much is left?`,
        `${total} నుంచి ముందు ${part - ones}, తర్వాత ${ones} తీసేయి. ఎంత మిగిలింది?`)
    }
    return lead + ' ' + current.hint + ' ' + current.prompt
  }
  if (mode === 'number') return t('बस इस कदम का जवाब बोलो। ', 'Just give the answer for this step. ', 'ఈ దశకు జవాబు మాత్రమే చెప్పు. ') + current.prompt
  if (mode !== 'intro' || !previous) return current.prompt
  if (lesson.kind) {
    const title = journeyLabels(language)[method]
    const maths = spokenEquation(formula(lesson), language)
    return maths + t('। पहले वाला तरीका आज़माओ। ', '. Use your method again. ', '. గత పద్ధతి మళ్లీ వాడు. ') +
      title + (language === 'hi' ? '। ' : '. ') + current.prompt
  }
  const old = previous.lesson.rate
  const rounded = previous.equations.flatMap(eq => eq.split('=')[0].match(/\d+/g) || []).map(Number)
    .find(value => value > old && value % 10 === 0 && value - old < 10)
  const intro = language === 'te' ? {
    round: rounded ? `కిందటిసారి ${old}ని ${rounded}కి పెంచావు.` : 'కిందటిసారి తేలికైన సంఖ్యతో మొదలుపెట్టావు.',
    double: 'కిందటిసారి రెట్టింపు చేశావు. ఇప్పుడూ అలాగే చెయ్యి.',
    split: `కిందటిసారి ${old}ని పదులు, ఒకట్లుగా విడదీశావు.`,
    add: 'కిందటిసారి మళ్లీ మళ్లీ కలిపావు. ఇప్పుడూ అలాగే చెయ్యి.',
    groups: 'ఈసారి సమాన గుంపులను కలుపుదాం.'
  } : language === 'en' ? {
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
  const question = t(say(lesson.quantity) + ' गुणा ' + say(lesson.rate) + '। ', `${lesson.quantity} times ${lesson.rate}. `, `${lesson.quantity} సార్లు ${lesson.rate}. `)
  return question + intro[method] + ' ' + current.prompt
}

export function coachReply(coach, text, language) {
  const current = coach.plan[coach.index]
  const numbers = readNumbers(text, language)
  if (!numbers.length) return { ...coach, wrong: null, feedback: null, mode: 'number' }
  const value = numbers.at(-1).value
  if (numbers.length > 1 && !/కాదు|సారీ|नहीं|मतलब|nahi|sorry/iu.test(text)) {
    const operands = readNumbers(current.expression).map(n => n.value)
    const parts = numbers.slice(0, -1)
    if (parts.length > operands.length || parts.some(n => !operands.includes(n.value))) return null
    if (/[=+*×÷−/\-]/u.test(text)) {
      const lhs = normalizeDigits(text.split('=')[0]).replace(/\s/g, '').replaceAll('*', '×').replaceAll('-', '−').replaceAll('/', '÷')
      if (!text.includes('=') || lhs !== current.expression.replace(/\s/g, '')) return null
    }
  }
  if (value !== current.value) return { ...coach, wrong: value, repeated: coach.wrong != null || coach.mode === 'hint', feedback: null, mode: 'hint' }
  const index = coach.index + 1
  const equation = current.expression + (current.expression.endsWith('→') ? ' ' : ' = ') + value
  const rows = [...coach.rows, { quote: text, equation }]
  return { ...coach, index, rows, mode: 'step', wrong: null, repeated: false, feedback: null }
}

export function voiceCommand(text) {
  const phrase = text.toLowerCase().replace(/[?।.!,]/gu, '').trim()
  if (/^(?:i(?: really)? (?:don['’]?t know|do not know|don['’]?t understand|have no idea)|i(?:['’]?m| am) (?:not sure|stuck)|no idea|not sure|idk)$/u.test(phrase)) return 'hint'
  if (/^(?:(?:mujhe )?(?:pata nahin?|nahin? pata|samajh nahi aaya)(?: hai)?|(?:मुझे )?(?:नहीं पता|पता नहीं)(?: है)?|నాకు (?:తెలియదు|తెలీదు))$/u.test(phrase)) return 'hint'
  for (const [id, label] of Object.entries(journeyLabels('en'))) {
    if (phrase === label.toLowerCase() || phrase === allMethods[id]) return id
  }
  for (const [id, label] of Object.entries(teluguMethods)) {
    if (phrase === label.replaceAll(',', '')) return id
  }
  if (/^(రెట్టింపు|డబుల్)( చేయడం| చేసి)?( నేర్పు| చెప్పు| చెయ్యి)?$/u.test(phrase)) return 'double'
  if (/^(మళ్ళీ|మళ్లీ|ఇంకోసారి|మరొకసారి)( చెప్పు| వినిపించు| విను)?$/u.test(phrase)) return 'repeat'
  if (/^(ఒక )?(సూచన|హింట్|సహాయం|సాయం)( కావాలి| ఇవ్వు| చేయి| చెయ్యి| తీసుకో)?$|^(తెలీదు|తెలియదు|అర్థం కాలేదు)$/u.test(phrase)) return 'hint'
  if (/^(తర్వాతి|తరువాతి|తర్వాత|ఇంకో|మరో|ఇంకొక)( ప్రశ్న| లెక్క)?$|^(అవును|అయిపోయింది|ముందుకు వెళ్లు)$/u.test(phrase)) return 'next'
  if (/^(అసలు )?ప్రశ్న( మళ్లీ)?( చెప్పు| వినిపించు| విను)?$/u.test(phrase)) return 'question'
  if (/^(మరో పద్ధతి|ఇంకో పద్ధతి|పద్ధతి మార్చు)$/u.test(phrase)) return 'change'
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
  if (language === 'te') return normalizeDigits(equation)
    .replace(/(\d+)\s*−\s*\((\d+) \+ (\d+)\)/g, '$1 నుంచి $2, $3 కలిపిన మొత్తాన్ని తీసేయి')
    .replace(/₹(\d+)/g, '$1 రూపాయలు')
    .replace(/\d+/g, value => teluguNumber(Number(value)))
    .replaceAll('×', ' సార్లు ').replaceAll('÷', ' భాగహారం ').replaceAll('−', ' మైనస్ ')
    .replaceAll('+', ' ప్లస్ ').replaceAll('=', ' సమానం ').replaceAll('→', ' బదులు ')
    .replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  equation = equation.replace(/−\s*\((\d+) \+ (\d+)\)/g, language === 'en' ? 'minus the sum of $1 and $2' : 'में से $1 और $2 का जोड़ घटाओ')
  if (language === 'en') return equation.replaceAll('×', ' times ').replaceAll('÷', ' divided by ')
    .replaceAll('−', ' minus ').replaceAll('+', ' plus ').replaceAll('=', ' equals ')
    .replaceAll('→', ' rounded up to ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  return equation.replace(/\d+/g, value => say(Number(value)))
    .replaceAll('×', 'गुणा').replaceAll('÷', 'भाग').replaceAll('−', 'घटा')
    .replaceAll('+', 'जोड़').replaceAll('=', 'बराबर').replaceAll('→', 'की जगह').replace(/[()]/g, ' ')
}
