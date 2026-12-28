import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_STATE, parseState, serializeState } from "../lib/uistate.js";

test("missing or invalid input gives the defaults", () => {
  assert.deepEqual(parseState(null), DEFAULT_STATE);
  assert.deepEqual(parseState(""), DEFAULT_STATE);
  assert.deepEqual(parseState("not json"), DEFAULT_STATE);
  assert.deepEqual(parseState("[1,2]"), DEFAULT_STATE);
  assert.deepEqual(parseState("{}"), DEFAULT_STATE);
});

test("a saved state round-trips", () => {
  const state = {
    filter: "closed",
    sortDir: "asc",
    groupBy: "site",
    field: "closedAt",
    preset: "custom",
    from: 1000,
    to: 2000,
    site: "github.com",
    tag: "work",
    scrollY: 840,
  };
  assert.deepEqual(parseState(serializeState(state)), state);
});

test("unknown enum values fall back individually", () => {
  const s = parseState({ filter: "hacked", sortDir: "asc", groupBy: 5, preset: "week" });
  assert.equal(s.filter, "all");
  assert.equal(s.sortDir, "asc");
  assert.equal(s.groupBy, "none");
  assert.equal(s.preset, "week");
});

test("numbers and strings are sanitised", () => {
  const s = parseState({ from: "5", to: NaN, scrollY: -50, site: 42, tag: "x".repeat(500) });
  assert.equal(s.from, null);
  assert.equal(s.to, null);
  assert.equal(s.scrollY, 0);
  assert.equal(s.site, "");
  assert.equal(s.tag.length, 200);
});

test("serializeState only keeps known keys", () => {
  const json = JSON.parse(serializeState({ ...DEFAULT_STATE, evil: "x" }));
  assert.equal("evil" in json, false);
});
