import { buildView, groupLabel, parts, presetRange, short } from "./lib/filters.js";
import { DISPLAY_ONLY, SHORTCUTS, resolve } from "./lib/keymap.js";
import { buildBackup, mergeBackup, parseBackup, toCSV, toMarkdown } from "./lib/backup.js";
import {
  allSocial,
  allTabs,
  onChange,
  replaceSocial as replaceSocialDb,
  saveSocial as saveSocialDb,
  updateTabs,
} from "./store.js";
import { parseSettings } from "./lib/privacy.js";
import { parseState, serializeState } from "./lib/uistate.js";
import { addTags, countTags } from "./lib/tags.js";
import { findDuplicates } from "./lib/duplicates.js";
import { ready, registry } from "./features.js";
import { showToast } from "./toast.js";
import { closePalette, isPaletteOpen, openPalette } from "./palette.js";

const PAGE = 20;
// ---- likes, comments and tags, stored in IndexedDB and keyed by page URL ----
let social = await allSocial();
const socialOf = (url) => ({ liked: false, comments: [], tags: [], ...social[url] });
function saveSocial(url, s) {
  if (!s.liked && !s.comments.length && !s.tags.length) delete social[url];
  else social[url] = s;
  saveSocialDb(url, s).catch(console.error);
}
function replaceSocial(obj) {
  social = obj;
  return replaceSocialDb(obj);
}
const openThreads = new Set();
const openTagEditors = new Set();
const tagsOf = (url) => socialOf(url).tags;
let dupIds = new Set(); // open tabs that have a duplicate
let dupClose = []; // the extra copies "Close duplicates" would close
const postRecord = new WeakMap(); // post element -> record, for keyboard actions
let pendingScroll = 0; // scroll position to restore after the first render
let focusedUrl = null; // URL of the keyboard-focused post (survives re-renders)

const $ = (id) => document.getElementById(id);
const feed = $("feed"),
  sentinel = $("sentinel"),
  empty = $("empty"),
  chip = $("chip");
let all = [],
  view = [],
  shown = 0,
  filter = "all",
  query = "",
  site = "",
  tag = "";
let sortDir = "desc",
  groupBy = "none",
  field = "activity",
  from = null,
  to = null,
  lastGroup = null,
  groupSizes = new Map();

const ICON = {
  more: '<path d="M3 12a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm7 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm7 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0z"/>',
  go: '<path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3zM5 5h6v2H6v11h11v-5h2v7H4V5h1z"/>',
  close:
    '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-3.5 4.1L12 11.6l3.5-3.5 1.4 1.4-3.5 3.5 3.5 3.5-1.4 1.4-3.5-3.5-3.5 3.5-1.4-1.4 3.5-3.5-3.5-3.5 1.4-1.4z"/>',
  tag: '<path d="M3 3h8.6l9.4 9.4-8.6 8.6L3 11.6V3zm2 2v5.8l7.4 7.4 5.8-5.8L10.8 5H5zm3 1.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>',
  copy: '<path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/>',
  del: '<path d="M16 6V4.5A2.5 2.5 0 0 0 13.5 2h-3A2.5 2.5 0 0 0 8 4.5V6H3v2h1.06l.81 11.2A3 3 0 0 0 7.86 22h8.28a3 3 0 0 0 2.99-2.8L19.94 8H21V6h-5zm-6-1.5c0-.28.22-.5.5-.5h3c.28 0 .5.22.5.5V6h-4V4.5z"/>',
  comment:
    '<path d="M1.75 10.75C1.75 6.33 5.33 2.75 9.75 2.75h4.5c4.42 0 8 3.58 8 8 0 3.9-2.8 7.16-6.5 7.86V22l-5-3.25h-1C5.33 18.75 1.75 15.17 1.75 10.75zm8 6h1.3l2.7 1.75v-2.1l.9-.1c2.9-.4 5.1-2.9 5.1-5.8a6 6 0 0 0-6-6h-4.5a6 6 0 0 0-6 6 6 6 0 0 0 6.5 5.95z"/>',
  heart:
    '<path d="M16.7 3.6c-1.8 0-3.4.9-4.7 2.5-1.3-1.6-2.9-2.5-4.7-2.5C4.3 3.6 2 6 2 9.2c0 5.4 7.2 10.3 9.4 11.7l.6.4.6-.4C14.8 19.500 22 14.600 22 9.200c0-3.200-2.300-5.600-5.300-5.600zM12 18.900C9.900 17.500 4 13.200 4 9.200c0-2.100 1.400-3.600 3.300-3.600 1.500 0 2.700.9 3.800 2.800l.9 1.500.9-1.500c1.100-1.900 2.300-2.800 3.800-2.800 1.900 0 3.300 1.500 3.300 3.600 0 4-5.900 8.300-8 9.700z"/>',
  heartOn:
    '<path d="M12 21.4l-.6-.4C9.200 19.600 2 14.600 2 9.200 2 6 4.300 3.600 7.300 3.600c1.800 0 3.400.9 4.700 2.500 1.300-1.600 2.900-2.500 4.700-2.500 3 0 5.300 2.400 5.300 5.600 0 5.400-7.200 10.400-9.400 11.800l-.6.400z"/>',
  clock:
    '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l4.5 2.7.8-1.4-3.8-2.3V7h-1.5z"/>',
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
  b.onclick = (e) => {
    e.stopPropagation();
    fn(b);
  };
  return b;
}

