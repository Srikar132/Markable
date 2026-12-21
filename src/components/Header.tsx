import { Link } from "react-router-dom";
import { ChevronDown, ClipboardCopy, FileArchive, Columns2, Code, Download, Eye, FileDown, LogIn, Plus, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import FileTabs from "@/components/FileTabs";
import UserButton from "@/components/UserButton";
import type { FileEntry } from "@/lib/files";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const barButton =
  "h-8 shrink-0 gap-1.5 rounded-none px-2 text-[13px] sm:gap-2 sm:px-3 font-medium transition-colors";

const Header = ({
  files,
  activeId,
  onSelectFile,
  onAddFile,
  onRenameFile,
  onDeleteFile,
  roomCode,
  onExportPdf,
  onDownloadMarkdown,
  onCopyMarkdown,
  onDownloadZip,
  onOpenSession,
  onNewSession,
  editorPct,
  setEditorPct,
}: {
  files: FileEntry[];
  activeId: string | null;
  onSelectFile: (id: string) => void;
  onAddFile: () => string | null;
  onRenameFile: (id: string, name: string) => string | null;
  onDeleteFile: (id: string) => void;
  roomCode: string;
  onExportPdf: () => void;
  onDownloadMarkdown: () => void;
  onCopyMarkdown: () => void;
  onDownloadZip: () => void;
  onOpenSession: (tab: "session" | "join") => void;
  onNewSession: () => void;
  editorPct: number;
  setEditorPct: (value: number) => void;
}) => {
  const views = [
    { label: "Editor only", pct: 100, icon: Code },
    { label: "Editor and preview", pct: 50, icon: Columns2 },
    { label: "Preview only", pct: 0, icon: Eye },
  ];

  return (
    <header className="z-40 shrink-0 border-b border-border bg-background">
      {/* Top bar */}
      <div className="flex h-11 items-center justify-between gap-2 px-2 sm:gap-3 sm:px-4">
        <Link to="/?home" className="flex shrink-0 items-center gap-2" aria-label="Markable home">
          <img src="/markable.svg" alt="" className="h-6 w-6" />
          <span className="hidden text-sm font-semibold tracking-tight sm:inline">Markable</span>
        </Link>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-1.5">
          <Button
            onClick={() => onOpenSession("session")}
            className={`${barButton} border border-emerald-500/40 bg-emerald-500/10 min-w-0 shrink font-mono text-emerald-300 hover:bg-emerald-500/20`}
            title="Session code and link"
          >
            <Radio className="h-3.5 w-3.5" />
            <span className="max-w-[7rem] truncate sm:max-w-[9rem]">{roomCode}</span>
          </Button>
          <Button
            onClick={() => onOpenSession("join")}
            variant="ghost"
            className={`${barButton} text-muted-foreground hover:bg-accent hover:text-foreground`}
            title="Open or create another session by code"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Join</span>
          </Button>
          <Button
            onClick={onNewSession}
            variant="ghost"
            className={`${barButton} text-muted-foreground hover:bg-accent hover:text-foreground`}
            title="New session with a random code"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button aria-label="Export" className={`${barButton} bg-primary text-primary-foreground hover:bg-primary/85`}>
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Export {files.find((f) => f.id === activeId)?.name ?? "file"}.md as</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => window.setTimeout(onExportPdf, 60)}>
                <FileDown className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">PDF</span>
                <span className="font-mono text-[11px] text-muted-foreground">.pdf</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDownloadMarkdown}>
                <Download className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">Markdown</span>
                <span className="font-mono text-[11px] text-muted-foreground">.md</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onDownloadZip} disabled={files.length < 2}>
                <FileArchive className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">All files</span>
                <span className="font-mono text-[11px] text-muted-foreground">.zip</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onCopyMarkdown}>
                <ClipboardCopy className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">Copy Markdown</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <UserButton />
        </div>
      </div>

      {/* Editor tab strip */}
      <div className="tab-strip flex h-9 items-stretch justify-between border-t border-border/60 bg-background">
        <FileTabs files={files} activeId={activeId} onSelect={onSelectFile} onAdd={onAddFile} onRename={onRenameFile} onDelete={onDeleteFile} />

        <div className="hidden items-center gap-0.5 px-2 md:flex" role="group" aria-label="Layout">
          {views.map(({ label, pct, icon: Icon }) => {
            const active = Math.abs(editorPct - pct) < 1;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setEditorPct(pct)}
                aria-label={label}
                aria-pressed={active}
                title={label}
                className={`grid h-7 w-8 place-items-center transition-colors ${
                  active ? "bg-primary/25 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};

export default Header;
