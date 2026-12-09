/**
 * Browser-independent state machine for the calculator.
 * States are never modified; every accepted key produces a fresh state.
 */

const ERROR_DISPLAY = 'Cannot divide by zero';
const OPERATORS = new Set(['+', '-', '*', '/']);
const DIGITS = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

function createPlain() {
  return {
    display: '0',
    accumulator: null,
    operator: null,
    waiting: false,
    error: false,
  };
}

/** Format a finite calculation result to at most twelve significant digits. */
export function formatNumber(n) {
  if (!Number.isFinite(n)) {
    throw new TypeError('formatNumber expects a finite number');
  }

  const rounded = Number(n.toPrecision(12));
  if (Object.is(rounded, -0) || rounded === 0) return '0';

  const absolute = Math.abs(rounded);
  if (absolute >= 1e12 || absolute < 1e-9) {
    // toExponential(11) supplies no more than twelve significant digits.
    const [mantissa, exponent] = rounded.toExponential(11).split('e');
    const tidyMantissa = mantissa.includes('.')
      ? mantissa.replace(/(?:\.0+|(?<=\..*?)0+)$/, '')
      : mantissa;
    // Number's exponent already includes an explicit sign for positive values.
    return `${tidyMantissa}e${exponent}`;
  }

  // Select enough decimal places to retain all twelve significant digits, then
  // remove insignificant typed-in calculation zeros.
  const magnitude = Math.floor(Math.log10(absolute));
  const places = Math.max(0, 11 - magnitude);
  return rounded.toFixed(places).replace(/\.0+$|(?<=\..*?)0+$/, '');
}

function evaluate(left, operator, right) {
  switch (operator) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/': return right === 0 ? null : left / right;
    default: return null;
  }
}

function errorState() {
  return {
    display: ERROR_DISPLAY,
    accumulator: null,
    operator: null,
    waiting: false,
    error: true,
  };
}

function digitCount(display) {
  return (display.match(/\d/g) || []).length;
}

function enterDigit(state, digit) {
  if (!state.waiting && digitCount(state.display) >= 12) return state;

  let display;
  if (state.waiting || state.display === '0') {
    display = digit;
  } else {
    display = state.display + digit;
  }
  return { ...state, display, waiting: false };
}

function enterDecimal(state) {
  if (state.waiting) {
    return { ...state, display: '0.', waiting: false };
  }
  if (state.display.includes('.')) return state;
  return { ...state, display: `${state.display}.` };
}

function enterOperator(state, operator) {
  if (state.operator !== null) {
    if (state.waiting) {
      // The right operand has not begun: replace the pending operation.
      return { ...state, operator };
    }

    const result = evaluate(state.accumulator, state.operator, Number(state.display));
    if (result === null) return errorState();
    return {
      ...state,
      display: formatNumber(result),
      accumulator: result,
      operator,
      waiting: true,
    };
  }

  return {
    ...state,
    accumulator: Number(state.display),
    operator,
    waiting: true,
  };
}

function enterEquals(state) {
  if (state.operator === null) return state;

  // The displayed left value is also the implicit right operand when no right
  // entry was made after an operator.
  const result = evaluate(state.accumulator, state.operator, Number(state.display));
  if (result === null) return errorState();
  return {
    ...state,
    display: formatNumber(result),
    accumulator: result,
    operator: null,
    waiting: true,
  };
}

/** Return the state resulting from one calculator key press. */
function pressPlain(state, key) {
  if (state.error) return key === 'C' ? createPlain() : state;
  if (key === 'C') return createPlain();
  if (DIGITS.has(key)) return enterDigit(state, key);
  if (key === '.') return enterDecimal(state);
  if (OPERATORS.has(key)) return enterOperator(state, key);
  if (key === '=') return enterEquals(state);
  return state;
}

