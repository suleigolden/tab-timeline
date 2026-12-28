// IndexedDB storage shared by the background worker and the extension pages.
// Tabs: one record per tab (key `id`). Social: one record per page URL (likes, comments, tags).
import { diffRecords, evictOldest } from "./lib/diff.js";

const DB_NAME = "tab-timeline";
const LEGACY_SOCIAL_KEY = "tabTimelineSocial";

let dbPromise;
const open = () =>
  (dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("tabs", { keyPath: "id" });
      r.result.createObjectStore("social", { keyPath: "url" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => {
      dbPromise = undefined; // allow a retry
      reject(r.error);
    };
  }));

const wrap = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
const finished = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });

// Change notifications reach this context's listeners and every other extension context.
const channel =
  typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("tab-timeline");
const listeners = new Set();
if (channel) channel.onmessage = (e) => listeners.forEach((fn) => fn(e.data));
const notify = (what) => {
  channel?.postMessage(what);
  listeners.forEach((fn) => fn(what));
};
/** Calls fn("tabs" | "social") after any write, from any extension page or the worker. */
export const onChange = (fn) => listeners.add(fn);

// One-time move from the old storage (chrome.storage.local "tabs", page localStorage for social).
// Safe to run from several contexts at once and to re-run: it only adds what's missing.
async function migrate() {
  const db = await open();
  const { tabs } = await chrome.storage.local.get("tabs");
  if (tabs !== undefined) {
    const tx = db.transaction("tabs", "readwrite");
    const store = tx.objectStore("tabs");
    for (const rec of Object.values(tabs)) {
      if (!rec?.id) continue;
      if (!(await wrap(store.getKey(rec.id)))) store.put(rec);
    }
    await finished(tx);
    await chrome.storage.local.remove("tabs");
  }
  if (typeof localStorage === "undefined") return; // the worker has no localStorage
  let legacy = null;
  try {
    legacy = JSON.parse(localStorage.getItem(LEGACY_SOCIAL_KEY));
  } catch {}
  if (legacy && typeof legacy === "object") {
    const tx = db.transaction("social", "readwrite");
    const store = tx.objectStore("social");
    for (const [url, s] of Object.entries(legacy)) {
      if (!(await wrap(store.getKey(url)))) store.put({ ...s, url });
    }
    await finished(tx);
  }
  try {
    localStorage.removeItem(LEGACY_SOCIAL_KEY);
  } catch {}
}
// If migration fails the data stays where it was and the next load retries.
const ready = migrate().catch((e) => console.error("Tab Timeline migration failed", e));

async function tx(storeName, mode = "readonly") {
  await ready;
  const t = (await open()).transaction(storeName, mode);
  return [t, t.objectStore(storeName)];
}

/** All tab records as { id: record }. */
export async function allTabs() {
  const [, store] = await tx("tabs");
  return Object.fromEntries((await wrap(store.getAll())).map((r) => [r.id, r]));
}

/**
 * Read all tabs, let `fn` change the object in place (synchronously), and write back only what
 * changed, all in one transaction so two contexts can't overwrite each other.
 */
export async function updateTabs(fn, maxRecords = Infinity) {
  const [t, store] = await tx("tabs", "readwrite");
  const tabs = Object.fromEntries((await wrap(store.getAll())).map((r) => [r.id, r]));
  const before = Object.fromEntries(Object.entries(tabs).map(([id, r]) => [id, JSON.stringify(r)]));
  fn(tabs);
  evictOldest(tabs, maxRecords);
  const { puts, deletes } = diffRecords(before, tabs);
  puts.forEach((r) => store.put(r));
  deletes.forEach((id) => store.delete(id));
  await finished(t);
  if (puts.length || deletes.length) notify("tabs");
}

export async function clearTabs() {
  const [t, store] = await tx("tabs", "readwrite");
  store.clear();
  await finished(t);
  notify("tabs");
}

/** Likes, comments and tags as { url: { liked, comments, tags } }. */
export async function allSocial() {
  const [, store] = await tx("social");
  const rows = await wrap(store.getAll());
  return Object.fromEntries(rows.map(({ url, ...rest }) => [url, rest]));
}

export async function saveSocial(url, s) {
  const [t, store] = await tx("social", "readwrite");
  if (!s.liked && !s.comments.length && !s.tags.length) store.delete(url);
  else store.put({ ...s, url });
  await finished(t);
  notify("social");
}

export async function replaceSocial(all) {
  const [t, store] = await tx("social", "readwrite");
  store.clear();
  for (const [url, s] of Object.entries(all)) store.put({ ...s, url });
  await finished(t);
  notify("social");
}

export const clearSocial = () => replaceSocial({});
