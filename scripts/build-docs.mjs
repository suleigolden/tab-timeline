// Builds the public legal pages in docs/ (served by GitHub Pages) from PRIVACY.md and TERMS.md.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { markdownToHtml, page } from "./markdown.mjs";

const email = process.env.SUPPORT_EMAIL;
const law = process.env.GOVERNING_LAW;
if (!email || !law) {
  console.error(
    'Set both, e.g.: SUPPORT_EMAIL=help@example.com GOVERNING_LAW="the laws of Ontario, Canada" npm run docs'
  );
  process.exit(1);
}
if (
  !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
  /(@example\.(com|org|net)|yourdomain|your-real|you@|name@)/i.test(email)
) {
  console.error(`"${email}" isn't a real support address. Use your own.`);
  process.exit(1);
}
mkdirSync("docs", { recursive: true });
const fill = (md) =>
  md
    .replaceAll("SUPPORT_EMAIL_HERE", `[${email}](mailto:${email})`)
    .replaceAll("GOVERNING_LAW_HERE", law);

for (const [source, target, title] of [
  ["PRIVACY.md", "docs/privacy.html", "Tab Timeline privacy policy"],
  ["TERMS.md", "docs/terms.html", "Tab Timeline terms of service"],
]) {
  writeFileSync(target, page(title, markdownToHtml(fill(readFileSync(source, "utf8")))));
  console.log(`Built ${target}`);
}

writeFileSync(
  "docs/index.html",
  page(
    "Tab Timeline",
    `<h1>Tab Timeline</h1>
<p>See every tab you've opened, open or closed, as a scrollable timeline. Private and stored on your device.</p>
<ul>
<li><a href="privacy.html">Privacy policy</a></li>
<li><a href="terms.html">Terms of service</a></li>
<li><a href="https://github.com/suleigolden/tab-timeline">Source code on GitHub</a></li>
</ul>`
  )
);
console.log("Built docs/index.html");
