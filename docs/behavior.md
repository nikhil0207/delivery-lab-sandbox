# Calculator Behavior Specification

Plain is the default mode. It provides arithmetic, decimal entry, equals and clear, with strictly left-to-right evaluation. The existing Plain rules are below; Scientific has its own rules and controls.

## Module interface (src/calculator.mjs)

Pure functions, no DOM access. State objects are treated as immutable: no function ever mutates a state it receives.

- `createState()` returns a new initial state, whose display is `"0"`.
- `press(state, key)` returns the next state.
  - If the key changes the state, it returns a new object.
  - If the key is ignored, it returns the same state object it was given (reference-equal, `press(s, k) === s`). Ignored keys are: unknown keys, any key except `C` while in the error state, a 13th digit, a second `.` in one entry, and `=` with no pending operator.
  - A key that is accepted but produces an equivalent state (for example `C` from the initial state) still returns a new object.
- `getDisplay(state)` returns the display string.
- `formatNumber(n)` returns the display string for a finite number (see Result formatting).
- `keyFromEvent(event)` returns a calculator key for a keyboard event (`{ key, ctrlKey, metaKey, altKey }`), or `null` if the key is unmapped. Missing modifier fields count as false.

Plain calculation fields (the state also holds `mode` and a Scientific substate): `{ display: string, accumulator: number|null, operator: string|null, waiting: boolean, error: boolean }`.

### Calculator keys

`"0"`-`"9"`, `"."`, `"+"`, `"-"`, `"*"`, `"/"`, `"="`, `"C"`.

On-screen buttons show the symbols +, −, ×, ÷, = and C, but call `press` with the ASCII keys above.

## Keyboard mappings

| Keyboard key | Calculator key |
| --- | --- |
| 0-9 (main row or numpad) | the same digit |
| `.` or `,` | `.` |
| `+` | `+` |
| `-` | `-` |
| `*` or `x` or `X` | `*` |
| `/` | `/` |
| `Enter` or `=` | `=` |
| `Escape` | `C` |
| anything else | ignored (`null`) |

The app calls `preventDefault()` for mapped keys, except on the native mode and angle selectors or when Enter or Space activates a focused keypad button. Modifier combinations (Ctrl, Meta, Alt) are not mapped (`null`).

## Rules

1. Initial display is `0`.
2. Digit: if the display is `0` or a new entry is waiting, it replaces the display; otherwise it appends. Entry is limited to 12 digits (the decimal point does not count); extra digits are ignored.
3. Decimal point: if a new entry is waiting it gives `0.`; if the entry already has a `.`, the key is ignored; otherwise it appends `.`.
4. Operator: if an operator is pending and an operand was entered, the pending operation is evaluated first, the result is shown and the new operator becomes pending. If no operand was entered since the last operator, the pending operator is replaced. With no previous value, the displayed value (initially 0) becomes the left operand.
5. Equals: if an operator is pending, evaluate it and show the result; the operator is cleared. With no pending operator, equals is ignored. If the right operand is missing, the displayed value is used. Repeated equals does not repeat the operation.
6. A digit after equals starts a new entry; an operator after equals continues from the result.
7. Clear (`C`, Escape): resets to the initial state, display `0`, from any state including error.
8. Division by zero: display `Cannot divide by zero`, error state set. All keys except `C` are ignored until cleared.

## Result formatting

One precision rule applies everywhere: results carry at most 12 significant digits.

- Round to 12 significant digits (`Number(n.toPrecision(12))`) to remove floating point noise, then print without trailing zeros. So 0.1 + 0.2 shows `0.3`.
- Integers show no decimal point (`4`, not `4.0`).
- Negative results use a leading `-`. Negative zero shows `0`.
- If the absolute value is at least 1e12, or nonzero and below 1e-9, use exponential notation: the mantissa has at most 12 significant digits (up to 11 fraction digits) with trailing zeros removed, followed by `e`, a sign and the exponent (for example `1e+12`, `9.99999999999e+12`, `1e-10`).
- Typed entries are shown as typed (`1.`, `1.50`) until an operator or equals is pressed.

## Behavior table

Each row starts from the cleared state. Keys are pressed in order and the final display is shown.

| Input sequence | Display after sequence | Notes |
| --- | --- | --- |
| (none) | `0` | initial |
| 7 | `7` | |
| 0 0 7 | `7` | leading zeros collapse |
| 2 + 3 = | `5` | |
| 7 - 4 = | `3` | |
| 6 * 4 = | `24` | |
| 8 / 2 = | `4` | |
| 2 + | `2` | operator shows the left operand |
| 2 + 3 | `3` | entering right operand |
| . | `0.` | |
| . 5 | `0.5` | |
| 1 . . 5 | `1.5` | second decimal point ignored |
| 1 . 5 + 2 . 5 = | `4` | |
| 0 . 1 + 0 . 2 = | `0.3` | rounding |
| 2 + 3 * 4 = | `20` | left to right |
| 2 + 3 * | `5` | chaining shows the intermediate result |
| 2 + * 3 = | `6` | operator replaced; 2 * 3 |
| 1 0 - 2 - 3 = | `5` | |
| 5 = | `5` | equals with no operator is ignored |
| 2 + 3 = = | `5` | no repeat |
| 2 + 3 = * 4 = | `20` | continue from result |
| 2 + 3 = 7 | `7` | digit after equals starts new entry |
| 2 + = | `4` | missing right operand uses the displayed value (2 + 2) |
| - 5 = | `-5` | missing left operand is 0 |
| 3 - 5 = | `-2` | |
| 1 / 3 = | `0.333333333333` | 12 significant digits |
| 9 9 9 9 9 9 9 9 9 9 9 9 * 1 0 = | `9.99999999999e+12` | exponential; 12 significant digits |
| 1 2 3 4 5 6 7 8 9 0 1 2 3 | `123456789012` | 13th digit ignored |
| 8 / 0 = | `Cannot divide by zero` | error state |
| 8 / 0 = 5 | `Cannot divide by zero` | input ignored in error |
| 8 / 0 = C | `0` | clear recovers |
| 8 / 0 = C 1 + 1 = | `2` | works again without reload |
| 5 + 3 C | `0` | clear mid-expression |
| 5 + 3 C 4 = | `4` | pending operator was discarded |
| Keyboard: 6 * 4 Enter | `24` | same as on-screen |
| Keyboard: 6 * 4 Escape | `0` | Escape clears |

