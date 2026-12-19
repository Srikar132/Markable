import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import { Marked, Renderer } from "marked";

const decodeEntities = (value: string) =>
  value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&");

/** GitHub-style heading slug: "2. Searched CASE vs Simple CASE" -> "2-searched-case-vs-simple-case". */
const slugify = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, ""))
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");

const seenSlugs = new Map<string, number>();
const uniqueSlug = (html: string) => {
  const base = slugify(html) || "section";
  const count = seenSlugs.get(base) ?? 0;
  seenSlugs.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
};

const renderer = new Renderer();

renderer.code = ({ text, lang }) => {
  const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
  const highlighted = hljs.highlight(text, { language }).value;
  const label = (lang ?? "text").split(/\s/)[0] || "text";
  return `<div class="code-block-wrapper">
    <div class="code-block-header">
      <span class="code-lang-label">${label}</span>
      <button type="button" class="code-copy-btn" data-copy-code aria-label="Copy code"><span>Copy</span></button>
    </div>
    <pre><code class="hljs language-${language}">${highlighted}</code></pre>
  </div>`;
};

// Ids are applied from data-slug after sanitizing (DOMPurify drops ids that clash with DOM properties).
renderer.heading = function ({ tokens, depth }) {
  const inner = this.parser.parseInline(tokens);
  return `<h${depth} data-slug="${uniqueSlug(inner)}">${inner}</h${depth}>\n`;
};

// Wide tables scroll inside their own wrapper instead of scrolling the whole document.
renderer.table = function (token) {
  return `<div class="table-scroll">${Renderer.prototype.table.call(this, token)}</div>`;
};

const parser = new Marked({ renderer, gfm: true });

export function renderMarkdown(markdown: string): string {
  seenSlugs.clear();
  return DOMPurify.sanitize(parser.parse(markdown) as string);
}
