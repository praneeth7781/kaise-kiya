import { validRun, nextStory } from './practice.js'
import { makeLesson, stories, validLesson } from './lesson.js'
import { readNumbers } from './numbers.js'
import { methods } from './coaching.js'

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
    if (!Number.isInteger(data?.active) || !initial.books[data.active] || data.books?.length !== learnerCount) return initial
    if (data.names !== undefined) data.names = initial.books.map((_, i) => learnerName(data.names?.[i]))
    if (data.avatars !== undefined) data.avatars = initial.books.map((_, i) => avatarFor(data, i))
    for (const book of data.books) {
      if (!validRun(book.saved)) book.saved = null
      book.history = book.history.filter(entry => entry.attempts.length === 3 &&
        entry.attempts.every(a => validLesson(a.lesson) && Array.isArray(a.equations)))
      if (!book.progress && book.history.length) book.progress = book.history.reduceRight(addPractice, {})
    }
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

function addPractice(progress = {}, entry) {
  const item = entry.attempts[0].lesson.item
  const places = { ...progress.places, [item]: (progress.places?.[item] || 0) + 1 }
  const examples = { ...progress.examples }
  for (const attempt of [entry.attempts[0], entry.attempts[2]]) {
    if (attempt.hints || attempt.assisted || !attempt.equations.length || !Object.hasOwn(methods, attempt.method)) continue
    examples[attempt.method] = { lesson: attempt.lesson, equations: attempt.equations }
  }
  return { ...progress, places, examples }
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
    book.progress = addPractice(book.progress, entry)
    book.history = [entry, ...book.history].slice(0, 24)
    book.saved = null
  }
  books[data.active] = book
  return { ...data, books }
}

export function recommendation(book) {
  const last = book.history[0]
  if (!last) return { story: makeLesson('mangoes', 48, 3), level: 0, round: 0 }
  const solo = last.attempts[2]
  const level = Math.max(0, Math.min(2, last.level + (solo.assisted || solo.hints || solo.retries ? -1 : 1)))
  const round = last.round + 1
  const recent = book.history.slice(0, 2).flatMap(entry => entry.attempts.map(a => a.lesson.rate))
  const reviewExtras = last.attempts.some(({ errors, lesson }) => {
    const extra = Math.ceil(lesson.rate / 10) * 10 - lesson.rate
    return errors?.some(error => error.expression === lesson.quantity + ' × ' + extra && error.given === extra)
  })
  const method = reviewExtras ? 'round' : solo.method
  return { story: nextStory(last.attempts[0].lesson, round, level, method, recent), level, round, method, reviewExtras }
}

export function spokenStory(text, currentItem, language) {
  const item = /टिकट|बस|ticket|bus/i.test(text) ? 'tickets' :
    /कॉप|कापी|कापि|notebook|cop(y|ies)/i.test(text) ? 'notebooks' :
    /आम|mango|aam/i.test(text) ? 'mangoes' : currentItem
  const numbers = readNumbers(text, language).map(number => number.value)
  const prices = numbers.filter(value => value >= 11 && value <= 99)
  const quantities = numbers.filter(value => value >= 2 && value <= 9)
  if (prices.length !== 1 || quantities.length !== 1) return null
  return makeLesson(item, prices[0], quantities[0])
}
