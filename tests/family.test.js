import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { Readable } from 'node:stream'
import { createFamilyMiddleware } from '../server/family.js'
import { cloudBooks, restoreBooks } from '../src/familyData.js'
import { avatarFor, loadBooks, recordRun, recordTeaching, recommendation } from '../src/workbook.js'
import { startRun, takeTurn, nextStage, validRun } from '../src/practice.js'
import { makeLesson } from '../src/lesson.js'
import { validPassword } from '../src/password.js'

async function guided() {
  const mango = startRun(makeLesson('mangoes', 48, 3))
  let run = nextStage(await takeTurn(mango, '48 ka double 96 hua phir 48 jode toh 144 hue'))
  run = await takeTurn(run, '71')
  return takeTurn(run, '78')
}

test('a guided checkpoint preserves maths across devices without free-form input', async () => {
  const run = await guided()
  run.session.history = ['private speech']
  run.coach.rows[0].quote = 'private text'
  run.photo = 'private image'
  run.attempts[0].transcript = 'private conversation'
  const snapshot = cloudBooks(recordRun(loadBooks(), run))
  assert.doesNotMatch(JSON.stringify(snapshot), /private|quote|photo|history":\["|ka double/)
  const restored = restoreBooks(snapshot)
  const current = restored.books[0].saved
  assert.ok(validRun(current))
  assert.equal(current.coach.index, 1)
  assert.equal(current.retries, 1)
  assert.deepEqual(current.errors, run.errors)
  assert.deepEqual(cloudBooks(restored), snapshot)
  const solo = nextStage(await takeTurn(current, '156'))
  assert.equal(solo.phase,'solo')
  const done = nextStage(await takeTurn(solo, '24+24+24+24=96'))
  assert.equal(done.phase,'done')
  const books = recordTeaching(recordRun(restored, done), 'double')
  const again = restoreBooks(cloudBooks(books))
  assert.deepEqual(recommendation(again.books[0]), recommendation(books.books[0]))
  assert.ok(again.books[0].progress.taught.double)
  assert.equal(again.books[1].history.length, 0)
})

test('optional names follow the original profile across renames and sync', async () => {
  const legacy = recordRun(loadBooks(), await guided())
  const data = loadBooks(restoreBooks(cloudBooks(legacy)))
  assert.equal(data.names, undefined)
  data.names = ['आरव', 'Mira', '']
  const renamed = restoreBooks(cloudBooks({ ...data, active: 1 }))
  assert.deepEqual(renamed.names, data.names)
  assert.equal(renamed.active, 1)
  assert.deepEqual(renamed.books, data.books)
  for (const names of [null, ['Mira'], [3, '', ''], ['a'.repeat(33), '', ''], ['a\0b', '', '']]) {
    assert.throws(() => cloudBooks({ ...data, names }))
  }
})

test('avatars are optional, synced by learner slot, and restricted to known icons', () => {
  const data = loadBooks()
  assert.equal(avatarFor(restoreBooks(cloudBooks(data)), 1), 'star')
  data.avatars = ['fish', 'cat', 'rocket']
  const saved = restoreBooks(cloudBooks({ ...data, active: 2 }))
  assert.deepEqual(saved.avatars, data.avatars)
  assert.equal(avatarFor(saved, saved.active), 'rocket')
  for (const avatars of [null, ['cat'], ['cat','sun','unknown'], ['cat','star',2]]) {
    assert.throws(() => cloudBooks({ ...data, avatars }))
  }
  assert.deepEqual(loadBooks({ ...data, avatars: ['rocket', null] }).avatars, ['rocket','star','leaf'])
})

test('sync rejects malformed practice data and rebuilds question text', async () => {
  const data = recordRun(loadBooks(), await guided())
  data.books[0].saved.story.question = 'private'
  assert.doesNotMatch(JSON.stringify(cloudBooks(data)), /private/)
  for (const invalid of [null, {}, { ...data, active: 7 }, { ...data, books: [] }]) {
    assert.throws(() => cloudBooks(invalid))
  }
  data.books[0].saved.attempts[0].equations = ['my name is...']
  assert.throws(() => cloudBooks(data))
})

