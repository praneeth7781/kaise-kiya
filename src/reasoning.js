import { createSession, gradeTurn, lessonContext, openingQuestion } from './claims.js'
import { readNumbers } from './numbers.js'

export { createSession, openingQuestion }

export const unavailablePrompt = 'अभी तुम्हारी बात जाँच नहीं पाए। फिर कोशिश करो।'

async function interpret(transcript, context, signal) {
  const response = await fetch('/api/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, context }),
    signal,
  })
  if (!response.ok) throw new Error('Interpretation unavailable')
  return response.json()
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
export async function respond(session, input, details, { signal, extract = interpret } = {}) {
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
    const claims = await extract(text, lessonContext(hearing.base), signal)
    const next = gradeTurn(hearing.base, text, claims)
    const previousIds = new Set(hearing.base.steps.map(step => step.id))
    const steps = next.steps.map(step => previousIds.has(step.id) ? step : attachCorrections(step, text, edits))
    const notes = new Map(steps.filter((step, i) => step !== next.steps[i]).map(step => [step.id, step]))
    return {
      ...next,
      steps,
      claims: next.claims.map(claim => {
        const note = notes.get(claim.id)
        return note ? { ...claim, originalQuote: note.quote, correctionQuote: note.correctionQuote } : claim
      }),
      history: [...session.history, transcript],
      lastUtterance: transcript,
    }
  }

  const claims = await extract(transcript, lessonContext(session), signal)
  return gradeTurn(session, transcript, claims)
}