const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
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
  head.append(
    el("span", "name", host),
    el("span", "handle", "@" + (path.slice(1, 40) || "home")),
    el("span", "", "·"),
    el("span", "", short(Math.max(r.lastActive, r.closedAt || 0))),
    el("span", "status", r.closedAt ? "Closed" : "Open"),
    dupIds.has(r.id)
      ? Object.assign(el("span", "dupe", "Duplicate"), {
          title: "This page is open in more than one tab",
        })
      : ""
  );
  head.append(moreMenu(r));
  m.append(head);

  m.append(el("div", "text", r.title || r.url));
  if (r.description) m.append(el("div", "desc", r.description));
  m.append(el("span", "url", r.url));
  const tagRow = el("div", "tags");
  paintTagRow(r, tagRow);
  m.append(tagRow);

  if (r.video || r.image) {
    const box = el("div", "media");
    if (r.video) {
      const v = el("video");
      v.src = r.video;
      v.controls = true;
      v.muted = true;
      v.loop = true;
      v.preload = "metadata";
      if (r.image) v.poster = r.image;
      v.onclick = (e) => e.stopPropagation();
      v.onerror = () => box.remove();
      box.append(v);
    } else {
      const i = el("img");
      i.src = r.image;
      i.loading = "lazy";
      i.referrerPolicy = "no-referrer";
      i.onerror = () => box.remove();
      box.append(i);
    }
    m.append(box);
  }

  const meta = el("div", "meta");
  meta.append(
    el("span", "", `Last activity ${short(r.lastActive)} ago`),
    el("span", "", `Opened ${fmt(r.openedAt)}`)
  );
  if (r.closedAt) meta.append(el("span", "c", `Closed ${fmt(r.closedAt)}`));
  m.append(meta);

  const act = el("div", "actions");
  let thread;
  const cBtn = counterBtn("comment", "Comments", () => {
    thread.hidden = !thread.hidden;
    thread.hidden ? openThreads.delete(r.url) : openThreads.add(r.url);
    if (!thread.hidden) thread.querySelector("textarea").focus();
  });
  thread = buildThread(r, (n) => setCount(cBtn, n));
  thread.hidden = !openThreads.has(r.url);
  const lBtn = counterBtn("like", "Like", () => {
    const s = socialOf(r.url);
    s.liked = !s.liked;
    saveSocial(r.url, s);
    paintLike(lBtn, s.liked);
    sidebar();
    if (filter === "liked" && !s.liked) p.remove();
  });
  paintLike(lBtn, socialOf(r.url).liked);
  let editor;
  const tBtn = counterBtn("tagbtn", "Tags", () => {
    editor.hidden = !editor.hidden;
    editor.hidden ? openTagEditors.delete(r.url) : openTagEditors.add(r.url);
    if (!editor.hidden) editor.querySelector("input").focus();
  });
  tBtn.querySelector("svg").innerHTML = ICON.tag;
  editor = buildTagEditor(r, tagRow, (n) => {
    tBtn.querySelector("span").textContent = n || "";
  });
  editor.hidden = !openTagEditors.has(r.url);
  tBtn.querySelector("span").textContent = tagsOf(r.url).length || "";
  act.append(
    cBtn,
    lBtn,
    tBtn,
    btn("go", "go", r.closedAt ? "Reopen" : "Go to tab", () => activate(r)),
    btn("copy", "copy", "Copy link", (b) => {
      navigator.clipboard.writeText(r.url);
      b.querySelector("span").textContent = "Copied";
      setTimeout(() => (b.querySelector("span").textContent = "Copy link"), 1200);
    })
  );
  m.append(act, editor, thread);
  p.append(m);
  postRecord.set(p, r);
  return p;
}

