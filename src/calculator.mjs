/**
 * Browser-independent state machine for the calculator.
 * States are never modified; every accepted key produces a fresh state.
 */

const ERROR_DISPLAY = 'Cannot divide by zero';
const OPERATORS = new Set(['+', '-', '*', '/']);
const DIGITS = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

export function createState() {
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
  if (state.error) return key === 'C' ? createState() : state;
  if (key === 'C') return createState();
  if (DIGITS.has(key)) return enterDigit(state, key);
  if (key === '.') return enterDecimal(state);
  if (OPERATORS.has(key)) return enterOperator(state, key);
  if (key === '=') return enterEquals(state);
  return state;
}

/** Translate a KeyboardEvent-like object to a calculator key. */
export function keyFromEvent(event, state) {
  if (!event || event.ctrlKey || event.metaKey || event.altKey) return null;
  const { key } = event;
  if (typeof key !== 'string') return null;
  if (state?.mode === 'Scientific') {
    if (key === 'Backspace') return 'Back';
    if (SCIENCE_KEYBOARD.has(key)) return key;
  }
  if (DIGITS.has(key)) return key;
  if (key === '.' || key === ',') return '.';
  if (key === '+' || key === '-') return key;
  if (key === '*' || key === 'x' || key === 'X') return '*';
  if (key === '/') return '/';
  if (key === 'Enter' || key === '=') return '=';
  if (key === 'Escape') return 'C';
  return null;
}

export function getDisplay(state) {
  return state.display;
}

const SCIENCE_KEYBOARD = new Set(['(', ')', '^', '%', '!']);
const MAX_INPUT = 256;
const MAX_DEPTH = 32;
const MAX_LITERAL = 32;

class CalculationError extends Error {}

function invalid(message = 'Invalid expression or result') {
  throw new CalculationError(message);
}

function finite(value) {
  if (!Number.isFinite(value)) invalid('Result is outside the supported domain or range');
  return value;
}

function factorial(value) {
  if (!Number.isInteger(value) || value < 0 || value > 170) invalid('Factorial requires an integer from 0 to 170');
  let result = 1;
  for (let n = 2; n <= value; n++) result *= n;
  return result;
}

function root(base, degree) {
  if (degree === 0) invalid('Root degree cannot be zero');
  if (base < 0) {
    if (Math.abs(degree % 2) !== 1) invalid('Negative radicands require an odd integer degree');
    return -((-base) ** (1 / degree));
  }
  return base ** (1 / degree);
}

const INFIX = new Map([
  ['+', [1, 2, (a, b) => a + b]], ['-', [1, 2, (a, b) => a - b]],
  ['*', [2, 3, (a, b) => a * b]], ['/', [2, 3, (a, b) => a / b]],
  ['^', [4, 4, (a, b) => a ** b]], ['root', [4, 4, root]],
]);
const POSTFIX = new Map([
  ['square', x => x ** 2], ['cube', x => x ** 3], ['recip', x => 1 / x],
  ['!', factorial], ['%', x => x / 100], ['neg', x => -x],
]);

function trigInput(value, angle) {
  return angle === 'Deg' ? (value % 360) * (Math.PI / 180) : value;
}

function trigOutput(value, angle) {
  return angle === 'Deg' ? value * (180 / Math.PI) : value;
}

const FUNCTIONS = new Map([
  ['sin', (x, angle) => Math.sin(trigInput(x, angle))],
  ['cos', (x, angle) => Math.cos(trigInput(x, angle))],
  ['tan', (x, angle) => {
    const radians = trigInput(x, angle);
    if (Math.abs(Math.cos(radians)) <= Number.EPSILON) invalid('Tangent is undefined at this angle');
    return Math.tan(radians);
  }],
  ['asin', (x, angle) => trigOutput(Math.asin(x), angle)],
  ['acos', (x, angle) => trigOutput(Math.acos(x), angle)],
  ['atan', (x, angle) => trigOutput(Math.atan(x), angle)],
  ['exp', Math.exp], ['pow10', x => 10 ** x], ['sqrt', Math.sqrt],
  ['cbrt', Math.cbrt], ['ln', Math.log], ['log', Math.log10],
]);

