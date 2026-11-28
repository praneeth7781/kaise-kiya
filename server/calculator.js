const symbols = { '+': '+', '-': '−', '−': '−', '*': '×', '×': '×', '/': '÷', '÷': '÷' }
const precedence = { '+': 1, '−': 1, '×': 2, '÷': 2 }
const limit = 1e9

// Only arithmetic tokens enter this parser. An unknown operand stays unknown.
export function calculate(source) {
  if (typeof source !== 'string' || source.length > 200)
    throw new Error('Expression must be at most 200 characters.')
  const parts = source.match(/\d+(?:\.\d+)?|[()+*\/÷×?−-]|\s+|./gu) || []
  const tokens = parts.filter((part) => !/^\s+$/u.test(part)).map((part) => symbols[part] || part)
  if (!tokens.length || tokens.length > 64) throw new Error('Expected one short arithmetic expression.')
  let index = 0
  let operations = 0
  function operand() {
    const token = tokens[index++]
    if (token === '−') {
      const value = operand()
      return value === null ? null : -value
    }
    if (token === '(') {
      const value = expression(1)
      if (tokens[index++] !== ')') throw new Error('Unmatched parenthesis.')
      return value
    }
    if (token === '?') return null
    if (!/^\d+(?:\.\d+)?$/.test(token) || Number(token) > limit)
      throw new Error('Expected a bounded number, parenthesis, or ?.')
    return Number(token)
  }
  function expression(rank) {
    let left = operand()
    while (Object.hasOwn(precedence, tokens[index]) && precedence[tokens[index]] >= rank) {
      const operator = tokens[index++]
      const right = expression(precedence[operator] + 1)
      operations++
      if (left === null || right === null || (operator === '÷' && right === 0)) left = null
      else if (operator === '+') left += right
      else if (operator === '−') left -= right
      else if (operator === '×') left *= right
      else left /= right
      if (left !== null && (!Number.isFinite(left) || Math.abs(left) > limit))
        throw new Error('Calculation exceeds the allowed range.')
    }
    return left
  }
  const value = expression(1)
  if (index !== tokens.length || (!operations && tokens.join('') !== '?'))
    throw new Error('Use an arithmetic operation between operands.')
  const display = tokens.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')')
  return { expression: display, result: value === null ? null : Number(value.toPrecision(12)) }
}

export const calculatorTool = {
  type: 'function',
  name: 'calculate',
  description:
    'Calculate the left sides of notebook equations. Batch every independent expression, including previously shown rows, in one call. Use digits, +, -, *, / and parentheses. Use ? for an unknown starting amount. For example, taking 7 off four times from an unspecified balance is ? - 7 - 7 - 7 - 7. Never use the first deducted amount as the starting balance. Never include an equals sign or a child’s stated answer as a substitute for the operation.',
  strict: true,
  parameters: {
    type: 'object',
    properties: { expressions: { type: 'array', items: { type: 'string' } } },
    required: ['expressions'],
    additionalProperties: false
  }
}

export function runCalculator(argumentsText, checks) {
  if (typeof argumentsText !== 'string' || argumentsText.length > 12000)
    return { error: 'Invalid calculator arguments.' }
  let args
  try {
    args = JSON.parse(argumentsText)
  } catch {
    return { error: 'Invalid calculator JSON.' }
  }
  if (
    !args ||
    Object.keys(args).length !== 1 ||
    !Array.isArray(args.expressions) ||
    !args.expressions.length ||
    args.expressions.length > 32
  )
    return { error: 'Provide between one and 32 expressions.' }
  const results = []
  for (const text of args.expressions) {
    try {
      const check = calculate(text)
      if (checks.size >= 64 && !checks.has(check.expression)) return { error: 'Too many distinct expressions.' }
      checks.set(check.expression, check)
      results.push(check)
    } catch (error) {
      results.push({ expression: typeof text === 'string' ? text.slice(0, 200) : '', error: error.message })
    }
  }
  return { calculations: results }
}
