import { readNumbers } from '../src/numbers.js'
import { makeLesson, product } from '../src/lesson.js'
import { startRun, takeTurn } from '../src/practice.js'

const cases = [
  ['mangoes', 48, 3, 'तीन किलो पचास के भाव से डेढ़ सौ, हर किलो दो रुपये सस्ता है, इसलिए कुल छह घटाए।'],
  ['mangoes', 48, 3, '48 का डबल 96 हुआ। फिर 48 और जोड़ दिए तो 144।'],
  ['practice', 29, 6, 'मैंने 29 की जगह 30 लिया। छह बार तीस एक सौ अस्सी। हर बार एक ज़्यादा था तो छह घटाए और 174 बचा।'],
  ['practice', 24, 4, '24 का डबल 48 फिर उसका भी डबल तो 96।'],
  ['notebooks', 27, 4, 'बीस की चार अस्सी, फिर सात चौके अट्ठाईस। दोनों मिलाकर एक सौ आठ।'],
  ['tickets', 19, 5, 'मैंने 20 को 5 से गुणा किया, फिर हर टिकट का एक ज्यादा था तो 5 घटाए तो 95 हुए।'],
  ['tickets', 35, 4, '35 को चार बार जोड़ा तो 140 हुए।'],
  ['mangoes', 37, 6, 'तीन किलो एक सौ ग्यारह के हुए फिर मैंने उसका डबल किया तो दो सौ बाईस हुए।'],
  ['notebooks', 65, 3, '65+65+65=195'],
  ['practice', 23, 6, '6*20+6*3=138'],
  ['mangoes', 48, 3, '48 का डबल 96 हुआ। फिर 48 और जोड़ दिए तो 138।'],
  ['mangoes', 48, 3, '48 का डबल 96 हुआ बस दो किलो के पैसे दिए।'],
  ['practice', 29, 6, 'मैंने 30 छः बार लिए और फिर एक घटाया, 179 आया।'],
  ['practice', 24, 4, '24 का डबल किया, 48 फिर उसका डबल 86 आया।'],
  ['notebooks', 27, 4, 'बीस की चार अस्सी, फिर सात चौके चौबीस। दोनों मिलाकर एक सौ चार।'],
  ['tickets', 19, 5, 'पाँच टिकट का दाम निकालने के लिए उन्नीस में पाँच जोड़ दिया तो चौबीस हुए।'],
  ['tickets', 35, 4, '35 को चार बार जोड़ा तो 130 हुए।'],
  ['mangoes', 37, 6, 'तीन किलो एक सौ ग्यारह के हुए फिर मैंने उसका डबल किया तो दो सौ बारह हुए।'],
  ['notebooks', 65, 3, '65+65+65=185'],
  ['practice', 23, 6, '6*20+6*3=136']
]

const retryCues = [
  [96, 48], [2, 3, /तीसर|बाकी|बचा/], [6, /कुल|बार/], [48], [7, 4, /चौके/],
  [19, 5], [35, 4], [111, /डबल|दोगुना/], [65, 3], [6, 20, 3, 23]
]

function matches(session, lesson, index) {
  const verified = session.steps.filter(row => row.status === 'verified')
  if (index < 10) return session.ready && verified.at(-1)?.expectedResult === product(lesson) &&
    verified.length === session.steps.length && (!session.answer || session.answer.value === product(lesson))
  const heard = readNumbers(session.prompt).map(token => token.value)
  return !session.ready && session.steps.length > 0 && /[?？]$/.test(session.prompt) &&
    !heard.includes(product(lesson)) && retryCues[index - 10].some(cue =>
      typeof cue === 'number' ? heard.includes(cue) : cue.test(session.prompt))
}

const endpoint = 'http://127.0.0.1:' + (process.env.PORT || 5184) + '/api/interpret'

async function scenario([item, rate, quantity, transcript], index) {
  const lesson = makeLesson(item, rate, quantity)
  let source = 'local'
  async function tutor(transcript, context) {
    source = 'server'
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, context }), signal: AbortSignal.timeout(30000)
    })
    if (!response.ok) throw new Error('Tutor returned ' + response.status)
    return response.json()
  }
  try {
    const { session } = await takeTurn(startRun(lesson), transcript, {}, { tutor })
    const ok = matches(session, lesson, index)
    console.log(index + 1, ok ? 'PASS' : 'FAIL', source, session.ready ? 'advanced' : 'follow-up', session.prompt)
    return ok
  } catch (err) {
    console.error(index + 1, 'ERROR', err.message)
    return false
  }
}

let passed = 0
for (let i = 0; i < cases.length; i += 2) {
  const batch = await Promise.all(cases.slice(i, i + 2).map((row, j) => scenario(row, i + j)))
  passed += batch.filter(Boolean).length
}
console.log(passed + '/' + cases.length + ' simulated transcripts passed the decision and maths or follow-up checks.')
if (passed !== cases.length) process.exitCode = 1
