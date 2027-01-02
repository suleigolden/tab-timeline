// Talks to the AI providers (Anthropic, OpenAI, Google Gemini) with the user's own API key, straight from
// the browser. One small function, `complete`, sends a system prompt and a user message and returns the
// text answer. Ported from Wingman's provider code, reduced to a single non-streaming text call.
// `fetchImpl` and `sleep` can be replaced, so tests never reach a real service.

export const PROVIDERS = {
  anthropic: {
    label: "Anthropic (Claude)",
    model: "claude-haiku-5-5",
    keysUrl: "https://console.anthropic.com/settings/keys",
  },
  openai: {
    label: "OpenAI",
    model: "gpt-6.1-terra",
    keysUrl: "https://platform.openai.com/api-keys",
  },
  gemini: {
    label: "Google Gemini",
    model: "gemini-helium",
    keysUrl: "https://aistudio.google.com/app/apikey",
  },
};

/** An error with a machine-readable `code` and a message that is safe to show to the user. */
export class AiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "AiError";
    this.code = code; // bad_key | quota | rate_limit | network | server | api | declined | bad_response | aborted | bad_request
  }
}

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/";
const JSON_HEADER = { "content-type": "application/json" };

/** The exact request for a provider, without sending it. Pure, so it is tested directly. */
export function buildRequest(provider, { key, model, system, user, maxTokens = 600 }) {
  if (!/^[A-Za-z0-9._-]+$/.test(model ?? ""))
    throw new AiError("bad_request", "That model name isn't valid.");
  if (provider === "anthropic") {
    const body = {
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: [{ type: "text", text: user }] }],
    };
    if (/^claude-haiku-5/.test(model)) {
      body.output_config = { effort: "low" };
      body.thinking = { type: "disabled" };
    }
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        ...JSON_HEADER,
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body,
    };
  }
  if (provider === "openai") {
    const body = {
      model,
      instructions: system,
      input: user,
      store: false,
      max_output_tokens: maxTokens,
    };
    if (/^(gpt-[5-9]|o\d)/.test(model)) body.reasoning = { effort: "low" };
    return {
      url: "https://api.openai.com/v1/responses",
      headers: { ...JSON_HEADER, authorization: `Bearer ${key}` },
      body,
    };
  }
  if (provider === "gemini") {
    const generationConfig = { maxOutputTokens: maxTokens, responseMimeType: "application/json" };
    if (/^gemini-(4|helium)/.test(model))
      generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
    return {
      url: `${GEMINI}${model}:generateContent`,
      headers: { ...JSON_HEADER, "x-goog-api-key": key }, // in a header, never in the URL
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig,
      },
    };
  }
  throw new AiError("bad_request", "Unknown AI provider.");
}

/** The answer text inside a provider's response. Throws if the model declined or said nothing. */
export function extractText(provider, json) {
  let text = "";
  if (provider === "anthropic") {
    text = (json?.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
  } else if (provider === "openai") {
    text =
      json?.output_text ??
      (json?.output ?? [])
        .flatMap((o) => o.content ?? [])
        .filter((c) => c.type === "output_text")
        .map((c) => c.text)
        .join("");
  } else if (provider === "gemini") {
    if (
      json?.promptFeedback?.blockReason ||
      /^(SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION)$/.test(
        json?.candidates?.[0]?.finishReason ?? ""
      )
    ) {
      throw new AiError("declined", "The AI declined this request.");
    }
    text = (json?.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join("");
  }
  if (!text || typeof text !== "string") {
    throw new AiError("bad_response", "The AI returned an empty answer. Try again.");
  }
  return text;
}

// Provider messages can echo part of a key, so anything key-shaped is removed before showing them.
function redact(text, key) {
  let out = String(text ?? "").slice(0, 300);
  if (key) out = out.split(key).join("[key]");
  return out.replace(/\b(sk-[\w-]{8,}|AIza[\w-]{12,})/g, "[key]");
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sends one request, retrying network failures, rate limits and server errors a few times.
async function send(
  { url, headers, body, method = "POST" },
  { key, signal, timeoutMs, fetchImpl, sleep }
) {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) controller.abort();

    let res;
    try {
      res = await fetchImpl(url, {
        method,
        headers,
        ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });
    } catch (e) {
      if (signal?.aborted) throw new AiError("aborted", "Cancelled.");
      if (e?.name === "AbortError")
        throw new AiError("network", "The AI took too long to answer. Try again.");
      if (attempt < 2) {
        await sleep(800 * (attempt + 1));
        continue;
      }
      throw new AiError("network", "Could not reach the AI service. Check your connection.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }

    if (res.ok) return res.json();

    const raw = await res.text().catch(() => "");
    let message = raw;
    let code;
    try {
      const err = JSON.parse(raw).error ?? {};
      message = err.message ?? raw;
      code = err.code ?? err.type;
    } catch {
      // not JSON, keep the raw text
    }

    const badKey =
      res.status === 401 ||
      ((res.status === 400 || res.status === 403) && /api[ _-]?key/i.test(`${message} ${code}`));
    if (badKey) throw new AiError("bad_key", "The API key was rejected. Check it in Settings.");
    if (res.status === 429 && /insufficient_quota|billing|credit/i.test(`${message} ${code}`)) {
      throw new AiError("quota", "Your AI account is out of quota or credit.");
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < 3) {
      const wait = Number(res.headers?.get?.("retry-after")) || 2 ** attempt;
      await sleep(Math.min(20000, wait * 1000));
      continue;
    }
    if (res.status === 429)
      throw new AiError("rate_limit", "The AI service is busy. Try again in a minute.");
    if (res.status >= 500)
      throw new AiError("server", "The AI service had a problem. Try again later.");
    throw new AiError(
      "api",
      `The AI service returned an error (${res.status}): ${redact(message, key)}`
    );
  }
}

/**
 * Ask a provider one question and get the text of its answer.
 * @returns {Promise<string>}
 */
export async function complete({
  provider,
  key,
  model = PROVIDERS[provider]?.model,
  system,
  user,
  maxTokens = 600,
  signal,
  timeoutMs = 30000,
  fetchImpl = globalThis.fetch?.bind(globalThis),
  sleep = defaultSleep,
}) {
  if (!PROVIDERS[provider]) throw new AiError("bad_request", "Unknown AI provider.");
  if (!key) throw new AiError("bad_key", "Add your API key in Settings first.");
  const request = buildRequest(provider, { key, model, system, user, maxTokens });
  const json = await send(request, { key, signal, timeoutMs, fetchImpl, sleep });
  return extractText(provider, json);
}

/** Checks that a key works by asking the provider for its model list. Resolves true, or throws an AiError. */
export async function checkKey(
  provider,
  key,
  { fetchImpl = globalThis.fetch?.bind(globalThis), sleep = defaultSleep, signal } = {}
) {
  if (!PROVIDERS[provider]) throw new AiError("bad_request", "Unknown AI provider.");
  if (!key) throw new AiError("bad_key", "Paste your API key first.");
  const request =
    provider === "anthropic"
      ? {
          url: "https://api.anthropic.com/v1/models?limit=1",
          headers: {
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
          },
        }
      : provider === "openai"
        ? { url: "https://api.openai.com/v1/models", headers: { authorization: `Bearer ${key}` } }
        : {
            url: `${GEMINI.replace(/models\/$/, "models")}?pageSize=1`,
            headers: { "x-goog-api-key": key },
          };
  await send({ ...request, method: "GET" }, { key, signal, timeoutMs: 15000, fetchImpl, sleep });
  return true;
}
