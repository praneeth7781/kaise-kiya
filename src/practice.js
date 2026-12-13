import { translator } from './languages.js'
import { identifyMethod, allMethods, approaches, coachingStart, coachPrompt, coachReply, nextQuestions, voiceCommand } from './coaching.js'
import { createSession, hearingPrompt, respond } from './reasoning.js'
import { localFeedback, localTurn } from './localTurn.js'
import { notationPrompt } from './notation.js'
import { formula } from './journeys.js'
import { product, makeLesson, questionFor, validLesson, isStep, stories } from './lesson.js'

export const phases = ['story', 'guided', 'solo']
export const phaseTitles = ['अपना तरीका बताओ', 'साथ में हल करो', 'अब खुद करके देखो']

export function startRun(story, level = 0, round = 0) {
  return {
    story, level, round, phase: 'story', attempts: [], method: null,
    session: { ...createSession(), prompt: story.question }, coach: null,
    hints: 0, retries: 0, errors: [], switches: 0, pendingNumber: false
  }
}

export function activeLesson(run) {
  return run[run.phase] || run.story
}

export function currentPrompt(run, language = 'hi') {
  const { session, coach } = run
  const lesson = activeLesson(run)
  const t = translator(language)
  if (run.notation?.pending) return notationPrompt(run.notation, language)
  if (run.pendingNumber) return t('आवाज़ साफ़ नहीं आई। बस वो संख्या दोबारा बोलो।',
    'I missed that number. Please say just the number again.',
    'ఆ సంఖ్య సరిగా వినిపించలేదు. ఆ సంఖ్య మాత్రమే మళ్లీ చెప్పు.')
  if (coach) return coachPrompt(lesson, coach, run.attempts[0], language)
  if (session.hearing) return hearingPrompt(session.hearing, language)
  if (!session.history.length) return questionFor(lesson, language)
  const hint = session.showHint ? t('अपने आखिरी कदम को देखो। ', 'Look at your last step. ', 'చివరగా చేసిన లెక్క చూడు. ') : ''
  if (language === 'hi') return hint + session.prompt
  if (session.localChecks) return hint + localFeedback(lesson, session, language)
  if (language === 'te') return hint + (session.promptTe || (session.ready ? 'నీ పద్ధతి సరైనదే.' : 'లెక్క ఎలా చేశావో చెబుతావా?'))
  return hint + (session.promptEn || (session.ready ? 'Your method checks out.' : 'Can you explain how you worked that out?'))
}

export function visibleRows(run) {
  return run.coach?.rows || run.session.steps
}

export function nextStage(run) {
  if (run.phase === 'done' || !run.session.ready || run.notation?.pending) return run
  const phase = phases[run.attempts.length + 1] || 'done'
  const attempt = {
    lesson: activeLesson(run), hints: run.hints, retries: run.retries,
    assisted: Boolean(run.coach || run.hints || run.switches || run.notation?.shown), switches: run.switches || 0, errors: run.errors || [],
    notation: run.notation?.shown ? 'shown' : run.notation?.work || null,
    ...(run.notation?.written && { written: run.notation.written }),
    method: run.coach?.method || identifyMethod(run.session.steps, activeLesson(run)),
    equations: visibleRows(run).filter(row => !row.status || row.status === 'verified').map(row => row.equation)
  }
  const next = { ...run, phase, attempts: [...run.attempts, attempt], session: createSession(),
    hints: 0, retries: 0, errors: [], switches: 0, coach: null, notation: null }
  if (phase === 'done') return next
  if (phase === 'guided') {
    next.method = attempt.method
    Object.assign(next, nextQuestions(run.story, next.method, run.level, run.round))
    next.coach = coachingStart(next.guided, next.method, attempt)
  } else if (phase === 'solo') {
    next.method = attempt.method
    next.solo = nextQuestions(run.story, attempt.method, run.level, run.round).solo
  }
  next.session.prompt = activeLesson(next).question
  return next
}

