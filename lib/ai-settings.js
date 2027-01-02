// The AI assistant's settings and consent rules. Pure: no DOM, no chrome APIs.
import { PROVIDERS } from "./ai-providers.js";

/** Bump when the consent text changes in a way that needs the user to agree again. */
export const CONSENT_VERSION = 1;

export const DEFAULT_AI_SETTINGS = {
  enabled: false, // off until the user turns it on
  provider: "anthropic", // which AI company, when using your own key
  source: "own-key", // where answers come from: "own-key", or a source Pro adds (e.g. credits)
  consentVersion: 0, // the consent text the user agreed to (0 = never agreed)
};

/** Cleans whatever was stored into valid settings, falling back to the defaults. */
export function parseAiSettings(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: r.enabled === true,
    provider:
      typeof r.provider === "string" && r.provider in PROVIDERS
        ? r.provider
        : DEFAULT_AI_SETTINGS.provider,
    source:
      typeof r.source === "string" && /^[a-z0-9-]{1,32}$/.test(r.source)
        ? r.source
        : DEFAULT_AI_SETTINGS.source,
    consentVersion:
      Number.isInteger(r.consentVersion) && r.consentVersion >= 0 ? r.consentVersion : 0,
  };
}

export const hasConsent = (settings) => settings.consentVersion >= CONSENT_VERSION;

/**
 * What the Ask AI panel should show.
 * "off" | "needs-consent" | "needs-key" | "ready". `sourceReady` says whether the chosen source can
 * answer right now (for "own-key": a key is saved for the chosen provider).
 */
export function aiStatus(settings, sourceReady) {
  if (!settings.enabled) return "off";
  if (!hasConsent(settings)) return "needs-consent";
  return sourceReady ? "ready" : "needs-key";
}

/** The text of the consent dialog. It lists exactly what is, and is not, sent. */
export function consentText(providerLabel = "the AI provider you choose") {
  return {
    title: "Turn on the AI assistant?",
    sent: [
      "The question you type.",
      "For up to 40 of your tabs that might match: the title, the site and page path (no query strings or credentials), a short description (up to 200 characters), and the dates it was opened and closed.",
    ],
    notSent: [
      "Page text, screenshots, cookies or passwords.",
      "Tabs from sites on your never-record list.",
      "Anything at all until you press Ask.",
    ],
    where: `With your own API key, this goes straight from your browser to ${providerLabel} and is handled under their terms. Tab Timeline has no server in the middle.`,
    control: "You can turn it off at any time in Settings.",
  };
}
