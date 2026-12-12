import { calculate } from '../server/calculator.js'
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

export function checkPaper(text, lesson, session) {
  const lines = text.trim().split(/\n+/)
  if (lines.length > 10) return { status: 'unclear' }
  let total
  for (const [i, line] of lines.entries()) {
    const match = line.trim().replace(/[०-९]/g, c => '०१२३४५६७८९'.indexOf(c))
      .replace(/[xX]/g, '×').match(/^([0-9()+*×÷/ −-]+)=\s*(\d+)$/)
    if (!match) return { status: 'unclear', index: i + 1 }
    let proof
    try { proof = calculate(match[1]) } catch { return { status: 'unclear', index: i + 1 } }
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
  if (session.answer && session.answer.value !== total) return { status: 'totals', written: total, said: session.answer.value }
  if (total !== product(lesson)) return { status: 'partial', written: total }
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
