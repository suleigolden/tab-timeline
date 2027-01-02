// Picks which tabs are worth showing to an AI when the user asks a question. Runs on the device,
// so only a small, relevant slice of the timeline is ever sent anywhere. Pure, no DOM or chrome APIs.
import { keyOf, parts } from "./filters.js";
import { isBlocked } from "./privacy.js";

const DAY = 86400000;
export const MAX_CANDIDATES = 40;

// Words that say nothing about which page the user means.
const STOPWORDS = new Set(
  (
    "a an and are as at be but by for from had has have i if in into is it its me my of on or our " +
    "so that the their them then there these they this to was we were what when where which who " +
    "will with you your about after all any can did do does find get give how last looking more " +
    "most not now one out over page pages past read reading saw see seen show some tab tabs that " +
    "thing things time today tomorrow up use very want week weeks yesterday month months year " +
    "opened open closed closing visit visited website site sites link links article articles"
  ).split(" ")
);

const startOfDay = (t) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Lower-case keywords of a question, without filler words, each listed once. */
export function keywords(question) {
  const words = String(question ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return [...new Set(words)];
}

/** A time range the question asks about ("yesterday", "last week"...), or null. */
export function timeHint(question, now = Date.now()) {
  const q = String(question ?? "").toLowerCase();
  const today = startOfDay(now);
  if (/\byesterday\b/.test(q)) return { from: today - DAY, to: today - 1 };
  if (/\btoday\b/.test(q)) return { from: today, to: now };
  if (/\b(last|past|this)\s+week\b/.test(q)) return { from: now - 7 * DAY, to: now };
  if (/\b(last|past|this)\s+month\b/.test(q)) return { from: now - 30 * DAY, to: now };
  return null;
}

const lower = (s) => String(s ?? "").toLowerCase();

/**
 * The best `max` tabs for the question, most relevant first.
 * Tabs from "never record" sites are never included. With no usable keywords, the most recent tabs win.
 */
export function selectCandidates(
  records,
  { question = "", now = Date.now(), max = MAX_CANDIDATES, neverRecord = [] } = {}
) {
  const words = keywords(question);
  const hint = timeHint(question, now);

  const scored = [];
  for (const r of records ?? []) {
    if (!r || typeof r.url !== "string" || !r.url) continue;
    if (isBlocked(r.url, neverRecord)) continue;

    const { host, path } = parts(r);
    const title = lower(r.title);
    const hostText = lower(host);
    const pathText = lower(path);
    const description = lower(r.description);

    let relevance = 0;
    for (const w of words) {
      if (title.includes(w)) relevance += 3;
      if (hostText.includes(w)) relevance += 2;
      if (pathText.includes(w)) relevance += 1;
      if (description.includes(w)) relevance += 1;
    }

    const when = keyOf({ lastActive: 0, ...r }, "activity") || r.openedAt || 0;
    if (hint && when >= hint.from && when <= hint.to) relevance += 3;
    const ageDays = Math.max(0, (now - when) / DAY);
    const recency = 1 / (1 + ageDays / 14); // between 0 and 1, so relevance always matters more

    scored.push({ r, score: relevance + recency, when });
  }

  scored.sort(
    (a, b) => b.score - a.score || b.when - a.when || String(a.r.id).localeCompare(String(b.r.id))
  );
  return scored.slice(0, Math.max(0, max)).map((s) => s.r);
}
