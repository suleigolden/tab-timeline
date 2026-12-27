const PAGE = 20;
const feed = document.getElementById("feed");
const sentinel = document.getElementById("sentinel");
const empty = document.getElementById("empty");
let all = [], view = [], shown = 0, filter = "all", query = "";

const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
// Convert seconds into the largest sensible unit.
function agoRec(s) {
  const m = s / 60, h = m / 60, d = h / 24;
  if (s < 60) return `${Math.round(s)}s ago`;
  if (m < 60) return `${Math.round(m)}m ago`;
  if (h < 24) return `${Math.round(h)}h ago`;
  if (d < 30) return `${Math.round(d)}d ago`;
  return `${Math.round(d / 30)}mo ago`;
}
const rel = (t) => agoRec(Math.max(1, (Date.now() - t) / 1000));

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function card(r) {
  const c = el("article", "card" + (r.closedAt ? " closed" : ""));
  let host = r.url;
  try { host = new URL(r.url).hostname.replace(/^www\./, ""); } catch {}

  const top = el("div", "top");
  const fav = el("img", "fav");
  if (r.favicon) fav.src = r.favicon;
  fav.onerror = () => { fav.onerror = null; fav.removeAttribute("src"); };
  top.append(fav, el("span", "host", host), el("span", "badge", r.closedAt ? "Closed" : "Open"));
  c.append(top);

  const body = el("div", "body");
  body.append(el("h2", "title", r.title || r.url));
  if (r.description) body.append(el("p", "desc", r.description));
  body.onclick = () => activate(r);
  c.append(body);

  if (r.video) {
    const v = el("video", "media");
    v.src = r.video; v.controls = true; v.muted = true; v.preload = "metadata"; v.loop = true;
    if (r.image) v.poster = r.image;
    v.onerror = () => v.remove();
    c.append(v);
  } else if (r.image) {
    const img = el("img", "media");
    img.src = r.image; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
    img.onerror = () => img.remove();
    img.onclick = () => activate(r);
    c.append(img);
  }

  const foot = el("div", "foot");
  foot.append(el("span", "", `Last activity: ${rel(r.lastActive)}`));
  foot.append(el("span", "", `Opened: ${fmt(r.openedAt)}`));
  if (r.closedAt) foot.append(el("span", "", `Closed: ${fmt(r.closedAt)}`));
  const del = el("button", "del", "Remove");
  del.onclick = async () => {
    const { tabs = {} } = await chrome.storage.local.get("tabs");
    delete tabs[r.id];
    await chrome.storage.local.set({ tabs });
  };
  foot.append(del);
  c.append(foot);
  return c;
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

function more() {
  view.slice(shown, shown + PAGE).forEach((r) => feed.append(card(r)));
  shown = Math.min(view.length, shown + PAGE);
}

function render(keep = 0) {
  const q = query.toLowerCase();
  view = all
    .filter((r) => filter === "all" || (filter === "open") === !r.closedAt)
    .filter((r) => !q || `${r.title} ${r.url} ${r.description}`.toLowerCase().includes(q))
    .sort((a, b) => Math.max(b.lastActive, b.closedAt || 0) - Math.max(a.lastActive, a.closedAt || 0));
  feed.replaceChildren();
  shown = 0;
  more();
  while (shown < keep && shown < view.length) more();
  empty.hidden = view.length > 0;
}

async function load(keep = 0) {
  const { tabs = {} } = await chrome.storage.local.get("tabs");
  all = Object.values(tabs);
  render(keep);
}

new IntersectionObserver((e) => e[0].isIntersecting && shown < view.length && more(), { rootMargin: "800px" }).observe(sentinel);

document.getElementById("search").oninput = (e) => { query = e.target.value; render(); };
document.getElementById("filters").onclick = (e) => {
  if (!e.target.dataset.f) return;
  filter = e.target.dataset.f;
  document.querySelectorAll("#filters button").forEach((b) => b.classList.toggle("on", b === e.target));
  render();
};

let t;
chrome.storage.onChanged.addListener((ch) => {
  if (ch.tabs) { clearTimeout(t); t = setTimeout(() => load(shown), 500); }
});
load();
