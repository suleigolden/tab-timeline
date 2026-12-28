// Duplicate-tab detection (pure, unit-tested).

export const TRACKING =
  /^(utm_.+|fbclid|gclid|dclid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|_ga|_gl)$/i;

/** Canonical form of a URL so "the same page" compares equal. */
export function normalizeUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return raw;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname;
  const params = [...u.searchParams].filter(([k]) => !TRACKING.test(k));
  params.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? "?" + new URLSearchParams(params).toString() : "";
  // Keep client-side routes (#/page, #!/page); drop plain anchors (#section).
  const hash = /^#[/!]/.test(u.hash) ? u.hash : "";
  return `${u.protocol}//${host}${u.port ? ":" + u.port : ""}${path}${query}${hash}`;
}

/**
 * Finds open tabs showing the same page. In each group the most recently used tab is kept.
 * @returns {{ids: Set<string>, toClose: object[], groups: number}}
 *   ids: every record that has a duplicate; toClose: the extra copies.
 */
export function findDuplicates(records) {
  const byUrl = new Map();
  for (const r of records) {
    if (r.closedAt) continue;
    const key = normalizeUrl(r.url);
    if (!byUrl.has(key)) byUrl.set(key, []);
    byUrl.get(key).push(r);
  }
  const ids = new Set();
  const toClose = [];
  let groups = 0;
  for (const list of byUrl.values()) {
    if (list.length < 2) continue;
    groups++;
    list.sort((a, b) => b.lastActive - a.lastActive || b.openedAt - a.openedAt);
    for (const r of list) ids.add(r.id);
    toClose.push(...list.slice(1));
  }
  return { ids, toClose, groups };
}
