import { test } from "node:test";
import assert from "node:assert/strict";
import { PRO_CATALOG, createRegistry } from "../lib/features.js";

test("register rejects bad and duplicate features", () => {
  const r = createRegistry();
  assert.throws(() => r.register({}));
  r.register({ id: "a" });
  assert.throws(() => r.register({ id: "a" }));
});

test("render collects slot content and survives a broken feature", () => {
  const r = createRegistry();
  const log = console.error;
  console.error = () => {};
  r.register({
    id: "bad",
    slots: {
      sidebar: () => {
        throw new Error("boom");
      },
    },
  });
  r.register({ id: "good", slots: { sidebar: (ctx) => `hi ${ctx}` } });
  r.register({ id: "other", slots: { toolbar: () => "x" } });
  r.register({ id: "empty", slots: { sidebar: () => null } });
  assert.deepEqual(r.render("sidebar", "bob"), ["hi bob"]);
  console.error = log;
});

test("locked lists catalog entries that aren't registered", () => {
  const r = createRegistry();
  assert.equal(r.locked().length, PRO_CATALOG.length);
  r.register({ id: "search" });
  assert.ok(!r.locked().some((c) => c.id === "search"));
});

test("setUnlocked hides every locked placeholder", () => {
  const r = createRegistry();
  r.setUnlocked(true);
  assert.deepEqual(r.locked(), []);
  r.setUnlocked(false);
  assert.equal(r.locked().length, PRO_CATALOG.length);
});
