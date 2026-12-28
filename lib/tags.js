// Tag helpers (pure, unit-tested). Tags are lowercase, no spaces, no leading "#".

export const MAX_TAG_LENGTH = 30;
export const MAX_TAGS_PER_PAGE = 20;

export function normalizeTag(input) {
  return input
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, MAX_TAG_LENGTH)
    .replace(/^-+|-+$/g, "");
}

/** "Work, #read later" -> ["work", "read", "later"] (commas, spaces and # all separate tags). */
export function parseTags(text) {
  const out = [];
  for (const piece of text.split(/[\s,#]+/)) {
    const t = normalizeTag(piece);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Adds the tags typed in `input` to `existing` (keeps order, no duplicates, capped). */
export function addTags(existing, input) {
  const merged = [...existing];
  for (const t of parseTags(input)) if (!merged.includes(t)) merged.push(t);
  return merged.slice(0, MAX_TAGS_PER_PAGE);
}

/** [[tag, count], ...] sorted by count (desc) then name. */
export function countTags(tagLists) {
  const counts = new Map();
  for (const list of tagLists) for (const t of list) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
