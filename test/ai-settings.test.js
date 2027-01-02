import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONSENT_VERSION,
  DEFAULT_AI_SETTINGS,
  aiStatus,
  consentText,
  hasConsent,
  parseAiSettings,
} from "../lib/ai-settings.js";

test("defaults are off and unconsented", () => {
  assert.deepEqual(parseAiSettings(undefined), DEFAULT_AI_SETTINGS);
  assert.equal(DEFAULT_AI_SETTINGS.enabled, false);
  assert.equal(hasConsent(DEFAULT_AI_SETTINGS), false);
});

test("keeps valid values and repairs everything else", () => {
  assert.deepEqual(
    parseAiSettings({ enabled: true, provider: "openai", source: "credits", consentVersion: 3 }),
    {
      enabled: true,
      provider: "openai",
      source: "credits",
      consentVersion: 3,
    }
  );
  assert.deepEqual(
    parseAiSettings({ enabled: "yes", provider: "evil", source: "../etc", consentVersion: -1 }),
    DEFAULT_AI_SETTINGS
  );
  for (const junk of [null, 5, "x", []])
    assert.deepEqual(parseAiSettings(junk), DEFAULT_AI_SETTINGS);
  assert.equal(parseAiSettings({ consentVersion: 1.5 }).consentVersion, 0);
});

test("consent must match the current version or newer", () => {
  assert.equal(hasConsent({ consentVersion: CONSENT_VERSION - 1 }), false);
  assert.equal(hasConsent({ consentVersion: CONSENT_VERSION }), true);
});

test("status goes off, then needs consent, then needs a key, then ready", () => {
  const on = { ...DEFAULT_AI_SETTINGS, enabled: true };
  assert.equal(aiStatus(DEFAULT_AI_SETTINGS, true), "off");
  assert.equal(aiStatus(on, true), "needs-consent");
  const agreed = { ...on, consentVersion: CONSENT_VERSION };
  assert.equal(aiStatus(agreed, false), "needs-key");
  assert.equal(aiStatus(agreed, true), "ready");
});

test("the consent text says what is sent and what is never sent", () => {
  const t = consentText("OpenAI");
  assert.match(t.sent.join(" "), /title/);
  assert.match(t.sent.join(" "), /no query strings/);
  assert.match(t.notSent.join(" "), /Page text, screenshots/);
  assert.match(t.notSent.join(" "), /never-record/);
  assert.match(t.where, /OpenAI/);
  assert.match(t.where, /no server in the middle/);
});
