import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createState, press, getDisplay, keyFromEvent } from '../src/calculator.mjs';

function run(keys, start = createState()) {
  return (Array.isArray(keys) ? keys : [...keys]).reduce((state, key) => press(state, key), start);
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

const science = () => press(createState(), 'Scientific');
const sci = (...keys) => run(keys, science());
const result = (...keys) => getDisplay(sci(...keys, '='));

function near(actual, expected) {
  assert.ok(Math.abs(Number(actual) - expected) < 1e-10, `${actual} ≈ ${expected}`);
}

test('scientific operators use precedence, grouping and right-associative powers', () => {
  assert.equal(result(...'2+3*4'), '14');
  assert.equal(result(...'2*(3+4)'), '14');
  assert.equal(result(...'9-6/3-1'), '6');
  assert.equal(result(...'2^3^2'), '512');
  assert.equal(result(...'-2^2'), '-4');
});

test('trig and inverse trig support both angle settings', () => {
  for (const [fn, degrees, radians, expected] of [
    ['sin', '30', ['pi', '/', '6'], 0.5],
    ['cos', '60', ['pi', '/', '3'], 0.5],
    ['tan', '45', ['pi', '/', '4'], 1],
  ]) {
    near(result(fn, ...degrees, ')'), expected);
    near(result('Rad', fn, ...radians, ')'), expected);
    near(result(`a${fn}`, ...String(expected), ')'), Number(degrees));
    near(result('Rad', `a${fn}`, ...String(expected), ')'), Number(degrees) * Math.PI / 180);
  }
  near(result('Rad', 'sin', 'pi', '/', '2', ')'), 1);
  near(result('Rad', 'sin', ...'30)', 'Deg'), 0.5);
});

test('powers, roots, logarithms, constants and reciprocal', () => {
  for (const [keys, expected] of [
    [['2', 'cube'], 8], [['3', 'square'], 9], [['exp', '1', ')'], Math.E],
    [['pow10', '2', ')'], 100], [['8', '1', 'root', '4'], 3],
    [['cbrt', ...'-8)'], -2], [['sqrt', '9', ')'], 3],
    [['ln', 'e', ')'], 1], [['log', ...'100)'], 2], [['pi'], Math.PI],
    [['4', 'recip'], 0.25], [['0', '!'], 1], [['5', '!'], 120],
  ]) near(result(...keys), expected);
});

test('percent, sign, exponent, and editing', () => {
  assert.equal(result(...'200+25%'), '200.25');
  assert.equal(result(...'2+3', 'neg'), '-1');
  assert.equal(result(...'2+3', 'neg', 'neg'), '5');
  assert.equal(result(...'1.2', 'EXP', ...'-3'), '0.0012');
  assert.equal(result('1', 'EXP', ...'+3'), '1000');
  assert.equal(result('2', 'sin', 'Back'), '2');
  assert.equal(result(...'22', 'Back'), '2');
  assert.equal(getDisplay(sci(...'2+3', 'AC')), '0');
  assert.equal(result(...'2+3=', '*', '4'), '20');
  assert.equal(result(...'2+3=7'), '7');
});

test('answer and memory are independent and persist across clear and mode changes', () => {
  assert.equal(result('Ans', '+', 'MR'), '0');
  const stored = sci(...'2+3=', 'AC', ...'2+3', 'M+', 'AC', '2', 'M-', 'AC', 'Rad');
  const plain = run(['Plain', ...'2+3*4='], stored);
  assert.equal(getDisplay(plain), '20');
  const returned = press(plain, 'Scientific');
  assert.equal(getDisplay(returned), '0');
  assert.equal(getDisplay(run(['MR', '='], returned)), '3');
  assert.equal(getDisplay(run(['Ans', '='], returned)), '5');
  near(getDisplay(run(['sin', 'pi', '/', '2', ')', '='], returned)), 1);
  assert.equal(getDisplay(run(['Plain', 'Scientific'], sci(...'2+3'))), '0');
  assert.equal(getDisplay(run(['Scientific', '3'], run('2+', createState()))), '3');
  assert.equal(getDisplay(run(['Scientific', 'Plain'], run('2+', createState()))), '0');
  assert.equal(getDisplay(run(['Plain', '5', 'Plain'], createState())), '5');
});

test('scientific-only keys are ignored in Plain; scientific keyboard mappings are opt-in', () => {
  const plain = createState();
  for (const key of ['(', ')', '^', 'sin', 'pi', 'Rad', 'Back', 'AC', 'Ans', 'MR', 'M+', 'M-', 'RND', 'EXP', 'neg', '%', '!']) {
    assert.equal(press(plain, key), plain, key);
  }
  for (const [key, expected] of [['(', '('], [')', ')'], ['^', '^'], ['%', '%'], ['!', '!'], ['Backspace', 'Back']]) {
    assert.equal(keyFromEvent({ key }), null);
    assert.equal(keyFromEvent({ key }, sci()), expected);
    assert.equal(keyFromEvent({ key, altKey: true }, sci()), null);
  }
});

test('random is sampled once per press and can use a deterministic source', () => {
  let calls = 0;
  const sampled = press(science(), 'RND', () => { calls++; return 0.125; });
  assert.equal(getDisplay(run('=', sampled)), '0.125');
  assert.equal(getDisplay(run('=', sampled)), '0.125');
  assert.equal(calls, 1);
  assert.match(getDisplay(press(science(), 'RND', () => 1)), /error/i);
});

test('invalid and oversized scientific calculations show a recoverable error', () => {
  for (const keys of [
    [...'2*(3+4'], [...'2)'], [...'1..5'], ['EXP', '3'], ['1', 'EXP', '-'],
    [...'1/0'], ['recip'], ['0', 'recip'], ['sqrt', ...'-1)'], ['asin', ...'2)'],
    ['tan', ...'90)'], ['Rad', 'tan', 'pi', '/', '2', ')'], ['ln', ...'0)'],
    ['1', '7', '1', '!'], [...'(-1)!'], [...'0.5!'], ['9', 'root', '0'], ['1', 'EXP', ...'999'],
    [...'10^309'], [...'1'.repeat(33)], [...'('.repeat(33), '1', ...')'.repeat(33)],
    [...'1+'.repeat(128), '1'],
  ]) {
    const errored = sci(...keys, '=');
    assert.match(getDisplay(errored), /error/i, keys.join(' '));
    assert.equal(getDisplay(run(['AC', ...'1+1='], errored)), '2');
  }
  assert.equal(getDisplay(run(['Back', ')', '='], sci(...'(2+='))), '2');
});


test('negative radicands require an odd integer degree', () => {
  near(result(...'(-8)', 'root', '3'), -2);
  assert.match(result(...'(-8)', 'root', ...'0.2'), /^Error:/);
});

test('scientific clear and failed memory operations preserve the stored values', () => {
  const failed = sci(...'5=', 'M+', 'C', ...'1/0', 'M-');
  assert.match(getDisplay(failed), /^Error:/);
  assert.equal(getDisplay(run(['C', 'MR', '+', 'Ans', '='], failed)), '10');
  const reload = createState();
  assert.equal(getDisplay(reload), '0');
  assert.equal(press(reload, 'MR'), reload);
  assert.equal(getDisplay(run(['Scientific', 'MR', '+', 'Ans', '='], reload)), '0');
  near(getDisplay(run(['Scientific', 'sin', ...'30)='], reload)), 0.5);
});


test('page starts with Plain selected and all scientific keys hidden and inert', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<input type="radio" name="mode" value="Plain" checked>/);
  assert.match(html, /<input type="radio" name="mode" value="Scientific">/);
  const section = html.match(/<section id="scientific-controls"[^>]*\bhidden\b[^>]*\binert\b[^>]*>([\s\S]*?)<\/section>/);
  assert.ok(section, 'scientific controls start hidden and inert');
  assert.match(section[1], /<input type="radio" name="angle" value="Deg" checked>/);
  assert.match(section[1], /<input type="radio" name="angle" value="Rad">/);
  const keys = Array.from(section[1].matchAll(/data-key="([^"]+)"/g), match => match[1]);
  assert.deepEqual(keys.sort(), [
    'sin', 'cos', 'tan', 'pi', 'asin', 'acos', 'atan', 'e', '^', 'cube', 'square', 'exp',
    'root', 'cbrt', 'sqrt', 'pow10', 'ln', 'log', 'recip', '!', '(', ')', 'EXP', '%',
    'neg', 'Ans', 'RND', 'Back', 'M+', 'M-', 'MR', 'AC',
  ].sort());
});
