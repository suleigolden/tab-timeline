// Pure filtering / sorting / grouping logic for the timeline (no DOM, no chrome.* APIs),
// so it can be unit-tested with `npm test`.

const DAY = 86400000;

/** Host (without "www.") and path of a record's URL. */
export function parts(r) {
  try {
    const u = new URL(r.url);
    return {
      host: u.hostname.replace(/^www\./, "") || "file",
      path: (u.pathname + u.search).replace(/\/$/, ""),
    };
  } catch {
    return { host: r.url, path: "" };
  }
}

/** X-style relative time: 5s, 3m, 2h, 4d, then "Dec 27". */
export function short(t, now = Date.now()) {
  const s = Math.max(1, (now - t) / 1000);
  if (s < 60) return `${Math.round(s)}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d`;
  return new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
}

/** The timestamp used for sorting, grouping and the date filter. */
export function keyOf(r, field) {
  return field === "activity" ? Math.max(r.lastActive, r.closedAt || 0) : r[field];
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Heading a record belongs under for the given grouping ("day" or "site"). */
export function groupLabel(r, { groupBy, field }, now = Date.now()) {
  if (groupBy === "site") return parts(r).host;
  const k = keyOf(r, field);
  if (!k) return "Still open";
  const d = new Date(k);
  const today = new Date(now);
  const diff = Math.round((startOfDay(today) - startOfDay(d)) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: d.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

/** [from, to] in ms for a quick-range preset; [null, null] means "any time". */
export function presetRange(preset, now = Date.now()) {
  const sod = startOfDay(new Date(now));
  const ranges = {
    hour: [now - 3600e3, null],
    today: [sod, null],
    yesterday: [sod - DAY, sod - 1],
    week: [now - 7 * DAY, null],
    month: [now - 30 * DAY, null],
  };
  return ranges[preset] || [null, null];
}

/**
 * Applies tab filter, site filter, search, date range, sort and (for "site") grouping.
 * @param {object[]} records
 * @param {{filter,query,site,sortDir,groupBy,field,from,to}} o
 * @param {(url:string)=>boolean} isLiked
 * @returns {{view: object[], groupSizes: Map<string, number>}}
 */
export function buildView(records, o, isLiked = () => false, now = Date.now()) {
  const q = (o.query || "").toLowerCase();
  const dir = o.sortDir === "asc" ? 1 : -1;

  // Records without the chosen date (e.g. still-open tabs when sorting by "Closed") go last.
  const cmp = (a, b) => {
    const x = keyOf(a, o.field),
      y = keyOf(b, o.field);
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
    return (x - y) * dir;
  };

  let view = records
    .filter((r) => {
      switch (o.filter) {
        case "all":
          return true;
        case "media":
          return Boolean(r.image || r.video);
        case "liked":
          return isLiked(r.url);
        default:
          return (o.filter === "open") === !r.closedAt;
      }
    })
    .filter((r) => !o.site || parts(r).host === o.site)
    .filter((r) => !q || `${r.title} ${r.url} ${r.description}`.toLowerCase().includes(q))
    .filter((r) => {
      if (o.from == null && o.to == null) return true;
      const k = keyOf(r, o.field);
      return Boolean(k) && (o.from == null || k >= o.from) && (o.to == null || k <= o.to);
    })
    .sort(cmp);

  if (o.groupBy === "site") {
    // Keep each site together, ordered by its first item in the chosen direction.
    const m = new Map();
    for (const r of view) {
      const host = parts(r).host;
      if (!m.has(host)) m.set(host, []);
      m.get(host).push(r);
    }
    view = [...m.values()].flat();
  }

  const groupSizes = new Map();
  if (o.groupBy !== "none") {
    for (const r of view) {
      const g = groupLabel(r, o, now);
      groupSizes.set(g, (groupSizes.get(g) || 0) + 1);
    }
  }
  return { view, groupSizes };
}
