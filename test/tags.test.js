import { test } from "node:test";
import assert from "node:assert/strict";
import { addTags, countTags, normalizeTag, parseTags } from "../lib/tags.js";

test("normalizeTag lowercases, strips # and unsafe characters", () => {
  assert.equal(normalizeTag("  #Work "), "work");
  assert.equal(normalizeTag("##Read-Later!"), "read-later");
  assert.equal(normalizeTag("a/b\\c"), "abc");
  assert.equal(normalizeTag("---"), "");
  assert.equal(normalizeTag("#"), "");
});

test("normalizeTag keeps non-latin letters and caps length", () => {
  assert.equal(normalizeTag("café"), "café");
  assert.equal(normalizeTag("日本語"), "日本語");
  assert.equal(normalizeTag("x".repeat(100)).length, 30);
});

test("parseTags splits on commas, spaces and #, and dedupes", () => {
  assert.deepEqual(parseTags("work, #read later"), ["work", "read", "later"]);
  assert.deepEqual(parseTags("#a#b  a ,, B"), ["a", "b"]);
  assert.deepEqual(parseTags("   "), []);
});

test("addTags merges without duplicates and keeps order", () => {
  assert.deepEqual(addTags(["a", "b"], "b c"), ["a", "b", "c"]);
  assert.deepEqual(addTags([], ""), []);
});

test("addTags caps the number of tags per page", () => {
  const many = Array.from({ length: 30 }, (_, i) => `t${i}`).join(" ");
  assert.equal(addTags([], many).length, 20);
});

test("countTags sorts by count then name", () => {
  assert.deepEqual(countTags([["b", "a"], ["a"], ["c", "a", "b"]]), [
    ["a", 3],
    ["b", 2],
    ["c", 1],
  ]);
  assert.deepEqual(countTags([]), []);
});
