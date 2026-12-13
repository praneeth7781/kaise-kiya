import test from 'node:test'
import assert from 'node:assert/strict'
import { identifyMethod, methods } from '../src/coaching.js'
import { makeLesson } from '../src/lesson.js'
import { inviteNotation, notationTurn } from '../src/notation.js'
import { checkPaper, correctPaper } from '../src/paper.js'
import { currentPrompt, nextStage, startRun, takeTurn, validRun } from '../src/practice.js'
import { startTeaching, teachTurn, interpretTeaching } from '../src/teaching.js'
import { learnerProgress, loadBooks, recordRun, recordTeaching, recommendation } from '../src/workbook.js'
import { calculate } from '../server/calculator.js'

const mango = makeLesson('mangoes', 48, 3)
const row = equation => ({ status: 'verified', equation })
const local = (run, text, details) => takeTurn(run, text, details, { tutor: () => assert.fail('unexpected network') })

test('each notebook quote stays with its operation after doubling', async () => {
  for (const [first, second] of [
    ['I doubled 48 and got 96.', 'Then I added 48 and got 144.'],
    ['I doubled 48 to get 96', 'and added 48 to get 144'],
    ['48 ka double 96 hua', 'Phir 48 jode toh 144 hue'],
    ['48 का डबल हुआ 96', 'फिर 48 जोड़े तो 144 हुए']
  ]) {
    const run = await local(startRun(mango), first + ' ' + second)
    assert.deepEqual(run.session.steps.map(step => [step.quote, step.equation]), [
      [first, '48 × 2 = 96'], [second, '96 + 48 = 144']
    ])
  }
})

function finish(method, assisted = false, round = 0) {
  const attempts = [mango, makeLesson('practice',39,4), makeLesson('practice',29,6)].map((lesson,i) =>
    ({ lesson, equations: ['3 × 50 = 150'], hints: 0, retries: 0, method, assisted: i === 1 || assisted }))
  return { phase: 'done', round, level: 0, attempts }
}

test('method follows verified operations, including a double followed by subtraction', () => {
  const method = (...lines) => identifyMethod(lines.map(row), mango)
  assert.equal(method('48 × 2 = 96', '96 + 96 = 192', '192 − 48 = 144'), 'double')
  assert.equal(method('48 + 48 + 48 = 144'), 'add')
  assert.equal(method('3 × 40 + 3 × 8 = 144'), 'split')
  assert.equal(method('3 × 50 − 3 × 2 = 144'), 'round')
  assert.equal(identifyMethod([{status:'retracted', equation:'3 × 50 = 150'}, row('48 × 2 = 96')], mango), 'double')
  assert.equal(identifyMethod([row('37 × 3 = 111'),row('111 × 2 = 222')], makeLesson('tickets',37,6)), 'double')
})

test('the child constructs a step before seeing it, can correct it, or explicitly reveal it', async () => {
  const story = await local(startRun(mango), '48 ka double 96 hua phir 48 jode toh 144 hue')
  const task = JSON.parse(JSON.stringify(inviteNotation(story)))
  assert.ok(validRun(task))
  assert.equal(nextStage(task), task)
  assert.match(currentPrompt(task,'en'), /doubled 48/)
  assert.match(currentPrompt(task,'hi'), /डबल/)
  for (const text of ['96', '3×32', '48+48=90','48x2=', '48+48=96=23','48 minus 48']) {
    assert.equal(notationTurn(task, text).notation.pending, true)
  }
  assert.equal(notationTurn(task,'48+48',{ uncertainNumbers:[{}] }).notation.pending, true)
  for (const text of ['48x2', 'अड़तालीस जोड़ अड़तालीस', '2×48=96', 'forty eight times two equals ninety six']) {
    const solved = notationTurn(task, text)
    assert.match(nextStage(solved).attempts[0].notation, / = 96$/)
    assert.equal(nextStage(solved).notation, null)
  }
  assert.equal(nextStage(notationTurn(task, '', null, 'hi', true)).attempts[0].notation, 'shown')
  assert.equal(inviteNotation(await local(startRun(mango),'48+48+48=144')).notation, undefined)
})

test('errors survive correction, repeated uncertainty never creates another arithmetic retry', async () => {
  const wrong = await local(startRun(mango), '48 का डबल हुआ 96 फिर 48 जोड़ने से 138 हुए')
  assert.equal((await local(wrong, '144', { uncertainNumbers: [{start:0,end:3}] })).retries,1)
  const guided = nextStage(await local(wrong,'144'))
  assert.deepEqual(guided.attempts[0].errors,[{expression:'96 + 48', given:138, expected:144}])
  assert.equal(guided.errors.length,0)
})

