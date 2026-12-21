import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ExternalLink, Infinity as InfinityIcon, Lock, LogOut } from "lucide-react";
import Avatar from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { copyText } from "@/lib/clipboard";
import { RoomError, fetchDashboard, updateRoomSettings, type DashboardData } from "@/lib/room";
import type { AuthUser } from "@/lib/session";

const timeAgo = (iso: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
};

const rowButton = "h-8 rounded-none border border-border px-2.5 text-xs hover:bg-accent";

interface DashboardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AuthUser;
  onSignOut: (everywhere?: boolean) => void;
  onSessionExpired: () => void;
}

const Dashboard = ({ open, onOpenChange, user, onSignOut, onSessionExpired }: DashboardProps) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await fetchDashboard());
    } catch (e) {
      if (e instanceof RoomError && e.status === 401) onSessionExpired();
      else setError("Could not load your sessions. Check your connection.");
    }
  }, [onSessionExpired]);

  useEffect(() => {
    if (open) {
      setConfirming(null);
      void load();
    }
  }, [open, load]);

  const copyLink = async (code: string) => {
    if (await copyText(`${window.location.origin}/${code}`)) {
      setCopied(code);
      window.setTimeout(() => setCopied((current) => (current === code ? null : current)), 1800);
    }
  };

  // Gives the room a normal 3-day expiry and releases the owner lock.
  const stopKeeping = async (code: string) => {
    setBusy(true);
    setError("");
    try {
      await updateRoomSettings(code, { ttlDays: 3 });
      setConfirming(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update that session.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-xl flex-col">
        <div className="flex items-center gap-3 border-b border-border p-5 pr-12">
          <Avatar user={user} className="h-12 w-12 text-base" />
          <div className="min-w-0">
            <DialogTitle className="truncate text-base">{user.name}</DialogTitle>
            <DialogDescription className="mt-0.5 truncate">{user.email}</DialogDescription>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              <InfinityIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Permanent sessions
            </h3>
            {data && (
              <span className="font-mono text-[11px] text-muted-foreground">
                {data.rooms.length} / {data.maxRooms}
              </span>
            )}
          </div>

          {!data && !error && (
            <div className="space-y-2" role="status" aria-label="Loading sessions">
              {[0, 1].map((i) => (
                <div key={i} className="h-[58px] animate-pulse bg-muted-foreground/15" />
              ))}
            </div>
          )}

          {data && data.rooms.length === 0 && (
            <p className="border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              No permanent sessions yet. Open a session, go to Settings and choose <strong className="text-foreground">Never</strong> to keep it.
            </p>
          )}

          {data && data.rooms.length > 0 && (
            <ul className="space-y-2">
              {data.rooms.map((room) => (
                <li key={room.code} className="border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-mono text-sm">
                        {room.code}
                        {room.protected && <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-label="Password protected" />}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Active {timeAgo(room.updatedAt)}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button asChild variant="ghost" className={rowButton}>
                        <Link to={`/${room.code}`} onClick={() => onOpenChange(false)}>
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          Open
                        </Link>
                      </Button>
                      <Button variant="ghost" className={rowButton} onClick={() => void copyLink(room.code)}>
                        {copied === room.code ? <Check className="mr-1 h-3.5 w-3.5 text-emerald-400" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
                        {copied === room.code ? "Copied" : "Copy link"}
                      </Button>
                      {confirming === room.code ? (
                        <Button
                          variant="ghost"
                          disabled={busy}
                          className={`${rowButton} border-rose-400/50 text-rose-300 hover:text-rose-300`}
                          onClick={() => void stopKeeping(room.code)}
                        >
                          Confirm: expire in 3 days
                        </Button>
                      ) : (
                        <Button variant="ghost" className={`${rowButton} text-muted-foreground`} onClick={() => setConfirming(room.code)}>
                          Stop keeping
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-rose-300">
              {error}
            </p>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            Permanent sessions are never deleted automatically, but they are not a backup. Export the Markdown to keep your own copy.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
          <button
            type="button"
            onClick={() => {
              onSignOut(true);
              onOpenChange(false);
            }}
            className="text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
          >
            Sign out of all devices
          </button>
          <Button
            variant="ghost"
            onClick={() => {
              onSignOut();
              onOpenChange(false);
            }}
            className="h-8 rounded-none border border-border px-3 text-sm hover:bg-accent"
          >
            <LogOut className="mr-1.5 h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default Dashboard;
