import { formula, journeyAt, journeyPlan } from './journeys.js'
import { calculate } from '../server/calculator.js'
import { spokenEquation, voiceCommand } from './coaching.js'
import { checkLine, readLine } from './notation.js'
import { extractLines } from './paper.js'
import { readNumbers } from './numbers.js'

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
  const en = language === 'en'
  const options = en ? ['First', 'Second'] : ['पहला', 'दूसरा']
  const cue = {
    bill: ['Take the whole bill out of the money you paid.', 'दिए हुए पैसों में से पूरा बिल घटाओ।'],
    wallet: ['You still have to pay for the pen.', 'पेन के पैसे भी देने हैं।'],
    stops: ['The last group got on the bus.', 'आखिर में लोग बस में चढ़े थे।'],
    balance: ['More people got off than got on.', 'चढ़ने से ज़्यादा लोग उतरे थे।'],
    share: ['Each friend gets both shares.', 'हर दोस्त को दोनों हिस्से मिलेंगे।'],
    runs: ['The singles count too.', 'एक-एक करके बनाए रन भी गिनो।'],
    round: [`We counted ${right} extra in each of ${q} groups.`, `${q} बार, हर बार ${right} ज़्यादा गिने।`],
    double: [`${subtotal} covers two groups. We need two more groups.`, `${subtotal} में दो हिस्से हैं। दो और चाहिए।`],
    split: [`Each of the ${q} groups has ${right} ones left.`, `${q} हिस्सों में हर बार ${right} बचे हैं।`],
    add: [`We have two groups. One whole group of ${n} is left.`, `दो हिस्से हो गए। ${n} का एक पूरा हिस्सा बचा है।`]
  }
  const clue = (cue[method] || cue.add)[en ? 0 : 1]
  if (phase === 'done') {
    const line = spokenEquation(lines[correct], language)
    return en ? `I get it! ${clue} ${options[correct]} is right. ${line}.` : `समझ गया! ${clue} ${options[correct]} सही है। ${line}।`
  }
  if (feedback === 'unclear') return en ? 'I missed a number. Say that again?' : 'एक नंबर सुनाई नहीं दिया। फिर से बोलोगे?'
  if (feedback === 'result') return en ? 'Those numbers fit. Check the result and say the calculation again.' :
    'नंबर सही हैं। हिसाब फिर से करके पूरी लाइन बोलो।'
  if (feedback === 'choice') return en ? 'Look at both lines again. ' + clue + ' Which line fits and why?' :
    'दोनों लाइनें फिर से देखो। ' + clue + ' कौन सी सही है और क्यों?'
  if (feedback) {
    const action = game.op === '−' ? (en ? 'minus' : 'घटा') : game.op === '×' ? (en ? 'times' : 'गुणा') : (en ? 'plus' : 'जोड़')
    return clue + (en ? ` Explain why. Say a number, “${action}”, then the other number.` : ` मुझे समझाओ। एक नंबर, फिर “${action}”, फिर दूसरा नंबर बोलो।`)
  }
  const known = (game.given || [game.known + ' = ' + subtotal]).map(line => spokenEquation(line, language)).join(en ? '. ' : '। ')
  const goal = spokenEquation(game.goal || q + ' × ' + n, language)
  const [a,b] = lines.map(line => spokenEquation(line, language))
  return en ? `For ${goal}, I started with ${known}. First, ${a}. Second, ${b}. Which one is right, and why?`
    : `${goal} में मैंने पहले ये किया। ${known}। पहला, ${a}। दूसरा, ${b}। कौन सा सही है और क्यों?`
}

export function teachTurn(game, text, details, language) {
  if (game.phase === 'done') return game
  if (details?.uncertainNumbers?.length) return { ...game, feedback: 'unclear' }
  if (voiceCommand(text) === 'hint') return { ...game, feedback: 'hint' }
  const choice = text.trim().toLowerCase().match(/^(?:the |option |number )?(first|second|पहला|दूसरा|पहली|दूसरी|pehla|doosra|a|b|[12](?=[.,।]|$))(?:[\s.,।]|$)/u)
  const picked = choice && (['first','पहला','पहली','pehla','a','1'].includes(choice[1]) ? 0 : 1)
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
    if (/double|डबल|दोगुन/iu.test(text)) numbers.push(2)
    const parsed = readLine(line, language)
    if (!parsed.split('=')[0].split(/[+×−÷]/).every(n => numbers.includes(Number(n)))) return fallback
    const checked = checkLine(parsed, game.expressions)
    return checked.work ? { ...game, ...checked, feedback: '', phase: 'done' } : { ...game, feedback: checked.feedback }
  } catch {
    return fallback
  }
}