test('recommendations use methods and recorded unit adjustments while keeping notebooks separate', () => {
  const next = done => recommendation(recordRun(loadBooks(),done).books[0])
  assert.notDeepEqual(next(finish('double')).story, next(finish('round')).story)
  const run = finish('double')
  run.attempts[1].errors = [{expression:'4 × 1', given:1, expected:4}]
  assert.ok(next(run).reviewExtras)
  assert.ok(next(run).story.rate % 10 >= 8)
  let data = recordRun(loadBooks(),finish('round',true))
  assert.equal(startTeaching('round',data.books[0]),null)
  data = recordTeaching(recordRun(data,finish('round')), 'round')
  for (let i=0; i<25; i++) data = recordRun(data,finish('double',false,i+1))
  assert.equal(data.books[0].history.length,24)
  assert.equal(data.books[0].progress.places.mangoes,27)
  assert.ok(data.books[0].progress.taught.round)
  assert.deepEqual(learnerProgress(data.books[0]), {
    rounds: 27, discovered: ['round','double'], taught: ['round'], independent: 24
  })
  assert.equal(data.books[1].progress,undefined)
})

test('incomplete round metadata cannot break the next recommendation', () => {
  const data = recordRun(loadBooks(), finish('double'))
  const [entry] = data.books[0].history
  data.books[0].history.unshift({ attempts: entry.attempts })
  const [book] = loadBooks(data).books
  assert.deepEqual(book.history, [entry])
  assert.ok(recommendation(book).story)
})

test('profile counts only completed rounds, independent methods and actual teach-backs per learner', () => {
  const empty = { rounds: 0, discovered: [], taught: [], independent: 0 }
  let data = recordRun(loadBooks(), startRun(mango))
  assert.deepEqual(learnerProgress(data.books[0]), empty)
  data = recordTeaching(recordRun(data, finish('double', true)), 'double')
  assert.deepEqual(learnerProgress(data.books[0]), { ...empty, rounds: 1 })
  const round = finish('round')
  round.attempts[2].retries = 1
  data = recordRun(data, round)
  data = recordTeaching(recordTeaching(data, 'round'), 'round')
  assert.deepEqual(learnerProgress(data.books[0]), {
    rounds: 2, discovered: ['round'], taught: ['round'], independent: 1
  })
  assert.deepEqual(learnerProgress(data.books[1]), empty)
})

test('Chiku offers two internally correct calculations and only one fits the target', () => {
  for (const method of Object.keys(methods)) for (let i = 0; i < 12; i++) {
    const game = startTeaching(method,recordRun(loadBooks(),finish(method,false,i)).books[0])
    game.lines.forEach((line,index) => {
      const [expression,result] = line.split(' = ')
      assert.equal(calculate(expression).result,Number(result))
      assert.equal(Number(result) === game.n*game.q,index === game.correct)
    })
    assert.equal(teachTurn(game, String(game.correct+1)).phase,'explain')
    assert.equal(teachTurn(game, String(game.q*game.n)).phase,'explain')
    assert.equal(teachTurn(game, game.expressions[0]).phase,'done')
  }
})

test('teacher activity checks operands, handles Hindi speech, and falls back on ambiguous or unavailable interpretations', async () => {
  const game = startTeaching('round',recordRun(loadBooks(),finish('round')).books[0])
  assert.equal(teachTurn(game,'one times five',null,'en').phase,'done')
  assert.equal(teachTurn(game,'पहला, पाँच गुणा एक').feedback,'choice')
  assert.equal(teachTurn(game,'दूसरा, पाँच गुणा एक').phase,'done')
  assert.equal(teachTurn(game,'5×1=6').feedback,'result')
  assert.equal(teachTurn(game,'5×1',{uncertainNumbers:[{}]}).feedback,'unclear')
  const words = 'हर बार एक ज़्यादा गिना है। पाँच बार गिना तो पाँच घटाने पड़ेंगे।'
  assert.equal(teachTurn(game,words).feedback,'interpret')
  const check = (text,response) => interpretTeaching(game,text,'hi',null,async()=>response)
  assert.equal((await check(words,['5 * 1 = 5'])).phase,'done')
  assert.equal((await check('दूसरा सही है',['5 * 1 = 5'])).phase,'explain')
  assert.equal((await check(words,['4 + 1 = 5'])).phase,'explain')
  assert.equal((await check(words,[])).phase,'explain')
})

test('paper comparison distinguishes arithmetic, mismatched speech, alternate approaches and unfinished work', () => {
  const lesson = makeLesson('practice',24,4)
  const session = { ready:true, answer:{ value:96 }, steps:[{...row('48 + 48 = 96'), statedResult:96}] }
  const compare = text => checkPaper(text,lesson,session)
  assert.equal(compare('48+48=86').status,'different')
  const text = '24+24=48\n48+48=86'
  assert.equal(correctPaper(text,compare(text),'ninety six','en'),'24+24=48\n48 + 48 = 96')
  assert.equal(correctPaper(text,compare(text),'not 96','en'),undefined)
  assert.equal(correctPaper(text,compare(text),'95','en'),null)
  assert.equal(compare('24+24=47').status,'retry')
  assert.equal(compare('24+24=48').status,'totals')
  assert.equal(compare('4*20=80\n4x4=16\n80+16=96').status,'agrees')
  assert.equal(compare('४ × २४ = ९६').status,'agrees')
  assert.equal(compare('48 + ? = 96').status,'unclear')
  assert.equal(checkPaper('4*24=96',lesson,startRun(lesson).session).status,'explain')
  assert.equal(checkPaper('2*24=48',lesson,startRun(lesson).session).status,'partial')
})
