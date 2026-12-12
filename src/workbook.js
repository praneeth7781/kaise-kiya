import { validRun, nextStory } from './practice.js'
import { makeLesson, validLesson } from './lesson.js'
import { readNumbers } from './numbers.js'

const storageKey = 'kaise-kiya.books.v1'
export const learners = ['सूरज', 'तारा', 'पत्ता']

export function loadBooks() {
  const initial = { active: 0, muted: false, autoStop: true, books: learners.map(() => ({ saved: null, history: [] })) }
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    if (!learners[data?.active] || data.books?.length !== learners.length) return initial
    for (const book of data.books) {
      if (!validRun(book.saved)) book.saved = null
      book.history = book.history.filter(entry => entry.attempts.length === 3 &&
        entry.attempts.every(a => validLesson(a.lesson) && Array.isArray(a.equations)))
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

export function recordRun(data, run) {
  const books = [...data.books]
  const book = { ...books[data.active], saved: run }
  if (run?.phase === 'done') {
    const entry = { date: Date.now(), attempts: run.attempts, round: run.round, level: run.level }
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
  const level = Math.max(0, Math.min(2, last.level + (solo.hints || solo.retries ? -1 : 1)))
  const round = last.round + 1
  return { story: nextStory(last.attempts[0].lesson, round, level), level, round }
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
