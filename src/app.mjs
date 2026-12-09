import { createState, press, keyFromEvent, getDisplay } from './calculator.mjs';

let state = createState();

const displayEl = document.getElementById('display');
const scientificControls = document.getElementById('scientific-controls');
const modeInputs = document.querySelectorAll('input[name=mode]');
const angleInputs = document.querySelectorAll('input[name=angle]');

function render() {
  const scientific = state.mode === 'Scientific';
  if (!scientific && scientificControls.contains(document.activeElement)) modeInputs[0].focus();
  scientificControls.hidden = !scientific;
  scientificControls.inert = !scientific;
  for (const input of modeInputs) input.checked = input.value === (scientific ? 'Scientific' : 'Plain');
  for (const input of angleInputs) input.checked = input.value === (state.angle ?? state.scientific?.angle ?? 'Deg');
  displayEl.textContent = getDisplay(state);
}

function send(key) {
  if (!key) return;
  state = press(state, key);
  render();
}

document.querySelectorAll('button[data-key]').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.hidden || (scientificControls.hidden && scientificControls.contains(button))) return;
    send(button.dataset.key);
  });
});

for (const input of modeInputs) {
  input.addEventListener('change', () => { if (input.checked) send(input.value); });
}
for (const input of angleInputs) {
  input.addEventListener('change', () => { if (input.checked && !scientificControls.hidden) send(input.value); });
}

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

  // Preserve native keyboard activation for focused buttons and radios.
  const target = event.target;
  const focusedControl =
    target && typeof target.closest === 'function' ? target.closest('button[data-key], input[type=radio]') : null;
  if (focusedControl && (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')) {
    return;
  }

  const key = keyFromEvent(event, state);
  if (!key) return;
  event.preventDefault();
  send(key);
});

render();
