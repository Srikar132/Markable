import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Editor from "./components/Editor";
import SessionDialog, { type DialogTab } from "./components/SessionDialog";
import StatusBar from "./components/StatusBar";
import Header from "./components/Header";
import LandingPage from "./components/LandingPage";
import Preview from "./components/Preview";
import { copyText } from "./lib/clipboard";
import { Lock } from "lucide-react";
import { zipSync, strToU8 } from "fflate";
import { useFiles } from "./lib/files";
import { isValidCode, randomCode, textFor, useRoom } from "./lib/room";
import { findTaskMarker } from "./lib/markdown";
import { markDownGuide } from "./lib/utils";
import { useSeo } from "./lib/seo";
import AuthProvider from "./components/AuthProvider";
import { useAuth } from "./lib/auth";
import ToastProvider from "./components/ToastProvider";
import AccountPage from "./components/account/AccountPage";
import PrivacyPage from "./components/legal/PrivacyPage";
import TermsPage from "./components/legal/TermsPage";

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
  const [newPath] = useState(() => `/${randomCode()}`);

  useEffect(() => {
    if (!redirectToEditor) markVisited();
  }, [redirectToEditor]);

  return redirectToEditor ? <Navigate to={newPath} replace /> : <LandingPage />;
};

const App = () => {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/:code" element={<SessionRoute />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ToastProvider>
  );
};

// /<code> opens that session, or creates it when the code is new.
const SessionRoute = () => {
  useSeo({ index: false });
  const { code = "" } = useParams();
  const normalized = code.toLowerCase();
  if (normalized !== code) return <Navigate to={`/${normalized}`} replace />;
  if (!isValidCode(normalized)) return <NotFound />;
  return <EditorWorkspace key={normalized} roomCode={normalized} />;
};

const NotFound = () => {
  useSeo({ index: false });
  return (
  <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center text-foreground">
    <img src="/markable.svg" alt="" className="h-10 w-10" />
    <h1 className="text-2xl font-semibold">This page doesn’t exist.</h1>
    <p className="max-w-md text-sm text-muted-foreground">
      The link may be incorrect, or the page may have moved.
    </p>
    <div className="flex gap-3">
      <Link to="/" className="border border-border px-4 py-2 text-sm hover:bg-accent">Home</Link>
      <Link to={`/${randomCode()}`} className="bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/85">New session</Link>
    </div>
  </main>
  );
};

const useIsDesktop = () => {
  const query = "(min-width: 768px)";
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return matches;
};

const LockedScreen = ({ roomCode, onUnlock }: { roomCode: string; onUnlock: (password: string) => Promise<string | null> }) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-surface px-6">
      <form
        className="w-full max-w-sm space-y-4 text-center"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          const result = await onUnlock(password);
          if (result) {
            setError(result);
            setBusy(false);
          }
        }}
      >
        <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
        <h1 className="text-lg font-semibold">This session is password protected</h1>
        <p className="text-sm text-muted-foreground">Enter the password to open “{roomCode}”.</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          maxLength={100}
          placeholder="Password"
          aria-label="Password"
          className="w-full border border-border bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
          autoFocus
        />
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="w-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-50"
        >
          {busy ? "Checking…" : "Open session"}
        </button>
      </form>
    </main>
  );
};

const clampPct = (value: number) => {
  const clamped = Math.min(100, Math.max(0, value));
  if (clamped < 4) return 0;
  if (clamped > 96) return 100;
  if (Math.abs(clamped - 50) < 2) return 50;
  return clamped;
};

