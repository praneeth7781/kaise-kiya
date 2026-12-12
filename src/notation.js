import { calculate } from '../server/calculator.js'
import { readNumbers } from './numbers.js'
import { identifyMethod } from './coaching.js'

export function readLine(text, language) {
  let line = text.trim().toLowerCase().replace(/[।.!?]+$/u, '')
  for (const number of readNumbers(line, language).reverse()) {
    line = line.slice(0, number.start) + number.value + line.slice(number.end)
  }
  return line.replace(/\b(times|multiplied by|into|guna|x)\b|(?<=\d)x(?=\d)|गुणा|गुना|इंटू|बार|\*/gu, '×')
    .replace(/\b(plus|jod|jodo)\b|प्लस|जोड़ो?|जोड़ो?|जमा/gu, '+')
    .replace(/\b(minus|ghata)\b|घटा|माइनस|-/gu, '−')
    .replace(/\b(equals?|is|barabar|makes)\b|बराबर|हुए|हुआ/gu, '=')
    .replace(/\s+/g, '')
}

export function checkLine(line, expressions) {
  const [expr, answer, extra] = line.split('=')
  if (extra !== undefined || !expressions.includes(expr)) return { feedback: 'hint' }
  const { expression, result } = calculate(expr)
  if (answer !== undefined && String(result) !== answer) return { feedback: 'result' }
  return { work: expression + ' = ' + result, value: result }
}

export function inviteNotation(run) {
  const { session, story } = run
  if (run.phase !== 'story' || !session.ready || run.coach || run.notation || run.retries ||
      session.history.some(text => /[=×+*]/.test(text))) return run
  const method = identifyMethod(session.steps, story)
  const { rate: n, quantity: q } = story
  const left = method === 'double' ? 2 : q
  const right = method === 'round' ? Math.ceil(n / 10) * 10 - n : method === 'split' ? n % 10 : n
  const expressions = [left + '×' + right, right + '×' + left, Array(left).fill(right).join('+')]
  const rows = session.steps.filter(row => row.status === 'verified')
  const target = rows.find(row => expressions.includes(row.equation.split('=')[0].replace(/\s/g, '')))
  if (!target) return run
  return { ...run, notation: { method, left, right, expressions, quote: target.quote, pending: true } }
}

export function notationPrompt({ method, left, right, feedback }, language) {
  const en = language === 'en'
  if (feedback === 'unclear') return en ? 'I missed a number. Say the calculation again?' : 'एक नंबर सुनाई नहीं दिया। पूरा हिसाब फिर से बोलो।'
  if (feedback === 'result') return en ? 'The expression fits. Check the result, or just say the expression.' : 'तरीका सही है। जवाब जाँचो या बस हिसाब बोलो।'
  if (feedback) return en ? `Try saying ${left}, then “times”, then the number in each group.` :
    `पहले ${left} बोलो, फिर “गुणा”, फिर एक बार वाला नंबर।`
  const context = {
    double: [`You doubled ${right}.`, `तुमने ${right} को डबल किया।`],
    round: [`You counted ${right} extra each of the ${left} times.`, `तुमने ${left} बार, हर बार ${right} ज़्यादा गिने।`],
    split: [`You had ${right} ones in each of ${left} groups.`, `तुमने ${left} बार अलग से ${right} गिने।`],
    add: [`You added ${right} a total of ${left} times.`, `तुमने ${right} को ${left} बार जोड़ा।`],
    groups: [`You used ${left} groups of ${right}.`, `तुमने ${right} के ${left} हिस्से लिए।`]
  }
  return en ? context[method][0] + ' How would you write that step? Say the numbers and the maths sign.' :
    context[method][1] + ' कॉपी में ये कैसे लिखोगे? नंबर और बीच का निशान बोलो।'
}

export function notationTurn(run, text, details, language, reveal = false) {
  const task = run.notation
  const checked = reveal ? { shown: true } : details?.uncertainNumbers?.length ? { feedback: 'unclear' } :
    checkLine(readLine(text, language), task.expressions)
  const notation = { ...task, ...checked, pending: !checked.work && !reveal }
  return { ...run, notation }
}
