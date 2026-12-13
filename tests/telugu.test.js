import test from 'node:test'
import assert from 'node:assert/strict'
import { copy } from '../src/copy.js'
import { makeLesson, questionFor } from '../src/lesson.js'
import { journeyAt, paths } from '../src/journeys.js'
import { approaches, planFor, spokenEquation, voiceCommand } from '../src/coaching.js'
import { readNumbers, teluguNumber } from '../src/numbers.js'
import { inviteNotation, notationTurn, readLine } from '../src/notation.js'
import { currentPrompt, giveHint, nextStage, startRun, takeTurn } from '../src/practice.js'
import { loadBooks, recordRun, spokenStory } from '../src/workbook.js'
import { cloudBooks, restoreBooks } from '../src/familyData.js'
import { checkPaper } from '../src/paper.js'
import { startTeaching, teachingPrompt, teachTurn } from '../src/teaching.js'

const mango = makeLesson('mangoes', 48, 3)
const local = (run, text) => takeTurn(run, text, {}, { language: 'te', tutor: () => assert.fail(text) })

function telugu(text) {
  assert.match(text, /[అ-హ]/u)
  assert.doesNotMatch(text, /undefined|NaN|\p{Script=Devanagari}/u)
}

test('Telugu numbers preserve the original spans, even in a spoken equation', () => {
  for (let n = 0; n < 1000; n++) {
    const word = teluguNumber(n)
    assert.deepEqual(readNumbers(word, 'te'), [{ raw: word, start: 0, end: word.length, value: n }])
  }
  assert.equal(readLine('నూట యాభై మైనస్ ఆరు సమానం నూట నలభై నాలుగు', 'te'), '150−6=144')
  assert.equal(readLine('డెబ్బై రెండు భాగహారం ఆరు సమానం పన్నెండు', 'te'), '72÷6=12')
  assert.deepEqual(readNumbers('నలభైఎనిమిది ప్లస్ ౪౮', 'te').map(n => n.value), [48, 48])
  assert.deepEqual(spokenStory('ముప్పై ఐదు రూపాయల చొప్పున నాలుగు నోట్‌బుక్కులు', 'mangoes', 'te'),
    makeLesson('notebooks', 35, 4))
})

test('all five stories and methods have Telugu speech, questions and hints with unchanged maths', () => {
  for (const [key, value] of Object.entries(copy.te)) {
    if (typeof value === 'string' && key !== 'language') telugu(value)
  }
  for (const story of [mango, ...Object.keys(paths).map(kind => journeyAt(kind, 0, 0))]) {
    telugu(questionFor(story, 'te'))
    for (const method of approaches(story)) {
      assert.equal(voiceCommand(copy.te.methods[method]), method)
      const plan = planFor(story, method, 'te')
      assert.deepEqual(plan.map(step => step.value), planFor(story, method).map(step => step.value))
      for (const step of plan) {
        telugu(step.prompt)
        telugu(step.hint)
        assert.equal(readLine(spokenEquation(step.expression, 'te'), 'te'), step.expression.replaceAll(' ', ''))
      }
    }
  }
  assert.equal(voiceCommand('సూచన ఇవ్వు'), 'hint')
  assert.equal(voiceCommand('తర్వాతి ప్రశ్న'), 'next')
  assert.equal(voiceCommand('రెట్టింపు చేయడం నేర్పు'), 'double')
})

test('Telugu practice supports a correction, notation, synced coaching, solo work and teaching Chiku', async () => {
  const words = 'నలభై ఎనిమిదిని రెట్టింపు చేస్తే తొంభై ఆరు తర్వాత నలభై ఎనిమిది కలిపితే నూట ముప్పై ఎనిమిది'
  const wrong = await local(startRun(mango), words)
  assert.equal(wrong.session.ready, false)
  telugu(currentPrompt(wrong, 'te'))
  const fixed = await local(wrong, 'నూట నలభై నాలుగు రూపాయలు')
  assert.equal(fixed.session.history[0], words)
  assert.equal(checkPaper('౪౮+౪౮=౯౬\n౯౬+౪౮=౧౪౪', mango, fixed.session).status, 'agrees')
  const task = inviteNotation(fixed)
  telugu(currentPrompt(task, 'te'))
  const guided = nextStage(notationTurn(task, 'నలభై ఎనిమిది సార్లు రెండు', {}, 'te'))
  assert.equal(guided.phase, 'guided')
  const data = recordRun({ ...loadBooks(), language: 'te' }, await local(guided, 'డెబ్బై ఎనిమిది'))
  const restored = restoreBooks(cloudBooks(data))
  assert.equal(restored.language, 'te')
  const resumed = restored.books[0].saved
  telugu(currentPrompt(giveHint(resumed), 'te'))
  const solo = nextStage(await local(resumed, 'నూట యాభై ఆరు'))
  assert.equal(solo.phase, 'solo')
  const done = nextStage(await local(solo, '౨౪+౨౪+౨౪+౨౪=౯౬'))
  assert.equal(done.phase, 'done')
  const game = startTeaching('double', recordRun(restored, done).books[0])
  telugu(teachingPrompt(game, 'te'))
  const choice = game.correct ? 'రెండోది' : 'మొదటిది'
  assert.equal(teachTurn(game, choice, {}, 'te').phase, 'explain')
  const answer = choice + ', ' + teluguNumber(game.subtotal) + ' సార్లు రెండు'
  assert.equal(teachTurn(game, answer, {}, 'te').phase, 'done')
})