// Input is a bounded list of allowlisted key steps. Numeric literals are the
// only multi-step tokens; injected values (Ans, MR, RND) are atomic numbers.
function parseScientific(steps, angle) {
  let pos = 0;
  function take(expected) {
    if (steps[pos++] !== expected) invalid();
  }
  function literal() {
    let text = '';
    while (DIGITS.has(steps[pos]) || steps[pos] === '.') text += steps[pos++];
    if (steps[pos] === 'EXP') {
      pos++;
      text += 'e';
      if (steps[pos] === '+' || steps[pos] === '-') text += steps[pos++];
      while (DIGITS.has(steps[pos])) text += steps[pos++];
    }
    if (text.length > MAX_LITERAL) invalid('Number is too long');
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/.test(text)) invalid('Invalid number');
    return finite(Number(text));
  }
  function expression(min, depth) {
    if (depth > MAX_DEPTH) invalid('Expression is nested too deeply');
    const key = steps[pos];
    let value;
    if (DIGITS.has(key) || key === '.') {
      value = literal();
    } else {
      pos++;
      if (typeof key === 'number') value = key;
      else if (key === 'pi' || key === 'e') value = key === 'pi' ? Math.PI : Math.E;
      else if (key === '+' || key === '-') value = (key === '-' ? -1 : 1) * expression(3, depth + 1);
      else if (key === '(' || FUNCTIONS.has(key)) {
        value = expression(0, depth + 1);
        take(')');
        if (key !== '(') value = FUNCTIONS.get(key)(value, angle);
      } else invalid();
    }
    finite(value);
    while (pos < steps.length) {
      const next = steps[pos];
      if (POSTFIX.has(next)) {
        pos++;
        value = finite(POSTFIX.get(next)(value));
        continue;
      }
      const rule = INFIX.get(next);
      if (!rule || rule[0] < min) break;
      pos++;
      value = finite(rule[2](value, expression(rule[1], depth + 1)));
    }
    return value;
  }
  if (!steps.length) return 0;
  const value = expression(0, 0);
  if (pos !== steps.length) invalid();
  return value;
}

const SCIENCE_LABELS = new Map([
  ['pi', 'π'], ['EXP', 'E'], ['root', ' root '], ['*', '×'], ['/', '÷'],
  ['square', '²'], ['cube', '³'], ['recip', '⁻¹'], ['neg', '±'],
  ['exp', 'e^'], ['pow10', '10^'], ['sqrt', '√'], ['cbrt', '∛'],
  ['asin', 'sin⁻¹'], ['acos', 'cos⁻¹'], ['atan', 'tan⁻¹'],
]);

function showSteps(steps) {
  return steps.map(key => typeof key === 'number' ? formatScientific(key)
    : (SCIENCE_LABELS.get(key) ?? key) + (FUNCTIONS.has(key) ? '(' : '')).join('') || '0';
}

// At the top of the finite range, rounding to twelve digits can overflow.
function formatScientific(value) {
  return Number.isFinite(Number(value.toPrecision(12))) ? formatNumber(value) : value.toString();
}

function emptyScientific(saved = {}) {
  return {
    mode: 'Scientific', display: '0', error: false, steps: [], result: null,
    angle: saved.angle ?? 'Deg', answer: saved.answer ?? 0, memory: saved.memory ?? 0,
  };
}

function editScientific(state, steps) {
  if (steps.length > MAX_INPUT) invalid('Expression is too long');
  return { ...state, steps, display: showSteps(steps), error: false, result: null };
}

function pressScientific(state, key, random) {
  if (key === 'C' || key === 'AC') return emptyScientific(state);
  if (key === 'Deg' || key === 'Rad') return { ...state, angle: key };
  if (key === 'Back') return editScientific(state, state.steps.slice(0, -1));
  if (state.error) return state;

  if (key === '=' || key === 'M+' || key === 'M-') {
    const value = state.result ?? parseScientific(state.steps, state.angle);
    if (key === '=') {
      return { ...state, display: formatScientific(value), result: value, answer: value, steps: [] };
    }
    const memory = finite(state.memory + (key === 'M+' ? value : -value));
    return { ...state, memory };
  }

  let step = key;
  if (key === 'Ans') step = state.answer;
  else if (key === 'MR') step = state.memory;
  else if (key === 'RND') {
    step = random();
    if (typeof step !== 'number' || !(step >= 0 && step < 1)) invalid('Invalid random sample');
  } else if (!DIGITS.has(key) && !INFIX.has(key) && !POSTFIX.has(key) && !FUNCTIONS.has(key)
      && !SCIENCE_KEYBOARD.has(key) && key !== '.' && key !== 'EXP' && key !== 'pi' && key !== 'e') {
    return state;
  }

  let steps = state.steps;
  if (state.result !== null && (INFIX.has(key) || POSTFIX.has(key))) steps = [state.result];
  return editScientific(state, [...steps, step]);
}

/** Return the state resulting from one key press, without mutating the input. */
export function press(state, key, random = Math.random) {
  if (key === 'Scientific') return state.mode === key ? state : emptyScientific(state.scientific);
  if (key === 'Plain') {
    if (state.mode !== 'Scientific') return state;
    const { angle, answer, memory } = state;
    return { ...createState(), scientific: { angle, answer, memory } };
  }
  if (state.mode !== 'Scientific') {
    const next = pressPlain(state, key);
    if (next === state || !state.scientific) return next;
    return { ...next, scientific: state.scientific };
  }
  try {
    return pressScientific(state, key, random);
  } catch (error) {
    if (!(error instanceof CalculationError)) throw error;
    return { ...state, display: `Error: ${error.message}`, error: true };
  }
}
