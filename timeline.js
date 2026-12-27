const PAGE = 20;
const $ = (id) => document.getElementById(id);
const feed = $("feed"), sentinel = $("sentinel"), empty = $("empty"), chip = $("chip");
let all = [], view = [], shown = 0, filter = "all", query = "", site = "";
let sortDir = "desc", groupBy = "none", field = "activity", from = null, to = null, lastGroup = null, groupSizes = new Map();

const ICON = {
  more: '<path d="M3 12a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm7 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm7 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0z"/>',
  go: '<path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3zM5 5h6v2H6v11h11v-5h2v7H4V5h1z"/>',
  copy: '<path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/>',
  del: '<path d="M16 6V4.5A2.5 2.5 0 0 0 13.5 2h-3A2.5 2.5 0 0 0 8 4.5V6H3v2h1.06l.81 11.2A3 3 0 0 0 7.86 22h8.28a3 3 0 0 0 2.99-2.8L19.94 8H21V6h-5zm-6-1.5c0-.28.22-.5.5-.5h3c.28 0 .5.22.5.5V6h-4V4.5z"/>',
  clock: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l4.5 2.7.8-1.4-3.8-2.3V7h-1.5z"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24">${ICON[n]}</svg>`;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function btn(cls, icon, label, fn) {
  const b = el("button", cls);
  b.innerHTML = svg(icon) + (label ? `<span>${label}</span>` : "");
  b.title = label || cls;
  b.onclick = (e) => { e.stopPropagation(); fn(b); };
  return b;
}

const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
function short(t) { // X-style: 5s, 3m, 2h, 4d, then "Dec 27"
  const s = Math.max(1, (Date.now() - t) / 1000);
  if (s < 60) return `${Math.round(s)}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d`;
  return new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
}
function parts(r) {
  try {
    const u = new URL(r.url);
    return { host: u.hostname.replace(/^www\./, "") || "file", path: (u.pathname + u.search).replace(/\/$/, "") };
  } catch { return { host: r.url, path: "" }; }
}
function avatar(host, favicon) {
  const a = el("div", "av", host[0]?.toUpperCase() || "?");
  if (favicon) {
    const i = el("img");
    i.src = favicon;
    i.onload = () => a.replaceChildren(i);
  }
  return a;
}

function post(r) {
  const { host, path } = parts(r);
  const p = el("article", "post" + (r.closedAt ? " closed" : ""));
  p.onclick = () => activate(r);
  p.append(avatar(host, r.favicon));

  const m = el("div", "main");
  const head = el("div", "head");
  head.append(el("span", "name", host), el("span", "handle", "@" + (path.slice(1, 40) || "home")), el("span", "", "·"), el("span", "", short(Math.max(r.lastActive, r.closedAt || 0))), el("span", "status", r.closedAt ? "Closed" : "Open"));
  const more = btn("more", "more", "", () => {});
  more.title = "";
  head.append(more);
  m.append(head);

  m.append(el("div", "text", r.title || r.url));
  if (r.description) m.append(el("div", "desc", r.description));
  m.append(el("span", "url", r.url));

  if (r.video || r.image) {
    const box = el("div", "media");
    if (r.video) {
      const v = el("video");
      v.src = r.video; v.controls = true; v.muted = true; v.loop = true; v.preload = "metadata";
      if (r.image) v.poster = r.image;
      v.onclick = (e) => e.stopPropagation();
      v.onerror = () => box.remove();
      box.append(v);
    } else {
      const i = el("img");
      i.src = r.image; i.loading = "lazy"; i.referrerPolicy = "no-referrer";
      i.onerror = () => box.remove();
      box.append(i);
    }
    m.append(box);
  }

  const meta = el("div", "meta");
  meta.append(el("span", "", `Last activity ${short(r.lastActive)} ago`), el("span", "", `Opened ${fmt(r.openedAt)}`));
  if (r.closedAt) meta.append(el("span", "c", `Closed ${fmt(r.closedAt)}`));
  m.append(meta);

  const act = el("div", "actions");
  act.append(
    btn("go", "go", r.closedAt ? "Reopen" : "Go to tab", () => activate(r)),
    btn("copy", "copy", "Copy link", (b) => {
      navigator.clipboard.writeText(r.url);
      b.querySelector("span").textContent = "Copied";
      setTimeout(() => (b.querySelector("span").textContent = "Copy link"), 1200);
    }),
    el("span", "sp"),
    btn("del", "del", "Remove", async () => {
      const { tabs = {} } = await chrome.storage.local.get("tabs");
      delete tabs[r.id];
      await chrome.storage.local.set({ tabs });
    })
  );
  m.append(act);
  p.append(m);
  return p;
}

async function activate(r) {
  if (!r.closedAt) {
    try {
      const t = await chrome.tabs.get(r.tabId);
      if (t.url === r.url) {
        await chrome.tabs.update(t.id, { active: true });
        await chrome.windows.update(t.windowId, { focused: true });
        return;
      }
    } catch {}
  }
  chrome.tabs.create({ url: r.url });
}

// The timestamp used for sorting, grouping and the date filter.
const keyOf = (r) => (field === "activity" ? Math.max(r.lastActive, r.closedAt || 0) : r[field]);

function groupLabel(r) {
  if (groupBy === "site") return parts(r).host;
  const k = keyOf(r);
  if (!k) return "Still open";
  const d = new Date(k), today = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(today) - day(d)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function more() {
  const frag = document.createDocumentFragment();
  for (const r of view.slice(shown, shown + PAGE)) {
    if (groupBy !== "none") {
      const g = groupLabel(r);
      if (g !== lastGroup) {
        lastGroup = g;
        const h = el("div", "group", g);
        h.append(el("small", "", `${groupSizes.get(g)} tab${groupSizes.get(g) > 1 ? "s" : ""}`));
        frag.append(h);
      }
    }
    frag.append(post(r));
  }
  feed.append(frag);
  shown = Math.min(view.length, shown + PAGE);
}

function sidebar() {
  const open = all.filter((r) => !r.closedAt), closed = all.filter((r) => r.closedAt);
  $("me-count").textContent = `${all.length} tabs`;
  $("me-sub").textContent = `${open.length} open · ${closed.length} closed`;
  $("s-open").textContent = `${open.length} open`;
  $("s-open-sub").textContent = open.length ? `Latest: ${open.sort((a, b) => b.lastActive - a.lastActive)[0].title.slice(0, 40)}` : "";
  $("s-closed").textContent = `${closed.length} closed`;
  $("s-closed-sub").textContent = "tracked in your history";
  const last = closed.sort((a, b) => b.closedAt - a.closedAt)[0];
  $("s-last").textContent = last ? fmt(last.closedAt) : "–";
  $("s-last-sub").textContent = last ? last.title.slice(0, 40) : "";

  const counts = new Map();
  for (const r of all) {
    const { host } = parts(r);
    const c = counts.get(host) || { n: 0, fav: "" };
    c.n++; c.fav = c.fav || r.favicon;
    counts.set(host, c);
  }
  const box = $("sites");
  box.replaceChildren();
  [...counts].sort((a, b) => b[1].n - a[1].n).slice(0, 5).forEach(([host, c]) => {
    const s = el("button", "site");
    s.append(avatar(host, c.fav));
    const info = el("div", "info");
    info.append(el("b", "", host), el("small", "", `${c.n} tab${c.n > 1 ? "s" : ""}`));
    s.append(info, el("span", "pill", site === host ? "Clear" : "Filter"));
    s.onclick = () => { site = site === host ? "" : host; render(); };
    box.append(s);
  });
}

function render(keep = 0) {
  const q = query.toLowerCase();
  const dir = sortDir === "asc" ? 1 : -1;
  // Records without the chosen date (e.g. still-open tabs when sorting by "Closed") go last.
  const cmp = (a, b) => {
    const x = keyOf(a), y = keyOf(b);
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
    return (x - y) * dir;
  };
  view = all
    .filter((r) => filter === "all" || (filter === "media" ? r.image || r.video : (filter === "open") === !r.closedAt))
    .filter((r) => !site || parts(r).host === site)
    .filter((r) => !q || `${r.title} ${r.url} ${r.description}`.toLowerCase().includes(q))
    .filter((r) => {
      if (from == null && to == null) return true;
      const k = keyOf(r);
      return k && (from == null || k >= from) && (to == null || k <= to);
    })
    .sort(cmp);
  if (groupBy === "site") { // keep each site together, ordered by its first item in the chosen direction
    const m = new Map();
    for (const r of view) (m.get(parts(r).host) || m.set(parts(r).host, []).get(parts(r).host)).push(r);
    view = [...m.values()].flat();
  }
  groupSizes = new Map();
  if (groupBy !== "none") for (const r of view) { const g = groupLabel(r); groupSizes.set(g, (groupSizes.get(g) || 0) + 1); }
  lastGroup = null;
  feed.replaceChildren();
  shown = 0;
  more();
  while (shown < keep && shown < view.length) more();
  empty.hidden = view.length > 0;

  chip.hidden = !site;
  if (site) {
    chip.innerHTML = "";
    chip.append("Showing tabs from ", Object.assign(el("b", "", site)));
    const x = el("button", "", "Clear");
    x.onclick = () => { site = ""; render(); };
    chip.append(x);
  }
  document.querySelectorAll("[data-f]").forEach((b) => b.classList.toggle("on", b.dataset.f === filter));
  sidebar();
}

async function load(keep = 0) {
  const { tabs = {} } = await chrome.storage.local.get("tabs");
  all = Object.values(tabs);
  render(keep);
}

new IntersectionObserver((e) => e[0].isIntersecting && shown < view.length && more(), { rootMargin: "800px" }).observe(sentinel);

$("search").oninput = (e) => { query = e.target.value; render(); };
for (const id of ["tabs", "nav"]) {
  $(id).onclick = (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    filter = b.dataset.f;
    window.scrollTo(0, 0);
    render();
  };
}
const root = document.documentElement;
const SUN = '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2V1zm0 19h2v3h-2v-3zM1 11h3v2H1v-2zm19 0h3v2h-3v-2zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zM5.6 19.8l-1.4-1.4 2.1-2.1 1.4 1.4-2.1 2.1zM17.7 7.7l-1.4-1.4 2.1-2.1 1.4 1.4-2.1 2.1z"/>';
const MOON = '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : systemDark.matches);
function syncThemeButton() {
  $("theme-icon").innerHTML = isDark() ? SUN : MOON;
  $("theme-label").textContent = isDark() ? "Light mode" : "Dark mode";
}
$("theme-toggle").onclick = () => {
  const next = isDark() ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
  syncThemeButton();
};
systemDark.onchange = syncThemeButton;
syncThemeButton();

// ---- sort / group / date filters ----
const toInput = (ms) => {
  if (ms == null) return "";
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function applyPreset(p) {
  const now = Date.now(), sod = startOfDay(new Date());
  const ranges = {
    hour: [now - 3600e3, null],
    today: [sod, null],
    yesterday: [sod - 86400e3, sod - 1],
    week: [now - 7 * 86400e3, null],
    month: [now - 30 * 86400e3, null],
  };
  [from, to] = ranges[p] || [null, null];
  $("from").value = toInput(from);
  $("to").value = toInput(to);
}
$("sort").onchange = (e) => { sortDir = e.target.value; render(); };
$("group").onchange = (e) => { groupBy = e.target.value; render(); };
$("field").onchange = (e) => { field = e.target.value; render(); };
$("preset").onchange = (e) => { applyPreset(e.target.value); render(); };
for (const id of ["from", "to"]) {
  $(id).onchange = () => {
    from = $("from").value ? new Date($("from").value).getTime() : null;
    to = $("to").value ? new Date($("to").value).getTime() : null;
    $("preset").value = from == null && to == null ? "" : "custom";
    render();
  };
}
$("reset").onclick = () => {
  sortDir = "desc"; groupBy = "none"; field = "activity";
  $("sort").value = "desc"; $("group").value = "none"; $("field").value = "activity"; $("preset").value = "";
  applyPreset("");
  render();
};

$("newtab").onclick = () => chrome.tabs.create({});

let t;
chrome.storage.onChanged.addListener((ch) => {
  if (ch.tabs) { clearTimeout(t); t = setTimeout(() => load(shown), 500); }
});
load();
