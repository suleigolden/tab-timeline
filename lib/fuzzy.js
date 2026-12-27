// Tiny fuzzy matcher for the command palette (pure, unit-tested).

const WORD_BREAK = " -_·:/.";

/** Score for `query` matching `text` as a subsequence; null when it doesn't match. */
export function fuzzyScore(query, text) {
  const q = query.toLowerCase().replace(/\s+/g, "");
  const t = text.toLowerCase();
  if (!q) return 0;
  let score = 0,
    from = 0,
    prev = -2;
  for (const ch of q) {
    const i = t.indexOf(ch, from);
    if (i < 0) return null;
    score += 1;
    if (i === prev + 1) score += 3; // consecutive characters
    if (i === 0 || WORD_BREAK.includes(t[i - 1])) score += 2; // start of a word
    score -= (i - from) * 0.1; // gaps cost a little
    prev = i;
    from = i + 1;
  }
  return score - t.length * 0.01; // prefer shorter labels
}

/** Items matching `query`, best first. An empty query keeps the original order. */
export function fuzzyFilter(items, query, text = (x) => x) {
  if (!query.trim()) return [...items];
  return items
    .map((item, order) => ({ item, order, score: fuzzyScore(query, text(item)) }))
    .filter((x) => x.score !== null)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((x) => x.item);
}
