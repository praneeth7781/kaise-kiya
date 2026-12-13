import test from 'node:test'
import assert from 'node:assert/strict'
import { paths, journeyAt, journeyPlan, formula } from '../src/journeys.js'
import { makeLesson, product, validLesson } from '../src/lesson.js'
import { startRun, takeTurn, nextStage, validRun } from '../src/practice.js'
import { startTeaching, teachTurn, teachingPrompt } from '../src/teaching.js'
import { loadBooks, recordRun, practiceStats, recommendation } from '../src/workbook.js'
import { restoreBooks, cloudBooks } from '../src/familyData.js'
import { inviteNotation, notationTurn } from '../src/notation.js'
import { checkPaper } from '../src/paper.js'

const local = (run, text) => takeTurn(run, text, {}, { language: 'en', tutor: () => assert.fail(text) })
const line = s => s.expression + '=' + s.value

for (const [kind, { methods }] of Object.entries(paths)) {
  test(kind + ' generates fresh, solvable sets at every level', () => {
    for (let round = 0; round < 50; round++) for (let level = 0; level < 3; level++) {
      const lessons = [0,1,2].map(stage => journeyAt(kind, round, level, stage))
      assert.equal(new Set(lessons.map(formula)).size, 3)
      for (const lesson of lessons) {
        assert.ok(validLesson(lesson))
        for (const method of methods) {
          const plan = journeyPlan(lesson, method)
          assert.ok(plan.every(s => Number.isInteger(s.value) && s.value >= 0))
          assert.equal(plan.at(-1).value, product(lesson))
        }
      }
    }
  })

  for (const method of methods) test(method + ' from a mistake to a fresh problem, sync and teach-back', async () => {
    const lesson = journeyAt(kind, 0, 0)
    const plan = journeyPlan(lesson, method)
    let run = await local(startRun(lesson), plan[0].expression + '=1')
    assert.equal(run.session.ready, false)
    assert.equal(run.retries, 1)
    run = await local(run, String(plan[0].value))
    assert.equal(run.session.ready, false)
    for (const step of plan.slice(1)) run = await local(run, line(step))
    assert.equal(run.session.ready, true)
    assert.equal(checkPaper(plan.map(line).join('\n'), lesson, run.session).status, 'agrees')
    run = nextStage(run)
    assert.equal(run.method, method)
    run = restoreBooks(cloudBooks(recordRun(loadBooks(), run))).books[0].saved
    assert.ok(validRun(run))
    for (const step of run.coach.plan) run = await local(run, String(step.value))
    run = nextStage(run)
    assert.equal(run.phase, 'solo')
    assert.equal((await local(run, formula(run.solo) + '=' + product(run.solo))).session.ready, false)
    run = nextStage(await local(run, journeyPlan(run.solo,method).map(line).join('; ')))
    assert.equal(run.phase, 'done')
    const book = restoreBooks(cloudBooks(recordRun(loadBooks(), run))).books[0]
    assert.equal(practiceStats(book)[0].independent, 1)
    assert.equal(recommendation(book).level, 1)
    assert.equal(recommendation(book, 'mangoes').level, 0)
    const game = startTeaching(method,book)
    assert.doesNotMatch(teachingPrompt(game, 'hi'), /undefined|NaN/)
    assert.equal(teachTurn(game, game.lines[1 - game.correct], {}, 'en').phase, 'explain')
    assert.equal(teachTurn(game, game.lines[game.correct], {}, 'en').phase, 'done')
  })
}

test('typed division stays an operation when checking equal sharing offline', async () => {
  const run = startRun(journeyAt('sweets', 0, 0))
  const solved = await local(run, '6*10=60;72-60=12;12/6=2;10+2=12')
  assert.equal(solved.session.ready, true)
  assert.equal(solved.session.steps[2].equation, '12 ÷ 6 = 2')
})

test('an unrelated matching total fails the paper check and repeating a problem cannot finish it', async () => {
  const lesson = makeLesson('practice', 24, 4)
  const run = startRun(lesson)
  for (const text of ['4×24','24×4=96','four times twenty four equals ninety six', '96']) {
    assert.equal((await local(run, text)).session.ready, false)
  }
  assert.equal(checkPaper('5+1=6\n90+6=96', lesson, run.session).status, 'connect')
  assert.equal(checkPaper('24+24=48\n48+48=96', lesson, run.session).status, 'explain')
})

test('learner reconstructs each line and a revealed line counts as help', async () => {
  const story = makeLesson('mangoes', 48, 3)
  let run = inviteNotation(await local(startRun(story), 'I doubled 48 and got 96 then added 48 and got 144'), 1)
  run = notationTurn(run, '48 plus 48', {}, 'en')
  assert.equal(run.notation.index, 1)
  assert.equal(nextStage(run), run)
  const guided = nextStage(notationTurn(run, '', {}, 'en', true))
  assert.equal(guided.attempts[0].assisted, true)
  assert.deepEqual(guided.attempts[0].written,['48 + 48 = 96','shown'])
})

test('review is triggered by prior use of help, then clears on an independent attempt', () => {
  const entry = (kind, help) => ({ round: 1, level: 1, attempts: [0,1,2].map(i => ({
    lesson: journeyAt(kind,1,1,i), assisted: help, method: paths[kind].methods[0]
  })) })
  const history = [entry('cricket',false),entry('sweets',false),entry('tickets',true)]
  assert.equal(recommendation({history}).story.kind, 'tickets')
  assert.equal(recommendation({history}).level, 0)
  assert.equal(recommendation({history: [entry('tickets',false), ...history]}).review, false)
})

test('practice notes distinguish recurring arithmetic from independent methods and a later clean return', () => {
  const entry = (trouble) => ({ round: 1, level: 0, attempts: [0,1,2].map(i => ({
    lesson: journeyAt('tickets',1,0,i), retries: trouble && i === 2 ? 1 : 0, method: 'balance',
    errors: trouble && i === 2 ? [{ expression: '23 − 5', given: 19, expected: 18 }] : []
  })) })
  const book = { history: [entry(true), entry(true)] }
  assert.equal(recommendation(book).pattern, '−')
  book.history.unshift(entry(false))
  assert.equal(recommendation(book).pattern, undefined)
  assert.equal(practiceStats(book)[0].cleanReturn, true)
  assert.equal(practiceStats(book)[0].usage.balance, 3)
})
