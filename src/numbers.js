export function normalizeDigits(text) {
  return text.replace(/[०-९౦-౯]/g, digit => '०१२३४५६७८९౦౧౨౩౪౫౬౭౮౯'.indexOf(digit) % 10)
}

function normalizeText(text) {
  return normalizeDigits(text)
    .normalize('NFD')
    .replace(/\u093c/g, '')
    .normalize('NFC')
    .toLowerCase()
}

const numberWords = new Map()
function register(value, variants) {
  for (const word of variants.split(' ')) numberWords.set(normalizeText(word), value)
}
const hindi =
  'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(
    ' '
  )
hindi.forEach((word, n) => register(n, word))
const english =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' '
  )
english.forEach((word, n) => register(n, word))
;['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'].forEach((word, i) =>
  register((i + 2) * 10, word)
)
for (const [value, variants] of [
  [0.25, 'quarter पाव चौथाई ¼'],
  [0.5, 'half आधा आधी आधे aadha aadhi ½'],
  [0.75, '¾'],
  [1.5, 'डेढ़ derh dedh'],
  [2.5, 'ढाई dhai dhaai'],
  [1, 'ek ikk वन'],
  [2, 'do doh टू टु'],
  [3, 'teen tin तीनों तीनो थ्री'],
  [4, 'char chaar फोर'],
  [5, 'paanch पांच'],
  [6, 'छः छ छे छ्ह छहः che chhe chhah chah chhai chhay chha chheh सिक्स'],
  [8, 'aath एट ऐट'],
  [39, 'untalis untaalis'],
  [40, 'chaalis chalis फॉर्टी फोर्टी फोर्टि'],
  [44, 'चौवालीस चव्वालीस चौवालिस चवालीश chawalis chavalis chavaalis chawalees चौंतालीस'],
  [
    48,
    'अठतालीस अड़तैलिस अड़तालिस अढतालीस अडतालीश अडतालिश अठतालिस अड्तालीस अड़ताळीस adtalis adtaalis adhtalis adhtaalis adhtalees adtalish adtalees adtaalees athtalis arhtalis artalis athtaalis atthalis atthaalis'
  ],
  [50, 'pachaas pachas pachhas फिफ्टी'],
  [90, 'नब्बै नबें nabbe nabey nabbae नाइंटी नाइण्टी नाइंटि'],
  [
    96,
    'छियानबे छियानव्वे छियानवें छियान्वे छियानवे छियानब्बे chhiyanve chiyanve chhiyanave chiyananve chhiyaanve chhiyanwe chhiyanbe chiyanwe'
  ]
])
  register(value, variants)

const telugu = 'సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది'.split(' ')
const teluguTens = 'ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై'.split(' ')
telugu.forEach((word, n) => register(n, word))
teluguTens.forEach((word, i) => {
  const n = (i + 2) * 10
  register(n, word)
  for (let j = 1; j < 10; j++) register(n + j, word + telugu[j])
})
for (let n = 1; n <= 9; n++) register(n * 100, telugu[n] + 'వందలు ' + telugu[n] + 'వందల')
register(1, 'ఒక ఒక్క ఒకే')
register(5, 'అయిదు')
register(14, 'పద్నాల్గు')
register(18, 'పదెనిమిది')
register(40, 'నలబై')
register(80, 'ఎనబై')
register(90, 'తొంబై')

export function teluguNumber(value) {
  if (!Number.isInteger(value) || value < 0 || value >= 1000) return String(value)
  if (value < 20) return telugu[value]
  const rest = value % 100
  if (value < 100) return teluguTens[Math.floor(value / 10) - 2] + (value % 10 ? ' ' + telugu[value % 10] : '')
  const prefix = value < 200 ? (rest ? 'నూట' : 'వంద') : telugu[Math.floor(value / 100)] + (rest ? ' వందల' : ' వందలు')
  return rest ? prefix + ' ' + teluguNumber(rest) : prefix
}

