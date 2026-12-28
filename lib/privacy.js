// Privacy settings and URL redaction (pure, unit-tested). Shared by the background worker,
// the settings page and the timeline.
import { TRACKING } from "./duplicates.js";

export const DEFAULT_SETTINGS = Object.freeze({
  paused: false,
  redactUrls: true,
  recordIncognito: false,
  neverRecord: [],
});

const MAX_DOMAINS = 200;

/** "https://www.Bank.com:8443/login?x" -> "bank.com". Returns "" if it isn't a valid domain. */
export function normalizeDomain(input) {
  let s = String(input ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/^\*?\./, "");
  s = s
    .split(/[/?#]/)[0]
    .replace(/^.*@/, "")
    .replace(/:\d+$/, "")
    .replace(/^www\./, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(s) && !s.startsWith("-") ? s : "";
}

/** Makes whatever is stored safe to use; unknown or invalid values fall back to the defaults. */
export function parseSettings(raw) {
  const out = { ...DEFAULT_SETTINGS, neverRecord: [] };
  if (!raw || typeof raw !== "object") return out;
  if (typeof raw.paused === "boolean") out.paused = raw.paused;
  if (typeof raw.redactUrls === "boolean") out.redactUrls = raw.redactUrls;
  if (typeof raw.recordIncognito === "boolean") out.recordIncognito = raw.recordIncognito;
  if (Array.isArray(raw.neverRecord)) {
    out.neverRecord = [
      ...new Set(
        raw.neverRecord
          .filter((d) => typeof d === "string")
          .map(normalizeDomain)
          .filter(Boolean)
      ),
    ].slice(0, MAX_DOMAINS);
  }
  return out;
}

/** True when the URL's host is one of the domains or a subdomain of one. */
export function isBlocked(url, domains) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  return domains.some((d) => host === d || host.endsWith("." + d));
}

// Query parameters that carry credentials or one-time codes.
const SENSITIVE =
  /^(access_token|id_token|refresh_token|auth_token|auth|token|bearer|api_?key|apikey|password|passwd|pwd|secret|client_secret|session|session_?id|sid|jwt|signature|sig|otp|code|x-amz-(signature|credential|security-token)|x-goog-signature)$/i;
const SENSITIVE_HASH = /(^#|&)(access_token|id_token|refresh_token|token|code|session|sid)=/i;

/** Strips credentials, tokens and tracking parameters from a URL before it is stored. */
export function redactUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return raw;
  let changed = false;
  if (u.username || u.password) {
    u.username = u.password = "";
    changed = true;
  }
  for (const key of [...new Set(u.searchParams.keys())]) {
    if (SENSITIVE.test(key) || TRACKING.test(key)) {
      u.searchParams.delete(key);
      changed = true;
    }
  }
  if (SENSITIVE_HASH.test(u.hash)) {
    u.hash = "";
    changed = true;
  }
  return changed ? u.href : raw;
}

/**
 * What to do with a tab:
 *  "ok"     record it
 *  "ignore" leave any existing record untouched (paused, or the URL isn't known yet)
 *  "skip"   never record it (and close any record the tab had before it navigated here)
 */
export function recordVerdict(tab, settings) {
  if (!tab.url || settings.paused) return "ignore";
  if (!/^(https?|file):/i.test(tab.url)) return "skip";
  if (tab.incognito && !settings.recordIncognito) return "skip";
  if (isBlocked(tab.url, settings.neverRecord)) return "skip";
  return "ok";
}
