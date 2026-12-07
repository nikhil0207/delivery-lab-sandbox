export function titleCase(text) {
  return String(text).replace(/(^|\s)(\S)/g, (match, space, letter) => `${space}${letter.toUpperCase()}`);
}
