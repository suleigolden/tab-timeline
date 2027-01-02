import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AiError,
  PROVIDERS,
  buildRequest,
  checkKey,
  complete,
  extractText,
} from "../lib/ai-providers.js";

const KEY = "sk-test-SECRETSECRETSECRET";
const base = { key: KEY, system: "SYS", user: "USER" };

// A fetch that plays back canned responses in order and records every request.
function fakeFetch(...responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    if (typeof next === "function") return next(init);
    return next;
  };
  fn.calls = calls;
  return fn;
}
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers });
const sleeps = [];
const sleep = async (ms) => void sleeps.push(ms);
const run = (provider, fetchImpl, extra = {}) =>
  complete({ provider, ...base, fetchImpl, sleep, ...extra });
const ok = {
  anthropic: { content: [{ type: "text", text: "hi" }] },
  openai: { output_text: "hi" },
  gemini: { candidates: [{ content: { parts: [{ text: "hi" }] } }] },
};

test("Anthropic request has the browser-access header and low effort for Haiku", () => {
  const r = buildRequest("anthropic", { ...base, model: "claude-haiku-5-5" });
  assert.equal(r.url, "https://api.anthropic.com/v1/messages");
  assert.equal(r.headers["x-api-key"], KEY);
  assert.equal(r.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(r.body.system, "SYS");
  assert.equal(r.body.messages[0].content[0].text, "USER");
  assert.deepEqual(r.body.output_config, { effort: "low" });
  assert.equal(
    buildRequest("anthropic", { ...base, model: "claude-sonnet-5-6" }).body.output_config,
    undefined
  );
});

test("OpenAI request does not store the conversation and uses low reasoning", () => {
  const r = buildRequest("openai", { ...base, model: "gpt-6.1-terra", maxTokens: 321 });
  assert.equal(r.url, "https://api.openai.com/v1/responses");
  assert.equal(r.headers.authorization, `Bearer ${KEY}`);
  assert.equal(r.body.store, false);
  assert.equal(r.body.max_output_tokens, 321);
  assert.deepEqual(r.body.reasoning, { effort: "low" });
  assert.equal(r.body.instructions, "SYS");
});

test("Gemini sends the key in a header, never in the URL", () => {
  const r = buildRequest("gemini", { ...base, model: "gemini-helium" });
  assert.equal(
    r.url,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent"
  );
  assert.ok(!r.url.includes(KEY));
  assert.equal(r.headers["x-goog-api-key"], KEY);
  assert.equal(r.body.generationConfig.responseMimeType, "application/json");
});

test("rejects model names that could change the request URL, and unknown providers", () => {
  for (const model of ["../../x", "a/b", "a b", "", undefined, "m?x=1"]) {
    assert.throws(
      () => buildRequest("gemini", { ...base, model }),
      (e) => e.code === "bad_request"
    );
  }
  assert.throws(
    () => buildRequest("nope", { ...base, model: "m" }),
    (e) => e.code === "bad_request"
  );
});

test("extractText reads each provider's answer shape", () => {
  assert.equal(
    extractText("anthropic", {
      content: [
        { type: "thinking", text: "x" },
        { type: "text", text: "a" },
        { type: "text", text: "b" },
      ],
    }),
    "ab"
  );
  assert.equal(
    extractText("openai", {
      output: [
        {
          content: [
            { type: "output_text", text: "x" },
            { type: "refusal", text: "no" },
          ],
        },
      ],
    }),
    "x"
  );
  assert.equal(
    extractText("gemini", {
      candidates: [{ content: { parts: [{ text: "t", thought: true }, { text: "real" }] } }],
    }),
    "real"
  );
});

test("extractText reports empty answers and declined requests", () => {
  assert.throws(
    () => extractText("anthropic", { content: [] }),
    (e) => e.code === "bad_response"
  );
  assert.throws(
    () => extractText("openai", {}),
    (e) => e.code === "bad_response"
  );
  assert.throws(
    () => extractText("gemini", { promptFeedback: { blockReason: "SAFETY" } }),
    (e) => e.code === "declined"
  );
  assert.throws(
    () => extractText("gemini", { candidates: [{ finishReason: "SAFETY" }] }),
    (e) => e.code === "declined"
  );
});

for (const provider of Object.keys(ok)) {
  test(`complete returns the answer text (${provider})`, async () => {
    const f = fakeFetch(json(ok[provider]));
    assert.equal(await run(provider, f), "hi");
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].init.method, "POST");
  });
}

test("uses each provider's default model when none is given", async () => {
  const f = fakeFetch(json(ok.anthropic));
  await run("anthropic", f);
  assert.equal(f.calls[0].body.model, PROVIDERS.anthropic.model);
});

test("a missing key or unknown provider fails before any request", async () => {
  const f = fakeFetch();
  await assert.rejects(
    () => complete({ provider: "openai", system: "s", user: "u", key: "", fetchImpl: f }),
    (e) => e.code === "bad_key"
  );
  await assert.rejects(
    () => complete({ provider: "x", key: KEY, system: "s", user: "u", fetchImpl: f }),
    (e) => e.code === "bad_request"
  );
  assert.equal(f.calls.length, 0);
});