function service(url) {
  const handler = createFamilyMiddleware(url)
  return async (body, cookie = '', headers = {}) => {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
      method: body ? 'POST' : 'GET', url: '/api/family', socket: { remoteAddress: '127.0.0.1' },
      headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', cookie, ...headers }
    })
    const res = {
      setHeader(name, value) { if (name === 'Set-Cookie') this.cookie = value },
      writeHead(status, fields) {
        assert.equal(fields['Cache-Control'], 'no-store')
        this.status = status
      },
      end(text) { this.data = JSON.parse(text) }
    }
    await handler(req, res)
    return res
  }
}

test('parent passwords allow eight characters and retain the existing upper bound', () => {
  assert.equal(validPassword('a'.repeat(7)), false)
  assert.equal(validPassword('a'.repeat(8)), true)
  assert.equal(validPassword(' '.repeat(8)), false)
  assert.equal(validPassword('a'.repeat(256)), true)
  assert.equal(validPassword('a'.repeat(257)), false)
})

test('guest deployments do not require a database', async () => {
  const request = service()
  assert.equal((await request()).data.configured,false)
  assert.equal((await request({ action: 'create' })).status,503)
})

test('family requests reject cross-origin, malformed and oversized input before connecting', async () => {
  const request = service('unused')
  assert.equal((await request({ action: 'read' }, '', { origin: 'https://example.org' })).status,403)
  assert.equal((await request({ action: 'create', username:'valid', password: 'bad' })).status,400)
  assert.equal((await request({ action: 'join', password: 'x'.repeat(525000) })).status,413)
})

test('PostgreSQL family isolation, restore, concurrent saves, revocation and deletion',
  { skip: !process.env.FAMILY_TEST_DATABASE_URL }, async t => {
    const request = service(process.env.FAMILY_TEST_DATABASE_URL)
    const username = 'test_' + randomBytes(8).toString('hex')
    const password = randomBytes(16).toString('hex')
    const newPassword = randomBytes(6).toString('base64url')
    const data = cloudBooks(recordRun(loadBooks(),await guided()))
    data.names = ['आरव', 'Mira', '']
    data.avatars = ['fish','cat','leaf']
    const first = await request({action:'create', username, password, data})
    assert.equal(first.status,200)
    assert.equal((await request({action:'create', username, password, data})).status,409)
    assert.ok(!JSON.stringify(first.data).includes(password))
    assert.match(first.cookie, /HttpOnly; SameSite=Strict/)
    const { id, revision } = first.data
    const token = first.cookie.split(';')[0]
    t.after(async () => {
      const { connect } = await import('../server/database.js')
      const db = connect(process.env.FAMILY_TEST_DATABASE_URL)
      try { await db`delete from kaise_kiya.families where id=${id}` } finally { await db.end() }
    })
    assert.equal((await request({ action:'read', id })).status,401)
    assert.equal((await request({ action:'read', id:crypto.randomUUID() },token)).status,401)
    assert.equal((await request({ action:'join', username, password:randomBytes(16).toString('hex') })).status,403)
    const second = await request({action:'join',username,password})
    assert.deepEqual(second.data.data,data)
    const { names, avatars, ...legacy } = data
    const other = second.cookie.split(';')[0]
    const results = await Promise.all([token, other].map((cookie,i) =>
      request({ action:'save', id, revision, data:{...legacy, active:i+1} },cookie)))
    assert.deepEqual(results.map(x => x.status).sort(), [200,409])
    const latest = await request({ action:'read', id }, token)
    assert.equal(latest.data.revision,2)
    assert.deepEqual(latest.data.data.names, names)
    assert.deepEqual(latest.data.data.avatars, avatars)
    assert.deepEqual(latest.data.data,results.find(x => x.status === 409).data.data)
    assert.equal((await request({ action:'leave', id },other)).status,200)
    assert.equal((await request({ action:'read', id },other)).status,401)
    assert.equal((await request({ action:'delete', id, username, password:randomBytes(16).toString('hex') },token)).status,403)
    const third = await request({action:'join',username,password})
    const changed = await request({ action:'password',id,username,password,newPassword },token)
    assert.equal(changed.status,200)
    assert.equal((await request({ action:'read',id },third.cookie.split(';')[0])).status,401)
    assert.equal((await request({ action:'join',username,password })).status,403)
    const refreshed = changed.cookie.split(';')[0]
    assert.equal((await request({ action:'delete', id, username, password:newPassword },refreshed)).status,200)
    assert.equal((await request({ action:'join', username,password:newPassword })).status,403)
  })
