// Command palette UI (Cmd/Ctrl+K). Commands are supplied by timeline.js.
import { fuzzyFilter } from "./lib/fuzzy.js";

let root = null;

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function isPaletteOpen() {
  return Boolean(root && !root.hidden);
}

export function closePalette() {
  if (root) root.hidden = true;
}

/** @param {() => {label: string, group: string, hint?: string, run: () => void}[]} getCommands */
export function openPalette(getCommands) {
  closePalette();
  const commands = getCommands();
  let results = commands;
  let active = 0;

  root = h("div", "overlay palette-overlay");
  const box = h("div", "dialog palette");
  const input = h("input", "palette-input");
  input.placeholder = "Type a command…";
  input.setAttribute("aria-label", "Command palette");
  const list = h("div", "palette-list");
  box.append(input, list);
  root.append(box);
  document.body.append(root);

  const run = (cmd) => {
    root.remove();
    root = null;
    cmd?.run();
  };

  const paint = () => {
    list.replaceChildren();
    if (!results.length) list.append(h("div", "palette-empty", "No matching commands"));
    results.forEach((c, i) => {
      const row = h("div", "palette-item" + (i === active ? " active" : ""));
      row.append(h("span", "pgroup", c.group), h("span", "plabel", c.label));
      if (c.hint) row.append(h("kbd", "", c.hint));
      row.onmouseenter = () => {
        active = i;
        list.querySelector(".active")?.classList.remove("active");
        row.classList.add("active");
      };
      row.onclick = () => run(c);
      list.append(row);
    });
    list.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  };

  input.oninput = () => {
    results = fuzzyFilter(commands, input.value, (c) => `${c.group} ${c.label}`);
    active = 0;
    paint();
  };
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      paint();
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      root.remove();
      root = null;
    }
  };
  root.onclick = (e) => {
    if (e.target === root) {
      root.remove();
      root = null;
    }
  };
  paint();
  input.focus();
}
