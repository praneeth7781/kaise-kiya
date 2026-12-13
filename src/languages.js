export const languages = { hi: 'हिन्दी', en: 'English', te: 'తెలుగు' }

export const isLanguage = code => typeof code === 'string' && Object.hasOwn(languages, code)
export const languageFor = code => isLanguage(code) ? code : 'hi'

export function translator(language) {
  return (hi, en, te) => language === 'te' ? te : language === 'en' ? en : hi
}
