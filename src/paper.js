import { calculate } from '../server/calculator.js'
import { formula, journeyPlan, paths } from './journeys.js'
import { product } from './lesson.js'
import { readNumbers } from './numbers.js'

export async function extractLines(task, body, signal) {
  const response = await fetch('/api/interpret', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lesson-Task': task },
    body: JSON.stringify(body), signal
  })
  if (!response.ok) throw new Error('No reading')
  return (await response.json()).lines
}

function connected(lines, lesson) {
  const compact = text => text.replace(/\s/g, '')
  const written = lines.map(p => compact(p.expression))
  const target = compact(formula(lesson))
  if (written.length === 1 && written[0] === target) return true
  if (lesson.kind === 'sweets') {
    const [total, groups] = lesson.values
    const each = total / groups
    if (written.length === 1 && [groups + '×' + each, each + '×' + groups].includes(written[0])) return true
  }
  if (lesson.kind && paths[lesson.kind].methods.some(method => {
    const plan = journeyPlan(lesson,method)
    return plan.length === written.length && plan.every((step,i) => compact(step.expression) === written[i])
  })) return true
  const used = new Set()
  const tokens = []
  function visit(index) {
    if (used.has(index)) return
    used.add(index)
    for (const number of lines[index].expression.match(/\d+/g).map(Number)) {
      const earlier = lines.findLastIndex((row,i) => i < index && row.result === number)
      if (earlier < 0) tokens.push(number)
      else visit(earlier)
    }
  }
  visit(lines.length - 1)
  if (used.size !== lines.length) return false
  if (lesson.kind) {
    const required = target.match(/\d+/g).map(Number)
    return required.every(n => tokens.includes(n)) && tokens.every(n => required.includes(n))
  }
  const { rate, quantity: q } = lesson
  if (tokens.every(n => n === rate) && written.every(expr => /^[\d()+]+$/.test(expr))) return true
  if (tokens.includes(rate) && tokens.every(n => n === rate || n <= q)) return true
  const tens = rate - rate % 10
  const parts = [tens,rate % 10,tens + 10,10 - rate % 10]
  return tokens.includes(q) && (tokens.includes(tens) || tokens.includes(tens + 10)) &&
    tokens.every(n => parts.includes(n) || n === q || n === q * (10 - rate % 10))
}

export function checkPaper(text, lesson, session) {
  const lines = text.trim().split(/\n+/)
  if (lines.length > 10) return { status: 'unclear' }
  const proofs = []
  let total
  for (const [i, line] of lines.entries()) {
    const match = line.trim().replace(/[०-९]/g, c => '०१२३४५६७८९'.indexOf(c))
      .replace(/[xX]/g, '×').match(/^([0-9()+*×÷/ −-]+)=\s*(\d+)$/)
    if (!match) return { status: 'unclear', index: i + 1 }
    let proof
    try { proof = calculate(match[1]) } catch { return { status: 'unclear', index: i + 1 } }
    proofs.push(proof)
    total = Number(match[2])
    const spoken = session.steps.find(row => row.status !== 'retracted' && row.statedResult != null &&
      row.equation.split('=')[0].trim() === proof.expression)
    const info = { expression: proof.expression, written: total, index: i + 1 }
    if (spoken && spoken.statedResult !== total) return { ...info, status: 'different', said: spoken.statedResult }
    if (proof.result !== total) {
      if (i === lines.length - 1 && session.ready && session.answer?.value === proof.result) {
        return { ...info, status: 'different', said: session.answer.value }
      }
      return { ...info, status: 'retry' }
    }
  }
  if (lesson.kind === 'sweets' && proofs.length === 1 && total === lesson.values[0] && connected(proofs, lesson)) total = product(lesson)
  if (session.answer && session.answer.value !== total) return { status: 'totals', written: total, said: session.answer.value }
  if (total !== product(lesson)) return { status: 'partial', written: total }
  if (!connected(proofs, lesson)) return { status: 'connect', written: total }
  return { status: session.ready ? 'agrees' : 'explain', written: total }
}

export function correctPaper(text, comparison, response, language) {
  if (!['retry', 'different'].includes(comparison.status)) return
  const numbers = readNumbers(response, language)
  if (numbers.length !== 1 || !Number.isInteger(numbers[0].value) ||
      response.replace(numbers[0].raw, '').replace(/[.!?।,\s]/gu, '')) return
  const { index, expression } = comparison
  const lines = text.trim().split(/\n+/)
  if (numbers[0].value !== calculate(expression).result) return null
  lines[index - 1] = expression + ' = ' + numbers[0].value
  return lines.join('\n')
}
