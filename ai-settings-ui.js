// The "AI assistant" section of the Settings page.
import { PROVIDERS, AiError, checkKey } from "./lib/ai-providers.js";
import { CONSENT_VERSION, consentText, hasConsent } from "./lib/ai-settings.js";
import { availableSources } from "./ai-sources.js";
import { loadAiKeys, loadAiSettings, saveAiKeys, saveAiSettings } from "./ai-store.js";

const h = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// The consent dialog. Resolves true only if the user presses "Turn on".
function askConsent(providerLabel) {
  const text = consentText(providerLabel);
  return new Promise((resolve) => {
    const overlay = h("div", "overlay");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    const dialog = h("div", "dialog");
    const list = (items) => {
      const ul = h("ul", "ai-consent-list");
      for (const item of items) ul.append(h("li", "", item));
      return ul;
    };
    const yes = h("button", "solid", "Turn on");
    const no = h("button", "", "Cancel");
    for (const b of [yes, no]) b.type = "button";
    const close = (answer) => {
      overlay.remove();
      resolve(answer);
    };
    yes.onclick = () => close(true);
    no.onclick = () => close(false);
    overlay.onclick = (e) => e.target === overlay && close(false);
    dialog.append(
      h("h2", "", text.title),
      h("h3", "", "What gets sent when you press Ask"),
      list(text.sent),
      h("h3", "", "What is never sent"),
      list(text.notSent),
      h("p", "", text.where),
      h("p", "", text.control),
      Object.assign(h("div", "ai-consent-actions"), {})
    );
    dialog.lastChild.append(no, yes);
    overlay.append(dialog);
    document.body.append(overlay);
    yes.focus();
  });
}

export async function mountAiSettings(container, { registry }) {
  let settings = await loadAiSettings();
  let keys = await loadAiKeys();

  const section = h("section");
  section.id = "ai";
  section.append(h("h2", "", "AI assistant (optional)"));
  section.append(
    h(
      "p",
      "hint",
      "Ask in plain words for a page you've seen, and the AI finds it in your tabs. Off by default. Nothing is sent until you press Ask."
    )
  );

  // on / off
  const toggleRow = h("label", "row");
  const toggleText = h("span");
  toggleText.append(
    h("b", "", "Use the AI assistant"),
    h("small", "", "Shows the Ask AI panel on the timeline.")
  );
  const toggle = h("input", "switch");
  toggle.type = "checkbox";
  toggleRow.append(toggleText, toggle);

  // source (only if Pro added another one)
  const sourceRow = h("label", "row");
  const sourceText = h("span");
  sourceText.append(h("b", "", "Answers come from"));
  const sourceSelect = h("select");
  sourceRow.append(sourceText, sourceSelect);

  // provider + key
  const providerSelect = h("select");
  for (const [id, p] of Object.entries(PROVIDERS)) providerSelect.append(new Option(p.label, id));
  const keyInput = h("input");
  keyInput.type = "password";
  keyInput.autocomplete = "off";
  keyInput.spellcheck = false;
  keyInput.setAttribute("aria-label", "API key");
  const check = h("button", "solid", "Check and save key");
  const remove = h("button", "", "Remove key");
  for (const b of [check, remove]) b.type = "button";
  const keyHelp = h("p", "hint");
  const keyBox = h("div", "ai-key");
  const keyForm = h("div", "inline");
  keyForm.append(keyInput, check, remove);
  keyBox.append(h("b", "", "Provider"), providerSelect, h("b", "", "API key"), keyForm, keyHelp);

  const msg = h("p", "ai-msg");
  msg.setAttribute("role", "status");
  const say = (text, kind = "") => {
    msg.textContent = text;
    msg.className = `ai-msg ${kind}`;
  };

  section.append(toggleRow, sourceRow, keyBox, msg);
  container.replaceChildren(section);

  function paint() {
    toggle.checked = settings.enabled && hasConsent(settings);
    providerSelect.value = settings.provider;
    const sources = availableSources(registry);
    sourceRow.hidden = sources.length < 2;
    sourceSelect.replaceChildren(...sources.map((s) => new Option(s.label, s.id)));
    sourceSelect.value = settings.source;
    const own = settings.source === "own-key";
    keyBox.hidden = !own;
    const saved = Boolean(keys[settings.provider]);
    keyInput.placeholder = saved
      ? "Key saved (paste a new one to replace it)"
      : PROVIDERS[settings.provider].keysUrl.replace(/^https:\/\//, "Get one at ");
    remove.hidden = !saved;
    keyHelp.replaceChildren(
      saved ? "A key is saved, encrypted on this device. " : "",
      "Get a key: ",
      Object.assign(h("a", "", PROVIDERS[settings.provider].keysUrl.replace(/^https:\/\//, "")), {
        href: PROVIDERS[settings.provider].keysUrl,
        target: "_blank",
        rel: "noopener noreferrer",
      })
    );
  }

  const persist = async (patch) => {
    settings = { ...settings, ...patch };
    await saveAiSettings(settings);
    paint();
  };

  toggle.onchange = async () => {
    if (!toggle.checked) {
      await persist({ enabled: false });
      say("AI assistant turned off.");
      return;
    }
    if (!hasConsent(settings)) {
      const agreed = await askConsent(PROVIDERS[settings.provider].label);
      if (!agreed) {
        toggle.checked = false;
        return;
      }
      await persist({ enabled: true, consentVersion: CONSENT_VERSION });
    } else {
      await persist({ enabled: true });
    }
    say(
      keys[settings.provider] || settings.source !== "own-key"
        ? "AI assistant turned on."
        : "Turned on. Now add your API key below.",
      "ok"
    );
  };

  providerSelect.onchange = () => persist({ provider: providerSelect.value }).then(() => say(""));
  sourceSelect.onchange = () => persist({ source: sourceSelect.value }).then(() => say(""));

  check.onclick = async () => {
    const key = keyInput.value.trim();
    if (!key) return say("Paste your API key first.", "error");
    check.disabled = true;
    say("Checking the key…");
    try {
      await checkKey(settings.provider, key);
      keys = { ...keys, [settings.provider]: key };
      await saveAiKeys(keys);
      keyInput.value = "";
      paint();
      say("Key works and is saved on this device.", "ok");
    } catch (e) {
      say(e instanceof AiError ? e.message : "Could not check the key.", "error");
    } finally {
      check.disabled = false;
    }
  };

  remove.onclick = async () => {
    keys = { ...keys, [settings.provider]: "" };
    await saveAiKeys(keys);
    keys = await loadAiKeys();
    paint();
    say("Key removed.");
  };

  paint();
}
