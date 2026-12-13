import { translator } from './languages.js'
import { calculate } from '../server/calculator.js'
import { readNumbers } from './numbers.js'
import { identifyMethod } from './coaching.js'

export function readLine(text, language) {
  let line = text.trim().toLowerCase().replace(/[।.!?]+$/u, '').replaceAll('/', '÷')
  for (const number of readNumbers(line, language).reverse()) {
    line = line.slice(0, number.start) + number.value + line.slice(number.end)
  }
  return line.replace(/\b(times|multiplied by|into|guna|x)\b|(?<=\d)x(?=\d)|సార్లు|గుణించగా|ఇంటూ|గుణా|గుణకారం|गुणा|गुना|इंटू|बार|\*/gu, '×')
    .replace(/\b(divided by|divide by|over)\b|భాగించగా|భాగహారం|డివైడెడ్ బై|బై|भाग|बटा/gu, '÷')
    .replace(/\b(plus|jod|jodo)\b|ప్లస్|కలిపితే|కూడిక|प्लस|जोड़ो?|जोड़ो?|जमा/gu, '+')
    .replace(/\b(minus|ghata)\b|మైనస్|తీసివేత|తీసేస్తే|घटा|माइनस|-/gu, '−')
    .replace(/\b(equals?|is|barabar|makes)\b|సమానం|ఈక్వల్స్|అంటే|మొత్తం|बराबर|हुए|हुआ/gu, '=')
    .replaceAll('బదులు', '→')
    .replace(/\s+/g, '')
}

export function checkLine(line, expressions) {
  const [expr, answer, extra] = line.split('=')
  if (extra !== undefined || !expressions.includes(expr)) return { feedback: 'hint' }
  const { expression, result } = calculate(expr)
  if (answer !== undefined && String(result) !== answer) return { feedback: 'result' }
  return { work: expression + ' = ' + result, value: result }
}

function choices(expression) {
  const expr = expression.replace(/\s/g, '')
  const options = [expr]
  const match = expr.match(/^(\d+)([+×])(\d+)$/)
  if (match) {
    const [,a,op,b] = match
    options.push(b + op + a)
    if (op === '×' && Math.min(a,b) <= 9) options.push(Array(Math.min(a,b)).fill(Math.max(a,b)).join('+'))
  }
  return options
}

export function inviteNotation(run, previousRounds = 0) {
  const { session, story } = run
  if (!['story','solo'].includes(run.phase) || !session.ready || run.coach || run.notation ||
      session.history.every(text => /^[0-9०-९౦-౯\s=×xX+*÷/()−;,-]+$/.test(text))) return run
  const lesson = run.phase === 'solo' ? run.solo : story
  const method = identifyMethod(session.steps, lesson)
  const tasks = session.steps.filter(row => row.status === 'verified').map(row => {
    const expression = row.equation.split('=')[0].trim()
    return { value: row.expectedResult, quote: row.quote, expression, expressions: choices(expression) }
  }).filter(task => /^[\d ×÷+−()]+$/.test(task.expression) && /[×÷+−]/.test(task.expression))
  if (!tasks.length) return run
  if (run.phase === 'story' && previousRounds === 0) {
    const target = method === 'round' || method === 'split' ? tasks.find(t => t.expression.endsWith(' × ' +
      (method === 'round' ? 10 - lesson.rate % 10 : lesson.rate % 10))) : null
    tasks.splice(0, tasks.length, target || tasks[0])
  }
  return { ...run, notation: { method, tasks, ...tasks[0], index: 0, written: [], pending: true } }
}

export function notationPrompt(task, language) {
  const { feedback, expression, index, tasks, method } = task
  const t = translator(language)
  if (feedback === 'unclear') return t('एक नंबर सुनाई नहीं दिया। फिर बोलो।', 'I missed a number. Say the calculation again?', 'ఒక సంఖ్య వినిపించలేదు. లెక్క మళ్లీ చెబుతావా?')
  if (feedback === 'result') return t('तरीका सही है। जवाब फिर से जाँचो।', 'That expression fits. Check the result.', 'లెక్క సరిగానే రాశావు. జవాబు మళ్లీ చూడు.')
  if (feedback) return t('इस कदम के नंबर और बीच का निशान बोलो।', 'Say the numbers and the maths sign in that step.', 'ఆ దశలోని సంఖ్యలు, వాటి మధ్య గుర్తు చెప్పు.')
  const intro = method === 'double' && !index && expression?.endsWith(' × 2') ?
    t('तुमने ' + expression.split(' ')[0] + ' को डबल किया। ', 'You doubled ' + expression.split(' ')[0] + '. ', expression.split(' ')[0] + 'ని రెట్టింపు చేశావు. ') : ''
  const step = tasks?.length > 1 ? t('कदम ', 'Step ', 'దశ ') + (index + 1) + '. ' : ''
  return step + intro + t('कॉपी में ये कैसे लिखोगे? नंबर और बीच का निशान बोलो।',
    'How would you write that step? Say the numbers and the maths sign.',
    'నోట్‌బుక్‌లో ఈ దశను ఎలా రాస్తావు? సంఖ్యలు, వాటి మధ్య గుర్తు చెప్పు.')
}

export function notationTurn(run, text, details, language, reveal = false) {
  const task = run.notation
  const checked = reveal ? { shown: true } : details?.uncertainNumbers?.length ? { feedback: 'unclear' } :
    checkLine(readLine(text, language), task.expressions)
  if (!checked.work && !reveal) return { ...run, notation: { ...task, ...checked } }
  const index = (task.index || 0) + 1
  const written = [...(task.written || []), checked.work || 'shown']
  const next = task.tasks?.[index]
  const notation = { ...task, ...next, index, written, feedback: null, pending: !!next,
    work: checked.work, shown: written.includes('shown') }
  return { ...run, notation }
}
