import { test } from "node:test";
import assert from "node:assert/strict";
import { titleCase } from "../src/title-case.js";

test("returns an empty string for empty input", () => {
  assert.equal(titleCase(""), "");
});

test("uppercases the first letter of one word and preserves the rest", () => {
  assert.equal(titleCase("javaScript"), "JavaScript");
});

test("uppercases each word and preserves spacing", () => {
  assert.equal(titleCase("one  two three"), "One  Two Three");
});
