export const openingQuestion = 'आम अड़तालीस रुपये किलो हैं। तीन किलो आम के कितने रुपये होंगे?'
export const lessonContext = Object.freeze({ rate: 48, kilograms: 3, currency: 'INR', item: 'mangoes', question: openingQuestion })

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