/** Translate a KeyboardEvent-like object to a calculator key. */
export function keyFromEvent(event, mode = 'plain') {
  if (!event || event.ctrlKey || event.metaKey || event.altKey) return null;
  const { key } = event;
  if (typeof key !== 'string') return null;
  if (DIGITS.has(key)) return key;
  if (key === '.' || key === ',') return '.';
  if (key === '+' || key === '-') return key;
  if (key === '*' || key === 'x' || key === 'X') return '*';
  if (key === '/') return '/';
  if (key === 'Enter' || key === '=') return '=';
  if (key === 'Escape') return mode === 'scientific' ? 'AC' : 'C';
  if (mode === 'scientific') {
    if (key === 'Backspace') return 'Back';
    if (['(', ')', '^', '!', '%'].includes(key)) return key;
  }
  return null;
}

export function getDisplay(state) {
  return state.display;
}

const MAX_TOKENS = 128;
const MAX_DEPTH = 32;
const NUMBER = /^\d+(?:\.\d*)?(?:E[+-]?\d+)?$/;
const PARTIAL = /^\d+(?:\.\d*)?(?:E[+-]?\d*)?$/;
const FUNCTIONS = new Map([
  ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan],
  ['asin', Math.asin], ['acos', Math.acos], ['atan', Math.atan],
  ['exp', Math.exp], ['pow10', (x) => 10 ** x], ['sqrt', Math.sqrt],
  ['cbrt', Math.cbrt], ['ln', Math.log], ['log', Math.log10],
]);
const LABELS = new Map([
  ['pi', 'π'], ['square', '²'], ['cube', '³'], ['reciprocal', '⁻¹'],
  ['root', ' ⁿ√ '], ['*', '×'], ['/', '÷'], ['-', '−'],
  ['exp', 'e^'], ['pow10', '10^'],
]);
const INFIX = new Map([['+', 1], ['-', 1], ['*', 2], ['/', 2], ['^', 4], ['root', 4]]);
const POSTFIX = new Set(['square', 'cube', 'reciprocal', '!', '%']);

function finite(value) {
  if (!Number.isFinite(value)) throw new RangeError('Invalid or non-finite result');
  return value;
}

function factorial(value) {
  if (!Number.isInteger(value) || value < 0 || value > 170) throw new RangeError('Invalid factorial');
  let result = 1;
  for (let i = 2; i <= value; i++) result *= i;
  return result;
}

function binary(left, op, right) {
  switch (op) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/': return left / right;
    case '^': return left ** right;
    case 'root':
      if (right === 0) return NaN;
      return left < 0 && Number.isInteger(right) && Math.abs(right % 2) === 1
        ? -((-left) ** (1 / right)) : left ** (1 / right);
  }
}

function startsValue(token) {
  return typeof token === 'number' || PARTIAL.test(token) || token === '(' ||
    token === 'pi' || token === 'e' || FUNCTIONS.has(token);
}

function endsValue(token) {
  return typeof token === 'number' || PARTIAL.test(token) || token === ')' ||
    token === 'pi' || token === 'e' || POSTFIX.has(token);
}

function isTangentPole(value, angle) {
  if (angle === 'deg') return Math.abs(value % 180) === 90;
  // Compare in half-turns so roundoff in later periods does not hide a pole.
  // Cap the tolerance so large inputs do not create a wide exclusion zone.
  const halfTurns = Math.abs(value / Math.PI);
  const pole = Math.floor(halfTurns) + 0.5;
  return Math.abs(halfTurns - pole) <= Math.min(1e-12, Number.EPSILON * halfTurns) && pole % 1 === 0.5;
}

