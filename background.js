// Tracks every tab in chrome.storage.local so the timeline page can render it.
import { DEFAULT_SETTINGS, parseSettings, recordVerdict, redactUrl } from "./lib/privacy.js";

const KEY = "tabs";
const MAX_RECORDS = 5000;
const SESSION = Date.now().toString(36); // tab ids restart each browser session

// Privacy settings (pause, never-record list, URL redaction, incognito), kept in sync with storage.
let settings = DEFAULT_SETTINGS;
const settingsReady = chrome.storage.local.get("settings").then((r) => {
  settings = parseSettings(r.settings);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.settings) return;
  const wasPaused = settings.paused;
  settings = parseSettings(changes.settings.newValue);
  updateBadge();
  if (wasPaused && !settings.paused) seed(); // pick up tabs opened while paused
});
const storedUrl = (url) => (settings.redactUrls ? redactUrl(url) : url);

let queue = Promise.resolve();
// Serialise read-modify-write cycles so concurrent events don't clobber each other.
const mutate = (fn) =>
  (queue = queue
    .then(async () => {
      await settingsReady;
      const { [KEY]: tabs = {} } = await chrome.storage.local.get(KEY);
      await fn(tabs);
      const ids = Object.keys(tabs);
      if (ids.length > MAX_RECORDS) {
        ids
          .sort(
            (a, b) =>
              (tabs[a].closedAt || tabs[a].lastActive) - (tabs[b].closedAt || tabs[b].lastActive)
          )
          .slice(0, ids.length - MAX_RECORDS)
          .forEach((id) => delete tabs[id]);
      }
      await chrome.storage.local.set({ [KEY]: tabs });
    })
    .catch((e) => console.error(e)));

// Toolbar badge: number of open tabs, or "II" while recording is paused (debounced, since tab
// events come in bursts).
let badgeTimer;
function updateBadge() {
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(async () => {
    await settingsReady;
    const { length } = await chrome.tabs.query({});
    await chrome.action.setBadgeBackgroundColor({ color: settings.paused ? "#f5a524" : "#1d9bf0" });
    await chrome.action.setBadgeTextColor?.({ color: "#ffffff" });
    await chrome.action.setBadgeText({
      text: settings.paused ? "II" : length > 999 ? "999+" : String(length),
    });
  }, 200);
}
updateBadge(); // service worker just woke up

const rid = (tabId) => `${SESSION}:${tabId}`;
function upsert(tabs, tab) {
  const verdict = recordVerdict(tab, settings);
  if (verdict === "ignore") return null;
  const id = rid(tab.id);
  const now = Date.now();
  const prev = tabs[id];
  if (verdict === "skip") {
    // The tab went somewhere we never record: its earlier page counts as closed.
    if (prev && !prev.closedAt) prev.closedAt = now;
    return null;
  }
  const url = storedUrl(tab.url);
  const rec = (tabs[id] = {
    ...(prev || { openedAt: now, lastActive: now }),
    id,
    tabId: tab.id,
    url,
    title: tab.title || prev?.title || url,
    favicon: tab.favIconUrl || prev?.favicon || "",
    closedAt: null,
  });
  // New URL in same tab: drop stale page metadata until the content script reports.
  if (prev && prev.url !== url) {
    rec.description = rec.image = rec.video = "";
    rec.lastActive = now;
  }
  return rec;
}

async function seed() {
  const open = await chrome.tabs.query({});
  await mutate((tabs) => {
    for (const t of open) {
      const rec = upsert(tabs, t);
      if (rec && t.active) rec.lastActive = Date.now();
    }
  });
  for (const t of open) {
    if (!/^https?:/.test(t.url || "") || t.discarded) continue;
    chrome.scripting
      .executeScript({ target: { tabId: t.id }, files: ["content.js"] })
      .catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(seed);
chrome.runtime.onStartup.addListener(async () => {
  // Anything still "open" from the previous session was closed when the browser quit.
  await mutate((tabs) => {
    const now = Date.now();
    for (const r of Object.values(tabs)) if (!r.closedAt) r.closedAt = r.lastActive || now;
  });
  seed();
});

chrome.tabs.onCreated.addListener((tab) => {
  updateBadge();
  mutate((tabs) => upsert(tabs, tab));
});

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.url || change.title || change.favIconUrl || change.status === "complete") {
    mutate((tabs) => {
      const rec = upsert(tabs, tab);
      if (rec && tab.active && change.url) rec.lastActive = Date.now();
    });
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) =>
  mutate((tabs) => {
    const rec = tabs[rid(tabId)];
    if (rec) rec.lastActive = Date.now();
  })
);

chrome.tabs.onRemoved.addListener((tabId) => {
  updateBadge();
  return mutate((tabs) => {
    const rec = tabs[rid(tabId)];
    if (rec) rec.closedAt = Date.now();
  });
});

// Tab replaced (prerender / discard): move the record to the new id.
chrome.tabs.onReplaced.addListener((added, removed) =>
  mutate((tabs) => {
    const old = tabs[rid(removed)];
    if (old) {
      delete tabs[rid(removed)];
      tabs[rid(added)] = { ...old, id: rid(added), tabId: added };
    }
  })
);

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== "meta" || !sender.tab) return;
  mutate((tabs) => {
    if (recordVerdict(sender.tab, settings) !== "ok") return; // paused, blocked, or incognito
    const rec = tabs[rid(sender.tab.id)] || upsert(tabs, sender.tab);
    if (!rec || rec.url !== storedUrl(sender.tab.url)) return;
    if (msg.title) rec.title = msg.title;
    rec.description = msg.description || rec.description || "";
    rec.image = msg.image || rec.image || "";
    rec.video = msg.video || rec.video || "";
    if (msg.favicon) rec.favicon = msg.favicon;
  });
});

// Open the timeline, or focus it if it's already open in some window.
async function openTimeline() {
  const url = chrome.runtime.getURL("timeline.html");
  const [existing] = await chrome.tabs.query({ url });
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
}

// Toolbar icon and the global keyboard shortcut (Alt+T, changeable at chrome://extensions/shortcuts).
chrome.action.onClicked.addListener(openTimeline);
chrome.commands.onCommand.addListener((command) => {
  if (command === "open-timeline") openTimeline();
});
