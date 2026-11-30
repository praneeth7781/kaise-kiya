import { isAnswer, isStep, lessonContext, openingQuestion } from './lesson.js'
import { readNumbers } from './numbers.js'

export { openingQuestion }

export const unavailablePrompt = 'अभी तुम्हारी बात जाँच नहीं पाए। फिर कोशिश करो।'

export function createSession() {
  return { prompt: openingQuestion, ready: false, steps: [], answer: null, history: [], lastUtterance: '', audio: null, replyVoiceMode: null }
}

function contextFor(session) {
  const history = session.history.slice(-8)
  while (history.join('').length > 10000) history.shift()
  return { lesson: lessonContext, history, steps: session.steps, answer: session.answer, prompt: session.prompt }
}

async function interpret(transcript, context, signal, voiceMode) {
  const response = await fetch('/api/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, context, voiceMode }),
    signal,
  })
  if (!response.ok) {
    const error = new Error('Interpretation unavailable')
    if (response.status === 503) {
      const body = await response.json().catch(() => null)
      error.code = body?.error?.code
    }
    throw error
  }
  return response.json()
}

function applyReply(state, transcript, reply, voiceMode) {
  if (typeof reply?.prompt !== 'string' || !reply.prompt.trim() || typeof reply.ready !== 'boolean' ||
      !Array.isArray(reply.steps) || reply.steps.length > 32 || !reply.steps.every(isStep) || !isAnswer(reply.answer)) {
    throw new Error('Incomplete tutor reply')
  }
  return {
    prompt: reply.prompt, replyVoiceMode: voiceMode, audio: typeof reply.audio === 'string' ? reply.audio : null,
    steps: reply.steps, answer: reply.answer, ready: reply.ready,
    lastUtterance: transcript, history: [...state.history, transcript],
  }
}

function hearingPrompt(hearing) {
  const { start, end } = hearing.spans[hearing.repairs.length]
  const word = hearing.original.slice(start, end)
  return 'एक संख्या साफ़ नहीं सुनाई दी। “' + word + '” की जगह कौन सी संख्या कही थी?'
}

function waitForNumber(session, transcript, hearing) {
  return {
    ...session,
    hearing,
    history: [...session.history, transcript],
    lastUtterance: transcript,
    ready: false,
    audio: null,
    replyVoiceMode: null,
    prompt: hearingPrompt(hearing),
  }
}

function uncertainSpans(details, text) {
  const spans = (details?.uncertainNumbers || []).filter(({ start, end }) =>
    Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= text.length
  ).sort((a, b) => a.start - b.start)
  return spans.filter((span, i) => i === 0 || span.start >= spans[i - 1].end)
}

function confirmedTranscript(hearing, repairs) {
  let text = ''
  let cursor = 0
  const edits = hearing.spans.map(({ start, end }, i) => {
    text += hearing.original.slice(cursor, start)
    const from = text.length
    text += repairs[i].number
    cursor = end
    return { from, to: text.length, heard: hearing.original.slice(start, end), reply: repairs[i].reply }
  })
  return { text: text + hearing.original.slice(cursor), edits }
}

function attachCorrections(step, text, edits) {
  const start = text.indexOf(step.quote)
  if (start < 0) return step
  const end = start + step.quote.length
  const changed = edits.filter(edit => edit.from >= start && edit.to <= end)
  if (!changed.length) return step
  let quote = step.quote
  for (const { from, to, heard } of changed.toReversed()) {
    quote = quote.slice(0, from - start) + heard + quote.slice(to - start)
  }
  return { ...step, quote, correctionQuote: changed.map(edit => edit.reply).join(' · ') }
}

// Both the microphone and the typed form commit a turn only after interpretation and validation succeed.
export async function respond(session, input, details, { signal, voiceMode = 'openai', tutor = interpret } = {}) {
  const transcript = input.trim()
  if (!transcript) return session

  const spans = uncertainSpans(details, transcript)
  const hearing = session.hearing
  if (!hearing && spans.length) {
    return waitForNumber(session, transcript, { base: session, original: transcript, spans, repairs: [] })
  }

  if (hearing) {
    const numbers = readNumbers(transcript)
    if (spans.length || numbers.length !== 1) return waitForNumber(session, transcript, hearing)
    const repairs = [...hearing.repairs, { number: numbers[0].raw, reply: transcript }]
    if (repairs.length < hearing.spans.length) {
      return waitForNumber(session, transcript, { ...hearing, repairs })
    }
    const { text, edits } = confirmedTranscript(hearing, repairs)
    const reply = await tutor(text, contextFor(hearing.base), signal, voiceMode)
    const next = applyReply(hearing.base, text, reply, voiceMode)
    const priorQuotes = new Map(hearing.base.steps.map(step => [step.id, step.quote]))
    const steps = next.steps.map(step => priorQuotes.get(step.id) === step.quote ? step : attachCorrections(step, text, edits))
    return {
      ...next,
      steps,
      history: [...session.history, transcript],
      lastUtterance: transcript,
    }
  }

  const reply = await tutor(transcript, contextFor(session), signal, voiceMode)
  return applyReply(session, transcript, reply, voiceMode)
}
