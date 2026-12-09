import { createState, press, keyFromEvent, getDisplay } from './calculator.mjs';

let state = createState();

const displayEl = document.getElementById('display');
const modeEl = document.getElementById('mode');
const plainKeys = document.getElementById('plain-keys');
const scientificKeys = document.getElementById('scientific-keys');
const angles = scientificKeys.querySelectorAll('input[name=angle]');

function render() {
  displayEl.textContent = getDisplay(state);
  modeEl.value = state.mode;
  plainKeys.hidden = state.mode !== 'plain';
  scientificKeys.hidden = state.mode !== 'scientific';
  for (const angle of angles) angle.checked = angle.value === state.scientific.angle;
}

function send(key) {
  if (!key) return;
  state = press(state, key);
  render();
}

modeEl.addEventListener('change', () => send(modeEl.value));

for (const [mode, keypad] of [['plain', plainKeys], ['scientific', scientificKeys]]) {
  for (const button of keypad.querySelectorAll('button[data-key]')) {
    button.addEventListener('click', () => {
      if (state.mode === mode) send(button.dataset.key);
    });
  }
}

for (const angle of angles) {
  angle.addEventListener('change', () => {
    if (state.mode === 'scientific' && angle.checked) send(angle.value);
  });
}

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

  // Enter or Space on a focused calculator button must keep native button
  // behavior: the browser fires a click, which sends that button's data-key.
  const target = event.target;
  if (target === modeEl || [...angles].includes(target)) return;
  const focusedButton =
    target && typeof target.closest === 'function' ? target.closest('button[data-key]') : null;
  if (focusedButton && (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')) {
    return;
  }

  const key = keyFromEvent(event, state.mode);
  if (!key) return;
  event.preventDefault();
  send(key);
});

render();
