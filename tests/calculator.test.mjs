import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, press, getDisplay, keyFromEvent } from '../src/calculator.mjs';

function run(keys, start = createState()) {
  return (Array.isArray(keys) ? keys : [...keys]).reduce(press, start);
}

function show(keys) {
  return getDisplay(run(keys));
}

function viaKeyboard(events) {
  let state = createState();
  for (const key of events) {
    const mapped = keyFromEvent({ key });
    if (mapped !== null) state = press(state, mapped);
  }
  return getDisplay(state);
}

test('initial display is 0', () => {
  assert.equal(getDisplay(createState()), '0');
});

test('basic arithmetic', () => {
  assert.equal(show('2+3='), '5');
  assert.equal(show('7-4='), '3');
  assert.equal(show('6*4='), '24');
  assert.equal(show('8/2='), '4');
});

test('multi-digit entry and leading zeros', () => {
  assert.equal(show('123'), '123');
  assert.equal(show('007'), '7');
  assert.equal(show('12+30='), '42');
});

test('decimal arithmetic avoids floating point noise', () => {
  assert.equal(show('0.1+0.2='), '0.3');
  assert.equal(show('1.5+2.25='), '3.75');
});

test('decimal point entry', () => {
  assert.equal(show('1..5'), '1.5');
  assert.equal(show('.5'), '0.5');
  assert.equal(show('2+.5='), '2.5');
});

test('negative results are displayed', () => {
  assert.equal(show('3-5='), '-2');
});

test('chained operations evaluate left to right', () => {
  assert.equal(show('2+3*4='), '20');
  assert.equal(show('10-4/2='), '3');
  assert.equal(show('2+3+'), '5');
});

test('changing operator before right operand replaces it', () => {
  assert.equal(show('5+*3='), '15');
});

test('result can be continued with a new operator', () => {
  assert.equal(show('2+3=*4='), '20');
});

test('division by zero shows a readable error', () => {
  const display = show('8/0=');
  assert.match(display, /divide by zero/i);
  assert.match(getDisplay(run('8/0+')), /divide by zero/i);
});

test('clear resets after an error and calculator works again', () => {
  const errored = run('8/0=');
  assert.equal(getDisplay(run('C', errored)), '0');
  assert.equal(getDisplay(run('C1+1=', errored)), '2');
});

test('clear resets mid-calculation', () => {
  assert.equal(show('12+3C'), '0');
  assert.equal(show('12+3C4='), '4');
});

test('keyboard sequence matches on-screen sequence', () => {
  assert.equal(viaKeyboard(['6', '*', '4', 'Enter']), '24');
  assert.equal(show('6*4='), '24');
});

test('keyboard mappings', () => {
  assert.equal(keyFromEvent({ key: '7' }), '7');
  assert.equal(keyFromEvent({ key: '+' }), '+');
  assert.equal(keyFromEvent({ key: '-' }), '-');
  assert.equal(keyFromEvent({ key: '/' }), '/');
  assert.equal(keyFromEvent({ key: '.' }), '.');
  assert.equal(keyFromEvent({ key: '=' }), '=');
  assert.equal(keyFromEvent({ key: 'Escape' }), 'C');
  assert.equal(keyFromEvent({ key: 'a' }), null);
  assert.equal(keyFromEvent({ key: '5', ctrlKey: true }), null);
});

test('Escape resets the display to 0', () => {
  assert.equal(viaKeyboard(['9', '+', '1', 'Escape']), '0');
});

test('press does not mutate previous state', () => {
  const s = createState();
  const snapshot = { ...s };
  press(s, '5');
  assert.deepEqual(s, snapshot);
});

function scientific(keys, start = press(createState(), 'scientific')) {
  return [...keys].reduce((state, key) => press(state, key, () => 0.375), start);
}

const scientificCases = [
  ['digits, decimal and arithmetic', '12.5+3-4*6/8+90+7=', 109.5],
  ['grouping', '2*(3+4)=', 14],
  ['implicit multiplication and precedence', '2(3+4)+2*3=', 20],
  ['sin and Deg', ['deg', 'sin', ...'30)='], 0.5],
  ['cos', ['cos', ...'60)='], 0.5],
  ['tan', ['tan', ...'45)='], 1],
  ['sin inverse', ['asin', ...'.5)='], 30],
  ['cos inverse', ['acos', ...'.5)='], 60],
  ['tan inverse', ['atan', ...'1)='], 45],
  ['Rad and pi', ['rad', 'sin', 'pi', ...'/2)='], 1],
  ['power is right associative', '2^3^2=', 512],
  ['square', ['4', 'square', '='], 16],
  ['cube', ['4', 'cube', '='], 64],
  ['e power', ['exp', ...'1)='], Math.E],
  ['ten power', ['pow10', ...'3)='], 1000],
  ['square root', ['sqrt', ...'81)='], 9],
  ['cube root', ['cbrt', ...'-27)='], -3],
  ['nth root', ['-', '(', '3', '2', ')', 'root', '5', '='], -2],
  ['natural log and e', ['ln', 'e', ...')='], 1],
  ['common log', ['log', ...'100)='], 2],
  ['reciprocal', ['4', 'reciprocal', '='], 0.25],
  ['factorial', '5!=', 120],
  ['percent', '200*15%=', 30],
  ['sign', ['2', '+', '3', 'sign', '='], -1],
  ['EXP', ['1', '.', '2', 'EXP', '-', '3', '='], 0.0012],
  ['Back', ['1', '2', 'Back', '3', '='], 13],
  ['AC', [...'2+', 'AC', ...'4='], 4],
  ['Ans', [...'2+3=', 'Ans', ...'*2='], 10],
  ['RND', ['RND', '='], 0.375],
  ['M+, M-, MR', [...'7', 'M+', 'AC', '2', 'M-', 'AC', 'MR', '='], 5],
];

