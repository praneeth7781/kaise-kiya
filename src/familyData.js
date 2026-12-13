import { languageFor } from './languages.js'
import { coachingStart, coachReply, allMethods as methods, approaches, nextQuestions } from './coaching.js'
import { makeJourney } from './journeys.js'
import { makeLesson, stories } from './lesson.js'
import { activeLesson, phases, startRun } from './practice.js'
import { avatars, learnerCount, learnerName } from './workbook.js'

function check(condition) {
  if (!condition) throw new TypeError('Invalid notebook data')
}

function count(value = 0, max = 1000000) {
  check(Number.isSafeInteger(value) && value >= 0 && value <= max)
  return value
}

function lesson({ item, rate, quantity, kind, values }) {
  const result = kind ? makeJourney(kind, values, item === 'practice') : makeLesson(item, rate, quantity)
  check(result?.item === item)
  check(result)
  return result
}

function maths(text) {
  check(typeof text === 'string' && /^[0-9 ×+−→=÷().?\-*/]{1,320}$/u.test(text))
  return text
}

function method(value) {
  check(typeof value === 'string' && Object.hasOwn(methods, value))
  return value
}

function example(input) {
  check(Array.isArray(input.equations) && input.equations.length <= 32)
  return { lesson: lesson(input.lesson), equations: input.equations.map(maths) }
}

function stats({ hints, retries, switches, errors = [] }) {
  check(Array.isArray(errors) && errors.length <= 8)
  return {
    hints: count(hints), retries: count(retries), switches: count(switches),
    errors: errors.map(({ expression, given, expected }) => {
      check(Number.isFinite(given) && Number.isFinite(expected))
      return { expression: maths(expression), given, expected }
    })
  }
}

function attempt(input, index) {
  const step = example(input)
  if (input.written) {
    check(Array.isArray(input.written) && input.written.length <= 32)
    step.written = input.written.map(line => line === 'shown' ? line : maths(line))
  }
  check((step.lesson.item === 'practice') === (index > 0))
  return { ...step, ...stats(input), assisted: !!input.assisted, method: method(input.method),
    notation: input.notation === 'shown' ? 'shown' : input.notation ? maths(input.notation) : null }
}

function session(input, complete) {
  check(Array.isArray(input.attempts) && (complete ? input.attempts.length === 3 : input.attempts.length < 3))
  const base = { round: count(input.round), level: count(input.level, 2), attempts: input.attempts.map(attempt) }
  if (complete) return { ...base, date: count(input.date, 8640000000000000) }
  const story = lesson(input.story)
  check(Object.hasOwn(stories, story.item))
  const coach = input.coach ? { method: method(input.coach.method), index: count(input.coach.index, 16) } : null
  return { ...base, ...stats(input), story, coach }
}

function progress(input = {}) {
  const places = {}, examples = {}, taught = {}
  for (const item of Object.keys(stories)) {
    if (input.places?.[item]) places[item] = count(input.places[item])
  }
  for (const id of Object.keys(methods)) {
    if (!input.examples?.[id]) continue
    examples[id] = example(input.examples[id])
    if (input.taught?.[id]) taught[id] = true
  }
  return { ...(input.stars !== undefined && { stars: count(input.stars) }), places, examples, taught }
}

// Apply the same allowlist on both sides of the network. Never copy dialogue, photos or model responses.
export function cloudBooks(data) {
  check(Array.isArray(data.books) && data.books.length === learnerCount)
  if (data.names !== undefined) {
    check(Array.isArray(data.names) && data.names.length === learnerCount)
    check(data.names.every(name => name === learnerName(name)))
  }
  if (data.avatars !== undefined) {
    check(Array.isArray(data.avatars) && data.avatars.length === learnerCount)
    check(data.avatars.every(id => avatars.includes(id)))
  }
  return {
    active: count(data.active, learnerCount - 1), language: languageFor(data.language),
    ...(data.names && { names: data.names }),
    ...(data.avatars && { avatars: data.avatars }),
    muted: !!data.muted, autoStop: data.autoStop !== false,
    books: data.books.map(book => {
      check(Array.isArray(book.history) && book.history.length <= 24)
      return { saved: book.saved ? session(book.saved, false) : null,
        history: book.history.map(entry => session(entry, true)),
        progress: progress(book.history.length ? book.progress : undefined) }
    })
  }
}

function restoreRun(saved) {
  const { story, level, round, attempts, coach } = saved
  const run = { ...startRun(story, level, round), ...stats(saved), attempts, phase: phases[attempts.length] }
  if (attempts.length) {
    run.method = attempts.at(-1).method
    Object.assign(run, nextQuestions(story, attempts[0].method, level, round))
    if (attempts.length === 2) run.solo = nextQuestions(story, run.method, level, round).solo
  }
  const current = activeLesson(run)
  run.session.prompt = current.question
  if (coach) {
    check(approaches(current).includes(coach.method) || (!current.kind && coach.method === 'groups'))
    run.coach = coachingStart(current, coach.method, run.phase === 'guided' ? attempts[0] : null)
    for (const step of run.coach.plan.slice(0, coach.index)) run.coach = coachReply(run.coach, String(step.value))
    run.session.ready = run.coach.index === run.coach.plan.length
  }
  return run
}

export function restoreBooks(snapshot) {
  const data = cloudBooks(snapshot)
  for (const book of data.books) if (book.saved) book.saved = restoreRun(book.saved)
  return data
}
