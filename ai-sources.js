// Where the AI's answers come from. The core has one source: the user's own API key. Pro can add more
// (Tab Timeline credits) by giving a feature an `aiSource` object with the same shape.
import { PROVIDERS, complete } from "./lib/ai-providers.js";
import { loadAiKeys } from "./ai-store.js";

/**
 * A source looks like:
 *   { id, label, describe(settings): string, isReady(settings): Promise<boolean>,
 *     ask({system, user, signal}, settings): Promise<string> }
 */
export const ownKeySource = {
  id: "own-key",
  label: "My own API key",
  describe: (settings) =>
    `Sent straight from your browser to ${PROVIDERS[settings.provider].label}, using your key.`,
  async isReady(settings) {
    const keys = await loadAiKeys();
    return Boolean(keys[settings.provider]);
  },
  async ask({ system, user, signal }, settings) {
    const keys = await loadAiKeys();
    return complete({
      provider: settings.provider,
      key: keys[settings.provider],
      system,
      user,
      signal,
    });
  },
};

export const availableSources = (registry) => [
  ownKeySource,
  ...registry
    .all()
    .map((f) => f.aiSource)
    .filter(Boolean),
];

/** The source chosen in settings, or the user's own key if that one isn't available any more. */
export const chosenSource = (registry, settings) =>
  availableSources(registry).find((s) => s.id === settings.source) ?? ownKeySource;
