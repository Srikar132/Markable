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

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const renderer = new Renderer();

renderer.code = ({ text, lang }) => {
  const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
  const highlighted = hljs.highlight(text, { language }).value;
  const label = (lang ?? "text").split(/\s/)[0] || "text";
  return `<div class="code-block-wrapper">
    <div class="code-block-header">
      <span class="code-lang-label">${escapeHtml(label)}</span>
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

// Task-list checkboxes are clickable in the preview; data-task is the checkbox's position in the document.
let taskCount = 0;
renderer.checkbox = ({ checked }) =>
  `<input type="checkbox" class="task-checkbox" data-task="${taskCount++}"${checked ? " checked" : ""}> `;

const parser = new Marked({ renderer, gfm: true });

// Documents are shared, so their HTML is untrusted. Besides scripts (DOMPurify's job), it must not restyle or cover
// the app: no <style>/style="", no forms or text fields, and only the classes our renderer and highlighter emit
// (the app's own utility classes, e.g. "fixed inset-0", would otherwise let a document paint over the whole page).
const allowedClass =
  /^(hljs(-[\w-]+)?|language-[\w+#.-]+|[a-z]+_+|code-block-wrapper|code-block-header|code-lang-label|code-copy-btn|table-scroll|task-checkbox)$/;

const purifier = DOMPurify(window);
purifier.addHook("uponSanitizeAttribute", (_node, data) => {
  if (data.attrName !== "class") return;
  data.attrValue = data.attrValue.split(/\s+/).filter((name) => allowedClass.test(name)).join(" ");
  if (!data.attrValue) data.keepAttr = false;
});
purifier.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "INPUT" && node.getAttribute("type") !== "checkbox") node.remove();
  // Remote images are allowed, but they do not learn which session is being viewed.
  if (node.tagName === "IMG") node.setAttribute("referrerpolicy", "no-referrer");
});

export function renderMarkdown(markdown: string): string {
  seenSlugs.clear();
  taskCount = 0;
  return purifier.sanitize(parser.parse(markdown) as string, {
    FORBID_TAGS: ["style", "form", "textarea", "select", "option", "dialog"],
    // popover attributes would let a document float its own box over the page.
    FORBID_ATTR: ["style", "popover", "popovertarget", "popovertargetaction"],
  });
}

const taskLine = /^(\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])(\]\s)/;

/**
 * Where the `index`-th task-list marker ("[ ]" / "[x]") sits in the source: the offset of the character between
 * the brackets, and whether it is currently checked. Fenced code blocks are skipped. Null if there is no such item.
 */
export function findTaskMarker(source: string, index: number): { offset: number; checked: boolean } | null {
  let count = 0;
  let fence: string | null = null;
  let offset = 0;
  for (const line of source.split("\n")) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1][0];
      else if (fenceMatch[1][0] === fence) fence = null;
    } else if (!fence) {
      const match = taskLine.exec(line);
      if (match && count++ === index) {
        return { offset: offset + match[1].length, checked: match[2] !== " " };
      }
    }
    offset += line.length + 1;
  }
  return null;
}
