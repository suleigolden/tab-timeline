// Export / import helpers (pure, unit-tested): JSON backup, CSV, Markdown, and safe merging.
import { MAX_TAGS_PER_PAGE, normalizeTag } from "./tags.js";

export const BACKUP_VERSION = 1;
const iso = (t) => (t ? new Date(t).toISOString() : "");
const socialOf = (social, url) => ({ liked: false, comments: [], tags: [], ...social[url] });

// ---------- export ----------

export function buildBackup(tabs, social, now = Date.now()) {
  return {
    app: "tab-timeline",
    version: BACKUP_VERSION,
    exportedAt: iso(now),
    tabs: Object.values(tabs),
    social,
  };
}

// Spreadsheets run cells starting with = + - @ as formulas; a leading apostrophe defuses them.
function csvCell(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(records, social) {
  const head = ["title", "url", "description", "status", "opened", "last_activity", "closed"];
  const rows = [[...head, "liked", "tags", "comments"]];
  for (const r of records) {
    const s = socialOf(social, r.url);
    rows.push([
      r.title,
      r.url,
      r.description,
      r.closedAt ? "closed" : "open",
      iso(r.openedAt),
      iso(r.lastActive),
      iso(r.closedAt),
      s.liked ? "yes" : "",
      s.tags.join(" "),
      s.comments.map((c) => c.text.replace(/\s+/g, " ")).join(" | "),
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const mdEscape = (t) => String(t ?? "").replace(/([\\[\]])/g, "\\$1");

export function toMarkdown(records, social, now = Date.now()) {
  const lines = [`# Tab Timeline export`, ``, `Exported ${iso(now)} · ${records.length} tabs`, ``];
  for (const r of records) {
    const s = socialOf(social, r.url);
    const bits = [
      r.closedAt ? `closed ${iso(r.closedAt)}` : "open",
      `last active ${iso(r.lastActive)}`,
    ];
    if (s.liked) bits.push("liked");
    if (s.tags.length) bits.push(s.tags.map((t) => `#${t}`).join(" "));
    lines.push(`- [${mdEscape(r.title || r.url)}](<${r.url}>) — ${bits.join(" · ")}`);
    if (r.description) lines.push(`  - ${r.description.replace(/\s+/g, " ")}`);
    for (const c of s.comments) lines.push(`  - 💬 ${c.text.replace(/\s+/g, " ")}`);
  }
  return lines.join("\n") + "\n";
}

// ---------- import ----------

const isHttpUrl = (u) => typeof u === "string" && /^(https?|file):/i.test(u);
const isWebUrl = (u) => typeof u === "string" && /^https?:/i.test(u);
const s = (v) => (typeof v === "string" ? v : "");
const n = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function cleanTab(t) {
  if (!t || typeof t !== "object" || !isHttpUrl(t.url) || typeof t.id !== "string") return null;
  const lastActive = n(t.lastActive) ?? n(t.openedAt) ?? 0;
  return {
    id: t.id,
    tabId: n(t.tabId) ?? -1,
    url: t.url,
    title: s(t.title) || t.url,
    description: s(t.description),
    image: isWebUrl(t.image) ? t.image : "",
    video: isWebUrl(t.video) ? t.video : "",
    favicon: isWebUrl(t.favicon) ? t.favicon : "",
    openedAt: n(t.openedAt) ?? lastActive,
    lastActive,
    closedAt: n(t.closedAt),
  };
}

function cleanSocial(v) {
  if (!v || typeof v !== "object") return null;
  const comments = (Array.isArray(v.comments) ? v.comments : [])
    .filter((c) => c && typeof c.text === "string" && c.text.trim() && typeof c.id === "string")
    .map((c) => ({ id: c.id, text: c.text.slice(0, 1000), at: n(c.at) ?? 0 }));
  const tags = (Array.isArray(v.tags) ? v.tags : [])
    .map((t) => normalizeTag(String(t)))
    .filter(Boolean)
    .slice(0, MAX_TAGS_PER_PAGE);
  return { liked: v.liked === true, comments, tags };
}

/** Validates and sanitises backup JSON text. Throws an Error with a readable message. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  if (!data || data.app !== "tab-timeline") throw new Error("That isn't a Tab Timeline backup.");
  if (typeof data.version !== "number" || data.version > BACKUP_VERSION)
    throw new Error("This backup is from a newer version of Tab Timeline.");
  const tabs = (Array.isArray(data.tabs) ? data.tabs : []).map(cleanTab).filter(Boolean);
  const social = {};
  for (const [url, v] of Object.entries(
    data.social && typeof data.social === "object" ? data.social : {}
  )) {
    const clean = isHttpUrl(url) && cleanSocial(v);
    if (clean) social[url] = clean;
  }
  return { tabs, social };
}

/**
 * Merges a parsed backup into the existing data without overwriting anything local.
 * Imported tabs that were still "open" in the backup are marked closed (those tabs are gone).
 */
export function mergeBackup(existingTabs, existingSocial, backup, now = Date.now()) {
  const tabs = { ...existingTabs };
  let tabsAdded = 0;
  for (const t of backup.tabs) {
    if (tabs[t.id]) continue;
    tabs[t.id] = { ...t, closedAt: t.closedAt ?? (t.lastActive || now) };
    tabsAdded++;
  }
  const social = { ...existingSocial };
  let pagesMerged = 0;
  for (const [url, incoming] of Object.entries(backup.social)) {
    const cur = socialOf(social, url);
    const ids = new Set(cur.comments.map((c) => c.id));
    const merged = {
      liked: cur.liked || incoming.liked,
      comments: [...cur.comments, ...incoming.comments.filter((c) => !ids.has(c.id))].sort(
        (a, b) => a.at - b.at
      ),
      tags: [...new Set([...cur.tags, ...incoming.tags])].slice(0, MAX_TAGS_PER_PAGE),
    };
    if (JSON.stringify(merged) !== JSON.stringify({ ...cur })) pagesMerged++;
    social[url] = merged;
  }
  return {
    tabs,
    social,
    stats: { tabsAdded, tabsSkipped: backup.tabs.length - tabsAdded, pagesMerged },
  };
}