function setTagFilter(t) {
  tag = tag === t ? "" : t;
  window.scrollTo(0, 0);
  render();
}

// "#tag" links shown under a post; clicking one filters the feed.
function paintTagRow(r, row) {
  const tags = tagsOf(r.url);
  row.hidden = !tags.length;
  row.replaceChildren(
    ...tags.map((t) => {
      const b = el("button", "tag" + (t === tag ? " on" : ""), `#${t}`);
      b.onclick = (e) => {
        e.stopPropagation();
        setTagFilter(t);
      };
      return b;
    })
  );
}

function buildTagEditor(r, tagRow, onCount) {
  const box = el("div", "tag-editor");
  box.onclick = (e) => e.stopPropagation();
  const chips = el("div", "tag-chips");
  const input = el("input");
  input.placeholder = "Add tags (Enter), e.g. work, read-later";
  input.setAttribute("list", "tag-list");
  input.maxLength = 80;
  box.append(chips, input);

  const save = (tags) => {
    const s = socialOf(r.url);
    s.tags = tags;
    saveSocial(r.url, s);
    paint();
    paintTagRow(r, tagRow);
    sidebar();
  };
  const paint = () => {
    const tags = tagsOf(r.url);
    chips.replaceChildren(
      ...tags.map((t) => {
        const c = el("span", "tag-chip", `#${t}`);
        const x = el("button", "", "×");
        x.title = `Remove #${t}`;
        x.onclick = () => save(tagsOf(r.url).filter((k) => k !== t));
        c.append(x);
        return c;
      })
    );
    onCount(tags.length);
  };
  input.onkeydown = (e) => {
    if (e.key !== "Enter" && e.key !== ",") return;
    e.preventDefault();
    if (!input.value.trim()) return;
    save(addTags(tagsOf(r.url), input.value));
    input.value = "";
  };
  paint();
  return box;
}

let openMenu = null;
const closeMenu = () => {
  openMenu?.remove();
  openMenu = null;
};
document.addEventListener("click", closeMenu);
document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());

const writeTabs = (change) => updateTabs(change);

// Remove a post from the timeline (not the browser tab). Undo puts the record back.
async function removeRecord(r) {
  const snapshot = { ...r };
  await writeTabs((tabs) => delete tabs[r.id]);
  showToast("Removed from timeline", "Undo", () =>
    writeTabs((tabs) => {
      tabs[snapshot.id] ??= snapshot;
    })
  );
}

// Close the real browser tab. Undo reopens the page in a background tab and drops the old record.
async function closeTab(r) {
  try {
    await chrome.tabs.remove(r.tabId);
  } catch {
    showToast("That tab is already closed");
    return;
  }
  showToast("Tab closed", "Undo", async () => {
    await chrome.tabs.create({ url: r.url, active: false });
    await writeTabs((tabs) => delete tabs[r.id]);
  });
}

