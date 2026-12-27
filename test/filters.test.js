import { test } from "node:test";
import assert from "node:assert/strict";
import { buildView, groupLabel, keyOf, parts, presetRange, short } from "../lib/filters.js";

// Fixed "now" (local time) so results don't depend on when the tests run.
const NOW = new Date(2026, 11, 27, 15, 0, 0).getTime();
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime();

const rec = (o) => ({
  id: o.url,
  tabId: 1,
  title: "",
  description: "",
  openedAt: at(1),
  lastActive: at(1),
  closedAt: null,
  ...o,
});

const records = [
  rec({ url: "https://www.github.com/a", title: "Repo A", lastActive: at(27, 14) }),
  rec({
    url: "https://news.com/x",
    title: "Big News",
    description: "Something happened",
    image: "https://news.com/x.png",
    lastActive: at(26, 9),
    closedAt: at(26, 10),
  }),
  rec({ url: "https://github.com/b", title: "Repo B", lastActive: at(20), closedAt: at(21) }),
  rec({ url: "https://video.com/v", title: "Clip", video: "v.mp4", lastActive: at(10) }),
];
const base = {
  filter: "all",
  query: "",
  site: "",
  sortDir: "desc",
  groupBy: "none",
  field: "activity",
  from: null,
  to: null,
};
const urls = (o, liked) => buildView(records, { ...base, ...o }, liked, NOW).view.map((r) => r.url);

test("parts strips www and splits host/path", () => {
  assert.deepEqual(parts({ url: "https://www.github.com/a/b/?q=1" }), {
    host: "github.com",
    path: "/a/b/?q=1",
  });
  assert.deepEqual(parts({ url: "not a url" }), { host: "not a url", path: "" });
  assert.equal(parts({ url: "file:///tmp/a.html" }).host, "file");
});

test("short formats relative time", () => {
  assert.equal(short(NOW - 5000, NOW), "5s");
  assert.equal(short(NOW - 3 * 60e3, NOW), "3m");
  assert.equal(short(NOW - 2 * 3600e3, NOW), "2h");
  assert.equal(short(NOW - 4 * 86400e3, NOW), "4d");
  assert.match(short(NOW - 30 * 86400e3, NOW), /\d/); // falls back to a date like "Nov 27"
});

test("keyOf: activity is the later of lastActive and closedAt", () => {
  const r = rec({ url: "u", lastActive: 100, closedAt: 200 });
  assert.equal(keyOf(r, "activity"), 200);
  assert.equal(keyOf({ ...r, closedAt: null }, "activity"), 100);
  assert.equal(keyOf(r, "openedAt"), r.openedAt);
  assert.equal(keyOf(r, "closedAt"), 200);
});

test("groupLabel: today, yesterday, older dates, still open, site", () => {
  const o = { groupBy: "day", field: "activity" };
  assert.equal(groupLabel(rec({ url: "u", lastActive: at(27, 1) }), o, NOW), "Today");
  assert.equal(groupLabel(rec({ url: "u", lastActive: at(26, 23) }), o, NOW), "Yesterday");
  assert.match(groupLabel(rec({ url: "u", lastActive: at(10) }), o, NOW), /December/);
  assert.equal(
    groupLabel(rec({ url: "u" }), { groupBy: "day", field: "closedAt" }, NOW),
    "Still open"
  );
  assert.equal(groupLabel(records[0], { groupBy: "site", field: "activity" }, NOW), "github.com");
});

test("presetRange computes ranges relative to now", () => {
  const sod = at(27, 0);
  assert.deepEqual(presetRange("today", NOW), [sod, null]);
  assert.deepEqual(presetRange("yesterday", NOW), [at(26, 0), sod - 1]);
  assert.deepEqual(presetRange("hour", NOW), [NOW - 3600e3, null]);
  assert.deepEqual(presetRange("", NOW), [null, null]);
});

test("sorts newest first by default and oldest first on request", () => {
  assert.deepEqual(urls({}), [
    "https://www.github.com/a",
    "https://news.com/x",
    "https://github.com/b",
    "https://video.com/v",
  ]);
  assert.deepEqual(urls({ sortDir: "asc" }).at(0), "https://video.com/v");
});

test("records missing the sort date always go last", () => {
  const desc = urls({ field: "closedAt", sortDir: "desc" });
  const asc = urls({ field: "closedAt", sortDir: "asc" });
  assert.deepEqual(desc.slice(0, 2), ["https://news.com/x", "https://github.com/b"]);
  assert.deepEqual(asc.slice(0, 2), ["https://github.com/b", "https://news.com/x"]);
  assert.deepEqual(desc.slice(2).sort(), ["https://video.com/v", "https://www.github.com/a"]);
  assert.deepEqual(asc.slice(2).sort(), ["https://video.com/v", "https://www.github.com/a"]);
});

test("open / closed / media / liked filters", () => {
  assert.equal(urls({ filter: "open" }).length, 2);
  assert.equal(urls({ filter: "closed" }).length, 2);
  assert.deepEqual(urls({ filter: "media" }).sort(), ["https://news.com/x", "https://video.com/v"]);
  assert.deepEqual(
    urls({ filter: "liked" }, (u) => u === "https://github.com/b"),
    ["https://github.com/b"]
  );
});

test("search matches title, url and description, case-insensitively", () => {
  assert.deepEqual(urls({ query: "big news" }), ["https://news.com/x"]);
  assert.deepEqual(urls({ query: "HAPPENED" }), ["https://news.com/x"]);
  assert.equal(urls({ query: "github.com" }).length, 2);
  assert.deepEqual(urls({ query: "nothing-matches" }), []);
});

test("site filter ignores www", () => {
  assert.equal(urls({ site: "github.com" }).length, 2);
});

test("date range filters on the chosen field (inclusive)", () => {
  assert.deepEqual(urls({ from: at(26, 0), to: at(27, 23) }).length, 2);
  assert.deepEqual(urls({ from: at(27, 14) }), ["https://www.github.com/a"]);
  assert.deepEqual(urls({ to: at(10) }), ["https://video.com/v"]);
  // still-open tabs have no closedAt, so any range on "closedAt" excludes them
  assert.deepEqual(urls({ field: "closedAt", from: at(1) }).sort(), [
    "https://github.com/b",
    "https://news.com/x",
  ]);
});

test("group by site keeps each site together and counts them", () => {
  const { view, groupSizes } = buildView(records, { ...base, groupBy: "site" }, undefined, NOW);
  assert.deepEqual(
    view.map((r) => parts(r).host),
    ["github.com", "github.com", "news.com", "video.com"]
  );
  assert.equal(groupSizes.get("github.com"), 2);
  assert.equal(groupSizes.size, 3);
});

test("group by day counts tabs per day", () => {
  const { groupSizes } = buildView(records, { ...base, groupBy: "day" }, undefined, NOW);
  assert.equal(groupSizes.get("Today"), 1);
  assert.equal(groupSizes.get("Yesterday"), 1);
});

test("no grouping yields no group sizes", () => {
  assert.equal(buildView(records, base, undefined, NOW).groupSizes.size, 0);
});
