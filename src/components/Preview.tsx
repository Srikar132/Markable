import DOMPurify from "dompurify";
import { marked } from "marked";
import hljs from "highlight.js";
import "highlight.js/styles/tokyo-night-dark.css";
import { useEffect, useState, MutableRefObject, RefObject } from "react";

const Preview = ({
  markdown,
  parsedHtmlRef,
  previewRef,
}: {
  markdown: string;
  parsedHtmlRef: MutableRefObject<string>;
  previewRef: RefObject<HTMLDivElement>;
}) => {
  const [parsed, setParsed] = useState<string>("");

  useEffect(() => {
    const renderer = new marked.Renderer();
    renderer.code = function ({ text, lang }) {
      const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
      const highlightedCode = hljs.highlight(text, { language }).value;
      const label = lang ?? "text";
      return `<div class="code-block-wrapper">
          <div class="code-block-header">
            <div class="code-block-dots"><span></span><span></span><span></span></div>
            <span class="code-lang-label">${label}</span>
          </div>
          <pre><code class="hljs language-${language}">${highlightedCode}</code></pre>
        </div>`;
    };
    marked.setOptions({ renderer });
  }, []);

  useEffect(() => {
    const html = DOMPurify.sanitize(marked(markdown) as string);
    setParsed(html);
    parsedHtmlRef.current = html;
  }, [markdown, parsedHtmlRef]);

  const isEmpty = !markdown.trim();

  return (
    <div className="preview-panel flex h-full flex-col overflow-hidden border-l border-border bg-background">
      <div className="panel-label flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
          <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Preview</span>
        </div>
        <span className="text-xs text-muted-foreground">Live</span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
        {isEmpty ? (
          <div className="flex h-full select-none flex-col items-center justify-center text-muted-foreground">
            <p className="text-sm font-medium">Nothing to preview yet</p>
            <p className="mt-1 text-xs opacity-70">Start writing in the editor</p>
          </div>
        ) : (
          <div
            ref={previewRef}
            className="markdown-content min-h-full border border-border bg-surface-raised p-6 sm:p-8 lg:p-10"
            dangerouslySetInnerHTML={{ __html: parsed }}
          />
        )}
      </div>
    </div>
  );
};

export default Preview;
