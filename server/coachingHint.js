import { supportTags } from '../src/audioTags.js'
import { deliveryGuide } from './delivery.js'
import { approaches, planFor } from '../src/coaching.js'
import { isLanguage, languages } from '../src/languages.js'
import { product, validLesson } from '../src/lesson.js'
import { readNumbers } from '../src/numbers.js'
import { requestSnapshot } from './tutor.js'
import { scripts } from './tutorSchema.js'

export function hintStep(body) {
  const { lesson, method, index, language, wrong, repeated } = body || {}
  if (!isLanguage(language) || !validLesson(lesson) || !approaches(lesson).includes(method) ||
      !Number.isInteger(index) || typeof repeated !== 'boolean' ||
      !(wrong === null || Number.isSafeInteger(wrong))) return null
  const step = planFor(lesson, method, language)[index]
  return step && wrong !== step.value ? step : null
}

export async function coachingHint({ lesson, language, wrong, repeated }, step, { apiKey, model, fetchImpl, signal }) {
  const instructions = `Help a primary school child in casual ${languages[language]}. Give one concrete mental maths move, then ask for the original step's result. Keep it under 30 words. Use digits. No equations, answer, evaluation, or other questions. The app already acknowledges the mistake or uncertainty. Don't just repeat the question.
If stuck, break the operation into easier parts. If retrying, suggest a different approach. Never ask for an intermediate answer. Use only the quantities in the step or a useful decomposition of them.
${deliveryGuide} Choose audioTag for this hint based on the attempt and previous difficulty. Keep hint free of brackets and stage directions.`
  const input = JSON.stringify({ step: step.expression, question: step.prompt, previousHint: repeated ? step.hint : undefined,
    attempt: wrong ?? 'stuck', direction: wrong == null ? undefined : wrong < step.value ? 'too low' : 'too high' })
  const response = await requestSnapshot(fetchImpl, {
    method: 'POST', signal, headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, store: false, instructions, input, max_output_tokens: 350,
      text: { format: { type: 'json_schema', name: 'coaching_hint', strict: true, schema: {
        type: 'object', additionalProperties: false, required: ['hint', 'audioTag'],
        properties: { hint: { type: 'string' }, audioTag: { type: ['string', 'null'], enum: [...supportTags, null] } }
      } } },
      ...(model === 'gpt-6.2-sol' && { reasoning: { effort: 'low' } }) })
  }, { remaining: 0 })
  if (!response.ok) throw new Error('Coaching unavailable')
  const data = await response.json()
  const content = data.output?.find(item => item.type === 'message')?.content?.[0]?.text
  if (data.status !== 'completed' || !content) return { hint: null }
  const { hint, audioTag } = JSON.parse(content)
  if (typeof hint !== 'string' || /[\[\]]/.test(hint) || hint.length > 220 || !scripts[language](hint) ||
      hint === step.prompt || !/^[^?=\n]+\?$/.test(hint) ||
      readNumbers(hint, language).some(n => n.value === step.value || n.value === product(lesson))) return { hint: null }
  return { hint, ...(supportTags.includes(audioTag) && { audioTag }) }
}
