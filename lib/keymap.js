// Keyboard shortcut table + resolver (pure, so it can be unit-tested).
// Single keys ("j") and two-key chords ("g" then "o") are supported.

export const SHORTCUTS = [
  { section: "Navigate", keys: ["j"], desc: "Next tab", action: "next" },
  { section: "Navigate", keys: ["k"], desc: "Previous tab", action: "prev" },
  { section: "Navigate", keys: ["/"], desc: "Search", action: "search" },
  { section: "Navigate", keys: ["g", "a"], desc: "Go to All tabs", action: "filter:all" },
  { section: "Navigate", keys: ["g", "o"], desc: "Go to Open", action: "filter:open" },
  { section: "Navigate", keys: ["g", "c"], desc: "Go to Closed", action: "filter:closed" },
  { section: "Navigate", keys: ["g", "m"], desc: "Go to With media", action: "filter:media" },
  { section: "Navigate", keys: ["g", "l"], desc: "Go to Liked", action: "filter:liked" },
  { section: "Act", keys: ["Enter"], alt: ["o"], desc: "Open / reopen tab", action: "open" },
  { section: "Act", keys: ["l"], desc: "Like", action: "like" },
  { section: "Act", keys: ["c"], desc: "Comment", action: "comment" },
  { section: "General", keys: ["t"], desc: "Toggle dark / light", action: "theme" },
  { section: "General", keys: ["?"], desc: "Show this help", action: "help" },
  { section: "General", keys: ["Esc"], desc: "Close / clear focus", action: "escape" },
];

// Shown in the help overlay but handled elsewhere (not part of the single-key resolver).
export const DISPLAY_ONLY = [
  { section: "General", keys: ["Ctrl / ⌘", "K"], desc: "Command palette" },
];

const bindings = new Map();
for (const s of SHORTCUTS) {
  const norm = (k) => (k === "Esc" ? "Escape" : k);
  bindings.set(s.keys.map(norm).join(" "), s.action);
  for (const a of s.alt || []) bindings.set(a, s.action);
}
const chordStarters = new Set(SHORTCUTS.filter((s) => s.keys.length === 2).map((s) => s.keys[0]));

/**
 * @param {string|null} pending  first key of an unfinished chord, if any
 * @param {string} key           KeyboardEvent.key
 * @returns {{action: string|null, pending: string|null}}
 */
export function resolve(pending, key) {
  if (pending) return { action: bindings.get(`${pending} ${key}`) || null, pending: null };
  if (chordStarters.has(key)) return { action: null, pending: key };
  return { action: bindings.get(key) || null, pending: null };
}
