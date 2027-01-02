import { mountAiSettings } from "./ai-settings-ui.js";
import { clearAiData } from "./ai-store.js";
import { ready, registry } from "./features.js";
import { clearSocial, clearTabs, updateTabs } from "./store.js";
import { DEFAULT_SETTINGS, isBlocked, normalizeDomain, parseSettings } from "./lib/privacy.js";

const $ = (id) => document.getElementById(id);
let settings = DEFAULT_SETTINGS;

function say(text, error = false) {
  $("msg").textContent = text;
  $("msg").classList.toggle("error", error);
}

function paint() {
  for (const key of ["paused", "redactUrls", "recordIncognito"]) $(key).checked = settings[key];
  const list = $("domains");
  list.replaceChildren();
  if (!settings.neverRecord.length) {
    const li = document.createElement("li");
    li.className = "none";
    li.textContent = "No sites added yet.";
    list.append(li);
  }
  for (const d of settings.neverRecord) {
    const li = document.createElement("li");
    li.append(d);
    const x = document.createElement("button");
    x.textContent = "×";
    x.title = `Stop blocking ${d}`;
    x.onclick = () => save({ neverRecord: settings.neverRecord.filter((k) => k !== d) });
    li.append(x);
    list.append(li);
  }
  $("purge-blocked").disabled = !settings.neverRecord.length;
}

async function save(patch) {
  settings = parseSettings({ ...settings, ...patch });
  await chrome.storage.local.set({ settings });
  paint();
}

async function load() {
  const { settings: raw } = await chrome.storage.local.get("settings");
  settings = parseSettings(raw);
  paint();
}

for (const key of ["paused", "redactUrls", "recordIncognito"]) {
  $(key).onchange = (e) => save({ [key]: e.target.checked });
}

$("domain-form").onsubmit = async (e) => {
  e.preventDefault();
  const parts = $("domain-input")
    .value.split(/[\s,]+/)
    .filter(Boolean);
  const good = parts.map(normalizeDomain).filter(Boolean);
  const bad = parts.filter((p) => !normalizeDomain(p));
  if (good.length) await save({ neverRecord: [...settings.neverRecord, ...good] });
  $("domain-input").value = bad.join(" ");
  say(
    bad.length
      ? `Not a valid domain: ${bad.join(", ")}`
      : good.length
        ? `Added ${good.join(", ")}`
        : "",
    bad.length > 0
  );
};

$("purge-blocked").onclick = async () => {
  let n = 0;
  await updateTabs((tabs) => {
    for (const [id, r] of Object.entries(tabs)) {
      if (isBlocked(r.url, settings.neverRecord)) {
        delete tabs[id];
        n++;
      }
    }
  });
  say(n ? `Deleted ${n} saved ${n === 1 ? "tab" : "tabs"}.` : "Nothing to delete.");
};

$("delete-tabs").onclick = async () => {
  if (!confirm("Delete all recorded tabs? Likes, comments and tags are kept.")) return;
  await clearTabs();
  say("All recorded tabs deleted.");
};

$("delete-all").onclick = async () => {
  if (
    !confirm(
      "Delete everything: tabs, likes, comments, tags and any saved AI key? This can't be undone."
    )
  )
    return;
  await clearTabs();
  await clearSocial();
  await clearAiData();
  try {
    localStorage.removeItem("tabTimelineUI");
  } catch {}
  say("Everything deleted.");
};

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.settings) load();
});
load();

// Pro adds its plan / upgrade section here.
await ready;
$("slot-plan").replaceChildren(...registry.render("settings", {}));
await mountAiSettings($("ai-settings"), { registry });
