import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  isBlocked,
  normalizeDomain,
  parseSettings,
  recordVerdict,
  redactUrl,
} from "../lib/privacy.js";

test("normalizeDomain accepts domains, URLs and wildcards", () => {
  assert.equal(normalizeDomain("Bank.com"), "bank.com");
  assert.equal(normalizeDomain("https://www.bank.com:8443/login?x=1#y"), "bank.com");
  assert.equal(normalizeDomain("*.mail.example.org"), "mail.example.org");
  assert.equal(normalizeDomain("user:pw@site.io/path"), "site.io");
  assert.equal(normalizeDomain("localhost"), "localhost");
});

test("normalizeDomain rejects junk", () => {
  for (const bad of ["", "   ", "not a domain", "a_b.com", "-x.com", "http://", "..", "<script>"])
    assert.equal(normalizeDomain(bad), "", bad);
});

test("parseSettings falls back to defaults and cleans the domain list", () => {
  assert.deepEqual(parseSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings("x"), DEFAULT_SETTINGS);
  const s = parseSettings({
    paused: true,
    redactUrls: "yes",
    recordIncognito: true,
    neverRecord: ["Bank.com", "https://bank.com/x", "bad domain", 5, "mail.io"],
  });
  assert.equal(s.paused, true);
  assert.equal(s.redactUrls, true); // invalid type -> default
  assert.equal(s.recordIncognito, true);
  assert.deepEqual(s.neverRecord, ["bank.com", "mail.io"]);
});

test("isBlocked matches the domain and its subdomains only", () => {
  const d = ["bank.com"];
  assert.equal(isBlocked("https://bank.com/", d), true);
  assert.equal(isBlocked("https://www.bank.com/a", d), true);
  assert.equal(isBlocked("https://login.bank.com/", d), true);
  assert.equal(isBlocked("https://notbank.com/", d), false);
  assert.equal(isBlocked("https://bank.com.evil.io/", d), false);
  assert.equal(isBlocked("garbage", d), false);
});

test("redactUrl removes tokens, credentials and tracking params", () => {
  assert.equal(
    redactUrl("https://a.com/cb?code=abc&state=xyz&utm_source=t&id=7"),
    "https://a.com/cb?state=xyz&id=7"
  );
  assert.equal(redactUrl("https://u:pw@a.com/p"), "https://a.com/p");
  assert.equal(redactUrl("https://a.com/#access_token=abc&x=1"), "https://a.com/");
  assert.equal(redactUrl("https://a.com/?API_KEY=1&q=hi"), "https://a.com/?q=hi");
});

test("redactUrl leaves clean and non-web URLs byte-for-byte alone", () => {
  assert.equal(redactUrl("https://a.com/p?q=a+b&z=1"), "https://a.com/p?q=a+b&z=1");
  assert.equal(redactUrl("https://a.com"), "https://a.com");
  assert.equal(redactUrl("https://a.com/#section"), "https://a.com/#section");
  assert.equal(redactUrl("file:///tmp/a.html?token=1"), "file:///tmp/a.html?token=1");
  assert.equal(redactUrl("garbage"), "garbage");
});

test("recordVerdict covers paused, blocked, incognito and untrackable pages", () => {
  const s = parseSettings({ neverRecord: ["bank.com"] });
  const tab = (url, extra = {}) => ({ url, ...extra });
  assert.equal(recordVerdict(tab("https://a.com/"), s), "ok");
  assert.equal(recordVerdict(tab("file:///x.html"), s), "ok");
  assert.equal(recordVerdict(tab(""), s), "ignore");
  assert.equal(recordVerdict(tab("chrome://settings"), s), "skip");
  assert.equal(recordVerdict(tab("https://my.bank.com/"), s), "skip");
  assert.equal(recordVerdict(tab("https://a.com/", { incognito: true }), s), "skip");
  assert.equal(
    recordVerdict(tab("https://a.com/", { incognito: true }), { ...s, recordIncognito: true }),
    "ok"
  );
  assert.equal(recordVerdict(tab("https://a.com/"), { ...s, paused: true }), "ignore");
});