export function nextStory(previous, round, level, method, recent = []) {
  const items = Object.keys(stories).filter(item => stories[item].rate)
  const item = items[(items.indexOf(previous.item) + 1) % items.length]
  const quantity = method === 'double' ? (level === 2 ? 8 : 4) : Math.max(method === 'add' ? 3 : 2, 2 + level + round % 3)
  const digits = method === 'round' ? [9, 8] : [2, 4, 3, 6, 7, 5]
  const candidates = Array.from({ length: (4 + level * 2) * digits.length }, (_, i) =>
    (1 + Math.floor(i / digits.length)) * 10 + digits[i % digits.length])
  const ordered = candidates.map((_, i) => candidates[(round * 3 + i) % candidates.length])
  const rate = ordered.find(n => n !== previous.rate && !recent.includes(n)) ?? ordered.find(n => n !== previous.rate)
  return makeLesson(item, rate, quantity)
}

export function changeMethod(run, method) {
  const lesson = activeLesson(run)
  return {
    ...run, coach: coachingStart(lesson, method), session: { ...createSession(), prompt: lesson.question },
    pendingNumber: false, switches: (run.switches || 0) + Number(run.coach?.method !== method)
  }
}

export function giveHint(run) {
  if (run.session.ready || run.pendingNumber || run.session.hearing) return run
  const lesson = activeLesson(run)
  if (run.coach || !run.session.steps.length) {
    const method = run.method || (lesson.kind && approaches(lesson)[0]) || (lesson.rate % 10 >= 7 ? 'round' : 'add')
    const next = run.coach ? run : changeMethod(run, method)
    return { ...next, hints: run.hints + 1, switches: run.switches || 0,
      coach: { ...next.coach, mode: 'hint', wrong: null, repeated: next.coach.mode === 'hint', feedback: null } }
  }
  return { ...run, hints: run.hints + 1, session: { ...run.session, showHint: true } }
}

function recordError(run, expression, given, expected) {
  if (given == null || expected == null || given === expected) return run
  const errors = [...(run.errors || []), { expression, given, expected }].slice(-8)
  return { ...run, errors, retries: run.retries + 1 }
}

async function withHint(run, { signal, language } = {}) {
  const { coach } = run
  if (!signal || !coach || run.pendingNumber || coach.mode !== 'hint') return run
  const { index, method, wrong, repeated } = coach
  try {
    const response = await fetch('/api/interpret', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lesson-Task': 'coach' },
      body: JSON.stringify({ lesson: activeLesson(run), method, index, language, wrong: wrong ?? null, repeated: !!repeated }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(3500)])
    })
    if (!response.ok) return run
    const { hint, audioTag } = await response.json()
    if (!hint) return run
    return { ...run, coach: { ...coach, feedback: { language, hint, audioTag } } }
  } catch {
    return run
  }
}

export async function takeTurn(run, text, details, options) {
  if (run.session.ready || run.phase === 'done') return run
  const lesson = activeLesson(run)
  const uncertain = details?.uncertainNumbers?.length
  if (!uncertain && voiceCommand(text) === 'hint') return withHint(giveHint(run), options)
  if (run.coach) {
    if (uncertain) return { ...run, pendingNumber: true }
    const coach = coachReply(run.coach, text, options?.language)
    if (coach) {
      const ready = coach.index === coach.plan.length
      const step = run.coach.plan[run.coach.index]
      return withHint({ ...recordError(run, step.expression, coach.wrong, step.value), coach, pendingNumber: false,
        session: { ...run.session, ready, lastUtterance: text } }, options)
    }
  }
  const session = (!uncertain && localTurn(lesson, text, run.session, options?.language)) ||
    await respond(run.session, text, details, { ...options, lesson, prompt: currentPrompt(run, options?.language) })
  if (session.ready && !session.localChecks) {
    const verified = session.steps.filter(row => row.status === 'verified')
    const last = verified.at(-1)
    const echoed = !lesson.kind || lesson.kind === 'sweets' || lesson.item === 'practice'
    const direct = verified.length === 1 && echoed && (lesson.kind
      ? last.equation.startsWith(formula(lesson) + ' =')
      : /^\d+ × \d+ =/.test(last.equation) && last.equation.split('=')[0].match(/\d+/g).map(Number).includes(lesson.rate))
    if (direct || ((lesson.item === 'practice' || verified.length < 2) && session.answer?.value !== product(lesson) && last?.statedResult !== product(lesson))) {
      return { ...run, session: { ...createSession(), history: session.history, lastUtterance: text, awaitingMethod: true,
        answer: session.answer, prompt: 'तरीका और आखिरी जवाब दोनों बताओ।', promptEn: 'Tell me how you worked it out and what you got.', promptTe: 'లెక్క ఎలా చేశావో, జవాబు ఎంత వచ్చిందో చెప్పు.' } }
    }
  }
  const next = { ...run, session, coach: null, pendingNumber: false }
  if (session.hearing || session.ready) return next
  const extra = lesson.kind ? 0 : Math.ceil(lesson.rate / 10) * 10 - lesson.rate
  const overcount = extra * lesson.quantity
  const subtotal = product(lesson) + overcount
  if (extra && session.steps.some(row => row.status === 'error' &&
        row.equation.startsWith(subtotal + ' − ' + extra + ' =') &&
        !run.session.steps.some(old => old.status === 'error' && old.equation === row.equation))) {
    return recordError(next, lesson.quantity + ' × ' + extra, extra, overcount)
  }
  const mistake = session.steps.find(row => row.status === 'error' && row.statedResult != null &&
    !run.session.steps.some(old => old.id === row.id && old.status === 'error' &&
      old.statedResult === row.statedResult && old.equation === row.equation))
  if (mistake) return recordError(next, mistake.equation.split('=')[0].trim(), mistake.statedResult, mistake.expectedResult)
  if (session.answer && session.answer.value !== run.session.answer?.value) {
    return recordError(next, formula(lesson), session.answer.value, product(lesson))
  }
  return next
}

