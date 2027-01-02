// Where the AI assistant's settings and (encrypted) keys live, for the timeline and Settings pages.
import { parseAiSettings } from "./lib/ai-settings.js";
import { createVault, idbKeyStore, loadKeys, saveKeys } from "./lib/ai-vault.js";

const vault = createVault(idbKeyStore());

export async function loadAiSettings() {
  const { aiSettings } = await chrome.storage.local.get("aiSettings");
  return parseAiSettings(aiSettings);
}
export const saveAiSettings = (settings) =>
  chrome.storage.local.set({ aiSettings: parseAiSettings(settings) });

export const loadAiKeys = () => loadKeys(vault, chrome.storage.local);
export const saveAiKeys = (keys) => saveKeys(vault, chrome.storage.local, keys);

/** Forget the settings and every saved key (used by "Delete everything"). */
export const clearAiData = () => chrome.storage.local.remove(["aiSettings", "aiKeys"]);

/** Calls `fn` whenever the AI settings or keys change (for example from the Settings page). */
export function onAiChange(fn) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.aiSettings || changes.aiKeys)) fn();
  });
}
