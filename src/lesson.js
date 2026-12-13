import { journeyText, makeJourney, formula } from './journeys.js'
import { calculate } from '../server/calculator.js'
import { hindiNumber } from './numbers.js'

export const openingQuestion = 'आम अड़तालीस रुपये किलो हैं। तीन किलो आम के कितने रुपये होंगे?'
export const lessonContext = Object.freeze({ rate: 48, kilograms: 3, currency: 'INR', item: 'mangoes', question: openingQuestion })

export const stories = {
  mangoes: { title: 'आम की दुकान', unit: 'किलो', rate: 48, quantity: 3 },
  notebooks: { title: 'कॉपी की दुकान', unit: 'कॉपी', rate: 27, quantity: 4 },
  tickets: { title: 'बस का सफ़र', unit: 'टिकट', rate: 19, quantity: 5 },
  sweets: { title: 'मिठाई की दुकान' },
  cricket: { title: 'क्रिकेट का मैदान' }
}

export function makeLesson(item, rate, quantity) {
  if (!Number.isInteger(rate) || rate < 11 || rate > 99 ||
      !Number.isInteger(quantity) || quantity < 2 || quantity > 9) return null
  const price = hindiNumber(rate)
  const count = hindiNumber(quantity)
  const questions = {
    mangoes: `आम ${price} रुपये किलो हैं। ${count} किलो आम के कितने रुपये होंगे?`,
    notebooks: `एक कॉपी ${price} रुपये की है। ${count} कॉपियों के कितने रुपये होंगे?`,
    tickets: `बस का एक टिकट ${price} रुपये का है। ${count} टिकटों के कितने रुपये होंगे?`,
    practice: `${count} गुणा ${price}। अपनी कॉपी में हल करो। जवाब और तरीका बताओ।`
  }
  if (typeof item !== 'string' || !Object.hasOwn(questions, item)) return null
  return { item, rate, quantity, question: questions[item] }
}

export function teluguPrice(item, price) {
  return { mangoes: 'కిలో మామిడిపండ్ల ధర', notebooks: 'ఒక నోట్‌బుక్ ధర', tickets: 'ఒక బస్సు టికెట్ ధర' }[item] + ' ' + price + '.'
}

export function teluguCost(item, count) {
  const units = { mangoes: 'కిలోల మామిడిపండ్లకు', notebooks: 'నోట్‌బుక్కులకు', tickets: 'టికెట్లకు' }
  return `${count} ${units[item]} ఎంత చెల్లించాలి?`
}

export function questionFor(lesson, language) {
  if (lesson.kind) return journeyText(lesson, language)
  const { item, rate, quantity = lesson.kilograms } = lesson
  if (language === 'te') return item === 'practice'
    ? `${quantity} సార్లు ${rate}. కాగితంపై లెక్క చేసి, జవాబు ఎలా వచ్చిందో చెప్పు.`
    : teluguPrice(item, rate + ' రూపాయలు') + ' ' + teluguCost(item, quantity)
  if (language !== 'en') return lesson.question
  return {
    mangoes: `Mangoes cost ${rate} rupees a kilo. How much do ${quantity} kilos of mangoes cost?`,
    notebooks: `One notebook costs ${rate} rupees. How much do ${quantity} notebooks cost?`,
    tickets: `One bus ticket costs ${rate} rupees. How much do ${quantity} tickets cost?`,
    practice: `${quantity} times ${rate}. Solve it on paper. Tell me your answer and how you got it.`
  }[item]
}

export function validLesson(lesson) {
  if (!lesson || typeof lesson !== 'object') return false
  if (lesson.kind) {
    const rebuilt = makeJourney(lesson.kind, lesson.values, lesson.item === 'practice')
    return !!rebuilt && hasFields(lesson, Object.keys(rebuilt)) && rebuilt.item === lesson.item && rebuilt.question === lesson.question
  }
  const expected = Object.hasOwn(lesson, 'kilograms') ? lessonContext :
    makeLesson(lesson.item, lesson.rate, lesson.quantity)
  return !!expected && hasFields(lesson, Object.keys(expected)) &&
    Object.entries(expected).every(([key, value]) => lesson[key] === value)
}

export function product(lesson) {
  if (lesson.kind) return calculate(formula(lesson)).result
  return lesson.rate * (lesson.quantity ?? lesson.kilograms)
}

const text = value => typeof value === 'string' && value.trim().length > 0
const optionalText = value => value === null || text(value)
const optionalNumber = value => value === null || Number.isFinite(value)
const hasFields = (value, fields) => value && typeof value === 'object' &&
  Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key))

export function isStep(step) {
  return hasFields(step, ['id', 'quote', 'meaning', 'correctionQuote', 'equation', 'statedResult', 'expectedResult', 'status', 'answerQuote']) &&
    [step.id, step.quote, step.meaning, step.equation].every(text) &&
    [step.correctionQuote, step.answerQuote].every(optionalText) &&
    [step.statedResult, step.expectedResult].every(optionalNumber) &&
    ['verified', 'error', 'unclear', 'retracted'].includes(step.status)
}

export function isAnswer(answer) {
  return answer === null || (hasFields(answer, ['quote', 'value']) && text(answer.quote) && Number.isFinite(answer.value))
}
