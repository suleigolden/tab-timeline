import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml } from "../scripts/markdown.mjs";

test("headings, paragraphs and lists", () => {
  const html = markdownToHtml("# Title\n\nHello\nworld.\n\n- a\n- b\n\n## Next");
  assert.equal(
    html,
    "<h1>Title</h1>\n<p>Hello world.</p>\n<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n<h2>Next</h2>"
  );
});

test("inline bold, code and links", () => {
  assert.equal(
    markdownToHtml("**bold** `code` [site](https://x.com)"),
    '<p><strong>bold</strong> <code>code</code> <a href="https://x.com">site</a></p>'
  );
});

test("bare URLs become links", () => {
  assert.match(markdownToHtml("See https://x.com/a now"), /<a href="https:\/\/x\.com\/a">/);
});

test("HTML in the source is escaped and javascript: links are not linked", () => {
  const html = markdownToHtml("<script>alert(1)</script> [x](javascript:alert(1))");
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes('href="javascript'));
});
