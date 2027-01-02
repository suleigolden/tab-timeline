import { test } from "node:test";
import assert from "node:assert/strict";
import { keywords, selectCandidates, timeHint } from "../lib/ai-prefilter.js";

const NOW = new Date(2027, 0, 15, 12, 0, 0).getTime(); // Jan 15 2027, noon
const DAY = 86400000;
const tab = (id, over = {}) => ({
  id,
  url: `https://site${id}.com/page`,
  title: `Page ${id}`,
  description: "",
  openedAt: NOW - DAY,
  lastActive: NOW - DAY,
  closedAt: null,
  ...over,
});
const ids = (list) => list.map((r) => r.id);

test("keywords drop filler words and duplicates", () => {
  assert.deepEqual(keywords("Find the article about TAX returns that I read about tax"), [
    "tax",
    "returns",
  ]);
  assert.deepEqual(keywords("   "), []);
  assert.deepEqual(keywords(undefined), []);
});

test("keywords handle non-English letters", () => {
  assert.deepEqual(keywords("déclaration d'impôts 2026"), ["déclaration", "impôts", "2026"]);
});

test("timeHint understands a few simple phrases", () => {
  const today = new Date(2027, 0, 15).getTime();
  assert.deepEqual(timeHint("that page from yesterday", NOW), { from: today - DAY, to: today - 1 });
  assert.deepEqual(timeHint("something I opened today", NOW), { from: today, to: NOW });
  assert.deepEqual(timeHint("last week", NOW), { from: NOW - 7 * DAY, to: NOW });
  assert.deepEqual(timeHint("in the past month", NOW), { from: NOW - 30 * DAY, to: NOW });
  assert.equal(timeHint("tax return", NOW), null);
});

test("title matches outrank description matches", () => {
  const list = [
    tab("a", { description: "all about tax returns" }),
    tab("b", { title: "Tax returns guide" }),
    tab("c", { title: "Cat pictures" }),
  ];
  assert.deepEqual(ids(selectCandidates(list, { question: "tax returns", now: NOW })).slice(0, 2), [
    "b",
    "a",
  ]);
});

test("with no keywords the most recent tabs come first", () => {
  const list = [
    tab("old", { lastActive: NOW - 30 * DAY }),
    tab("new", { lastActive: NOW - 1000 }),
    tab("mid", { lastActive: NOW - 5 * DAY }),
  ];
  assert.deepEqual(ids(selectCandidates(list, { question: "what did I read", now: NOW })), [
    "new",
    "mid",
    "old",
  ]);
});

test("a time hint favours tabs from that period", () => {
  const list = [
    tab("recent", { lastActive: NOW - DAY / 2 }),
    tab("lastweek", { lastActive: NOW - 5 * DAY }),
    tab("ancient", { lastActive: NOW - 90 * DAY }),
  ];
  const out = ids(selectCandidates(list, { question: "from last week", now: NOW }));
  assert.ok(out.indexOf("lastweek") < out.indexOf("ancient"));
});

test("never sends more than max, and keeps the best ones", () => {
  const list = Array.from({ length: 100 }, (_, i) =>
    tab(String(i), { title: i === 77 ? "invoice 2026" : "misc" })
  );
  const out = selectCandidates(list, { question: "invoice", now: NOW, max: 5 });
  assert.equal(out.length, 5);
  assert.equal(out[0].id, "77");
});

test("tabs from never-record sites (and their subdomains) are excluded", () => {
  const list = [
    tab("bank", { url: "https://login.mybank.com/accounts", title: "Accounts" }),
    tab("ok", { title: "Accounts overview" }),
  ];
  const out = selectCandidates(list, {
    question: "accounts",
    now: NOW,
    neverRecord: ["mybank.com"],
  });
  assert.deepEqual(ids(out), ["ok"]);
});

test("ignores junk records and does not change the input", () => {
  const list = [null, {}, { id: "x", url: "" }, tab("a")];
  const copy = JSON.stringify(list);
  assert.deepEqual(ids(selectCandidates(list, { question: "page", now: NOW })), ["a"]);
  assert.equal(JSON.stringify(list), copy);
  assert.deepEqual(selectCandidates(undefined, { question: "x" }), []);
});

test("ties are broken deterministically", () => {
  const list = [tab("b"), tab("a")];
  assert.deepEqual(ids(selectCandidates(list, { question: "zzz", now: NOW })), ["a", "b"]);
});