function moreMenu(r) {
  const wrap = el("span", "menu-wrap");
  const b = el("button", "more");
  b.title = "More";
  b.innerHTML = svg("more");
  b.onclick = (e) => {
    e.stopPropagation();
    const same = openMenu && openMenu.parentNode === wrap;
    closeMenu();
    if (same) return;
    const menu = el("div", "menu");
    if (!r.closedAt) {
      const close = el("button", "item");
      close.innerHTML = svg("close") + "<span>Close tab</span>";
      close.onclick = (ev) => {
        ev.stopPropagation();
        closeMenu();
        closeTab(r);
      };
      menu.append(close);
    }
    const rm = el("button", "item danger");
    rm.innerHTML = svg("del") + "<span>Remove from timeline</span>";
    rm.onclick = (ev) => {
      ev.stopPropagation();
      closeMenu();
      removeRecord(r);
    };
    menu.append(rm);
    menu.onclick = (ev) => ev.stopPropagation();
    wrap.append(menu);
    openMenu = menu;
  };
  wrap.append(b);
  return wrap;
}

function counterBtn(cls, title, fn) {
  const b = el("button", cls);
  b.title = title;
  b.innerHTML = `<svg viewBox="0 0 24 24"></svg><span></span>`;
  b.onclick = (e) => {
    e.stopPropagation();
    fn(b);
  };
  return b;
}
function setCount(b, n) {
  b.querySelector("span").textContent = n || "";
  if (b.classList.contains("comment")) b.querySelector("svg").innerHTML = ICON.comment;
}
function paintLike(b, liked) {
  b.classList.toggle("liked", liked);
  b.querySelector("svg").innerHTML = liked ? ICON.heartOn : ICON.heart;
  b.querySelector("span").textContent = liked ? "1" : "";
  b.title = liked ? "Unlike" : "Like";
}

function buildThread(r, onCount) {
  const box = el("div", "thread");
  box.onclick = (e) => e.stopPropagation();
  const list = el("div", "cmts");
  const form = el("div", "cform");
  const ta = el("textarea");
  ta.placeholder = "Add a comment…";
  ta.rows = 1;
  ta.maxLength = 1000;
  const send = el("button", "reply", "Reply");
  send.disabled = true;
  form.append(ta, send);
  box.append(list, form);

  const paint = () => {
    const { comments } = socialOf(r.url);
    list.replaceChildren(
      ...comments.map((c) => {
        const row = el("div", "cmt");
        const body = el("div", "cbody");
        body.append(el("div", "ctext", c.text), el("small", "", fmt(c.at)));
        const x = el("button", "cdel", "×");
        x.title = "Delete comment";
        x.onclick = () => {
          const s = socialOf(r.url);
          s.comments = s.comments.filter((k) => k.id !== c.id);
          saveSocial(r.url, s);
          paint();
        };
        row.append(body, x);
        return row;
      })
    );
    onCount(comments.length);
  };
  const submit = () => {
    const text = ta.value.trim();
    if (!text) return;
    const s = socialOf(r.url);
    s.comments = [...s.comments, { id: crypto.randomUUID(), text, at: Date.now() }];
    saveSocial(r.url, s);
    ta.value = "";
    send.disabled = true;
    paint();
  };
  ta.oninput = () => {
    send.disabled = !ta.value.trim();
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + "px";
  };
  ta.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };
  send.onclick = submit;
  paint();
  return box;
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
  const frag = document.createDocumentFragment();
  for (const r of view.slice(shown, shown + PAGE)) {
    if (groupBy !== "none") {
      const g = groupLabel(r, { groupBy, field });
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
  const open = all.filter((r) => !r.closedAt),
    closed = all.filter((r) => r.closedAt);
  $("me-count").textContent = `${all.length} tabs`;
  $("me-sub").textContent = `${open.length} open · ${closed.length} closed`;
  $("s-open").textContent = `${open.length} open`;
  $("s-open-sub").textContent = open.length
    ? `Latest: ${open.sort((a, b) => b.lastActive - a.lastActive)[0].title.slice(0, 40)}`
    : "";
  $("s-closed").textContent = `${closed.length} closed`;
  $("s-closed-sub").textContent = "tracked in your history";
  const last = closed.sort((a, b) => b.closedAt - a.closedAt)[0];
  $("s-last").textContent = last ? fmt(last.closedAt) : "–";
  $("s-last-sub").textContent = last ? last.title.slice(0, 40) : "";

  const tagCounts = countTags(
    [...new Set(all.map((r) => r.url))].map((u) => tagsOf(u)).filter((l) => l.length)
  );
  $("tags-panel").hidden = !tagCounts.length;
  $("tag-box").replaceChildren(
    ...tagCounts.slice(0, 10).map(([t, n]) => {
      const b = el("button", "tagrow" + (t === tag ? " on" : ""));
      b.append(el("b", "", `#${t}`), el("small", "", `${n} ${n === 1 ? "page" : "pages"}`));
      b.onclick = () => setTagFilter(t);
      return b;
    })
  );
  $("tag-list").replaceChildren(
    ...tagCounts.map(([t]) => Object.assign(document.createElement("option"), { value: t }))
  );

  const box2 = $("dup-box");
  box2.hidden = !dupClose.length;
  $("dup-count").textContent =
    `${dupClose.length} extra ${dupClose.length === 1 ? "copy" : "copies"}`;
  $("dup-show").textContent = filter === "duplicates" ? "Show all" : "Show";

  const counts = new Map();
  for (const r of all) {
    const { host } = parts(r);
    const c = counts.get(host) || { n: 0, fav: "" };
    c.n++;
    c.fav = c.fav || r.favicon;
    counts.set(host, c);
  }
  const box = $("sites");
  box.replaceChildren();
  [...counts]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 5)
    .forEach(([host, c]) => {
      const s = el("button", "site");
      s.append(avatar(host, c.fav));
      const info = el("div", "info");
      info.append(el("b", "", host), el("small", "", `${c.n} tab${c.n > 1 ? "s" : ""}`));
      s.append(info, el("span", "pill", site === host ? "Clear" : "Filter"));
      s.onclick = () => {
        site = site === host ? "" : host;
        render();
      };
      box.append(s);
    });
}