const EditorWorkspace = ({ roomCode }: { roomCode: string }) => {
  const navigate = useNavigate();
  // A brand-new code is seeded with the user's old local draft (if any), else the guide.
  const { user } = useAuth();
  const { session, status, error, peers, me, created, unlock, reconnect } = useRoom(
    roomCode,
    () => localStorage.getItem("MARKDOWN") ?? markDownGuide,
    // Accounts without a name fall back to the email address, which other people must not see.
    user && user.name !== user.email ? user.name : undefined,
  );
  const { files, addFile, renameFile, deleteFile } = useFiles(session);
  const [searchParams, setSearchParams] = useSearchParams();
  // The active file comes from the URL (?file=name), defaulting to the first file.
  const wanted = searchParams.get("file")?.toLowerCase();
  const activeFile = files.find((f) => f.name.toLowerCase() === wanted) ?? files[0] ?? null;
  const activeId = activeFile?.id ?? null;
  const ytext = useMemo(() => (session && activeId ? textFor(session.doc, activeId) : null), [session, activeId]);
  const sync = useMemo(() => (session && ytext ? { ytext, awareness: session.awareness } : undefined), [session, ytext]);
  const [markdown, setMarkdown] = useState("");

  const [activeTab, setActiveTab] = useState<"editor" | "preview">("editor");
  const [editorPct, setEditorPct] = useState(50);
  const [isResizing, setIsResizing] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [sessionTab, setSessionTab] = useState<DialogTab>("session");
  const isDesktop = useIsDesktop();
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [notice, setNotice] = useState("");
  const previewRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const noticeTimer = useRef<number>();
  const fileNameRef = useRef("document");
  fileNameRef.current = activeFile?.name ?? "document";
  const safeName = () => fileNameRef.current;

  const notify = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 2500);
  }, []);

  // Having opened a session counts as having seen the product, so the landing page is skipped next time.
  useEffect(() => markVisited(), []);

  // Whoever creates a session starts in split view; people joining an existing one see the preview first.
  useEffect(() => {
    if (created === null) return;
    setEditorPct(created ? 50 : 0);
    setActiveTab(created ? "editor" : "preview");
  }, [created]);

  // Mirror the shared text into React state so the preview and exports can use it.
  useEffect(() => {
    if (!ytext) {
      setMarkdown("");
      return;
    }
    const update = () => setMarkdown(ytext.toString());
    update();
    ytext.observe(update);
    return () => ytext.unobserve(update);
  }, [ytext]);

  const selectFile = (id: string) => {
    const file = files.find((f) => f.id === id) ?? (id === activeId ? activeFile : null);
    // Brand-new files are not in `files` yet in this render; they resolve by name from the URL afterwards.
    if (file) setSearchParams(files.length > 1 ? { file: file.name } : {}, { replace: true });
  };

  const addAndSelect = () => {
    const id = addFile();
    if (!id || !session) return null;
    const name = session.doc.getMap<string>("names").get(id);
    if (name) setSearchParams({ file: name }, { replace: true });
    return id;
  };

  const renameAndFollow = (id: string, raw: string) => {
    const name = renameFile(id, raw);
    if (name && id === activeId) setSearchParams({ file: name }, { replace: true });
    return name;
  };

  const deleteAndLeave = (id: string) => {
    deleteFile(id);
    if (id === activeId) setSearchParams({}, { replace: true });
  };

  // PDF export uses the browser's print dialog ("Save as PDF"). While printing, switch the preview
  // to the light print theme and use the filename as the document title (Chrome's default file name).
  useEffect(() => {
    const originalTitle = document.title;
    const beforePrint = () => {
      previewRef.current?.classList.add("pdf-export");
      document.title = safeName();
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

  const downloadMarkdown = () => {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeName()}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify(`Downloaded ${safeName()}.md`);
  };

  const downloadZip = () => {
    if (!session) return;
    const entries: Record<string, Uint8Array> = {};
    for (const file of files) entries[`${file.name}.md`] = strToU8(textFor(session.doc, file.id).toString());
    const url = URL.createObjectURL(new Blob([zipSync(entries)], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${roomCode}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify(`Downloaded ${roomCode}.zip (${files.length} files)`);
  };

  // Ticking a checkbox in the preview rewrites the "[ ]" / "[x]" in the document (a shared, undoable edit).
  const toggleTask = useCallback(
    (index: number, checked: boolean) => {
      if (!ytext) return;
      const marker = findTaskMarker(ytext.toString(), index);
      if (!marker || marker.checked === checked) return;
      ytext.doc?.transact(() => {
        ytext.delete(marker.offset, 1);
        ytext.insert(marker.offset, checked ? "x" : " ");
      });
    },
    [ytext],
  );

  const copyMarkdown = async () => notify((await copyText(markdown)) ? "Markdown copied to clipboard" : "Copy failed");

  const openSession = (tab: DialogTab) => {
    setSessionTab(tab);
    setSessionOpen(true);
  };

  const resizeEditor = (clientX: number) => {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    if (!bounds) return;
    setEditorPct(clampPct(((clientX - bounds.left) / (bounds.width - 10)) * 100));
  };

  const lines = markdown ? markdown.split("\n").length : 0;
  const words = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
  const roomProblem = status === "missing" || status === "error";

  return (
    <div className="app-shell flex h-[100dvh] flex-col overflow-hidden bg-background">
      <Header
        files={files}
        activeId={activeId}
        onSelectFile={selectFile}
        onAddFile={addAndSelect}
        onRenameFile={renameAndFollow}
        onDeleteFile={deleteAndLeave}
        roomCode={roomCode}
        onExportPdf={() => window.print()}
        onDownloadMarkdown={downloadMarkdown}
        onCopyMarkdown={() => void copyMarkdown()}
        onDownloadZip={downloadZip}
        onOpenSession={openSession}
        onNewSession={() => navigate(`/${randomCode()}`)}
        editorPct={editorPct}
        setEditorPct={setEditorPct}
      />

      <div className="mobile-tabs flex shrink-0 border-b border-border md:hidden">
        {(["editor", "preview"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-2 font-mono text-xs font-medium uppercase tracking-wider transition-colors ${
              activeTab === tab ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {status === "locked" ? (
        <LockedScreen roomCode={roomCode} onUnlock={unlock} />
      ) : roomProblem ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-surface px-6 text-center">
          <h1 className="text-lg font-semibold">{status === "missing" ? "Session not found" : "Can't open this session"}</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {status === "missing"
              ? `The session “${roomCode}” has expired. Sessions are deleted after 1–3 days without activity.`
              : error}
          </p>
          <div className="flex gap-3">
            <button onClick={() => openSession("join")} className="border border-border px-4 py-2 text-sm hover:bg-accent">Join another</button>
            <Link to={`/${randomCode()}`} className="bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/85">New session</Link>
          </div>
        </main>
      ) : (
        <main
          ref={workspaceRef}
          className={`workspace-grid flex-1 overflow-hidden ${isResizing ? "is-resizing" : ""}`}
          style={{ "--editor-pct": editorPct } as CSSProperties}
        >
          <div
            className={`workspace-panel editor-pane h-full overflow-hidden ${activeTab === "editor" ? "block" : "hidden"} md:block`}
            {...(isDesktop && editorPct < 1 ? ({ inert: "" } as object) : {})}
          >
            {!sync ? (
              <div className="flex h-full items-center justify-center bg-surface text-sm text-muted-foreground" role="status">
                Joining session…
              </div>
            ) : (
              <Editor onCursor={(line, column) => setCursor({ line, column })} sync={sync} />
            )}
          </div>
          <div
            className={`workspace-divider ${isResizing ? "is-resizing" : ""}`}
            role="separator"
            aria-label="Resize editor and preview. Double-click to reset."
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(editorPct)}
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
            onDoubleClick={() => setEditorPct(50)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                setEditorPct((pct) => clampPct(pct - 5));
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                setEditorPct((pct) => clampPct(pct + 5));
              }
            }}
          >
            <span className="workspace-divider-grip" />
          </div>
          <div
            id="markdown-preview"
            className={`workspace-panel preview-pane h-full overflow-hidden ${activeTab === "preview" ? "block" : "hidden"} md:block`}
          >
            {!session ? (
              <div className="flex h-full items-center justify-center bg-surface-raised text-sm text-muted-foreground" role="status">
                Loading session…
              </div>
            ) : (
              <Preview markdown={markdown} previewRef={previewRef} onToggleTask={toggleTask} />
            )}
          </div>
        </main>
      )}

      <StatusBar
        roomCode={roomCode}
        status={status}
        peers={peers}
        me={me}
        line={cursor.line}
        column={cursor.column}
        lines={lines}
        words={words}
        notice={notice || error}
      />

      <SessionDialog
        open={sessionOpen}
        onOpenChange={setSessionOpen}
        tab={sessionTab}
        setTab={setSessionTab}
        roomCode={roomCode}
        shareLink={`${window.location.origin}/${roomCode}${files.length > 1 && activeFile ? `?file=${encodeURIComponent(activeFile.name)}` : ""}`}
        peers={peers}
        me={me}
        onJoin={(code) => {
          setSessionOpen(false);
          navigate(`/${code}`);
        }}
        onPasswordChange={reconnect}
      />
    </div>
  );
};

export default App;
