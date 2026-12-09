export function titleCase(text) {
  if (typeof text !== "string") {
    return "";
  }

  return text.replace(/\S+/g, (word) => {
    const [first = "", ...rest] = Array.from(word);
    return first.toUpperCase() + rest.join("").toLowerCase();
  });
}