const tens = /^(?:నలబై|ఎనబై|తొంబై|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|फॉर्टी|फोर्टी|फोर्टि|नाइंटी|नाइण्टी|नाइंटि)$/
const hundreds = /^(?:వంద|వందలు|వందల|నూరు|నూట|सौ|sau|sow|sao|so|sauu|hundred|हंड्रेड)$/
const oneAndHalf = /^(?:डेढ|डेढ़|derh|dedh|de[rh]+dh|डेड़)$/
function wordValue(word) {
  if (/^[−-]?\d+(\.\d+)?$/.test(word)) return Number(word.replace('−', '-'))
  if (/^\d+[/⁄]\d+$/.test(word)) {
    const [top, bottom] = word.split(/[/⁄]/).map(Number)
    return bottom ? top / bottom : undefined
  }
  return numberWords.get(word) ?? numberWords.get(word.replace(/(?:ని|ను|కి|కు|తో|లో|గా)$/u, ''))
}

export function readNumbers(text, language) {
  const total = /(?:^\s*|\b(?:got|equals|(?:answer|total)\s+is)\s+)([1-9]00)\s+and\s+([1-9]\d?)\s*[.!?।]?\s*$/id.exec(text)
  const tokens = [...text.matchAll(/(?<![\p{N}\p{L}])[−-][0-9०-९౦-౯]+(?:\.[0-9०-९౦-౯]+)?|[0-9०-९౦-౯]+(?:[./⁄][0-9०-९౦-౯]+)?|[½¼¾]|[\p{L}\p{M}]+/gu)].map((m) => ({
    word: (language === 'en' || language === 'te') && /^(do|so|teen|tin|char|sow)$/i.test(m[0]) ? '' : normalizeText(m[0]),
    start: m.index,
    end: m.index + m[0].length
  }))
  const result = []
  const joined = (left, right) => !!left && !!right && /^[\s‑–-]*$/u.test(text.slice(left.end, right.start))
  const small = (index) => {
    const token = tokens[index]
    if (!token) return null
    const value = wordValue(token.word)
    if (value === undefined) return null
    const next = tokens[index + 1]
    if ((tens.test(token.word) || teluguTens.includes(token.word)) && joined(token, next)) {
      const unit = wordValue(next.word)
      if (unit >= 1 && unit <= 9) return { value: value + unit, last: index + 1 }
    }
    return { value, last: index }
  }
  for (let i = 0; i < tokens.length; i++) {
    const first = i
    const word = tokens[i].word
    let part = small(i)
    if (oneAndHalf.test(word) && joined(tokens[i], tokens[i + 1]) && hundreds.test(tokens[i + 1].word)) {
      part = { value: 150, last: i + 1 }
    } else if (total && tokens[i].start === total.indices[1][0]) {
      part = { value: Number(total[1]) + Number(total[2]), last: i + 2 }
    } else if (word.endsWith('వందల') && part && joined(tokens[i], tokens[i + 1])) {
      const remainder = small(i + 1)
      if (remainder && remainder.value < 100) part = { value: part.value + remainder.value, last: remainder.last }
    } else if (word === 'one' && joined(tokens[i], tokens[i + 1]) && tens.test(tokens[i + 1].word)) {
      const remainder = small(i + 1)
      part = { value: 100 + remainder.value, last: remainder.last }
    } else {
      const h = hundreds.test(word) ? i : i + 1
      if (
        (h === i || (part && part.value > 0 && part.value < 10 && joined(tokens[i], tokens[h]))) &&
        tokens[h] &&
        hundreds.test(tokens[h].word)
      ) {
        let tail = h + 1
        if (tokens[tail]?.word === 'and') tail++
        const remainder =
          joined(tokens[h], tokens[h + 1]) && joined(tokens[tail - 1], tokens[tail]) ? small(tail) : null
        const useTail = remainder && remainder.value < 100
        part = {
          value: (h === i ? 1 : part.value) * 100 + (useTail ? remainder.value : 0),
          last: useTail ? remainder.last : h
        }
      }
    }
    if (!part) continue
    if (!Number.isFinite(part.value)) return []
    i = part.last
    result.push({
      value: part.value,
      raw: text.slice(tokens[first].start, tokens[i].end),
      start: tokens[first].start,
      end: tokens[i].end
    })
  }
  return result
}

export function hindiNumber(value) {
  if (!Number.isInteger(value) || value < 0 || value >= 1000) return String(value)
  if (value < 100) return hindi[value]
  const hundreds = hindi[Math.floor(value / 100)] + ' सौ'
  return value % 100 ? hundreds + ' ' + hindi[value % 100] : hundreds
}
