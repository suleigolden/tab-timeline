// Saved UI state (filters, sort, grouping, date range, scroll) with validation (pure, unit-tested).

export const DEFAULT_STATE = Object.freeze({
  filter: "all",
  sortDir: "desc",
  groupBy: "none",
  field: "activity",
  preset: "",
  from: null,
  to: null,
  site: "",
  tag: "",
  scrollY: 0,
});

const ALLOWED = {
  filter: ["all", "open", "closed", "media", "liked", "duplicates"],
  sortDir: ["desc", "asc"],
  groupBy: ["none", "day", "site"],
  field: ["activity", "openedAt", "closedAt"],
  preset: ["", "hour", "today", "yesterday", "week", "month", "custom"],
};

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === "string" ? v.slice(0, 200) : "");

/** Turns whatever was stored into a safe state object; bad or missing values fall back to defaults. */
export function parseState(raw) {
  let data;
  try {
    data = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    data = null;
  }
  const out = { ...DEFAULT_STATE };
  if (!data || typeof data !== "object") return out;
  for (const [key, allowed] of Object.entries(ALLOWED)) {
    if (allowed.includes(data[key])) out[key] = data[key];
  }
  out.from = num(data.from);
  out.to = num(data.to);
  out.site = str(data.site);
  out.tag = str(data.tag);
  out.scrollY = Math.max(0, num(data.scrollY) ?? 0);
  return out;
}

export function serializeState(state) {
  const out = {};
  for (const key of Object.keys(DEFAULT_STATE)) out[key] = state[key];
  return JSON.stringify(out);
}
