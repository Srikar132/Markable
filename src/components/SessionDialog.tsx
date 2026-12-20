import { useEffect, useState } from "react";
import { Check, Copy, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { copyText } from "@/lib/clipboard";
import RoomSettings from "@/components/RoomSettings";
import { isValidCode, normalizeCode, type Peer } from "@/lib/room";

export type DialogTab = "session" | "settings" | "join";
type Tab = DialogTab;

const inputClass =
  "w-full border border-border bg-background px-3 py-2 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary";
const label = "mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground";

const CopyRow = ({ value, name, small }: { value: string; name: string; small?: boolean }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} aria-label={name} className={`${inputClass} ${small ? "text-xs" : ""}`} />
      <Button
        onClick={async () => {
          if (await copyText(value)) {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          }
        }}
        variant="ghost"
        className="h-auto rounded-none border border-border px-3 hover:bg-accent"
        aria-label={`Copy ${name.toLowerCase()}`}
      >
        {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
      </Button>
    </div>
  );
};

const SessionDialog = ({
  open,
  onOpenChange,
  tab,
  setTab,
  roomCode,
  shareLink,
  peers,
  me,
  onJoin,
  onTokenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: Tab;
  setTab: (tab: Tab) => void;
  roomCode: string;
  shareLink: string;
  peers: Peer[];
  me: { name: string; color: string };
  onJoin: (code: string) => void;
  onTokenChange: (token: string | null) => void;
}) => {
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) setError("");
  }, [open, tab]);

  const join = () => {
    const normalized = normalizeCode(joinCode);
    if (!isValidCode(normalized)) {
      setError("Use 3–40 letters, numbers, dashes or underscores. No spaces.");
      return;
    }
    onJoin(normalized);
  };

  const tabButton = (value: Tab, text: string) => (
    <button
      type="button"
      onClick={() => setTab(value)}
      className={`px-4 py-2.5 text-xs font-medium uppercase tracking-wider transition-colors ${
        tab === value ? "border-b-2 border-primary text-foreground" : "border-b-2 border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {text}
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="border-b border-border px-5 pb-0 pt-4">
          <DialogTitle className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            Live session
          </DialogTitle>
          <DialogDescription className="mt-1">
            Everyone who opens this code edits the same document in real time.
          </DialogDescription>
          <div className="-mb-px mt-3 flex">
            {tabButton("session", "This session")}
            {tabButton("settings", "Settings")}
            {tabButton("join", "Open another")}
          </div>
        </div>

        <div className="space-y-4 p-5">
          {tab === "session" ? (
            <>
              <div>
                <span className={label}>Code</span>
                <CopyRow value={roomCode} name="Session code" />
              </div>
              <div>
                <span className={label}>Link</span>
                <CopyRow value={shareLink} name="Session link" small />
              </div>
              <div>
                <span className={label}>In this session · {peers.length + 1}</span>
                <ul className="space-y-1.5 text-sm">
                  <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: me.color }} />{me.name} <span className="text-xs text-muted-foreground">(you)</span></li>
                  {peers.map((peer) => (
                    <li key={peer.clientId} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: peer.color }} />{peer.name}{peer.typing && <span className="text-xs text-muted-foreground">typing…</span>}</li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-muted-foreground">
                Anyone who knows the code can read and edit, so treat it like a password, or add a real one in Settings. Sessions are deleted after a period without activity (1 day by default).
              </p>
            </>
          ) : tab === "settings" ? (
            <RoomSettings key={`${roomCode}:${open}`} roomCode={roomCode} onTokenChange={onTokenChange} />
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                join();
              }}
            >
              <div>
                <label htmlFor="join-code" className={label}>Code</label>
                <input
                  id="join-code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={40}
                  placeholder="e.g. team-notes"
                  className={inputClass}
                  autoFocus
                />
              </div>
              <p className="text-xs text-muted-foreground">If no session has this code yet, a new one is created.</p>
              <Button type="submit" className="h-9 w-full rounded-none bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/85">
                Open session
              </Button>
            </form>
          )}
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SessionDialog;
