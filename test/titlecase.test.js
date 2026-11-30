import { test } from "node:test";
import assert from "node:assert/strict";
import { titleCase } from "../src/titlecase.js";

test("capitalizes the first letter of each word", () => {
  assert.equal(titleCase("hello world"), "Hello World");
});

test("lowercases the rest of each word", () => {
  assert.equal(titleCase("hELLO wORLD"), "Hello World");
});

test("preserves leading, repeated, and trailing whitespace", () => {
  assert.equal(titleCase("  hELLO   wORLD  "), "  Hello   World  ");
});

test("returns an empty string for empty input", () => {
  assert.equal(titleCase(""), "");
});

test("returns an empty string for non-string input without coercion", () => {
  assert.equal(titleCase(42), "");
});
