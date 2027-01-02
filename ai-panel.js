// The "Ask AI" panel in the timeline's sidebar.
import { AiError } from "./lib/ai-providers.js";
import { askTabs } from "./lib/ai-ask.js";
import { aiStatus } from "./lib/ai-settings.js";
import { chosenSource } from "./ai-sources.js";
import { loadAiSettings, onAiChange } from "./ai-store.js";

const h = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/**
 * @param host the element to draw in
 * @param o.registry the feature registry (for extra AI sources from Pro)
 * @param o.getRecords () => all tab records
 * @param o.getNeverRecord () => domains that must never be sent
 * @param o.openRecord (record) => jump to / reopen that tab
 */
export function mountAiPanel(host, { registry, getRecords, getNeverRecord, openRecord }) {
  let run = 0; // lets an old answer be ignored if a newer question was asked
  let controller = null;

  async function render() {
    const settings = await loadAiSettings();
    const source = chosenSource(registry, settings);
    const status = aiStatus(settings, await source.isReady(settings).catch(() => false));

    const panel = h("section", "panel ai-panel");
    const title = h("h2", "", "Ask AI");
    title.append(" ", h("span", "ai-beta", "Beta"));
    panel.append(title);

    if (status !== "ready") {
      const text = {
        off: "Describe a page in plain words and the AI finds it in your tabs. It's off until you turn it on.",
        "needs-consent": "Finish turning on the AI assistant in Settings to use it.",
        "needs-key": "Add your API key in Settings to use the AI assistant.",
      }[status];
      const box = h("div", "ai-body");
      box.append(h("p", "ai-note", text));
      const setup = h(
        "button",
        "ai-setup",
        status === "off" ? "Set up AI assistant" : "Open Settings"
      );
      setup.type = "button";
      setup.onclick = () => chrome.runtime.openOptionsPage();
      box.append(setup);
      panel.append(box);
      host.replaceChildren(panel);
      return;
    }

    const form = h("form", "ai-form");
    const input = h("input");
    input.type = "text";
    input.placeholder = "e.g. the article about tax I read last week";
    input.maxLength = 300;
    input.setAttribute("aria-label", "Describe the page you're looking for");
    const ask = h("button", "ai-ask", "Ask");
    ask.type = "submit";
    form.append(input, ask);

    const status_ = h("p", "ai-status");
    status_.setAttribute("role", "status");
    const results = h("div", "ai-results");
    const sent = h("details", "ai-sent");
    sent.hidden = true;
    const note = h("p", "ai-note", source.describe(settings));

    const say = (text, kind = "") => {
      status_.textContent = text;
      status_.className = `ai-status ${kind}`;
    };

    form.onsubmit = async (event) => {
      event.preventDefault();
      const question = input.value.trim();
      if (!question) return;
      const mine = ++run;
      controller?.abort();
      controller = new AbortController();
      results.replaceChildren();
      sent.hidden = true;
      ask.disabled = true;
      say("Asking…");
      try {
        const out = await askTabs({
          question,
          records: getRecords(),
          neverRecord: getNeverRecord(),
          ask: (req) => source.ask(req, settings),
          signal: controller.signal,
        });
        if (mine !== run) return;
        if (!out.ok) say(out.error, "error");
        else if (!out.results.length) say("No matching tabs found. Try different words.");
        else say(`${out.results.length} ${out.results.length === 1 ? "match" : "matches"}`, "ok");

        for (const r of out.results) {
          const item = h("button", "ai-result");
          item.type = "button";
          item.append(
            h("b", "", r.record.title || r.record.url),
            h("small", "", r.reason || r.record.url)
          );
          item.title = "Open this tab";
          item.onclick = () => openRecord(r.record);
          results.append(item);
        }
        if (out.sent.count) {
          sent.replaceChildren(
            h(
              "summary",
              "",
              `What was sent (${out.sent.count} ${out.sent.count === 1 ? "tab" : "tabs"})`
            ),
            h("pre", "", out.sent.text)
          );
          sent.hidden = false;
        }
      } catch (e) {
        if (mine !== run) return;
        say(e instanceof AiError ? e.message : "Something went wrong. Try again.", "error");
        if (!(e instanceof AiError)) console.error(e);
      } finally {
        if (mine === run) ask.disabled = false;
      }
    };

    panel.append(form, status_, results, sent, note);
    host.replaceChildren(panel);
  }

  onAiChange(render);
  return render();
}
