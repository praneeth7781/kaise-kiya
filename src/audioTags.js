export const audioTags = ['curious', 'excited', 'giggles', 'mischievously', 'sarcastic']

export function lessonAudioTag({ phase, session, notation, pendingNumber, coach }) {
  if (phase === 'done') return 'excited'
  if (pendingNumber || session.hearing || session.showHint) return
  if (notation?.pending) return notation.feedback ? undefined : 'curious'
  if (coach || session.localChecks) return session.ready ? 'excited' : undefined
  if (session.awaitingMethod) return 'curious'
  return session.audioTag
}
