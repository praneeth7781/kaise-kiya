import { identifyMethod, coachingStart, coachReply, nextQuestions, methods } from './coaching.js'
import { createSession, respond } from './reasoning.js'
import { localTurn } from './localTurn.js'
import { product, makeLesson, validLesson, isStep, stories } from './lesson.js'

export const phases = ['story', 'guided', 'solo']
export const phaseTitles = ['अपना तरीका बताओ', 'साथ में हल करो', 'अब खुद करके देखो']

export function startRun(story, level = 0, round = 0) {
  return {
    story, level, round, phase: 'story', attempts: [], method: null,
    session: { ...createSession(), prompt: story.question }, coach: null,
    hints: 0, retries: 0, pendingNumber: false
  }
}

export function activeLesson(run) {
  return run[run.phase] || run.story
}

export function currentPrompt(run) {
  if (run.pendingNumber) return 'आवाज़ साफ़ नहीं आई। बस वो संख्या दोबारा बोलो।'
  return run.coach?.prompt || run.session.prompt
}

export function visibleRows(run) {
  return run.coach?.rows || run.session.steps
}

export function nextStage(run) {
  if (run.phase === 'done' || !run.session.ready) return run
  const phase = phases[run.attempts.length + 1] || 'done'
  const attempt = {
    lesson: activeLesson(run), hints: run.hints, retries: run.retries,
    method: run.coach?.method || identifyMethod(run.session.steps, activeLesson(run)),
    equations: visibleRows(run).filter(row => !row.status || row.status === 'verified').map(row => row.equation)
  }
  const next = { ...run, phase, attempts: [...run.attempts, attempt], session: createSession(), hints: 0, retries: 0, coach: null }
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

export function nextStory(previous, round, level) {
  const items = Object.keys(stories)
  const item = items[(items.indexOf(previous.item) + 1) % items.length]
  const rates = [18, 24, 32, 39, 46, 28, 57, 49, 23, 36, 67, 78]
  return makeLesson(item, rates[(round + level * 3) % rates.length], 2 + level + round % 3)
}

export function changeMethod(run, method) {
  const lesson = activeLesson(run)
  return {
    ...run, coach: coachingStart(lesson, method), session: { ...createSession(), prompt: lesson.question },
    pendingNumber: false, hints: run.hints + 1
  }
}

export function giveHint(run) {
  if (run.session.ready || run.pendingNumber || run.session.hearing) return run
  const lesson = activeLesson(run)
  if (run.coach) {
    const step = run.coach.plan[run.coach.index]
    return { ...run, hints: run.hints + 1, coach: { ...run.coach, prompt: step.hint + ' ' + step.prompt } }
  }
  const method = run.method || (lesson.rate % 10 >= 7 ? 'round' : 'add')
  if (!run.session.steps.length) return changeMethod(run, method)
  const prompt = 'अपने आखिरी कदम को देखो। ' + run.session.prompt.replace(/^अपने आखिरी कदम को देखो। /, '')
  return { ...run, hints: run.hints + 1, session: { ...run.session, prompt } }
}

export async function takeTurn(run, text, details, options) {
  if (run.session.ready || run.phase === 'done') return run
  const lesson = activeLesson(run)
  const uncertain = details?.uncertainNumbers?.length
  if (run.coach) {
    if (uncertain) return { ...run, pendingNumber: true }
    const coach = coachReply(run.coach, text)
    if (coach) {
      const ready = coach.index === coach.plan.length
      return { ...run, coach, pendingNumber: false, retries: run.retries + Number(coach.wrong != null),
        session: { ...run.session, ready, lastUtterance: text, prompt: coach.prompt } }
    }
  }
  const session = (!uncertain && localTurn(lesson, text, run.session)) ||
    await respond(run.session, text, details, { ...options, lesson })
  const mistake = session.steps.some(row => row.status === 'error') ||
    (session.answer && session.answer.value !== product(lesson) && !session.ready)
  return { ...run, session, coach: null, pendingNumber: false, retries: run.retries + Number(!!mistake) }
}

export function validRun(run) {
  if (!run || !validLesson(run.story) || !Object.hasOwn(stories, run.story.item) || !phases.includes(run.phase) ||
      !validLesson(run[run.phase]) || !Array.isArray(run.attempts) ||
      !run.attempts.every(a => validLesson(a?.lesson) && Array.isArray(a.equations)) ||
      run.attempts.length !== phases.indexOf(run.phase) || !run.session ||
      !Array.isArray(run.session.steps) || !run.session.steps.every(isStep) ||
      !Array.isArray(run.session.history) || typeof run.session.prompt !== 'string') return false
  if (run.coach && (!Object.hasOwn(methods, run.coach.method) || !Array.isArray(run.coach.rows) ||
    !Array.isArray(run.coach.plan) || run.coach.index !== run.coach.rows.length ||
    run.coach.index > run.coach.plan.length)) return false
  return true
}
