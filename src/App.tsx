import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import Editor from "./components/Editor";
import Header from "./components/Header";
import LandingPage from "./components/LandingPage";
import Preview from "./components/Preview";
import { markDownGuide } from "./lib/utils";

type SharedDocument = { isShared: boolean; markdown: string | null; shareId?: string };

const isShareId = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const shareApiUrl = (path: string) => {
  const baseUrl = import.meta.env.VITE_SHARE_API_URL || "/api";
  return `${baseUrl.replace(/\/$/, "")}${path}`;
};

const VISITED_KEY = "markable:visited";

const hasVisited = () => {
  try {
    return localStorage.getItem(VISITED_KEY) === "1";
  } catch {
    return false;
  }
};

const markVisited = () => {
  try {
    localStorage.setItem(VISITED_KEY, "1");
  } catch {
    // Storage unavailable (private mode); the landing page will simply show again.
  }
};

// First-time visitors see the landing page; returning visitors go straight to the editor.
// `/?home` always shows the landing page (the logo links there).
const Home = () => {
  const [params] = useSearchParams();
  const [redirectToEditor] = useState(() => !params.has("home") && hasVisited());

  useEffect(() => {
    if (!redirectToEditor) markVisited();
  }, [redirectToEditor]);

  return redirectToEditor ? <Navigate to="/editor" replace /> : <LandingPage />;
};

const App = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/editor" element={<EditorWorkspace sharedDocument={{ isShared: false, markdown: null }} />} />
        <Route path="/share/:id" element={<ShareRoute />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
};

const ShareRoute = () => {
  const { id = "" } = useParams();
  return (
    <EditorWorkspace
      sharedDocument={{
        isShared: true,
        markdown: null,
        ...(isShareId(id) ? { shareId: id } : {}),
      }}
    />
  );
};

const NotFound = () => (
  <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center text-foreground">
    <img src="/markable.svg" alt="" className="h-10 w-10" />
    <h1 className="text-2xl font-semibold">This page doesn’t exist.</h1>
    <p className="max-w-md text-sm text-muted-foreground">
      The link may be incorrect, or the page may have moved.
    </p>
    <div className="flex gap-3">
      <Link to="/" className="border border-border px-4 py-2 text-sm hover:bg-accent">Home</Link>
      <Link to="/editor" className="bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/85">Open editor</Link>
    </div>
  </main>
);

