import { test } from "node:test";
import assert from "node:assert/strict";
import { SHORTCUTS, resolve } from "../lib/keymap.js";

test("single keys resolve to actions", () => {
  assert.deepEqual(resolve(null, "j"), { action: "next", pending: null });
  assert.deepEqual(resolve(null, "k"), { action: "prev", pending: null });
  assert.deepEqual(resolve(null, "/"), { action: "search", pending: null });
  assert.deepEqual(resolve(null, "?"), { action: "help", pending: null });
  assert.deepEqual(resolve(null, "Escape"), { action: "escape", pending: null });
});

test("Enter and o both open the focused tab", () => {
  assert.equal(resolve(null, "Enter").action, "open");
  assert.equal(resolve(null, "o").action, "open");
});

test("g starts a chord and the next key completes it", () => {
  assert.deepEqual(resolve(null, "g"), { action: null, pending: "g" });
  assert.deepEqual(resolve("g", "o"), { action: "filter:open", pending: null });
  assert.deepEqual(resolve("g", "l"), { action: "filter:liked", pending: null });
});

test("an unknown key after g cancels the chord", () => {
  assert.deepEqual(resolve("g", "z"), { action: null, pending: null });
  // and does not fall through to a single-key binding
  assert.deepEqual(resolve("g", "j"), { action: null, pending: null });
});

test("unknown keys do nothing", () => {
  assert.deepEqual(resolve(null, "z"), { action: null, pending: null });
});

test("every shortcut in the help table resolves to its action", () => {
  for (const s of SHORTCUTS) {
    let state = { action: null, pending: null };
    for (const k of s.keys) state = resolve(state.pending, k === "Esc" ? "Escape" : k);
    assert.equal(state.action, s.action, s.keys.join(" "));
  }
});
