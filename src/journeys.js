import { calculate } from '../server/calculator.js'

const labels = {
  bill: ['पहले कुल दाम', 'Add the prices first'],
  wallet: ['एक-एक करके घटाओ', 'Pay one at a time'],
  stops: ['हर पड़ाव का हिसाब', 'Follow the stops'],
  balance: ['कुल कितने कम हुए', 'Find the net change'],
  share: ['बराबर बाँटो', 'Share in chunks'],
  runs: ['चौके और छक्के', 'Count boundaries']
}

export const paths = {
  notebooks: { methods: ['bill', 'wallet'], first: [100, 37, 28] },
  tickets: { methods: ['stops', 'balance'], first: [34, 12, 9] },
  sweets: { methods: ['share'], first: [72, 6] },
  cricket: { methods: ['runs'], first: [4, 5, 8] }
}

export function journeyLabels(language) {
  return Object.fromEntries(Object.entries(labels).map(([key, names]) => [key, names[language === 'en' ? 1 : 0]]))
}

export function formula(lesson) {
  const [a,b,c] = lesson.values || []
  switch (lesson.kind) {
    case 'notebooks': return `${a} − (${b} + ${c})`
    case 'tickets': return `${a} − ${b} + ${c}`
    case 'sweets': return `${a} ÷ ${b}`
    case 'cricket': return `${a} × 6 + ${b} × 4 + ${c}`
    default: return `${lesson.quantity ?? lesson.kilograms} × ${lesson.rate}`
  }
}

export function journeyText(lesson, language) {
  const [a,b,c] = lesson.values
  const en = language === 'en'
  if (lesson.item === 'practice' && lesson.kind === 'notebooks') return en ?
    `Subtract the sum of ${b} and ${c} from ${a}. How would you work it out?` :
    `${a} में से ${b} और ${c} का जोड़ घटाओ। इसे कैसे हल करोगे?`
  if (lesson.item === 'practice') return formula(lesson) + (en ? '. How would you work it out?' : '। इसे कैसे हल करोगे?')
  switch (lesson.kind) {
    case 'notebooks': return en ? `A notebook costs ₹${b} and a pen ₹${c}. You pay ₹${a}. How much change?` :
      `₹${b} की कॉपी और ₹${c} का पेन लिया। ₹${a} दिए। कितने वापस मिलेंगे?`
    case 'tickets': return en ? `${a} people are on a bus. ${b} get off and ${c} get on. How many are on the bus now?` :
      `बस में ${a} लोग थे। ${b} उतरे, फिर ${c} चढ़े। अब कितने लोग हैं?`
    case 'sweets': return en ? `Share ${a} laddoos equally among ${b} friends. How many does each get?` :
      `${a} लड्डू ${b} दोस्तों में बराबर बाँटो। हर किसी को कितने मिलेंगे?`
    case 'cricket': return en ? `You hit ${a} sixes, ${b} fours and ${c} singles. How many runs did you score?` :
      `तुमने ${a} छक्के, ${b} चौके और ${c} बार एक रन लिया। कुल कितने रन बने?`
  }
}

export function makeJourney(kind, values, practice = false) {
  if (!Object.hasOwn(paths, kind) || !Array.isArray(values) || values.length !== paths[kind].first.length ||
    !values.every(n => Number.isInteger(n) && n > 0 && n <= 500)) return null
  const [a,b,c] = values
  if (kind === 'notebooks' && a <= b + c || kind === 'tickets' && (a <= b || b <= c) ||
    kind === 'sweets' && (b < 2 || b > 9 || a % b || a / b <= 10) ||
    kind === 'cricket' && Math.max(...values) > 30) return null
  const lesson = { item: practice ? 'practice' : kind, kind, values }
  return { ...lesson, question: journeyText(lesson, 'hi') }
}

export function journeyAt(kind, round, level, stage = 0) {
  const seed = 3 * round + stage
  if (!seed) return makeJourney(kind, paths[kind].first)
  const n = 2 + (seed * 3 + level) % 7
  const values = {
    notebooks: [100 + 50 * level, 17 + seed * 7 % 26 + level * 23, 12 + seed * 11 % 24 + level * 12],
    tickets: [30 + seed * 5 % 17 + level * 18, 11 + seed * 7 % 13 + level * 8, n + level * 3],
    sweets: [n * (11 + seed % 8 + level * 10), n],
    cricket: [n + level, 2 + seed % 6 + level * 2, 3 + seed * 5 % 9 + level * 6]
  }
  return makeJourney(kind, values[kind], stage > 0)
}

export function journeyMethod(lesson, steps) {
  const [primary, alternate] = paths[lesson.kind].methods
  const first = steps.find(s => s.status === 'verified')?.equation.split('=')[0] || ''
  const [a,b,c] = lesson.values
  if (lesson.kind === 'notebooks' && first.startsWith(a + ' − ') && !first.includes('(')) return alternate
  if (lesson.kind === 'tickets' && first.startsWith(b + ' − ' + c)) return alternate
  return primary
}

export function journeyPlan(lesson, method, language) {
  const [a,b,c] = lesson.values
  const en = language === 'en'
  const rows = []
  function step(expression, english, hindi, hint, help) {
    const {result:value} = calculate(expression)
    rows.push({expression, value, prompt: en ? english : hindi, hint: en ? hint : help})
    return value
  }
  function plus(x,y) {
    return step(`${x} + ${y}`, `What is ${x} plus ${y}?`, `${x} में ${y} जोड़ो। कितने हुए?`,
      'Add the tens, then the ones.', 'पहले दहाई जोड़ो, फिर इकाई।')
  }
  function less(x,y) {
    return step(`${x} − ${y}`, `Take ${y} from ${x}. What’s left?`, `${x} में से ${y} हटाओ। कितने बचे?`,
      `Count up from ${y} to ${x}.`, `${y} से ${x} तक आगे गिनो।`)
  }
  switch (method) {
    case 'bill': less(a, plus(b,c)); break
    case 'wallet': less(less(a,b), c); break
    case 'stops': plus(less(a,b), c); break
    case 'balance': less(a, less(b,c)); break
    case 'share': {
      const chunk = Math.floor(a / b / 10) * 10
      const used = step(`${b} × ${chunk}`, `Give each group ${chunk}. How many have you used?`, `हर हिस्से में ${chunk} रखो। कुल कितने रखे?`,
        `There are ${b} groups.`, `कुल ${b} हिस्से हैं।`)
      const rest = less(a, used)
      const extra = step(`${rest} ÷ ${b}`, `Split the remaining ${rest} into ${b} groups. How many more per group?`,
        `बचे हुए ${rest} को ${b} हिस्सों में बाँटो। हर हिस्से में कितने और?`,
        `What times ${b} makes ${rest}?`, `${b} को कितनी बार लेने से ${rest} मिलेंगे?`)
      plus(chunk,extra)
      break
    }
    case 'runs': {
      const runs = (n,k) => step(`${n} × ${k}`, `What is ${n} times ${k}?`, `${n} बार ${k} कितने हुए?`,
        `Count in steps of ${k}.`, `${k} के कदमों में गिनो।`)
      plus(plus(runs(a,6), runs(b,4)),c)
    }
  }
  return rows
}
