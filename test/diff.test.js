import { test } from "node:test";
import assert from "node:assert/strict";
import { diffRecords, evictOldest } from "../lib/diff.js";

const snap = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));

test("diffRecords: unchanged records are not written", () => {
  const a = { 1: { id: "1", title: "a" } };
  assert.deepEqual(diffRecords(snap(a), a), { puts: [], deletes: [] });
});

test("diffRecords: reports changed, new and removed records", () => {
  const before = snap({ 1: { id: "1", t: "a" }, 2: { id: "2", t: "b" } });
  const after = { 1: { id: "1", t: "changed" }, 3: { id: "3", t: "new" } };
  const { puts, deletes } = diffRecords(before, after);
  assert.deepEqual(puts.map((r) => r.id).sort(), ["1", "3"]);
  assert.deepEqual(deletes, ["2"]);
});

test("evictOldest: keeps the newest records", () => {
  const tabs = {
    a: { lastActive: 1, closedAt: 5 },
    b: { lastActive: 2, closedAt: null },
    c: { lastActive: 9, closedAt: 3 },
  };
  evictOldest(tabs, 2);
  assert.deepEqual(Object.keys(tabs).sort(), ["a", "c"]); // b is oldest: never closed, active at 2
});

test("evictOldest: does nothing under the limit", () => {
  const tabs = { a: { lastActive: 1 } };
  evictOldest(tabs, 5);
  assert.deepEqual(Object.keys(tabs), ["a"]);
});
