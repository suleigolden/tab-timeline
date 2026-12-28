import { test } from "node:test";
import assert from "node:assert/strict";
import { findDuplicates, normalizeUrl } from "../lib/duplicates.js";

test("normalizeUrl ignores www, case, trailing slash, and plain anchors", () => {
  const a = normalizeUrl("https://www.Example.com/docs/");
  assert.equal(a, "https://example.com/docs");
  assert.equal(normalizeUrl("https://example.com/docs#intro"), a);
  assert.equal(normalizeUrl("https://example.com"), "https://example.com/");
});

test("normalizeUrl strips tracking params and sorts the rest", () => {
  assert.equal(
    normalizeUrl("https://a.com/p?b=2&utm_source=x&a=1&fbclid=zzz"),
    "https://a.com/p?a=1&b=2"
  );
  assert.equal(normalizeUrl("https://a.com/p?utm_medium=x"), "https://a.com/p");
});

test("normalizeUrl keeps client-side routes and distinguishes real differences", () => {
  assert.notEqual(normalizeUrl("https://a.com/#/inbox"), normalizeUrl("https://a.com/#/sent"));
  assert.notEqual(normalizeUrl("https://a.com/p?id=1"), normalizeUrl("https://a.com/p?id=2"));
  assert.notEqual(normalizeUrl("http://a.com/"), normalizeUrl("https://a.com/"));
});

test("normalizeUrl leaves non-http URLs alone", () => {
  assert.equal(normalizeUrl("file:///tmp/a.html"), "file:///tmp/a.html");
  assert.equal(normalizeUrl("not a url"), "not a url");
});

const rec = (id, url, lastActive, extra = {}) => ({
  id,
  url,
  lastActive,
  openedAt: lastActive,
  closedAt: null,
  ...extra,
});

test("findDuplicates keeps the most recently used tab in each group", () => {
  const records = [
    rec("1", "https://a.com/x", 100),
    rec("2", "https://www.a.com/x/?utm_source=t", 300),
    rec("3", "https://a.com/x#top", 200),
    rec("4", "https://b.com/", 50),
  ];
  const { ids, toClose, groups } = findDuplicates(records);
  assert.equal(groups, 1);
  assert.deepEqual([...ids].sort(), ["1", "2", "3"]);
  assert.deepEqual(toClose.map((r) => r.id).sort(), ["1", "3"]); // "2" is kept
});

test("findDuplicates ignores closed tabs and unique pages", () => {
  const records = [
    rec("1", "https://a.com/", 100),
    rec("2", "https://a.com/", 200, { closedAt: 250 }),
    rec("3", "https://b.com/", 300),
  ];
  const { ids, toClose, groups } = findDuplicates(records);
  assert.equal(groups, 0);
  assert.equal(ids.size, 0);
  assert.equal(toClose.length, 0);
});

test("findDuplicates handles several groups", () => {
  const records = [
    rec("1", "https://a.com/", 1),
    rec("2", "https://a.com/", 2),
    rec("3", "https://b.com/", 3),
    rec("4", "https://b.com/", 4),
    rec("5", "https://b.com/", 5),
  ];
  const { toClose, groups } = findDuplicates(records);
  assert.equal(groups, 2);
  assert.equal(toClose.length, 3);
});
