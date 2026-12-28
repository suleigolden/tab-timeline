// The app-wide registry, shared by the background worker and the timeline page.
import { createRegistry } from "./lib/features.js";
import { registerPro } from "./pro/entry.js";

export const registry = createRegistry();

// The free build's pro/entry.js registers nothing; the Pro build replaces it with the real one.
// registerPro may be async (it checks the license), so callers wait on `ready` before rendering.
export const ready = Promise.resolve(registerPro(registry)).catch((e) =>
  console.error("Pro failed to load", e)
);