function calculate(tokens, angle) {
  let cursor = 0;
  const peek = () => tokens[cursor];
  const close = () => {
    if (tokens[cursor++] !== ')') throw new SyntaxError('Expected closing parenthesis');
  };

  function expression(min, depth) {
    if (depth > MAX_DEPTH) throw new RangeError('Expression nesting limit');
    const token = tokens[cursor++];
    let value;
    if (typeof token === 'number' || NUMBER.test(token)) value = Number(token);
    else if (token === 'pi' || token === 'e') value = token === 'pi' ? Math.PI : Math.E;
    else if (token === '+' || token === '-') value = (token === '-' ? -1 : 1) * expression(3, depth + 1);
    else if (token === '(' || FUNCTIONS.has(token)) {
      if (token !== '(' && tokens[cursor++] !== '(') throw new SyntaxError('Expected opening parenthesis');
      value = expression(1, depth + 1);
      close();
      if (token !== '(') {
        if (['sin', 'cos', 'tan'].includes(token)) {
          if (token === 'tan' && isTangentPole(value, angle)) {
            throw new RangeError('Undefined tangent');
          }
          if (angle === 'deg') value = (value % 360) * (Math.PI / 180);
        }
        value = FUNCTIONS.get(token)(value);
        if (angle === 'deg' && ['asin', 'acos', 'atan'].includes(token)) value *= 180 / Math.PI;
      }
    } else throw new SyntaxError('Expected an operand');
    finite(value);

    while (cursor < tokens.length) {
      const next = peek();
      if (POSTFIX.has(next)) {
        cursor++;
        if (next === '!') value = factorial(value);
        if (next === '%') value /= 100;
        if (next === 'square') value **= 2;
        if (next === 'cube') value **= 3;
        if (next === 'reciprocal') value = 1 / value;
      } else {
        const implicit = startsValue(next);
        const op = implicit ? '*' : next;
        const precedence = INFIX.get(op);
        if (!precedence || precedence < min) break;
        if (!implicit) cursor++;
        value = binary(value, op, expression(precedence === 4 ? 4 : precedence + 1, depth + 1));
      }
      finite(value);
    }
    return value;
  }

  const result = expression(1, 0);
  if (cursor !== tokens.length) throw new SyntaxError('Unexpected token');
  return result;
}

function resetScientific(saved) {
  return { ...saved, tokens: [], display: '0', error: false, result: false };
}

export function createState() {
  return { ...createPlain(), mode: 'plain', scientific: resetScientific({ angle: 'deg', answer: 0, memory: 0 }) };
}

function scientificDisplay(tokens) {
  return tokens.length ? tokens.map((token, index) => {
    const separator = endsValue(tokens[index - 1]) && startsValue(token) ? LABELS.get('*') : '';
    if (typeof token !== 'number') return separator + (LABELS.get(token) ?? token);
    const label = Number.isFinite(Number(token.toPrecision(12))) ? formatNumber(token) : token.toString();
    return separator + (tokens.length > 1 && token < 0 ? `(${label})` : label);
  }).join('') : '0';
}

const SCI_KEYS = new Set([
  ...DIGITS, ...INFIX.keys(), ...POSTFIX, ...FUNCTIONS.keys(),
  '.', '(', ')', 'pi', 'e', 'Ans', 'RND', 'M+', 'M-', 'MR', 'AC', 'Back', 'sign', 'EXP', '=', 'deg', 'rad',
]);

