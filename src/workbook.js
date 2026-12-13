import { translator } from './languages.js'
import { validRound, validRun, nextStory } from './practice.js'
import { makeLesson, stories, validLesson } from './lesson.js'
import { readNumbers } from './numbers.js'
import { journeyAt, paths } from './journeys.js'
import { allMethods as methods } from './coaching.js'

const storageKey = 'kaise-kiya.books.v1'
export const learnerCount = 3
export const maxNameLength = 32
export const avatars = ['sun', 'star', 'leaf', 'cat', 'rocket', 'fish']

export function avatarFor(data, index) {
  const selected = data.avatars?.[index]
  return avatars.includes(selected) ? selected : avatars[index]
}

export function learnerName(value) {
  if (typeof value !== 'string' || value.length > maxNameLength) return ''
  return value.replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}]/gu, '').trim()
}

export function loadBooks(cached) {
  const initial = { active: 0, muted: false, autoStop: true,
    books: Array.from({ length: learnerCount }, () => ({ saved: null, history: [] })) }
  try {
    const data = cached || JSON.parse(localStorage.getItem(storageKey))
    if (!Number.isInteger(data?.active) || !initial.books[data.active] || !Array.isArray(data.books) || data.books.length !== learnerCount) return initial
    if (data.names !== undefined) data.names = initial.books.map((_, i) => learnerName(data.names?.[i]))
    if (data.avatars !== undefined) data.avatars = initial.books.map((_, i) => avatarFor(data, i))
    data.books = data.books.map(book => {
      const saved = validRun(book?.saved) ? book.saved : null
      const history = Array.isArray(book?.history) ? book.history.filter(entry => validRound(entry, 3)) : []
      const progress = book?.progress
      if (progress && Object.entries(progress.examples || {}).every(([id, example]) =>
        history.length && Object.hasOwn(methods, id) && validLesson(example?.lesson) &&
        Array.isArray(example.equations) && example.equations.every(line => typeof line === 'string'))) {
        const stars = Number.isSafeInteger(progress.stars) || !history.length ? {} : { stars: historyStars(history) }
        return { saved, history, progress: { ...progress, ...stars } }
      }
      return history.length ? { saved, history, progress: history.reduceRight(addPractice, {}) } : { saved, history }
    })
    return data
  } catch {
    return initial
  }
}

export function saveBooks(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

// Stars: 3 for a question solved alone, 2 after a retry, 1 with a hint or shown steps.
export function attemptStars(attempt) {
  return attempt.hints || attempt.assisted ? 1 : attempt.retries ? 2 : 3
}

export function roundStars(entry) {
  return entry.attempts.reduce((total, attempt) => total + attemptStars(attempt), 0)
}

const historyStars = history => history.reduce((total, entry) => total + roundStars(entry), 0)

export function totalStars(book) {
  return Number.isSafeInteger(book.progress?.stars) ? book.progress.stars : historyStars(book.history)
}

// Stars needed to open a place. A place stays open once it has been practised.
export const unlockStars = { sweets: 9, cricket: 18 }

export function placeOpen(book, item) {
  return !unlockStars[item] || totalStars(book) >= unlockStars[item] ||
    (book.progress?.places?.[item] || 0) > 0 || book.saved?.story.item === item
}

export function placeStatus(book, item) {
  const rounds = Math.max(book.progress?.places?.[item] || 0, book.history.filter(entry => area(entry) === item).length)
  const best = Math.max(0, ...book.history.filter(entry => area(entry) === item).map(entry => Math.floor(roundStars(entry) / 3)))
  const open = placeOpen(book, item)
  return { item, open, rounds, rating: rounds ? Math.max(1, best) : 0,
    needed: open ? 0 : unlockStars[item] - totalStars(book),
    inProgress: book.saved?.story.item === item ? book.saved.attempts.length + 1 : 0 }
}

export function openPlaces(book) {
  return Object.keys(stories).filter(item => placeOpen(book, item))
}

const dayKey = time => new Date(time).toDateString()

function daysBefore(now, n) {
  const day = new Date(now)
  day.setHours(12, 0, 0, 0)
  day.setDate(day.getDate() - n)
  return day
}

// Practice by local calendar day, for the streak, today's stars and the weekly chart.
export function practiceDays(book, now = Date.now()) {
  const days = new Set(book.history.map(entry => dayKey(entry.date)))
  let start = days.has(dayKey(now)) ? 0 : 1
  let streak = 0
  while (days.has(dayKey(daysBefore(now, start + streak)))) streak++
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = daysBefore(now, 6 - i)
    const rounds = book.history.filter(entry => dayKey(entry.date) === dayKey(date))
    return { date, rounds: rounds.length, stars: historyStars(rounds),
      alone: rounds.filter(entry => !solo(entry).hints && !solo(entry).assisted).length }
  })
  const sum = key => week.reduce((total, day) => total + day[key], 0)
  return { streak, today: week[6], week, rounds: sum('rounds'), stars: sum('stars'), alone: sum('alone') }
}

