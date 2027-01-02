// The whole "ask your tabs" flow in one place: choose candidate tabs, build the prompt, ask the source,
// validate the answer and attach the real tab records. `ask` is whatever answers (your own key now,
// credits later), so this is tested with a fake one. No DOM here.
import { selectCandidates } from "./ai-prefilter.js";
import { buildAskPrompt } from "./ai-prompt.js";
import { parseAskResult } from "./ai-result.js";

/**
 * @param {object} o
 * @param {string} o.question
 * @param {object[]} o.records all tab records
 * @param {string[]} [o.neverRecord] domains whose tabs must never be sent
 * @param {(req: {system: string, user: string, signal?: AbortSignal}) => Promise<string>} o.ask
 * @returns {Promise<{ok: boolean, error?: string, results: {id, recordId, reason, record}[], sent: {count, dropped, text}}>}
 */
export async function askTabs({
  question,
  records,
  neverRecord = [],
  ask,
  now = Date.now(),
  signal,
}) {
  const candidates = selectCandidates(records, { question, now, neverRecord });
  if (!candidates.length) {
    return { ok: true, results: [], sent: { count: 0, dropped: 0, text: "" } };
  }

  const prompt = buildAskPrompt(question, candidates, { now });
  const text = await ask({ system: prompt.system, user: prompt.user, signal });
  const parsed = parseAskResult(text, prompt.ids);

  const byId = new Map(records.map((r) => [r.id, r]));
  const results = parsed.results
    .map((r) => ({ ...r, record: byId.get(r.recordId) }))
    .filter((r) => r.record); // a tab that was deleted while we waited is skipped

  return {
    ok: parsed.ok,
    ...(parsed.error ? { error: parsed.error } : {}),
    results,
    sent: { count: prompt.count, dropped: prompt.dropped, text: prompt.user },
  };
}
