import { useState } from "react";
import { Link } from "react-router-dom";
import { faTrash, faFilePdf, faSave, faSpinner, faShareNodes } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

const Header = ({
  saveContent,
  clearEditor,
  exportPDF,
  exporting,
  pdfFilename,
  setPdfFilename,
  createShareUrl,
  shareUrl,
  shareError,
  sharing,
  sharedView = false,
}: {
  saveContent: () => void;
  clearEditor: () => void;
  exportPDF: () => void;
  exporting: boolean;
  pdfFilename: string;
  setPdfFilename: (v: string) => void;
  createShareUrl: () => Promise<void>;
  shareUrl: string;
  shareError: string;
  sharing: boolean;
  sharedView?: boolean;
}) => {
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState("");

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareMessage("Link copied.");
    } catch {
      setShareMessage("Copy unavailable. Select the link above and copy it.");
    }
  };

  if (sharedView) {
    return (
      <header className="shrink-0 border-b border-border bg-background">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/?home" className="flex items-center gap-2.5" aria-label="Markable home">
            <img src="/markable.svg" alt="" className="h-8 w-8" />
            <div>
              <p className="text-base font-semibold leading-none tracking-tight text-foreground sm:text-lg">
                Markable
              </p>
              <p className="mt-1 text-[10px] leading-none text-muted-foreground">
                Shared preview · Read only
              </p>
            </div>
          </Link>
          <span className="border border-border px-2.5 py-1 text-xs text-muted-foreground">
            View only
          </span>
        </div>
      </header>
    );
  }

  return (
    <header className="z-50 w-full shrink-0 border-b border-border bg-background">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">

        {/* Brand */}
        <Link to="/?home" className="flex shrink-0 items-center gap-2.5" aria-label="Markable home">
          <img src="/markable.svg" alt="" className="h-8 w-8" />
          <div>
            <p className="text-base font-semibold leading-none tracking-tight text-foreground sm:text-lg">
              Markable
            </p>
            <p className="mt-1 hidden text-[10px] leading-none text-muted-foreground sm:block">
              Markdown workspace
            </p>
          </div>
        </Link>

        {/* Filename input + export */}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">

          {/* Filename field — hidden on very small screens */}
          <div className="hidden max-w-[200px] items-center overflow-hidden border border-border bg-surface transition-colors focus-within:border-primary/60 sm:flex lg:max-w-[260px]">
            <span className="select-none pl-3 font-mono text-xs text-muted-foreground">PDF</span>
            <input
              type="text"
              value={pdfFilename}
              onChange={(e) => setPdfFilename(e.target.value)}
              placeholder="filename"
              className="w-full min-w-0 bg-transparent px-2 py-1.5 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground"
              spellCheck={false}
            />
            <span className="shrink-0 select-none pr-3 text-xs text-muted-foreground">.pdf</span>
          </div>

          {/* Export PDF */}
          <Button
            onClick={exportPDF}
            disabled={exporting}
            className="h-auto shrink-0 rounded-none bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4"
          >
            <FontAwesomeIcon
              icon={exporting ? faSpinner : faFilePdf}
              className={`text-xs ${exporting ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">{exporting ? "Exporting…" : "Export"}</span>
          </Button>

          <Button
            onClick={() => {
              void createShareUrl();
              setShareMessage("");
              setShareOpen(true);
            }}
            disabled={sharing}
            variant="ghost"
            className="h-auto shrink-0 rounded-none px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:px-3"
          >
            <FontAwesomeIcon icon={sharing ? faSpinner : faShareNodes} className={`text-xs ${sharing ? "animate-spin" : ""}`} />
            <span className="ml-2 hidden sm:inline">{sharing ? "Creating…" : "Share"}</span>
          </Button>

          {/* Clear */}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                className="h-auto shrink-0 rounded-none px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-rose-950/40 hover:text-rose-300 sm:px-3"
              >
                <FontAwesomeIcon icon={faTrash} className="text-xs" />
                <span className="hidden lg:inline">Clear</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border-border bg-popover text-popover-foreground">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-foreground">Clear editor?</AlertDialogTitle>
                <AlertDialogDescription className="text-muted-foreground">
                  This permanently deletes your markdown and cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-border bg-transparent text-foreground hover:bg-accent">
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={clearEditor}
                  className="border-none bg-rose-700 text-white hover:bg-rose-600"
                >
                  Clear
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Save */}
          <Drawer>
            <DrawerTrigger asChild>
              <Button className="h-auto shrink-0 rounded-none bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground transition-colors hover:bg-accent sm:px-4">
                <FontAwesomeIcon icon={faSave} className="text-xs" />
                <span className="hidden lg:inline">Save</span>
              </Button>
            </DrawerTrigger>
            <DrawerContent className="items-center border-t border-border bg-popover">
              <div className="w-full max-w-md">
                <DrawerHeader className="text-center">
                  <DrawerTitle className="text-2xl font-semibold text-foreground">Save document</DrawerTitle>
                  <DrawerDescription className="mt-1 text-base text-muted-foreground">
                    Save your markdown to browser storage.
                  </DrawerDescription>
                </DrawerHeader>
                <DrawerFooter className="px-6 pb-8 gap-3">
                  <DrawerClose asChild>
                    <Button
                      onClick={saveContent}
                      className="w-full rounded-none bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/85"
                    >
                      Save
                    </Button>
                  </DrawerClose>
                  <DrawerClose asChild>
                    <Button
                      variant="outline"
                      className="w-full rounded-none border-border bg-transparent py-2.5 text-foreground hover:bg-accent"
                    >
                      Cancel
                    </Button>
                  </DrawerClose>
                </DrawerFooter>
              </div>
            </DrawerContent>
          </Drawer>

          <Drawer open={shareOpen} onOpenChange={setShareOpen}>
            <DrawerContent className="items-center border-t border-border bg-popover">
              <div className="w-full max-w-xl">
                <DrawerHeader>
                  <DrawerTitle className="text-xl font-semibold text-foreground">Share preview</DrawerTitle>
                  <DrawerDescription className="text-sm text-muted-foreground">
                    Anyone with this link can view the current Markdown. It opens as a read-only preview.
                  </DrawerDescription>
                </DrawerHeader>
                <div className="space-y-3 px-4 pb-8">
                  {sharing ? (
                    <p role="status" className="text-sm text-muted-foreground">Creating your share link…</p>
                  ) : shareError ? (
                    <p role="alert" className="text-sm text-rose-300">{shareError}</p>
                  ) : (
                    <>
                      <input
                        aria-label="Shareable preview link"
                        readOnly
                        value={shareUrl}
                        onFocus={(event) => event.currentTarget.select()}
                        className="w-full border border-border bg-surface px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-primary"
                      />
                      <Button
                        onClick={copyShareUrl}
                        className="h-auto w-full rounded-none bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/85"
                      >
                        Copy link
                      </Button>
                      {shareMessage && (
                        <p role="status" className="text-center text-xs text-muted-foreground">
                          {shareMessage}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </DrawerContent>
          </Drawer>

        </div>
      </div>
    </header>
  );
};

export default Header;
