// The app-wide registry, shared by the background worker and the timeline page.
import { createRegistry } from "./lib/features.js";
import { registerPro } from "./pro/entry.js";

export const registry = createRegistry();

// The free build's pro/entry.js registers nothing; the Pro build replaces it with the real one.
registerPro(registry);