// How often each method was used in the saved rounds, and where it was used last.
export function methodUse(book) {
  const use = {}
  for (const entry of book.history) for (const attempt of entry.attempts) {
    if (!attempt.method) continue
    use[attempt.method] ||= { count: 0, item: area(entry) }
    use[attempt.method].count++
  }
  return use
}

function addPractice(progress = {}, entry) {
  const item = entry.attempts[0].lesson.item
  const stars = (progress.stars || 0) + roundStars(entry)
  const places = { ...progress.places, [item]: (progress.places?.[item] || 0) + 1 }
  const examples = { ...progress.examples }
  for (const attempt of [entry.attempts[0], entry.attempts[2]]) {
    if (attempt.hints || attempt.assisted || !attempt.equations.length || !Object.hasOwn(methods, attempt.method)) continue
    examples[attempt.method] = { lesson: attempt.lesson, equations: attempt.equations }
  }
  return { ...progress, stars, places, examples }
}

export function recordTeaching(data, method) {
  const books = [...data.books]
  const book = books[data.active]
  if (!book.progress?.examples?.[method]) return data
  const taught = { ...book.progress.taught, [method]: true }
  books[data.active] = { ...book, progress: { ...book.progress, taught } }
  return { ...data, books }
}

export function learnerProgress(book) {
  const { history, progress } = book
  const rounds = Object.keys(stories).reduce((total, item) => total + (progress?.places?.[item] || 0), 0)
  const discovered = Object.keys(methods).filter(id => progress?.examples?.[id]?.equations?.length)
  const taught = discovered.filter(id => progress.taught?.[id])
  const independent = history.filter(({ attempts }) => !attempts[2].hints && !attempts[2].assisted).length
  return { rounds: Math.max(rounds, history.length), discovered, taught, independent }
}

export function recordRun(data, run) {
  const books = [...data.books]
  const book = { ...books[data.active], saved: run }
  if (run?.phase === 'done') {
    const entry = { date: Date.now(), attempts: run.attempts, round: run.round, level: run.level }
    book.progress = addPractice({ ...book.progress, stars: totalStars(book) }, entry)
    book.history = [entry, ...book.history].slice(0, 24)
    book.saved = null
  }
  books[data.active] = book
  return { ...data, books }
}

const area = entry => entry.attempts[0].lesson.kind || 'mangoes'
const solo = entry => entry.attempts[2]
const needsHelp = attempt => !!(attempt.assisted || attempt.hints || attempt.retries)

function overcount(lesson, error) {
  if (lesson.kind) return false
  const extra = Math.ceil(lesson.rate / 10) * 10 - lesson.rate
  return extra > 0 && error.expression === lesson.quantity + ' × ' + extra && error.given === extra
}

function errorTypes(entry) {
  const types = entry.attempts.flatMap(attempt => (attempt.errors || []).map(error =>
    overcount(attempt.lesson, error) ? 'round' : error.expression.match(/[×÷+−→]/g)?.join('')))
  return new Set(types.filter(Boolean))
}

function recurring(rounds) {
  const recent = rounds.slice(0, 4)
  if (!recent.length) return
  const [last, ...prior] = recent.map(errorTypes)
  return [...last].find(type => prior.some(errors => errors.has(type)))
}

function independentMethods(rounds) {
  const usage = {}
  for (const entry of rounds) {
    const attempt = solo(entry)
    if (attempt.assisted || attempt.hints) continue
    usage[attempt.method] = (usage[attempt.method] || 0) + 1
  }
  return usage
}

