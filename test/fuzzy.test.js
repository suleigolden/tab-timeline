import { test } from "node:test";
import assert from "node:assert/strict";
import { fuzzyFilter, fuzzyScore } from "../lib/fuzzy.js";

test("non-matching text returns null", () => {
  assert.equal(fuzzyScore("xyz", "Go to Open"), null);
  assert.equal(fuzzyScore("ba", "ab"), null); // order matters
});

test("matches subsequences, ignoring case and spaces", () => {
  assert.notEqual(fuzzyScore("gto", "Go to Open"), null);
  assert.notEqual(fuzzyScore("GO TO", "go to open"), null);
});

test("consecutive and word-start matches rank higher", () => {
  assert.ok(fuzzyScore("open", "Open tabs") > fuzzyScore("open", "Pin to Everything Now"));
  assert.ok(fuzzyScore("dm", "Dark Mode") > fuzzyScore("dm", "Randomly"));
});

test("fuzzyFilter keeps order for an empty query", () => {
  assert.deepEqual(fuzzyFilter(["b", "a", "c"], "  "), ["b", "a", "c"]);
});

test("fuzzyFilter drops non-matches and sorts best first", () => {
  const items = ["Sort: Oldest first", "Filter: Open", "Open in new tab", "Toggle theme"];
  assert.deepEqual(fuzzyFilter(items, "open"), ["Open in new tab", "Filter: Open"]);
});

test("fuzzyFilter supports a text accessor", () => {
  const items = [{ label: "Reset filters" }, { label: "New tab" }];
  assert.deepEqual(
    fuzzyFilter(items, "rst", (x) => x.label),
    [{ label: "Reset filters" }]
  );
});
