import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLesson } from '../src/lesson.js'
import { cloudBooks } from '../src/familyData.js'
import {
  attemptStars, loadBooks, methodUse, placeOpen, placeStatus, practiceDays, recordRun, roundStars, totalStars
} from '../src/workbook.js'

const mango = makeLesson('mangoes', 48, 3)

function finish(help = [{}, {}, {}], method = 'double') {
  const lessons = [mango, makeLesson('practice', 39, 4), makeLesson('practice', 29, 6)]
  const attempts = lessons.map((lesson, i) =>
    ({ lesson, equations: ['48 × 2 = 96'], hints: 0, retries: 0, method, assisted: false, ...help[i] }))
  return { phase: 'done', round: 0, level: 0, attempts }
}

test('stars count three for solving alone, two after a retry and one with help', () => {
  assert.equal(attemptStars({ hints: 0, retries: 0, assisted: false }), 3)
  assert.equal(attemptStars({ hints: 0, retries: 2, assisted: false }), 2)
  assert.equal(attemptStars({ hints: 1, retries: 0, assisted: true }), 1)
  assert.equal(roundStars(finish()), 9)
  assert.equal(roundStars(finish([{}, { assisted: true }, { retries: 1 }])), 6)
})

test('stars add up across rounds, survive the history limit and family sync', () => {
  let data = loadBooks()
  for (let i = 0; i < 26; i++) data = recordRun(data, finish())
  const book = data.books[0]
  assert.equal(book.history.length, 24)
  assert.equal(totalStars(book), 26 * 9)
  assert.equal(cloudBooks(data).books[0].progress.stars, 26 * 9)
  assert.equal(cloudBooks(loadBooks()).books[0].progress.stars, undefined)
})

test('older notebooks without a star total get one from their history', () => {
  const data = recordRun(loadBooks(), finish())
  delete data.books[0].progress.stars
  assert.equal(loadBooks(JSON.parse(JSON.stringify(data))).books[0].progress.stars, 9)
})

test('places unlock with stars and stay open once practised', () => {
  let data = loadBooks()
  assert.ok(placeOpen(data.books[0], 'mangoes'))
  assert.ok(!placeOpen(data.books[0], 'sweets'))
  assert.equal(placeStatus(data.books[0], 'sweets').needed, 9)
  data = recordRun(data, finish())
  assert.ok(placeOpen(data.books[0], 'sweets'))
  assert.ok(!placeOpen(data.books[0], 'cricket'))
  assert.deepEqual(placeStatus(data.books[0], 'mangoes'), { item: 'mangoes', open: true, rounds: 1, rating: 3, needed: 0, inProgress: 0 })
  const visited = { history: [], progress: { stars: 0, places: { cricket: 1 } }, saved: null }
  assert.ok(placeOpen(visited, 'cricket'))
})

test('the streak counts local days in a row, up to today or yesterday', () => {
  const now = new Date(2026, 11, 13, 19).getTime()
  const day = n => new Date(2026, 11, 13 - n, 10).getTime()
  const entry = date => ({ ...finish(), date })
  const book = dates => ({ history: dates.map(entry), progress: {}, saved: null })
  assert.equal(practiceDays(book([]), now).streak, 0)
  assert.equal(practiceDays(book([day(0), day(0), day(1), day(2), day(4)]), now).streak, 3)
  assert.equal(practiceDays(book([day(1), day(2)]), now).streak, 2)
  assert.equal(practiceDays(book([day(2)]), now).streak, 0)
  const week = practiceDays(book([day(0), day(0), day(3), day(9)]), now)
  assert.deepEqual(week.week.map(d => d.rounds), [0, 0, 0, 1, 0, 0, 2])
  assert.equal(week.rounds, 3)
  assert.equal(week.today.stars, 18)
  assert.equal(week.alone, 3)
})

test('method use counts every question and remembers the last place', () => {
  let data = recordRun(loadBooks(), finish(undefined, 'round'))
  data = recordRun(data, finish())
  assert.deepEqual(methodUse(data.books[0]), { double: { count: 3, item: 'mangoes' }, round: { count: 3, item: 'mangoes' } })
})
