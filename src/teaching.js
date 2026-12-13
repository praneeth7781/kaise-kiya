import { translator } from './languages.js'
import { formula, journeyAt, journeyPlan } from './journeys.js'
import { calculate } from '../server/calculator.js'
import { spokenEquation, voiceCommand } from './coaching.js'
import { checkLine, readLine } from './notation.js'
import { extractLines } from './paper.js'
import { normalizeDigits, readNumbers } from './numbers.js'

function journeyGame(example, method, round) {
  const lesson = journeyAt(example.lesson.kind, round + 1, 0, 1)
  const plan = journeyPlan(lesson, method)
  const { expression, value: result } = plan.pop()
  const [left, op, right] = expression.split(' ')
  const expressions = [left + op + right]
  if (op === '+') expressions.push(right + op + left)
  const correct = (round + 1) % 2
  const lines = [0, 1].map(i => {
    const proof = calculate(left + (i === correct ? op : op === '+' ? '−' : '+') + right)
    return proof.expression + ' = ' + proof.result
  })
  return { method, example, goal: formula(lesson), result, expressions, correct, op, lines,
    given: plan.map(s => s.expression + ' = ' + s.value), phase: 'explain', feedback: '' }
}

export function startTeaching(method, book) {
  const example = book.progress?.examples?.[method]
  if (!example) return null
  const { round, attempts } = book.history[0]
  if (example.lesson.kind) return journeyGame(example, method, round)
  const recent = attempts.map(a => a.lesson.rate)
  const rates = method === 'round' ? [49, 38, 59, 28, 69] : [26, 34, 17, 43, 52]
  const n = rates.map((_, i) => rates[(round + i) % rates.length]).find(v => !recent.includes(v))
  const q = method === 'double' ? 4 : method === 'round' ? 5 : 3
  const up = Math.ceil(n / 10) * 10
  const tens = n - n % 10
  const addition = { known: `${n} + ${n}`, left: n * 2, right: n, op: '+', wrong: 1 }
  const plan = {
    round: { known: `${q} × ${up}`, left: q, right: up - n, op: '×', join: '−', wrong: up - n },
    double: { ...addition, right: n * 2, wrong: n },
    split: { known: `${q} × ${tens}`, left: q, right: n % 10, op: '×', join: '+', wrong: n % 10 },
    add: addition, groups: { ...addition, known: `2 × ${n}` }
  }[method]
  const subtotal = calculate(plan.known).result
  const { left, op, right, join, wrong } = plan
  const expressions = [left + op + right, right + op + left]
  if (method === 'double') expressions.push(left + '×2', '2×' + left)
  if (op === '×') expressions.push(Array(left).fill(right).join('+'))
  const rightAmount = join ? calculate(expressions[0]).result : right
  const correct = (round + q) % 2
  const lines = [0, 1].map(i => {
    const proof = calculate(subtotal + (join || '+') + (i === correct ? rightAmount : wrong))
    return proof.expression + ' = ' + proof.result
  })
  return { ...plan, method, example, n, q, subtotal, lines, expressions, correct, phase: 'explain', feedback: '' }
}

