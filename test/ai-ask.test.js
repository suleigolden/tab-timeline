import { test } from "node:test";
import assert from "node:assert/strict";
import { askTabs } from "../lib/ai-ask.js";

const NOW = Date.UTC(2027, 0, 15, 12);
const DAY = 86400000;
const rec = (id, title, over = {}) => ({
  id,
  url: `https://${id.toLowerCase()}.example.com/p`,
  title,
  description: "",
  openedAt: NOW - DAY,
  lastActive: NOW - DAY,
  closedAt: null,
  ...over,
});
const records = [
  rec("A", "Tax return guide"),
  rec("B", "Cat pictures"),
  rec("C", "Tax forms 2026"),
  rec("BANK", "My bank tax statement", { url: "https://bank.example.org/x" }),
];
const reply = (...ids) => JSON.stringify({ results: ids.map(([id, reason]) => ({ id, reason })) });

function fakeAsk(answer) {
  const calls = [];
  const fn = async (req) => {
    calls.push(req);
    return typeof answer === "function" ? answer(req) : answer;
  };
  fn.calls = calls;
  return fn;
}

test("sends a prompt, validates the answer and returns real records", async () => {
  const ask = fakeAsk(reply(["t1", "Matches tax"]));
  const out = await askTabs({ question: "tax return", records, ask, now: NOW });
  assert.equal(out.ok, true);
  assert.equal(ask.calls.length, 1);
  assert.equal(out.results.length, 1);
  assert.equal(out.results[0].record.id, out.results[0].recordId);
  assert.equal(out.results[0].reason, "Matches tax");
  assert.ok(out.sent.count >= 1);
  assert.match(out.sent.text, /Question: tax return/);
});

test("tabs from never-record sites are not sent", async () => {
  const ask = fakeAsk(reply());
  await askTabs({ question: "tax", records, neverRecord: ["example.org"], ask, now: NOW });
  assert.ok(!ask.calls[0].user.includes("bank.example.org"));
  assert.ok(!ask.calls[0].user.includes("My bank tax statement"));
});

test("real record ids never appear in what is sent", async () => {
  const ask = fakeAsk(reply());
  await askTabs({ question: "tax", records, ask, now: NOW });
  assert.ok(!/"id":"(A|B|C|BANK)"/.test(ask.calls[0].user));
});

test("passes the cancel signal to the source", async () => {
  const ctrl = new AbortController();
  const ask = fakeAsk(reply());
  await askTabs({ question: "tax", records, ask, now: NOW, signal: ctrl.signal });
  assert.equal(ask.calls[0].signal, ctrl.signal);
});

test("an unreadable answer is reported without throwing", async () => {
  const out = await askTabs({
    question: "tax",
    records,
    ask: fakeAsk("Sorry, I can't help."),
    now: NOW,
  });
  assert.equal(out.ok, false);
  assert.match(out.error, /expected format/);
  assert.deepEqual(out.results, []);
  assert.ok(out.sent.count > 0, "still tells the user what was sent");
});

test("ids the model invents are ignored", async () => {
  const out = await askTabs({
    question: "tax",
    records,
    ask: fakeAsk(reply(["t77", "made up"], ["t1", "real"])),
    now: NOW,
  });
  assert.deepEqual(
    out.results.map((r) => r.reason),
    ["real"]
  );
});

test("with no tabs at all, the source is never asked", async () => {
  const ask = fakeAsk(reply());
  const out = await askTabs({ question: "anything", records: [], ask, now: NOW });
  assert.equal(ask.calls.length, 0);
  assert.deepEqual(out, { ok: true, results: [], sent: { count: 0, dropped: 0, text: "" } });
});

test("errors from the source (bad key, network) reach the caller", async () => {
  const boom = async () => {
    throw Object.assign(new Error("The API key was rejected."), { code: "bad_key" });
  };
  await assert.rejects(
    () => askTabs({ question: "tax", records, ask: boom, now: NOW }),
    (e) => e.code === "bad_key"
  );
});

test("an empty question is rejected before anything is sent", async () => {
  const ask = fakeAsk(reply());
  await assert.rejects(() => askTabs({ question: "   ", records, ask, now: NOW }), /question/i);
  assert.equal(ask.calls.length, 0);
});