const text = value => typeof value === 'string'
const lines = value => Array.isArray(value) && value.every(text)

function validAttempt(attempt, index) {
  return validLesson(attempt?.lesson) && (attempt.lesson.item === 'practice') === (index > 0) &&
    lines(attempt.equations) && (!attempt.written || lines(attempt.written)) &&
    (!attempt.errors || (Array.isArray(attempt.errors) && attempt.errors.every(e =>
      text(e?.expression) && Number.isFinite(e.given) && Number.isFinite(e.expected))))
}

export function validRound(entry, count) {
  return Number.isSafeInteger(entry?.round) && entry.round >= 0 && [0, 1, 2].includes(entry.level) &&
    Array.isArray(entry.attempts) && entry.attempts.length === count && entry.attempts.every(validAttempt)
}

function validCoach(coach, ready) {
  return Object.hasOwn(allMethods, coach.method) && Array.isArray(coach.rows) &&
    coach.rows.every(row => text(row?.quote) && text(row.equation)) && coach.index === coach.rows.length &&
    Array.isArray(coach.plan) && coach.plan.length > 0 && coach.index <= coach.plan.length &&
    ready === (coach.index === coach.plan.length) &&
    coach.plan.every(step => text(step?.expression) && Number.isFinite(step.value) && text(step.prompt) && text(step.hint))
}

function validHearing({ original, spans, repairs, base }) {
  return text(original) && Array.isArray(spans) && Array.isArray(repairs) && repairs.length < spans.length &&
    spans.every(s => Number.isInteger(s?.start) && Number.isInteger(s.end)) &&
    repairs.every(r => text(r?.number) && text(r.reply)) && lines(base?.history) &&
    Array.isArray(base.steps) && base.steps.every(isStep)
}

function validNotation(task) {
  if (!lines(task.expressions) || !text(task.quote)) return false
  if (!task.written) return true
  return lines(task.written) && Array.isArray(task.tasks) && task.written.length < task.tasks.length &&
    task.tasks.every(step => lines(step?.expressions) && text(step.quote))
}

export function validRun(run) {
  if (!validRound(run, phases.indexOf(run?.phase)) || !validLesson(run.story) ||
      !Object.hasOwn(stories, run.story.item) || !validLesson(run[run.phase]) || !run.session) return false
  const { session, coach, notation } = run
  return Array.isArray(session.steps) && session.steps.every(isStep) && (!session.localChecks || session.steps.length > 0) &&
    lines(session.history) && text(session.prompt) &&
    [session.promptEn, session.promptTe, session.lastUtterance].every(v => v == null || text(v)) &&
    (!session.hearing || validHearing(session.hearing)) && (!coach || validCoach(coach, session.ready)) &&
    (!notation?.pending || validNotation(notation))
}
