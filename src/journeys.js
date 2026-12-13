import { translator } from './languages.js'
import { calculate } from '../server/calculator.js'

const labels = {
  bill: ['पहले कुल दाम', 'Add the prices first', 'ముందు ధరలు కలుపు'],
  wallet: ['एक-एक करके घटाओ', 'Pay one at a time', 'ఒక్కొక్కటిగా తీసేయి'],
  stops: ['हर पड़ाव का हिसाब', 'Follow the stops', 'ప్రతి స్టాప్‌లో లెక్కించు'],
  balance: ['कुल कितने कम हुए', 'Find the net change', 'మొత్తం ఎంత తగ్గిందో చూడు'],
  share: ['बराबर बाँटो', 'Share in chunks', 'విడతలుగా పంచు'],
  runs: ['चौके और छक्के', 'Count boundaries', 'ఫోర్లు, సిక్స్‌లు లెక్కించు']
}

export const paths = {
  notebooks: { methods: ['bill', 'wallet'], first: [100, 37, 28] },
  tickets: { methods: ['stops', 'balance'], first: [34, 12, 9] },
  sweets: { methods: ['share'], first: [72, 6] },
  cricket: { methods: ['runs'], first: [4, 5, 8] }
}

export function journeyLabels(language) {
  const t = translator(language)
  return Object.fromEntries(Object.entries(labels).map(([key, names]) => [key, t(...names)]))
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
  const t = translator(language)
  if (lesson.item === 'practice' && lesson.kind === 'notebooks') return t(`${a} में से ${b} और ${c} का जोड़ घटाओ। इसे कैसे हल करोगे?`,
    `Subtract the sum of ${b} and ${c} from ${a}. How would you work it out?`,
    `${b}, ${c} కలిపి ఆ మొత్తాన్ని ${a} నుంచి తీసేయి. ఎలా చేస్తావు?`)
  if (lesson.item === 'practice') return formula(lesson) + t('। इसे कैसे हल करोगे?', '. How would you work it out?', '. ఈ లెక్క ఎలా చేస్తావు?')
  switch (lesson.kind) {
    case 'notebooks': return t(`₹${b} की कॉपी और ₹${c} का पेन लिया। ₹${a} दिए। कितने वापस मिलेंगे?`,
      `A notebook costs ₹${b} and a pen ₹${c}. You pay ₹${a}. How much change?`,
      `ఒక నోట్‌బుక్ ధర ₹${b}, పెన్ను ధర ₹${c}. ₹${a} ఇస్తే ఎంత చిల్లర వస్తుంది?`)
    case 'tickets': return t(`बस में ${a} लोग थे। ${b} उतरे, फिर ${c} चढ़े। अब कितने लोग हैं?`,
      `${a} people are on a bus. ${b} get off and ${c} get on. How many are on the bus now?`,
      `బస్సులో ${a} మంది ఉన్నారు. ${b} మంది దిగారు. తర్వాత ${c} మంది ఎక్కారు. ఇప్పుడు ఎంతమంది ఉన్నారు?`)
    case 'sweets': return t(`${a} लड्डू ${b} दोस्तों में बराबर बाँटो। हर किसी को कितने मिलेंगे?`,
      `Share ${a} laddoos equally among ${b} friends. How many does each get?`,
      `${a} లడ్డూలను ${b} మంది స్నేహితులకు సమానంగా పంచు. ఒక్కొక్కరికి ఎన్ని వస్తాయి?`)
    case 'cricket': return t(`तुमने ${a} छक्के, ${b} चौके और ${c} बार एक रन लिया। कुल कितने रन बने?`,
      `You hit ${a} sixes, ${b} fours and ${c} singles. How many runs did you score?`,
      `నువ్వు ${a} సిక్స్‌లు, ${b} ఫోర్లు, ${c} సింగిల్స్ కొట్టావు. మొత్తం ఎన్ని పరుగులు చేశావు?`)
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
  const t = translator(language)
  const rows = []
  function step(expression, prompt, hint) {
    const {result:value} = calculate(expression)
    rows.push({expression, value, prompt, hint})
    return value
  }
  function plus(x,y) {
    return step(`${x} + ${y}`, t(`${x} में ${y} जोड़ो। कितने हुए?`, `What is ${x} plus ${y}?`, `${x}కి ${y} కలిపితే ఎంత?`),
      t('पहले दहाई जोड़ो, फिर इकाई।', 'Add the tens, then the ones.', 'ముందు పదులు, తర్వాత ఒకట్లు కలుపు.'))
  }
  function less(x,y) {
    return step(`${x} − ${y}`, t(`${x} में से ${y} हटाओ। कितने बचे?`, `Take ${y} from ${x}. What’s left?`, `${x} నుంచి ${y} తీసేస్తే ఎంత మిగులుతుంది?`),
      t(`${y} से ${x} तक आगे गिनो।`, `Count up from ${y} to ${x}.`, `${y} నుంచి ${x} వరకు ముందుకు లెక్కించు.`))
  }
  switch (method) {
    case 'bill': less(a, plus(b,c)); break
    case 'wallet': less(less(a,b), c); break
    case 'stops': plus(less(a,b), c); break
    case 'balance': less(a, less(b,c)); break
    case 'share': {
      const chunk = Math.floor(a / b / 10) * 10
      const used = step(`${b} × ${chunk}`, t(`हर हिस्से में ${chunk} रखो। कुल कितने रखे?`,
        `Give each group ${chunk}. How many have you used?`,
        `ఒక్కో గుంపుకి ${chunk} చొప్పున ఇస్తే మొత్తం ఎన్ని ఇచ్చావు?`),
        t(`कुल ${b} हिस्से हैं।`, `There are ${b} groups.`, `మొత్తం ${b} గుంపులు ఉన్నాయి.`))
      const rest = less(a, used)
      const extra = step(`${rest} ÷ ${b}`, t(`बचे हुए ${rest} को ${b} हिस्सों में बाँटो। हर हिस्से में कितने और?`,
        `Split the remaining ${rest} into ${b} groups. How many more per group?`,
        `మిగిలిన ${rest}ని ${b} గుంపులకు పంచితే ఒక్కో గుంపుకి ఇంకా ఎన్ని వస్తాయి?`),
        t(`${b} को कितनी बार लेने से ${rest} मिलेंगे?`, `What times ${b} makes ${rest}?`, `${b}ని ఎన్నిసార్లు కలిపితే ${rest} వస్తుంది?`))
      plus(chunk,extra)
      break
    }
    case 'runs': {
      const runs = (n,k) => step(`${n} × ${k}`, t(`${n} बार ${k} कितने हुए?`, `What is ${n} times ${k}?`, `${n} సార్లు ${k} ఎంత?`),
        t(`${k} के कदमों में गिनो।`, `Count in steps of ${k}.`, `ఒక్కోసారి ${k} చొప్పున లెక్కించు.`))
      plus(plus(runs(a,6), runs(b,4)),c)
    }
  }
  return rows
}