function render(keep = 0) {
  ({ ids: dupIds, toClose: dupClose } = findDuplicates(all));
  if (tag && !all.some((r) => tagsOf(r.url).includes(tag))) tag = "";
  if (filter === "duplicates" && !dupIds.size) filter = "all";
  ({ view, groupSizes } = buildView(
    all.filter(
      (r) => (filter !== "duplicates" || dupIds.has(r.id)) && (!tag || tagsOf(r.url).includes(tag))
    ),
    {
      filter: filter === "duplicates" ? "all" : filter,
      query,
      site,
      sortDir,
      groupBy,
      field,
      from,
      to,
    },
    (url) => socialOf(url).liked
  ));
  lastGroup = null;
  feed.replaceChildren();
  shown = 0;
  more();
  while (shown < keep && shown < view.length) more();
  empty.hidden = view.length > 0;

  chip.hidden = !site && !tag;
  chip.replaceChildren();
  if (site || tag) {
    chip.append("Showing tabs");
    if (site) chip.append(" from ", el("b", "", site));
    if (tag) chip.append(" tagged ", el("b", "", `#${tag}`));
    const x = el("button", "", "Clear");
    x.onclick = () => {
      site = "";
      tag = "";
      render();
    };
    chip.append(x);
  }
  document
    .querySelectorAll("[data-f]")
    .forEach((b) => b.classList.toggle("on", b.dataset.f === filter));
  sidebar();
  restoreFocus();
  saveUI();
}

async function load(keep = 0) {
  all = Object.values(await allTabs());
  render(keep);
  if (pendingScroll > 0) {
    // First load only: render enough posts to reach the saved scroll position, then jump there.
    while (
      shown < view.length &&
      document.documentElement.scrollHeight < pendingScroll + innerHeight
    )
      more();
    window.scrollTo(0, pendingScroll);
    pendingScroll = 0;
  }
}

new IntersectionObserver((e) => e[0].isIntersecting && shown < view.length && more(), {
  rootMargin: "800px",
}).observe(sentinel);