## Display and accessibility

- The display is a single read-only element with `role="status"` and `aria-live="polite"`.
- Long values must not widen the page: the display scrolls or shrinks within its box.
- Every button is a native `button` element with a visible focus outline.
- At 320 CSS pixels wide there is no horizontal scrolling; the keypad is a 4-column grid.

## Scientific reference inventory — 2026-12-09 (UTC)

FACT: The task identifies [Calculator.net Scientific Calculator](https://www.calculator.net/scientific-calculator.html) as the reference. UNKNOWN: No separate dated inventory or live reference capture was available in the sandbox. This dated working inventory records implemented expectations for owner comparison, not verified live parity. The last column names cases in `tests/calculator.test.mjs` (prefixed `Scientific:`).

| Control | Expected behavior | Automated case |
| --- | --- | --- |
| 0–9, `.`, +, −, ×, ÷, = | Enter numbers and operations; a second decimal is ignored; equals evaluates and saves the answer. | digits, decimal and arithmetic |
| `(`, `)` | Group a subexpression; unbalanced groups are errors. Adjacent factors can imply multiplication; the pending display shows `×` between them. | grouping; implicit multiplication and precedence; typed factors work on either side of constants and groups; pending adjacent numeric factors show multiplication |
| Deg, Rad | Set angle units for direct inputs and inverse outputs; initial unit is Deg. | sin and Deg; Rad and pi; sin inverse |
| sin, cos, tan | Open a function call for the corresponding trig function; tangent at a pole errors in either angle unit, allowing for floating-point roundoff in Rad. | sin and Deg; cos; tan; errors and limits preserve answer and memory; radian tangent rejects later poles without losing Ans or memory |
| sin⁻¹, cos⁻¹, tan⁻¹ | Open a call for the corresponding inverse function. | sin inverse; cos inverse; tan inverse |
| π, e | Insert the corresponding mathematical constant. | Rad and pi; natural log and e |
| xʸ, x³, x² | Raise a base to the entered power, or apply a postfix cube or square. | power is right associative; cube; square |
| eˣ, 10ˣ | Open a call to raise e or 10 to the entered exponent. | e power; ten power |
| ʸ√x, ∛, √ | Enter radicand then index for nth root; cube and square root open calls. | nth root; cube root; square root |
| ln, log | Open natural and base-ten log calls, respectively. | natural log and e; common log |
| 1/x, n!, % | Postfix reciprocal, integer factorial (0–170), and division by 100. | reciprocal; factorial; percent |
| ± | Toggle the current operand's sign, or the exponent sign during EXP entry, including after exponent digits have been typed. | sign; changing the sign of an implicit factor does not turn it into subtraction; sign toggles the exponent after digits have been entered |
| EXP | After a typed mantissa, enter a signed base-ten exponent. | EXP |
| Back, AC | Delete the last input unit or clear the expression and error; AC retains angle, answer and memory. | Back; AC; errors and limits preserve answer and memory |
| Ans, RND | Insert the last successful equals result or a random value in [0, 1). | Ans; RND (injected source) |
| M+, M−, MR | Add or subtract the current evaluated expression without changing Ans; recall inserts memory. | M+, M-, MR |
| Mode | Select Plain or Scientific; switching clears pending work in both directions. | mode transitions discard input but retain angle, answer and memory |

Scientific precedence, highest first: postfix controls, right-associative powers and nth roots, unary signs, multiplication (including implicit multiplication) and division, then addition and subtraction. Close function calls explicitly with `)`. After equals, operators continue from the unrounded result; a new value starts a new expression. Keyboard arithmetic works in both modes; Scientific also accepts parentheses, `^`, `!`, `%`, and Backspace. Escape clears the active calculator. The mode and angle selectors retain native keyboard behavior.

Scientific limits are 12 mantissa digits, 3 exponent digits, 128 tokens and nesting/recursive parsing depth of at most 32. Malformed, out-of-domain, non-finite or over-limit input displays `Error`; AC (or switching modes) recovers without modifying the last successful answer or memory. The degree/radian selection, answer and memory survive mode switches only within the current page session. Both modes start at `0` after a switch; pending input is neither evaluated nor saved. Reload starts in Plain with Scientific defaults (Deg, answer 0, memory 0). Hidden keypad controls are ignored.