function editScientific(tokens, key, saved, random) {
  const last = tokens.at(-1);
  const entry = typeof last === 'string' && PARTIAL.test(last);
  if (DIGITS.has(key)) {
    if (!entry) tokens.push(key);
    else {
      const [mantissa, exponent] = last.split('E');
      if (exponent === undefined && mantissa === '0') tokens[tokens.length - 1] = key;
      else {
        if (mantissa.replace('.', '').length >= 12 && exponent === undefined ||
            exponent !== undefined && exponent.replace(/^[+-]/, '').length >= 3) {
          throw new RangeError('Number entry limit');
        }
        tokens[tokens.length - 1] += key;
      }
    }
  } else if (key === '.') {
    if (!entry) tokens.push('0.');
    else if (!/[.E]/.test(last)) tokens[tokens.length - 1] += '.';
  } else if (key === 'EXP') {
    if (entry && !last.includes('E')) tokens[tokens.length - 1] += 'E';
    else throw new SyntaxError('EXP requires a mantissa');
  } else if ((key === '+' || key === '-') && entry && last.endsWith('E')) {
    tokens[tokens.length - 1] += key;
  } else if (key === 'Back') {
    if (entry && last.length > 1) tokens[tokens.length - 1] = last.slice(0, -1);
    else {
      tokens.pop();
      if (last === '(' && FUNCTIONS.has(tokens.at(-1))) tokens.pop();
    }
  } else if (key === 'sign') {
    if (entry && last.includes('E')) {
      tokens[tokens.length - 1] = last.replace(/E([+-]?)/, (_, sign) => sign === '-' ? 'E' : 'E-');
    } else changeSign(tokens);
  } else if (FUNCTIONS.has(key)) tokens.push(key, '(');
  else if (key === 'Ans') tokens.push(saved.answer);
  else if (key === 'MR') tokens.push(saved.memory);
  else if (key === 'RND') {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Invalid random value');
    tokens.push(value);
  } else tokens.push(key);
}

function changeSign(tokens) {
  let index = tokens.length - 1;
  while (POSTFIX.has(tokens[index])) index--;
  if (tokens[index] === ')') {
    let depth = 1;
    while (depth && --index >= 0) {
      if (tokens[index] === ')') depth++;
      if (tokens[index] === '(') depth--;
    }
    if (FUNCTIONS.has(tokens[index - 1])) index--;
  }
  const token = tokens[index];
  if (index < 0 || INFIX.has(token) || token === '(' && index === tokens.length - 1) {
    tokens.push('-');
    return;
  }
  const previous = tokens[index - 2];
  if (tokens[index - 1] === '-' && (index === 1 || previous === '(' || INFIX.has(previous))) {
    tokens.splice(index - 1, 1);
  } else {
    tokens.splice(index, 0, ...(endsValue(tokens[index - 1]) ? ['*', '-'] : ['-']));
  }
}

function pressScientific(saved, key, random) {
  if (key === 'AC') return resetScientific(saved);
  if (key === 'deg' || key === 'rad') return key === saved.angle ? saved : { ...saved, angle: key };
  if (saved.error) return saved;
  try {
    if (key === '=' || key === 'M+' || key === 'M-') {
      const value = saved.tokens.length ? calculate(saved.tokens, saved.angle) : 0;
      if (key === 'M+') return { ...saved, memory: finite(saved.memory + value) };
      if (key === 'M-') return { ...saved, memory: finite(saved.memory - value) };
      return { ...saved, answer: value, tokens: [value], display: scientificDisplay([value]), result: true };
    }
    const continuation = INFIX.has(key) || POSTFIX.has(key) || ['sign', 'Back', 'EXP'].includes(key);
    const tokens = saved.result && !continuation ? [] : [...saved.tokens];
    editScientific(tokens, key, saved, random);
    let nesting = 0;
    for (const token of tokens) {
      if (token === ')') nesting--;
      if (token === '(' && ++nesting > MAX_DEPTH) throw new RangeError('Grouping limit');
    }
    if (tokens.length > MAX_TOKENS) throw new RangeError('Expression limit');
    return { ...saved, tokens, display: scientificDisplay(tokens), result: false };
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof RangeError)) throw error;
    return { ...saved, display: 'Error', error: true };
  }
}

export function press(state, key, random = Math.random) {
  if (key === 'plain' || key === 'scientific') {
    if (state.mode === key) return state;
    return { ...createPlain(), mode: key, scientific: resetScientific(state.scientific) };
  }
  if (state.mode === 'scientific') {
    if (!SCI_KEYS.has(key)) return state;
    const scientific = pressScientific(state.scientific, key, random);
    return scientific === state.scientific ? state : { ...state, scientific, display: scientific.display };
  }
  const next = pressPlain(state, key);
  return next === state ? state : { ...next, mode: 'plain', scientific: state.scientific };
}