$("search").oninput = (e) => {
  query = e.target.value;
  render();
};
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
const SUN =
  '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2V1zm0 19h2v3h-2v-3zM1 11h3v2H1v-2zm19 0h3v2h-3v-2zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zM5.6 19.8l-1.4-1.4 2.1-2.1 1.4 1.4-2.1 2.1zM17.7 7.7l-1.4-1.4 2.1-2.1 1.4 1.4-2.1 2.1z"/>';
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
  try {
    localStorage.setItem("theme", next);
  } catch {}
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
function applyPreset(p) {
  [from, to] = presetRange(p);
  $("from").value = toInput(from);
  $("to").value = toInput(to);
}
$("sort").onchange = (e) => {
  sortDir = e.target.value;
  render();
};
$("group").onchange = (e) => {
  groupBy = e.target.value;
  render();
};
$("field").onchange = (e) => {
  field = e.target.value;
  render();
};
$("preset").onchange = (e) => {
  applyPreset(e.target.value);
  render();
};
for (const id of ["from", "to"]) {
  $(id).onchange = () => {
    from = $("from").value ? new Date($("from").value).getTime() : null;
    to = $("to").value ? new Date($("to").value).getTime() : null;
    $("preset").value = from == null && to == null ? "" : "custom";
    render();
  };
}
$("reset").onclick = () => {
  sortDir = "desc";
  groupBy = "none";
  field = "activity";
  $("sort").value = "desc";
  $("group").value = "none";
  $("field").value = "activity";
  $("preset").value = "";
  applyPreset("");
  render();
};

$("newtab").onclick = () => chrome.tabs.create({});

// ---- export / import ----
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

$("export-json").onclick = async () => {
  const tabs = await allTabs();
  download(
    `tab-timeline-backup-${stamp()}.json`,
    JSON.stringify(buildBackup(tabs, social), null, 2),
    "application/json"
  );
  showToast(`Exported ${Object.keys(tabs).length} tabs with likes, comments and tags`);
};
// CSV and Markdown export what you're currently looking at (filters, sort and all).
$("export-csv").onclick = () => {
  download(`tab-timeline-${stamp()}.csv`, toCSV(view, social), "text/csv");
  showToast(`Exported ${view.length} tabs to CSV`);
};
$("export-md").onclick = () => {
  download(`tab-timeline-${stamp()}.md`, toMarkdown(view, social), "text/markdown");
  showToast(`Exported ${view.length} tabs to Markdown`);
};

$("import-btn").onclick = () => $("import-file").click();
$("import-file").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = ""; // allow picking the same file again
  if (!file) return;
  try {
    if (file.size > 50e6) throw new Error("That file is too large (over 50 MB).");
    const backup = parseBackup(await file.text());
    const { tabs, social: merged, stats } = mergeBackup(await allTabs(), social, backup);
    await updateTabs((current) => Object.assign(current, tabs));
    await replaceSocial(merged);
    await load(shown);
    const parts = [`${stats.tabsAdded} new ${stats.tabsAdded === 1 ? "tab" : "tabs"}`];
    if (stats.tabsSkipped) parts.push(`${stats.tabsSkipped} already here`);
    if (stats.pagesMerged) parts.push(`${stats.pagesMerged} pages with likes, comments or tags`);
    showToast(`Imported ${parts.join(", ")}`);
  } catch (err) {
    showToast(err.message || "Import failed", null, null, 8000);
  }
};

// ---- privacy: pause recording, settings ----
let settings = parseSettings(null);
function paintPause() {
  $("pause-label").textContent = settings.paused ? "Resume recording" : "Pause recording";
  $("paused-banner").hidden = !settings.paused;
}
async function setPaused(paused) {
  settings = { ...settings, paused };
  await chrome.storage.local.set({ settings });
  paintPause();
  showToast(paused ? "Recording paused" : "Recording resumed");
}
$("pause-toggle").onclick = () => setPaused(!settings.paused);
$("resume").onclick = () => setPaused(false);
$("settings-btn").onclick = () => chrome.runtime.openOptionsPage();
chrome.storage.local.get("settings").then((r) => {
  settings = parseSettings(r.settings);
  paintPause();
});
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.settings) {
    settings = parseSettings(ch.settings.newValue);
    paintPause();
  }
});

// ---- remember UI state between visits ----
const UI_KEY = "tabTimelineUI";
function saveUI() {
  try {
    localStorage.setItem(
      UI_KEY,
      serializeState({
        filter,
        sortDir,
        groupBy,
        field,
        preset: $("preset").value,
        from,
        to,
        site,
        tag,
        scrollY: pendingScroll > 0 ? pendingScroll : window.scrollY,
      })
    );
  } catch {}
}
let scrollTimer;
addEventListener("scroll", () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(saveUI, 300);
});
addEventListener("pagehide", saveUI);

