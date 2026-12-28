import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBackup, mergeBackup, parseBackup, toCSV, toMarkdown } from "../lib/backup.js";

const tab = (id, url, extra = {}) => ({
  id,
  tabId: 1,
  url,
  title: `T ${id}`,
  description: "",
  image: "",
  video: "",
  favicon: "",
  openedAt: 1000,
  lastActive: 2000,
  closedAt: null,
  ...extra,
});
const tabs = { a: tab("a", "https://a.com/"), b: tab("b", "https://b.com/", { closedAt: 3000 }) };
const social = {
  "https://a.com/": {
    liked: true,
    tags: ["work"],
    comments: [{ id: "c1", text: 'nice, "quoted"\nline', at: 5 }],
  },
};
const NOW = Date.UTC(2026, 11, 28);

test("backup JSON round-trips through parseBackup", () => {
  const back = parseBackup(JSON.stringify(buildBackup(tabs, social, NOW)));
  assert.equal(back.tabs.length, 2);
  assert.deepEqual(back.social["https://a.com/"].tags, ["work"]);
  assert.equal(back.social["https://a.com/"].liked, true);
});

test("parseBackup rejects bad files with a readable message", () => {
  assert.throws(() => parseBackup("nope"), /valid JSON/);
  assert.throws(() => parseBackup("{}"), /isn't a Tab Timeline backup/);
  assert.throws(() => parseBackup('{"app":"tab-timeline","version":99}'), /newer version/);
});

test("parseBackup drops unsafe or malformed entries", () => {
  const json = JSON.stringify({
    app: "tab-timeline",
    version: 1,
    tabs: [
      tab("ok", "https://ok.com/", {
        image: "javascript:alert(1)",
        favicon: "https://ok.com/f.ico",
      }),
      tab("bad", "javascript:alert(1)"),
      { id: 5, url: "https://x.com" },
      null,
    ],
    social: {
      "javascript:x": { liked: true },
      "https://ok.com/": { tags: ["#A b!"], comments: [{ id: 1 }] },
    },
  });
  const back = parseBackup(json);
  assert.deepEqual(
    back.tabs.map((t) => t.id),
    ["ok"]
  );
  assert.equal(back.tabs[0].image, "");
  assert.equal(back.tabs[0].favicon, "https://ok.com/f.ico");
  assert.deepEqual(Object.keys(back.social), ["https://ok.com/"]);
  assert.deepEqual(back.social["https://ok.com/"].tags, ["ab"]);
  assert.deepEqual(back.social["https://ok.com/"].comments, []);
});

test("mergeBackup keeps local data and closes imported open tabs", () => {
  const existing = { a: tab("a", "https://a.com/", { title: "LOCAL" }) };
  const back = parseBackup(JSON.stringify(buildBackup(tabs, social, NOW)));
  const { tabs: merged, stats } = mergeBackup(existing, {}, back, NOW);
  assert.equal(merged.a.title, "LOCAL");
  assert.equal(merged.b.closedAt, 3000);
  assert.deepEqual(stats, { tabsAdded: 1, tabsSkipped: 1, pagesMerged: 1 });

  const openOnly = parseBackup(
    JSON.stringify(buildBackup({ z: tab("z", "https://z.com/") }, {}, NOW))
  );
  assert.equal(mergeBackup({}, {}, openOnly, NOW).tabs.z.closedAt, 2000);
});

test("mergeBackup unions likes, tags and comments without duplicates", () => {
  const local = {
    "https://a.com/": { liked: false, tags: ["x"], comments: [{ id: "c1", text: "dup", at: 9 }] },
  };
  const back = parseBackup(JSON.stringify(buildBackup({}, social, NOW)));
  const { social: merged } = mergeBackup({}, local, back, NOW);
  const m = merged["https://a.com/"];
  assert.equal(m.liked, true);
  assert.deepEqual(m.tags, ["x", "work"]);
  assert.equal(m.comments.length, 1); // same comment id is not duplicated
});

test("CSV escapes quotes, newlines, and spreadsheet formulas", () => {
  const rows = [tab("f", "https://f.com/", { title: '=HYPERLINK("evil")' }), tabs.a];
  const csv = toCSV(rows, social);
  const lines = csv.split("\r\n");
  assert.match(lines[0], /^title,url,description,status/);
  assert.match(lines[1], /^"'=HYPERLINK\(""evil""\)"/); // formula defused and quoted
  assert.match(csv, /"nice, ""quoted"" line"/);
  assert.match(csv, /,yes,work,/);
});

test("Markdown lists tabs with status, tags and comments", () => {
  const md = toMarkdown([tabs.a, tabs.b], social, NOW);
  assert.match(md, /^# Tab Timeline export/);
  assert.match(md, /- \[T a\]\(<https:\/\/a\.com\/>\) — open · last active .* · liked · #work/);
  assert.match(md, /closed 1970-01-01T00:00:03/);
  assert.match(md, /💬 nice, "quoted" line/);
});
