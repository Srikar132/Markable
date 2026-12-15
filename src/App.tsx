import { useRef, useState } from "react";
import Editor from "./components/Editor";
import Header from "./components/Header";
import Preview from "./components/Preview";
import { markDownGuide } from "./lib/utils";

const readSharedMarkdown = () => {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (!params.has("share")) return { isShared: false, markdown: null };

  try {
    const encoded = (params.get("share") ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "="));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return { isShared: true, markdown: new TextDecoder().decode(bytes) };
  } catch {
    return { isShared: true, markdown: null };
  }
};

const App = () => {
  const [sharedDocument] = useState(readSharedMarkdown);
  const [markdown, setMarkdown] = useState<string>(() => {
    if (sharedDocument.isShared) return sharedDocument.markdown ?? "";
    return localStorage.getItem("MARKDOWN") ?? markDownGuide;
  });
  const [activeTab, setActiveTab] = useState<"editor" | "preview">("editor");
  const [exporting, setExporting] = useState(false);
  const [pdfFilename, setPdfFilename] = useState("document");
  const [editorWidth, setEditorWidth] = useState(50);
  const [isResizing, setIsResizing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const parsedHtmlRef = useRef<string>("");
  const previewRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);

  const saveContent = () => localStorage.setItem("MARKDOWN", markdown);

  const clearEditor = () => {
    setMarkdown("");
    localStorage.removeItem("MARKDOWN");
  };

  const createShareUrl = () => {
    const bytes = new TextEncoder().encode(markdown);
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }

    const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const url = new URL(window.location.href);
    url.hash = `share=${encoded}`;
    setShareUrl(url.toString());
  };

  const resizeEditor = (clientX: number) => {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const availableWidth = bounds.width - 8;
    const percentage = ((clientX - bounds.left) / availableWidth) * 100;
    setEditorWidth(Math.min(75, Math.max(25, percentage)));
  };

  const exportPDF = async () => {
    const element = previewRef.current;
    if (!element) return;

    setExporting(true);

    // Apply light-theme class so html2canvas captures clean colors
    element.classList.add("pdf-export");
    // Strip card styling so no border/shadow artifacts in PDF
    const prevStyle = element.getAttribute("style") ?? "";
    element.style.borderRadius = "0";
    element.style.boxShadow = "none";
    element.style.border = "none";
    element.style.padding = "32px";

    try {
      const html2pdf = (await import("html2pdf.js")).default;
      const filename = (pdfFilename.trim() || "document").replace(/\.pdf$/i, "") + ".pdf";

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (html2pdf() as any)
        .set({
          margin: [12, 14, 12, 14],
          filename,
          image: { type: "png", quality: 1 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            letterRendering: true,
            backgroundColor: "#ffffff",
            logging: false,
          },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          pagebreak: {
            mode: ["css", "legacy"],
            avoid: ["h1", "h2", "h3", "h4", ".code-block-wrapper", "blockquote", "table", "img"],
          },
        })
        .from(element)
        .save();
    } finally {
      element.classList.remove("pdf-export");
      element.setAttribute("style", prevStyle);
      setExporting(false);
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <Header
        saveContent={saveContent}
        clearEditor={clearEditor}
        exportPDF={exportPDF}
        exporting={exporting}
        pdfFilename={pdfFilename}
        setPdfFilename={setPdfFilename}
        createShareUrl={createShareUrl}
        shareUrl={shareUrl}
        sharedView={sharedDocument.isShared}
      />

      {!sharedDocument.isShared && <div className="mobile-tabs flex shrink-0 border-b border-border md:hidden">
        <button
          onClick={() => setActiveTab("editor")}
          className={`flex-1 py-2.5 text-sm font-medium tracking-wide uppercase transition-all ${
            activeTab === "editor"
              ? "border-b-2 border-primary bg-surface-raised text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Editor
        </button>
        <button
          onClick={() => setActiveTab("preview")}
          className={`flex-1 py-2.5 text-sm font-medium tracking-wide uppercase transition-all ${
            activeTab === "preview"
              ? "border-b-2 border-primary bg-surface-raised text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Preview
        </button>
      </div>}

      <main
        ref={workspaceRef}
        className="workspace-grid flex-1 overflow-hidden"
      >
        {!sharedDocument.isShared && (
          <div
            className={`workspace-panel h-full overflow-hidden ${activeTab === "editor" ? "block" : "hidden"} md:block`}
            style={{ flexBasis: `${editorWidth}%` }}
          >
            <Editor markdown={markdown} setMarkdown={setMarkdown} />
          </div>
        )}
        {!sharedDocument.isShared && (
          <div
            className={`workspace-divider ${isResizing ? "is-resizing" : ""}`}
            role="separator"
            aria-label="Resize editor and preview"
            aria-orientation="vertical"
            aria-valuemin={25}
            aria-valuemax={75}
            aria-valuenow={Math.round(editorWidth)}
            aria-controls="markdown-preview"
            tabIndex={0}
            data-resizing={isResizing}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setIsResizing(true);
            }}
            onPointerMove={(event) => {
              if (isResizing) resizeEditor(event.clientX);
            }}
            onPointerUp={() => setIsResizing(false)}
            onPointerCancel={() => setIsResizing(false)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                setEditorWidth((width) => Math.max(25, width - 5));
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                setEditorWidth((width) => Math.min(75, width + 5));
              }
            }}
          >
            <span className="workspace-divider-grip" />
          </div>
        )}
        <div
          id="markdown-preview"
          className={`workspace-panel h-full overflow-hidden ${sharedDocument.isShared || activeTab === "preview" ? "block" : "hidden"} md:block`}
          style={{ flexBasis: sharedDocument.isShared ? "100%" : `calc(${100 - editorWidth}% - 8px)` }}
        >
          {sharedDocument.isShared && sharedDocument.markdown === null ? (
            <div className="flex h-full items-center justify-center bg-surface p-6 text-center text-sm text-muted-foreground" role="alert">
              This shared preview link is invalid or damaged.
            </div>
          ) : (
            <Preview
              markdown={markdown}
              parsedHtmlRef={parsedHtmlRef}
              previewRef={previewRef}
              sharedView={sharedDocument.isShared}
            />
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