(function restoreUI() {
  let raw = null;
  try {
    raw = localStorage.getItem(UI_KEY);
  } catch {}
  const saved = parseState(raw);
  ({ filter, sortDir, groupBy, field, site, tag } = saved);
  $("sort").value = sortDir;
  $("group").value = groupBy;
  $("field").value = field;
  if (saved.preset && saved.preset !== "custom") {
    $("preset").value = saved.preset;
    applyPreset(saved.preset); // relative ranges ("Last hour") are recomputed from now
  } else {
    from = saved.from;
    to = saved.to;
    $("preset").value = saved.preset;
    $("from").value = toInput(from);
    $("to").value = toInput(to);
  }
  pendingScroll = saved.scrollY;
})();

let t;
onChange((what) => {
  if (what !== "tabs") return;
  clearTimeout(t);
  const refresh = () =>
    document.activeElement?.tagName === "TEXTAREA" ? (t = setTimeout(refresh, 1500)) : load(shown);
  t = setTimeout(refresh, 500);
});
// ---- plug-in slots and locked Pro placeholders ----
const featureCtx = {
  showToast,
  reload: () => load(shown),
  get tabs() {
    return all;
  },
  get view() {
    return view;
  },
  social: socialOf,
};
await ready;
$("slot-sidebar").replaceChildren(...registry.render("sidebar", featureCtx));
const locked = registry.locked();
$("pro-panel").hidden = !locked.length;
$("pro-list").replaceChildren(
  ...locked.map((f) => {
    const row = document.createElement("div");
    row.className = "pro-item";
    const name = document.createElement("b");
    name.textContent = f.title;
    const badge = document.createElement("span");
    badge.className = "pro-badge";
    badge.textContent = "Pro";
    const blurb = document.createElement("small");
    blurb.textContent = f.blurb;
    row.append(name, badge, blurb);
    return row;
  })
);
load();

async function closeDuplicates() {
  const victims = [...dupClose];
  if (!victims.length) return;
  await chrome.tabs.remove(victims.map((r) => r.tabId)).catch(() => {});
  const n = victims.length;
  showToast(`Closed ${n} duplicate ${n === 1 ? "tab" : "tabs"}`, "Undo", async () => {
    for (const r of victims) await chrome.tabs.create({ url: r.url, active: false });
    await writeTabs((tabs) => victims.forEach((r) => delete tabs[r.id]));
  });
}
$("dup-close").onclick = closeDuplicates;
$("dup-show").onclick = () => {
  filter = filter === "duplicates" ? "all" : "duplicates";
  window.scrollTo(0, 0);
  render();
};

function setFilter(f) {
  filter = f;
  window.scrollTo(0, 0);
  render();
}

// ---- keyboard shortcuts ----
const posts = () => [...feed.querySelectorAll(".post")];
const focusedPost = () => posts().find((p) => p.classList.contains("kb"));

function setFocus(p) {
  focusedPost()?.classList.remove("kb");
  if (!p) {
    focusedUrl = null;
    return;
  }
  p.classList.add("kb");
  focusedUrl = postRecord.get(p).url;
  p.scrollIntoView({ block: "nearest" });
}
function restoreFocus() {
  if (!focusedUrl) return;
  const p = posts().find((x) => postRecord.get(x).url === focusedUrl);
  if (p) p.classList.add("kb");
  else focusedUrl = null;
}
function move(dir) {
  let list = posts();
  const i = list.indexOf(focusedPost());
  if (dir > 0 && i + 1 >= list.length && shown < view.length) {
    more(); // reached the end of what's rendered: load the next page
    list = posts();
  }
  setFocus(list[Math.min(Math.max(i + dir, 0), list.length - 1)]);
}