for (const [name, keys, expected] of scientificCases) {
  test(`Scientific: ${name}`, () => {
    const display = getDisplay(scientific(keys));
    assert.ok(Math.abs(Number(display) - expected) < 1e-10, display);
  });
}

test('Scientific: mode transitions discard input but retain angle, answer and memory', () => {
  const initial = createState();
  for (const action of ['rad', 'sin', 'pi', 'MR', 'RND', 'Back', 'AC', '(']) {
    assert.equal(press(initial, action), initial);
  }
  const pending = scientific(['rad', ...'8=', 'M+', ...'9+']);
  const plain = press(pending, 'plain');
  assert.equal(getDisplay(plain), '0');
  assert.equal(getDisplay(run('2+3*4=', plain)), '20');
  const resumed = press(run('7+', plain), 'scientific');
  assert.equal(getDisplay(resumed), '0');
  assert.equal(getDisplay(scientific(['Ans', '+', 'MR', '='], resumed)), '16');
  assert.equal(getDisplay(scientific(['sin', 'pi', ...'/2)='], resumed)), '1');
  const fresh = press(createState(), 'scientific');
  assert.equal(getDisplay(scientific(['Ans', '+', 'MR', '='], fresh)), '0');
  assert.equal(getDisplay(scientific(['sin', ...'30)='], fresh)), '0.5');
});

test('Scientific: errors and limits preserve answer and memory', () => {
  const saved = scientific([...'7=', 'M+']);
  for (const keys of ['2+=', '2(3=', '1/0=', '(-1)^.5=', '171!=', '2.5!=',
    ['sqrt', ...'-1)='], ['ln', ...'0)='], ['asin', ...'2)='], ['tan', ...'90)='],
    ['1', 'EXP', ...'309='], ['2', '+', 'M+'], '1'.repeat(13),
    '('.repeat(33), '1+'.repeat(140)]) {
    const error = scientific(['AC', ...keys], saved);
    assert.match(getDisplay(error), /error/i, JSON.stringify(keys));
    assert.equal(getDisplay(scientific(['AC', 'Ans', '+', 'MR', '='], error)), '14');
  }
});

test('Scientific: keyboard additions are mode-specific', () => {
  for (const [key, action] of [['(', '('], [')', ')'], ['^', '^'], ['!', '!'], ['%', '%'], ['Backspace', 'Back'], ['Escape', 'AC']]) {
    assert.equal(keyFromEvent({ key }, 'scientific'), action);
    assert.equal(keyFromEvent({ key }), key === 'Escape' ? 'C' : null);
  }
});

test('Scientific: maximum finite numbers do not display Infinity', () => {
  const result = scientific('(2-2^-52)*2^1023=');
  assert.equal(result.scientific.answer, Number.MAX_VALUE);
  assert.ok(Number.isFinite(Number(getDisplay(result))), getDisplay(result));
});

test('Scientific: changing the sign of an implicit factor does not turn it into subtraction', () => {
  assert.equal(getDisplay(scientific([...'2(3)', 'sign', '='])), '-6');
  assert.equal(getDisplay(scientific([...'2(3)', 'sign', 'sign', '='])), '6');
});

test('Scientific: typed factors work on either side of constants and groups', () => {
  assert.equal(getDisplay(scientific(['2', 'pi', '='])), getDisplay(scientific(['pi', '2', '='])));
  assert.ok(Math.abs(Number(getDisplay(scientific(['pi', '2', '=']))) - 2 * Math.PI) < 1e-10);
  assert.equal(getDisplay(scientific('(3+4)2=')), '14');
  assert.equal(getDisplay(scientific('2(3+4)=')), '14');
});

test('Scientific: pending adjacent numeric factors show multiplication', () => {
  const saved = scientific('3=');
  for (const keys of [['2', 'Ans'], ['Ans', '2']]) {
    const pending = scientific(keys, saved);
    assert.equal(getDisplay(pending), keys[0] === '2' ? '2×3' : '3×2');
    assert.equal(getDisplay(press(pending, '=')), '6');
  }
  const negative = scientific(['2', 'Ans'], scientific('-3='));
  assert.equal(getDisplay(negative), '2×(-3)');
  assert.equal(getDisplay(press(negative, '=')), '-6');
});

test('Scientific: sign toggles the exponent after digits have been entered', () => {
  const pending = scientific(['1', 'EXP', '2']);
  const negative = press(pending, 'sign');
  assert.equal(getDisplay(negative), '1E-2');
  assert.equal(getDisplay(press(negative, '=')), '0.01');
  const positive = press(negative, 'sign');
  assert.equal(getDisplay(positive), '1E2');
  assert.equal(getDisplay(press(positive, '=')), '100');
});

test('Scientific: radian tangent rejects later poles without losing Ans or memory', () => {
  const saved = scientific(['rad', ...'7=', 'M+']);
  for (const factor of ['5', '-5']) {
    const error = scientific(['tan', ...factor, '*', 'pi', ...'/2)='], saved);
    assert.equal(getDisplay(error), 'Error');
    assert.equal(getDisplay(scientific(['AC', 'Ans', '=', '+', 'MR', '='], error)), '14');
  }
  const nearby = scientific(['tan', ...'5*', 'pi', ...'/2+0.000001)='], saved);
  assert.ok(Number(getDisplay(nearby)) < -900000, getDisplay(nearby));
});
