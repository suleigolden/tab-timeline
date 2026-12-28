// A tiny plug-in registry. Pro features register themselves here; the free app only reads it.

// What Pro offers, so the free app can show locked placeholders for anything not registered.
export const PRO_CATALOG = [
  { id: "search", title: "Search", blurb: "Full-text search across titles, URLs and descriptions" },
  { id: "shortcuts", title: "Keyboard shortcuts", blurb: "Navigate and act without the mouse" },
  { id: "palette", title: "Command palette", blurb: "Run any action from Ctrl / ⌘ K" },
  { id: "omnibox", title: "Address-bar search", blurb: "Type “tl” in the address bar to search" },
];

export function createRegistry() {
  const features = new Map();
  return {
    // feature: { id, title, slots?: { [slotName]: (ctx) => Node | null } }
    register(feature) {
      if (!feature || typeof feature.id !== "string" || !feature.id) {
        throw new Error("A feature needs a string id");
      }
      if (features.has(feature.id))
        throw new Error(`Feature "${feature.id}" is already registered`);
      features.set(feature.id, feature);
    },
    has: (id) => features.has(id),
    all: () => [...features.values()],
    // Every registered feature's content for a UI slot, in registration order.
    render(slotName, ctx) {
      const nodes = [];
      for (const f of features.values()) {
        if (typeof f.slots?.[slotName] !== "function") continue;
        try {
          const node = f.slots[slotName](ctx);
          if (node) nodes.push(node);
        } catch (e) {
          console.error(`Feature "${f.id}" failed in slot "${slotName}"`, e);
        }
      }
      return nodes;
    },
    // Catalog entries nobody has registered, i.e. what to show as locked.
    locked: (catalog = PRO_CATALOG) => catalog.filter((c) => !features.has(c.id)),
  };
}
