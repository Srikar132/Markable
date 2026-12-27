import "highlight.js/styles/tokyo-night-dark.css";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, type MouseEvent, type RefObject } from "react";
import { copyText } from "@/lib/clipboard";
import { renderMarkdown } from "@/lib/markdown";

const findAnchor = (root: HTMLElement, hash: string) => {
  let id = hash.replace(/^#/, "");
  try {
    id = decodeURIComponent(id);
  } catch {
    // keep the raw value
  }
  return id ? root.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`) : null;
};

type PreviewProps = {
  markdown: string;
  previewRef: RefObject<HTMLDivElement>;
  /** Called when a task-list checkbox is clicked: its position in the document and the new state. */
  onToggleTask?: (index: number, checked: boolean) => void;
};

const Preview = ({ markdown, previewRef, onToggleTask }: PreviewProps) => {
  const deferred = useDeferredValue(markdown);
  const html = useMemo(() => renderMarkdown(deferred), [deferred]);
  const hashHandled = useRef(false);
  const isEmpty = !markdown.trim();

  const scrollToHash = useCallback(
    (hash: string, behavior: ScrollBehavior) => {
      const root = previewRef.current;
      if (!root) return false;
      const target = findAnchor(root, hash);
      if (!target) return false;
      target.scrollIntoView({ block: "start", behavior });
      return true;
    },
    [previewRef],
  );

  // Headings get their ids after sanitizing; then jump to the URL's #hash once its heading exists
  // (content may arrive late, e.g. after a live session syncs).
  useEffect(() => {
    const root = previewRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>(":is(h1, h2, h3, h4, h5, h6)[data-slug]").forEach((el) => {
      el.id = el.dataset.slug ?? "";
    });
    if (!hashHandled.current && window.location.hash) {
      hashHandled.current = scrollToHash(window.location.hash, "auto");
    }
  }, [html, previewRef, scrollToHash]);

  useEffect(() => {
    const onHashChange = () => scrollToHash(window.location.hash, "smooth");
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [scrollToHash]);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const element = event.target as HTMLElement;

    if (element instanceof HTMLInputElement && element.matches("input.task-checkbox[data-task]")) {
      // By now the browser has already flipped the box, so `checked` is the requested state. The document is the
      // source of truth: React re-renders the checkbox from it after the edit.
      event.preventDefault();
      onToggleTask?.(Number(element.dataset.task), element.checked);
      return;
    }

    const copyButton = element.closest<HTMLElement>("[data-copy-code]");
    if (copyButton) {
      const code = copyButton.closest(".code-block-wrapper")?.querySelector("pre code")?.textContent ?? "";
      void copyText(code).then((ok) => {
        const label = copyButton.querySelector("span");
        if (!label) return;
        label.textContent = ok ? "Copied" : "Failed";
        copyButton.dataset.state = ok ? "copied" : "failed";
        window.setTimeout(() => {
          label.textContent = "Copy";
          delete copyButton.dataset.state;
        }, 1600);
      });
      return;
    }

    const link = element.closest<HTMLAnchorElement>("a[href^='#']");
    if (link) {
      const hash = link.getAttribute("href") ?? "";
      if (scrollToHash(hash, "smooth")) {
        event.preventDefault();
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
      }
    }
  };

  return (
    <div className="preview-panel flex h-full min-w-0 flex-col overflow-hidden bg-surface-raised">
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {isEmpty ? (
          <div className="flex h-full select-none flex-col items-center justify-center text-muted-foreground">
            <p className="text-sm font-medium">Nothing to preview yet</p>
            <p className="mt-1 text-xs opacity-70">Start writing in the editor</p>
          </div>
        ) : (
          <div
            ref={previewRef}
            onClick={onClick}
            className="markdown-content mx-auto min-h-full max-w-[920px] p-6 sm:p-8 lg:px-12 lg:py-10"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </div>
    </div>
  );
};

export default Preview;
