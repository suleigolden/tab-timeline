// Turns the AI's text answer into a safe list of tabs. The model is not trusted: it may wrap the JSON in
// code fences, add chatter, repeat ids or invent ones that were never in the list. Only ids we sent are
// accepted, everything is length-limited, and nothing here can trigger an action. Pure, so it is tested.
import { LIMITS } from "./ai-prompt.js";

export const MAX_REASON = 120;
const MAX_INPUT = 100_000; // never scan more than this many characters of an answer
const MAX_ATTEMPTS = 20; // or try more than this many "{" / "[" starting points

/** Finds and parses the first valid JSON object or array in `text`. Returns undefined if there is none. */
export function extractJson(text) {
  if (typeof text !== "string") return undefined;
  const input = text.slice(0, MAX_INPUT).trim();
  if (!input) return undefined;
  try {
    return JSON.parse(input);
  } catch {
    // fall through: the JSON is probably surrounded by other text or code fences
  }

  let attempts = 0;
  for (let start = input.search(/[{[]/); start !== -1 && attempts < MAX_ATTEMPTS; attempts++) {
    const end = balancedEnd(input, start);
    if (end !== -1) {
      try {
        return JSON.parse(input.slice(start, end + 1));
      } catch {
        // not valid JSON after all; try the next opening bracket
      }
    }
    const next = input.slice(start + 1).search(/[{[]/);
    start = next === -1 ? -1 : start + 1 + next;
  }
  return undefined;
}

// Index of the bracket that closes the one at `start`, skipping brackets inside strings. -1 if none.
function balancedEnd(input, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < input.length; i++) {
    const c = input[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
    } else if (c === "{" || c === "[") {
      depth++;
    } else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// "t3", "T3", "3", 3 and "t03" all mean the tab we called t3.
function normalizeId(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return `t${value}`;
  if (typeof value !== "string") return null;
  const m = /^\s*t?(\d{1,4})\s*$/i.exec(value);
  return m ? `t${Number(m[1])}` : null;
}

// A reason is shown as plain text, but is still cleaned and shortened.
function cleanReason(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f<>]+/g, " ") // eslint-disable-line no-control-regex
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_REASON);
}

/**
 * @param {string} text the model's reply
 * @param {Map<string,string>} ids short id (t1...) -> real record id, from buildAskPrompt
 * @returns {{ok: boolean, results: {id, recordId, reason}[], dropped: number, error?: string}}
 */
export function parseAskResult(text, ids, { maxResults = LIMITS.maxResults } = {}) {
  const data = extractJson(text);
  const list = Array.isArray(data)
    ? data
    : data && typeof data === "object"
      ? data.results
      : undefined;
  if (!Array.isArray(list) || !(ids instanceof Map)) {
    return {
      ok: false,
      results: [],
      dropped: 0,
      error: "The AI's answer wasn't in the expected format.",
    };
  }

  const seen = new Set();
  const results = [];
  let dropped = 0;
  for (const item of list) {
    const isObject = item !== null && typeof item === "object" && !Array.isArray(item);
    const id = normalizeId(isObject ? item.id : item);
    if (!id || !ids.has(id) || seen.has(id) || results.length >= maxResults) {
      dropped++;
      continue;
    }
    seen.add(id);
    results.push({ id, recordId: ids.get(id), reason: cleanReason(isObject ? item.reason : "") });
  }
  return { ok: true, results, dropped };
}
