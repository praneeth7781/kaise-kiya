export const supportTags = ['thoughtful', 'reassuring', 'encouraging', 'warmly']
const questions = [...supportTags, 'curious']
const success = ['warmly', 'encouraging', 'excited']
export const audioTags = [...questions, 'excited', 'giggles', 'mischievously', 'sarcastic']

export const deliveries = {
  question: questions, explainMethod: questions, nextStep: questions, writeStep: questions,
  retry: supportTags, repeatedDifficulty: supportTags, needsHelp: supportTags,
  solved: success, recovered: success, completedLesson: success,
  compareNotebook: questions, notebookMatches: success,
  teachChiku: questions, childTaughtChiku: [...success, 'giggles', 'mischievously']
}

export function lessonDelivery({ phase, session, notation, pendingNumber, coach, retries, hints }, language = 'hi') {
  if (phase === 'done') return { moment: 'completedLesson' }
  if (pendingNumber || session.hearing) return {}
  if (notation?.pending) return { moment: notation.feedback ? 'retry' : 'writeStep' }
  if (session.showHint) return { moment: 'needsHelp' }
  if (coach?.mode === 'hint') {
    if (coach.feedback?.language === language) {
      const { audioTag } = coach.feedback
      return supportTags.includes(audioTag) ? { audioTag } : {}
    }
    return { moment: coach.repeated ? 'repeatedDifficulty' : coach.wrong == null ? 'needsHelp' : 'retry' }
  }
  if (session.awaitingMethod) return { moment: 'explainMethod' }
  if (!coach && !session.localChecks && session.history.length) return { audioTag: session.audioTag }
  if (session.ready) return { moment: retries || hints ? 'recovered' : 'solved' }
  if (coach?.mode === 'number' || session.steps.some(row => row.status === 'error'))
    return { moment: retries > 1 ? 'repeatedDifficulty' : 'retry' }
  return { moment: coach || session.steps.length ? 'nextStep' : 'question' }
}

export function teachingDelivery({ phase, feedback }) {
  if (phase === 'done') return { moment: 'childTaughtChiku' }
  return { moment: !feedback ? 'teachChiku' : feedback === 'hint' ? 'needsHelp' : 'retry' }
}