function showHelp(open) {
  let box = $("help");
  if (!box) {
    box = el("div", "overlay");
    box.id = "help";
    const dlg = el("div", "dialog");
    dlg.append(el("h2", "", "Keyboard shortcuts"));
    const rows = [...SHORTCUTS, ...DISPLAY_ONLY];
    for (const section of [...new Set(rows.map((s) => s.section))]) {
      dlg.append(el("h3", "", section));
      for (const s of rows.filter((x) => x.section === section)) {
        const row = el("div", "krow");
        row.append(el("span", "", s.desc));
        const keys = el("span", "keys");
        s.keys.forEach((k, n) => {
          if (n) keys.append(" then ");
          keys.append(el("kbd", "", k));
        });
        (s.alt || []).forEach((k) => keys.append(" or ", el("kbd", "", k)));
        row.append(keys);
        dlg.append(row);
      }
    }
    box.append(dlg);
    box.onclick = (e) => e.target === box && showHelp(false);
    document.body.append(box);
  }
  box.hidden = open === undefined ? !box.hidden : !open;
}

const ACTIONS = {
  next: () => move(1),
  prev: () => move(-1),
  search: () => $("search").focus(),
  open: () => {
    const p = focusedPost();
    if (p) activate(postRecord.get(p));
  },
  like: () => focusedPost()?.querySelector(".like")?.click(),
  comment: () => focusedPost()?.querySelector(".comment")?.click(),
  theme: () => $("theme-toggle").click(),
  help: () => showHelp(),
  escape: () => {
    if ($("help") && !$("help").hidden) showHelp(false);
    else setFocus(null);
  },
};

let pendingKey = null,
  pendingTimer;
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    isPaletteOpen() ? closePalette() : openPalette(paletteCommands);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.("input, textarea, select, [contenteditable]")) {
    if (e.key === "Escape") e.target.blur();
    return;
  }
  const { action, pending } = resolve(pendingKey, e.key);
  pendingKey = pending;
  clearTimeout(pendingTimer);
  if (pending) pendingTimer = setTimeout(() => (pendingKey = null), 1500);
  if (!action) return;
  e.preventDefault();
  if (action.startsWith("filter:")) setFilter(action.slice(7));
  else ACTIONS[action]?.();
});
$("help-btn").onclick = () => showHelp(true);

// ---- command palette ----
function choose(id, value) {
  const select = $(id);
  select.value = value;
  select.dispatchEvent(new Event("change"));
}

function paletteCommands() {
  const cmds = [];
  const add = (group, label, run, hint) => cmds.push({ group, label, run, hint });

  for (const [f, label, key] of [
    ["all", "All tabs", "g a"],
    ["open", "Open", "g o"],
    ["closed", "Closed", "g c"],
    ["media", "With media", "g m"],
    ["liked", "Liked", "g l"],
  ])
    add("Show", label, () => setFilter(f), key);

  add("Sort", "Newest first", () => choose("sort", "desc"));
  add("Sort", "Oldest first", () => choose("sort", "asc"));
  add("Group by", "None", () => choose("group", "none"));
  add("Group by", "Day", () => choose("group", "day"));
  add("Group by", "Site", () => choose("group", "site"));
  add("Date field", "Last activity", () => choose("field", "activity"));
  add("Date field", "Opened", () => choose("field", "openedAt"));
  add("Date field", "Closed", () => choose("field", "closedAt"));
  for (const [p, label] of [
    ["", "Any time"],
    ["hour", "Last hour"],
    ["today", "Today"],
    ["yesterday", "Yesterday"],
    ["week", "Last 7 days"],
    ["month", "Last 30 days"],
  ])
    add("Range", label, () => choose("preset", p));

  const counts = new Map();
  for (const r of all) counts.set(parts(r).host, (counts.get(parts(r).host) || 0) + 1);
  if (site)
    add("Site", `Clear filter (${site})`, () => {
      site = "";
      render();
    });
  [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .forEach(([host, n]) =>
      add("Site", `Only ${host} (${n})`, () => {
        site = host;
        render();
      })
    );

  add("Action", "Reset sort, group and date filters", () => $("reset").click());
  add("Action", "Focus search", () => $("search").focus(), "/");
  add("Action", "Open a new tab", () => chrome.tabs.create({}));
  add(
    "Action",
    isDark() ? "Switch to light mode" : "Switch to dark mode",
    () => $("theme-toggle").click(),
    "t"
  );
  add("Action", "Show keyboard shortcuts", () => showHelp(true), "?");
  return cmds;
}
$("palette-btn").onclick = () => openPalette(paletteCommands);