export function practiceStats(book) {
  const result = []
  for (const item of Object.keys(stories)) {
    const rounds = book.history.filter(entry => area(entry) === item)
    if (!rounds.length) continue
    const independent = rounds.filter(entry => !solo(entry).assisted && !solo(entry).hints).length
    const repeated = rounds.filter(entry => needsHelp(solo(entry))).length
    const usage = independentMethods(rounds)
    const errors = rounds.flatMap(entry => entry.attempts.flatMap(a => a.errors || []).reverse())
    result.push({ item, rounds: rounds.length, independent, repeated, usage, pattern: recurring(rounds),
      last: errors[0], cleanReturn: !needsHelp(solo(rounds[0])) && rounds.slice(1).some(entry => needsHelp(solo(entry))) })
  }
  return result
}

function reviewTarget(history) {
  const recent = history.slice(0, 8)
  for (const [i, entry] of recent.entries()) {
    const key = area(entry)
    if (recent.slice(0, i).some(other => area(other) === key)) continue
    const same = recent.filter(other => area(other) === key)
    if (recurring(same)) return key
    if (needsHelp(solo(entry)) && (i >= 2 || same.filter(r => needsHelp(solo(r))).length >= 2)) return key
  }
}

export function recommendation(book, selected) {
  const history = book.history
  const review = !selected && reviewTarget(history)
  const item = selected || review || (history.length ? area(history[0]) : 'mangoes')
  const previous = history.filter(entry => area(entry) === item)
  const last = previous[0]
  const round = last ? last.round + 1 : 0
  const level = last ? Math.max(0, Math.min(2, last.level + (needsHelp(solo(last)) ? -1 : 1))) : 0
  const attempts = previous.slice(0, 2).flatMap(entry => entry.attempts)
  const reviewExtras = item === 'mangoes' && last?.attempts.some(a => a.errors?.some(e => overcount(a.lesson, e)))
  const pattern = recurring(previous)
  const primary = independentMethods(previous.slice(0, 8))
  const frequent = Object.keys(primary).sort((a,b) => primary[b] - primary[a])[0]
  const method = reviewExtras ? 'round' : last && (review ? solo(last).method :
    primary[frequent] >= 2 ? frequent : solo(last).method)
  const stats = { level, round, method, reviewExtras, pattern, uses: primary[method], review: !!review }
  if (paths[item]) return { ...stats, story: journeyAt(item, round, level) }
  const story = last ? nextStory(last.attempts[0].lesson, round, level, method, attempts.map(a => a.lesson.rate)) :
    makeLesson('mangoes', 48, 3)
  return { ...stats, story: makeLesson('mangoes', story.rate, story.quantity) }
}

export function suggestion(next, ui) {
  if (next.reviewExtras) return ui.countExtras
  if (!next.method) return ui.howToStart
  const method = ui.methods[next.method]
  const t = translator(ui.language)
  if (next.pattern) return t(next.pattern + ' वाले कदम को कई बार जाँचना पड़ा। चलो फिर कोशिश करें।',
    'You had to recheck ' + next.pattern + ' in more than one round. Try it again.',
    `${ui.methods[next.pattern] || next.pattern} దగ్గర చాలాసార్లు మళ్లీ చూడాల్సి వచ్చింది. ఇంకోసారి ప్రయత్నించు.`)
  if (next.review) return t('जहाँ फिर से कोशिश करनी पड़ी थी, वही दोहराएँ। ' + method + '।',
    'Let’s revisit a step that needed another try. ' + method + '.',
    'మళ్లీ ప్రయత్నించాల్సి వచ్చిన దశను ఇంకోసారి చేద్దాం. ' + method + '.')
  if (next.uses >= 2) return t('तुमने हाल में ' + next.uses + ' बार खुद ये तरीका अपनाया। ' + method + '।',
    'You used this on your own ' + next.uses + ' times recently. ' + method + '.',
    `ఈ మధ్య ఈ పద్ధతిని ${next.uses} సార్లు సొంతంగా వాడావు. ${method}.`)
  return ui.tryAgain(method)
}

export function spokenStory(text, currentItem, language) {
  const item = /టికె|టిక్కె|బస్సు|टिकट|बस|ticket|bus/i.test(text) ? 'tickets' :
    /పుస్తక|నోట్|నోటు|कॉप|कापी|कापि|notebook|cop(y|ies)/i.test(text) ? 'notebooks' :
    /మామిడి|आम|mango|aam/i.test(text) ? 'mangoes' : currentItem
  const numbers = readNumbers(text, language).map(number => number.value)
  const prices = numbers.filter(value => value >= 11 && value <= 99)
  const quantities = numbers.filter(value => value >= 2 && value <= 9)
  if (prices.length !== 1 || quantities.length !== 1) return null
  return makeLesson(item, prices[0], quantities[0])
}