test("retries a busy service (429) and then succeeds, waiting as told", async () => {
  sleeps.length = 0;
  const f = fakeFetch(
    json({ error: { message: "slow down" } }, 429, { "retry-after": "3" }),
    json(ok.openai)
  );
  assert.equal(await run("openai", f), "hi");
  assert.equal(f.calls.length, 2);
  assert.deepEqual(sleeps, [3000]);
});

test("gives up on a busy service after the retries", async () => {
  const f = fakeFetch(
    ...Array.from({ length: 4 }, () => json({ error: { message: "busy" } }, 429))
  );
  await assert.rejects(
    () => run("anthropic", f),
    (e) => e.code === "rate_limit"
  );
  assert.equal(f.calls.length, 4);
});

test("server errors are retried, then reported plainly", async () => {
  const f = fakeFetch(
    ...Array.from({ length: 4 }, () => json({ error: { message: "boom" } }, 503))
  );
  await assert.rejects(
    () => run("gemini", f),
    (e) => e.code === "server"
  );
  assert.equal(f.calls.length, 4);
});

test("a rejected key is not retried and the error never contains the key", async () => {
  const f = fakeFetch(json({ error: { message: `Incorrect API key provided: ${KEY}` } }, 401));
  await assert.rejects(
    () => run("openai", f),
    (e) => e.code === "bad_key" && !e.message.includes(KEY) && !JSON.stringify(e).includes("SECRET")
  );
  assert.equal(f.calls.length, 1);
  const g = fakeFetch(
    json({ error: { message: "API key not valid. Please pass a valid API key." } }, 400)
  );
  await assert.rejects(
    () => run("gemini", g),
    (e) => e.code === "bad_key"
  );
});

test("out-of-credit accounts get a clear message and no retry", async () => {
  const f = fakeFetch(
    json({ error: { code: "insufficient_quota", message: "You exceeded your current quota" } }, 429)
  );
  await assert.rejects(
    () => run("openai", f),
    (e) => e.code === "quota"
  );
  assert.equal(f.calls.length, 1);
});

test("other API errors are shown with anything key-shaped removed", async () => {
  const f = fakeFetch(
    json(
      {
        error: {
          message: `Bad request for ${KEY} and sk-abcdefghijklmnop and AIzaSyA1234567890abcd`,
        },
      },
      400
    )
  );
  await assert.rejects(
    () => run("anthropic", f),
    (e) => e.code === "api" && !/SECRET|sk-abc|AIzaSy/.test(e.message) && /\(400\)/.test(e.message)
  );
});

test("network failures are retried twice, then reported", async () => {
  const f = fakeFetch(
    new TypeError("fetch failed"),
    new TypeError("fetch failed"),
    new TypeError("fetch failed")
  );
  await assert.rejects(
    () => run("anthropic", f),
    (e) => e.code === "network"
  );
  assert.equal(f.calls.length, 3);
});

test("cancelling stops right away with no retry", async () => {
  const ctrl = new AbortController();
  const f = fakeFetch(
    (init) =>
      new Promise((_, reject) =>
        init.signal.addEventListener("abort", () =>
          reject(Object.assign(new Error("x"), { name: "AbortError" }))
        )
      )
  );
  const p = run("openai", f, { signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(
    () => p,
    (e) => e.code === "aborted"
  );
  assert.equal(f.calls.length, 1);
});

test("a request that never answers times out", async () => {
  const f = fakeFetch(
    (init) =>
      new Promise((_, reject) =>
        init.signal.addEventListener("abort", () =>
          reject(Object.assign(new Error("x"), { name: "AbortError" }))
        )
      )
  );
  await assert.rejects(
    () => run("openai", f, { timeoutMs: 20 }),
    (e) => e.code === "network" && /too long/.test(e.message)
  );
});

test("checkKey accepts a working key and rejects a bad one", async () => {
  const good = fakeFetch(json({ data: [] }));
  assert.equal(await checkKey("openai", KEY, { fetchImpl: good, sleep }), true);
  assert.equal(good.calls[0].init.method, "GET");
  assert.equal(good.calls[0].url, "https://api.openai.com/v1/models");
  const gem = fakeFetch(json({ models: [] }));
  await checkKey("gemini", KEY, { fetchImpl: gem, sleep });
  assert.ok(!gem.calls[0].url.includes(KEY));
  assert.equal(gem.calls[0].init.headers["x-goog-api-key"], KEY);
  const bad = fakeFetch(json({ error: { message: "nope" } }, 401));
  await assert.rejects(
    () => checkKey("anthropic", KEY, { fetchImpl: bad, sleep }),
    (e) => e instanceof AiError && e.code === "bad_key"
  );
  await assert.rejects(
    () => checkKey("anthropic", "", { fetchImpl: bad, sleep }),
    (e) => e.code === "bad_key"
  );
});