const EditorWorkspace = ({ sharedDocument }: { sharedDocument: SharedDocument }) => {
  const [markdown, setMarkdown] = useState<string>(() => {
    if (sharedDocument.isShared) return sharedDocument.markdown ?? "";
    return localStorage.getItem("MARKDOWN") ?? markDownGuide;
  });
  const [activeTab, setActiveTab] = useState<"editor" | "preview">("editor");
  const [pdfFilename, setPdfFilename] = useState("document");
  const [editorWidth, setEditorWidth] = useState(50);
  const [isResizing, setIsResizing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareError, setShareError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [sharedMarkdown, setSharedMarkdown] = useState(sharedDocument.markdown);
  const [shareLoading, setShareLoading] = useState(Boolean(sharedDocument.shareId));
  const [loadShareError, setLoadShareError] = useState("");
  const parsedHtmlRef = useRef<string>("");
  const previewRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const lastShareRef = useRef<{ markdown: string; url: string } | null>(null);
  const pdfFilenameRef = useRef(pdfFilename);
  pdfFilenameRef.current = pdfFilename;

  // Visiting the editor counts as having seen the product, so landing is skipped next time.
  useEffect(() => {
    if (!sharedDocument.isShared) markVisited();
  }, [sharedDocument.isShared]);

  // PDF export uses the browser's print dialog ("Save as PDF"). While printing, switch the preview
  // to the light print theme and use the filename as the document title (Chrome's default file name).
  useEffect(() => {
    const originalTitle = document.title;
    const beforePrint = () => {
      previewRef.current?.classList.add("pdf-export");
      const name = (pdfFilenameRef.current.trim() || "document").replace(/\.pdf$/i, "");
      document.title = name;
    };
    const afterPrint = () => {
      previewRef.current?.classList.remove("pdf-export");
      document.title = originalTitle;
    };
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
      afterPrint();
    };
  }, []);

  useEffect(() => {
    const shareId = sharedDocument.shareId;
    if (!shareId) return;

    const controller = new AbortController();
    const loadSharedDocument = async () => {
      try {
        const response = await fetch(
          shareApiUrl(`/shares/${encodeURIComponent(shareId)}`),
          { signal: controller.signal },
        );
        if (response.status === 404) throw new Error("This shared document could not be found.");
        if (!response.ok) throw new Error("Could not load this shared document. Try again later.");

        const data: unknown = await response.json();
        if (
          typeof data !== "object" ||
          data === null ||
          !("markdown" in data) ||
          typeof data.markdown !== "string"
        ) {
          throw new Error("The share service returned an invalid document.");
        }

        setSharedMarkdown(data.markdown);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadShareError(error instanceof Error ? error.message : "Could not load this shared document.");
      } finally {
        if (!controller.signal.aborted) setShareLoading(false);
      }
    };

    void loadSharedDocument();
    return () => controller.abort();
  }, [sharedDocument.shareId]);

  const saveContent = () => localStorage.setItem("MARKDOWN", markdown);

  const clearEditor = () => {
    setMarkdown("");
    localStorage.removeItem("MARKDOWN");
  };

  const createShareUrl = async () => {
    setSharing(true);
    setShareError("");
    setShareUrl("");

    // Same content as the last successful share: reuse that link instead of calling the API again.
    if (lastShareRef.current?.markdown === markdown) {
      setShareUrl(lastShareRef.current.url);
      setSharing(false);
      return;
    }

    try {
      const response = await fetch(shareApiUrl("/shares"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markdown }),
      });
      if (!response.ok) {
        const data: unknown = await response.json().catch(() => null);
        const message =
          typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
            ? data.error
            : "Could not create a share link. Try again later.";
        throw new Error(message);
      }

      const data: unknown = await response.json();
      if (
        typeof data !== "object" ||
        data === null ||
        !("id" in data) ||
        typeof data.id !== "string" ||
        !isShareId(data.id)
      ) {
        throw new Error("The share service returned an invalid link.");
      }

      const url = new URL(`/share/${data.id}`, window.location.origin).toString();
      lastShareRef.current = { markdown, url };
      setShareUrl(url);
    } catch (error) {
      setShareError(error instanceof Error ? error.message : "Could not create a share link.");
    } finally {
      setSharing(false);
    }
  };

  const resizeEditor = (clientX: number) => {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const availableWidth = bounds.width - 8;
    const percentage = ((clientX - bounds.left) / availableWidth) * 100;
    setEditorWidth(Math.min(75, Math.max(25, percentage)));
  };

  const exportPDF = () => window.print();

  return (
    <div className="app-shell flex h-screen flex-col overflow-hidden bg-background">
      <Header
        saveContent={saveContent}
        clearEditor={clearEditor}
        exportPDF={exportPDF}
        exporting={false}
        pdfFilename={pdfFilename}
        setPdfFilename={setPdfFilename}
        createShareUrl={createShareUrl}
        shareUrl={shareUrl}
        shareError={shareError}
        sharing={sharing}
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
          {sharedDocument.isShared && shareLoading ? (
            <div className="flex h-full items-center justify-center bg-surface p-6 text-center text-sm text-muted-foreground" role="status">
              Loading shared preview…
            </div>
          ) : sharedDocument.isShared && (loadShareError || sharedMarkdown === null) ? (
            <div className="flex h-full items-center justify-center bg-surface p-6 text-center text-sm text-muted-foreground" role="alert">
              {loadShareError || "This shared preview link is invalid or damaged."}
            </div>
          ) : (
            <Preview
              markdown={sharedDocument.isShared ? sharedMarkdown ?? "" : markdown}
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
