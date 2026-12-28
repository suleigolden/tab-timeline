// Builds dist/tab-timeline-<version>.zip containing only the files the extension needs.
// Requires the `zip` command (preinstalled on macOS and Linux).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";

const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
const out = `dist/tab-timeline-${version}.zip`;
const files = [
  "manifest.json",
  "background.js",
  "content.js",
  "theme.js",
  "timeline.html",
  "timeline.css",
  "timeline.js",
  "palette.js",
  "store.js",
  "features.js",
  "pro/entry.js",
  "toast.js",
  "settings.html",
  "settings.css",
  "settings.js",
  "lib",
  "icons",
];

mkdirSync("dist", { recursive: true });
rmSync(out, { force: true });
execFileSync("zip", ["-r", "-X", out, ...files], { stdio: "inherit" });
console.log(`\nBuilt ${out}`);
