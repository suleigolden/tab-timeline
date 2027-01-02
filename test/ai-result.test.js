import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_REASON, extractJson, parseAskResult } from "../lib/ai-result.js";
import { LIMITS } from "../lib/ai-prompt.js";

const ids = new Map([
  ["t1", "S:10"],
  ["t2", "S:11"],
  ["t3", "S:12"],
]);
const parse = (text, opts) => parseAskResult(text, ids, opts);
const answer = (...items) => JSON.stringify({ results: items });

test("accepts a normal answer and maps ids back to real records", () => {
  const out = parse(
    answer({ id: "t3", reason: "Matches the tax article" }, { id: "t1", reason: "Also about tax" })
  );
  assert.equal(out.ok, true);
  assert.deepEqual(out.results, [
    { id: "t3", recordId: "S:12", reason: "Matches the tax article" },
    { id: "t1", recordId: "S:10", reason: "Also about tax" },
  ]);
  assert.equal(out.dropped, 0);
});

test("copes with code fences and chatter around the JSON", () => {
  const body = answer({ id: "t2", reason: "yes" });
  for (const text of [
    "```json\n" + body + "\n```",
    "Sure! Here you go:\n" + body + "\nHope that helps.",
    "  \n" + body,
  ]) {
    assert.deepEqual(
      parse(text).results.map((r) => r.id),
      ["t2"],
      text
    );
  }
});

test("ignores braces inside strings and other junk before the real answer", () => {
  const text = 'note {not json} then {"results":[{"id":"t1","reason":"has } and { inside"}]}';
  const out = parse(text);
  assert.equal(out.ok, true);
  assert.equal(out.results[0].reason, "has } and { inside");
});

test("drops ids that were never sent, including hostile ones", () => {
  const out = parse(
    answer(
      { id: "t99" },
      { id: "__proto__" },
      { id: "constructor" },
      { id: "https://evil.com" },
      { id: "t1" }
    )
  );
  assert.deepEqual(
    out.results.map((r) => r.id),
    ["t1"]
  );
  assert.equal(out.dropped, 4);
});

test("drops duplicates and keeps the first one", () => {
  const out = parse(
    answer({ id: "t2", reason: "first" }, { id: "T2", reason: "second" }, { id: 2 })
  );
  assert.equal(out.results.length, 1);
  assert.equal(out.results[0].reason, "first");
  assert.equal(out.dropped, 2);
});

test("understands ids written as T3, 3, 3 (number) or t03, and plain lists of ids", () => {
  assert.deepEqual(
    parse(answer({ id: "T3" }, { id: 1 }, { id: "t02" })).results.map((r) => r.id),
    ["t3", "t1", "t2"]
  );
  assert.deepEqual(
    parse('{"results":["t1","t3"]}').results.map((r) => r.id),
    ["t1", "t3"]
  );
  assert.deepEqual(
    parse('["t2"]').results.map((r) => r.id),
    ["t2"]
  );
});

test("caps how many results are returned", () => {
  const many = new Map(Array.from({ length: 30 }, (_, i) => [`t${i + 1}`, `r${i}`]));
  const text = answer(...Array.from({ length: 30 }, (_, i) => ({ id: `t${i + 1}` })));
  const out = parseAskResult(text, many);
  assert.equal(out.results.length, LIMITS.maxResults);
  assert.equal(out.dropped, 30 - LIMITS.maxResults);
  assert.equal(parseAskResult(text, many, { maxResults: 2 }).results.length, 2);
});

test("cleans and shortens reasons, and tolerates missing or odd ones", () => {
  const out = parse(
    answer(
      { id: "t1", reason: "<script>alert(1)</script>\n  spaced   out" },
      { id: "t2", reason: "x".repeat(500) },
      { id: "t3", reason: { not: "a string" } }
    )
  );
  assert.ok(!/[<>]/.test(out.results[0].reason));
  assert.equal(out.results[0].reason, "script alert(1) /script spaced out");
  assert.equal(out.results[1].reason.length, MAX_REASON);
  assert.equal(out.results[2].reason, "");
});

test("an empty list is a valid answer meaning nothing matched", () => {
  assert.deepEqual(parse('{"results":[]}'), { ok: true, results: [], dropped: 0 });
});

test("reports unreadable answers instead of throwing", () => {
  for (const text of [
    "",
    "   ",
    "I could not find anything.",
    "{broken json",
    '{"results": "none"}',
    '{"other": []}',
    "null",
    "42",
    undefined,
    null,
    5,
  ]) {
    const out = parse(text);
    assert.equal(out.ok, false, String(text));
    assert.deepEqual(out.results, []);
    assert.match(out.error, /expected format/);
  }
  assert.equal(parseAskResult('{"results":[]}', null).ok, false, "needs the id map");
});

test("ignores extra fields and items that are not objects or ids", () => {
  const out = parse(
    answer(
      { id: "t1", reason: "ok", url: "https://evil.com", action: "delete" },
      null,
      7.5,
      true,
      ["t2"],
      {}
    )
  );
  assert.deepEqual(out.results, [{ id: "t1", recordId: "S:10", reason: "ok" }]);
  assert.ok(!JSON.stringify(out).includes("evil"));
});

test("extractJson never scans unbounded input", () => {
  const huge = "{".repeat(200000) + '{"results":[]}';
  const started = Date.now();
  assert.equal(extractJson(huge), undefined);
  assert.ok(Date.now() - started < 1000);
});