export function teachingPrompt(game, language) {
  const { method, n, q, right, subtotal, phase, feedback, correct, lines } = game
  const t = translator(language)
  const options = t(['पहला', 'दूसरा'], ['First', 'Second'], ['మొదటిది', 'రెండోది'])
  const cue = {
    bill: t('दिए हुए पैसों में से पूरा बिल घटाओ।', 'Take the whole bill out of the money you paid.', 'నువ్వు ఇచ్చిన డబ్బులో నుంచి మొత్తం బిల్లు తీసేయి.'),
    wallet: t('पेन के पैसे भी देने हैं।', 'You still have to pay for the pen.', 'ఇంకా పెన్నుకి డబ్బు ఇవ్వాలి.'),
    stops: t('आखिर में लोग बस में चढ़े थे।', 'The last group got on the bus.', 'చివరి గుంపు బస్సు ఎక్కింది.'),
    balance: t('चढ़ने से ज़्यादा लोग उतरे थे।', 'More people got off than got on.', 'ఎక్కినవాళ్ల కంటే దిగినవాళ్లే ఎక్కువ.'),
    share: t('हर दोस्त को दोनों हिस्से मिलेंगे।', 'Each friend gets both shares.', 'ఒక్కొక్కరికి రెండు భాగాలూ వస్తాయి.'),
    runs: t('एक-एक करके बनाए रन भी गिनो।', 'The singles count too.', 'సింగిల్స్ కూడా లెక్కించాలి.'),
    round: t(`${q} बार, हर बार ${right} ज़्यादा गिने।`, `We counted ${right} extra in each of ${q} groups.`, `${q} గుంపుల్లో ఒక్కో గుంపుకి ${right} ఎక్కువ లెక్కించాం.`),
    double: t(`${subtotal} में दो हिस्से हैं। दो और चाहिए।`,
      `${subtotal} covers two groups. We need two more groups.`,
      `రెండు గుంపులు కలిపి ${subtotal}. ఇంకా రెండు గుంపులు కావాలి.`),
    split: t(`${q} हिस्सों में हर बार ${right} बचे हैं।`, `Each of the ${q} groups has ${right} ones left.`, `${q} గుంపుల్లో ఒక్కోదానిలో ${right} ఒకట్లు మిగిలాయి.`),
    add: t(`दो हिस्से हो गए। ${n} का एक पूरा हिस्सा बचा है।`,
      `We have two groups. One whole group of ${n} is left.`,
      `రెండు గుంపులు అయ్యాయి. ఇంకా ${n} ఉన్న ఒక గుంపు మిగిలింది.`)
  }
  const clue = cue[method] || cue.add
  if (phase === 'done') {
    const line = spokenEquation(lines[correct], language)
    return t(`समझ गया! ${clue} ${options[correct]} सही है। ${line}।`,
      `I get it! ${clue} ${options[correct]} is right. ${line}.`,
      `అర్థమైంది! ${clue} ${options[correct]} సరైనది. ${line}.`)
  }
  if (feedback === 'unclear') return t('एक नंबर सुनाई नहीं दिया। फिर से बोलोगे?', 'I missed a number. Say that again?', 'ఒక సంఖ్య వినిపించలేదు. మళ్లీ చెబుతావా?')
  if (feedback === 'result') return t('नंबर सही हैं। हिसाब फिर से करके पूरी लाइन बोलो।',
    'Those numbers fit. Check the result and say the calculation again.',
    'సంఖ్యలు సరైనవే. జవాబు సరిచూసి లెక్క మళ్లీ చెప్పు.')
  if (feedback === 'choice') return t(`दोनों लाइनें फिर से देखो। ${clue} कौन सी सही है और क्यों?`,
    `Look at both lines again. ${clue} Which line fits and why?`,
    `రెండు లెక్కలూ మళ్లీ చూడు. ${clue} ఏది సరైనది? ఎందుకు?`)
  if (feedback) {
    const action = game.op === '−' ? t('घटा', 'minus', 'మైనస్') : game.op === '×' ? t('गुणा', 'times', 'సార్లు') : t('जोड़', 'plus', 'ప్లస్')
    return clue + t(` मुझे समझाओ। एक नंबर, फिर “${action}”, फिर दूसरा नंबर बोलो।`,
      ` Explain why. Say a number, “${action}”, then the other number.`,
      ` ఎందుకో చెప్పు. ఒక సంఖ్య, “${action}”, తర్వాత ఇంకో సంఖ్య చెప్పు.`)
  }
  const known = (game.given || [game.known + ' = ' + subtotal]).map(line => spokenEquation(line, language)).join(language === 'hi' ? '। ' : '. ')
  const goal = spokenEquation(game.goal || q + ' × ' + n, language)
  const [a,b] = lines.map(line => spokenEquation(line, language))
  return t(`${goal} में मैंने पहले ये किया। ${known}। पहला, ${a}। दूसरा, ${b}। कौन सा सही है और क्यों?`,
    `For ${goal}, I started with ${known}. First, ${a}. Second, ${b}. Which one is right, and why?`,
    `${goal} కోసం ముందు ఇలా చేశాను. ${known}. మొదటిది, ${a}. రెండోది, ${b}. ఏది సరైనది? ఎందుకు?`)
}

export function teachTurn(game, text, details, language) {
  if (game.phase === 'done') return game
  if (details?.uncertainNumbers?.length) return { ...game, feedback: 'unclear' }
  if (voiceCommand(text) === 'hint') return { ...game, feedback: 'hint' }
  const choice = normalizeDigits(text.trim()).toLowerCase().match(/^(?:the |option |number )?(మొదటిది|మొదటి|రెండోది|రెండవది|రెండో|first|second|पहला|दूसरा|पहली|दूसरी|pehla|doosra|a|b|[12](?=[.,।]|$))(?:[\s.,।]|$)/u)
  const picked = choice && (['మొదటిది','మొదటి','first','पहला','पहली','pehla','a','1'].includes(choice[1]) ? 0 : 1)
  const rest = choice ? text.trim().slice(choice[0].length).trim() : text
  const expression = readLine(rest, language)
  const checked = checkLine(expression, game.expressions)
  if (picked != null && picked !== game.correct) return { ...game, feedback: 'choice' }
  if (checked.work) return { ...game, ...checked, phase: 'done', feedback: '' }
  const natural = checked.feedback === 'hint' && /[\p{L}]/u.test(expression) && readNumbers(rest, language).length > 0
  return { ...game, feedback: natural ? 'interpret' : checked.feedback }
}

export async function interpretTeaching(game, text, language, signal, extract = extractLines) {
  const fallback = { ...game, feedback: 'hint' }
  try {
    const [line] = await extract('explain', { words: text }, signal)
    if (!line) return fallback
    const numbers = readNumbers(text, language).map(token => token.value)
    if (/రెట్టింపు|డబుల్|double|डबल|दोगुन/iu.test(text)) numbers.push(2)
    const parsed = readLine(line, language)
    if (!parsed.split('=')[0].split(/[+×−÷]/).every(n => numbers.includes(Number(n)))) return fallback
    const checked = checkLine(parsed, game.expressions)
    return checked.work ? { ...game, ...checked, feedback: '', phase: 'done' } : { ...game, feedback: checked.feedback }
  } catch {
    return fallback
  }
}
