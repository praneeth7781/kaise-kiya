export const minPasswordLength = 8
export const maxPasswordLength = 256

export function validPassword(text) {
  return typeof text === 'string' && text.length <= maxPasswordLength &&
    [...text].length >= minPasswordLength && !!text.trim()
}
