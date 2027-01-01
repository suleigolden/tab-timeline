// A tiny Markdown-to-HTML converter for our own legal pages (headings, paragraphs, bullet lists,
// **bold**, `code` and [links](url)). Pure, so it's unit-tested.

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+|#[^)\s]*)\)/g, '<a href="$2">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2">$2</a>');
}

export function markdownToHtml(md) {
  const out = [];
  let para = [];
  let list = false;
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const closeList = () => {
    if (list) out.push("</ul>");
    list = false;
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flushPara();
      closeList();
      out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    } else if (bullet) {
      flushPara();
      if (!list) out.push("<ul>");
      list = true;
      out.push(`<li>${inline(bullet[1])}</li>`);
    } else if (!line.trim()) {
      flushPara();
      closeList();
    } else {
      closeList();
      para.push(line.trim());
    }
  }
  flushPara();
  closeList();
  return out.join("\n");
}

export function page(title, bodyHtml) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--text:#0f1419;--muted:#536471;--accent:#1d9bf0;--line:#eff3f4}
@media (prefers-color-scheme:dark){:root{--bg:#000;--text:#e7e9ea;--muted:#71767b;--line:#2f3336}}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:720px;margin:0 auto;padding:32px 20px 80px}
h1{font-size:32px;margin:0 0 8px}h2{margin-top:32px;padding-top:8px;border-top:1px solid var(--line)}
a{color:var(--accent)}code{background:rgba(127,127,127,.15);padding:1px 5px;border-radius:4px}
nav{font-size:14px;color:var(--muted);margin-bottom:24px}
</style></head><body><main>
<nav><a href="index.html">Tab Timeline</a> · <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></nav>
${bodyHtml}
</main></body></html>
`;
}
