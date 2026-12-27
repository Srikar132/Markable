import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bot, Check, Copy, ExternalLink, Infinity as InfinityIcon, Lock, LogOut, UserRound } from "lucide-react";
import AgentPanel from "@/components/account/AgentPanel";
import Avatar from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { copyText } from "@/lib/clipboard";
import { RoomError, fetchDashboard, updateRoomSettings, type DashboardData } from "@/lib/room";
import { useSeo } from "@/lib/seo";

const timeAgo = (iso: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
};

const rowButton = "h-8 rounded-none border border-border px-2.5 text-xs hover:bg-accent";

const tabs = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "sessions", label: "Sessions", icon: InfinityIcon },
  { id: "ai", label: "AI connections", icon: Bot },
] as const;

/** `/account`: what belongs to the signed-in person. Session tools stay in the editor's session dialog. */
const AccountPage = () => {
  useSeo({ index: false });
  const { user, signOut, sessionExpired, openSignIn } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const tab = tabs.find((item) => item.id === params.get("tab"))?.id ?? "profile";

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await fetchDashboard());
    } catch (e) {
      if (e instanceof RoomError && e.status === 401) sessionExpired();
      else setError("Could not load your sessions. Check your connection.");
    }
  }, [sessionExpired]);

  useEffect(() => {
    if (user) void load();
    else setData(null);
  }, [user, load]);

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

  const header = (
    <header className="shrink-0 border-b border-border">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link to="/?home" className="flex items-center gap-2" aria-label="Markable home">
          <img src="/markable.svg" alt="" className="h-6 w-6" />
          <span className="text-sm font-semibold tracking-tight">Markable</span>
        </Link>
        <Link to="/" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
          Open editor
        </Link>
      </div>
    </header>
  );

  if (!user) {
    return (
      <div className="flex h-[100dvh] flex-col bg-background text-foreground">
        {header}
        <main className="mx-auto w-full max-w-md px-4 py-8">
          <div className="border border-dashed border-border p-8 text-center">
            <h1 className="text-lg font-semibold">Your account</h1>
            <p className="mt-2 text-sm text-muted-foreground">Sign in to see your profile and permanent sessions.</p>
            <Button onClick={openSignIn} className="mt-5 rounded-none">
              Sign in
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-background text-foreground">
      {header}
      {/* Tabs: a sidebar on wide screens, a scrolling bar above the content on narrow ones. */}
      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col md:flex-row">
        <nav
          aria-label="Account"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border px-2 py-2 md:w-56 md:flex-col md:overflow-x-visible md:border-b-0 md:border-r md:px-3 md:py-6"
        >
          {tabs.map(({ id, label, icon: Icon }) => (
            <Link
              key={id}
              to={id === "profile" ? "/account" : `/account?tab=${id}`}
              replace
              aria-current={tab === id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap px-3 py-2 text-sm transition-colors ${
                tab === id ? "bg-primary/20 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="max-w-2xl">
            {/* Every tab stays mounted, so a new AI key is not lost by looking at another tab. */}
            <section hidden={tab !== "profile"}>
              <h1 className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Profile</h1>
              <div className="flex flex-wrap items-center justify-between gap-4 border border-border p-5">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar user={user} className="h-12 w-12 text-base" />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{user.name}</p>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">{user.email}</p>
                  </div>
                </div>
                <Button variant="ghost" onClick={() => void signOut()} className="h-8 rounded-none border border-border px-3 text-sm hover:bg-accent">
                  <LogOut className="mr-1.5 h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
              <button
                type="button"
                onClick={() => void signOut(true)}
                className="mt-4 text-sm text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
              >
                Sign out of all devices and remove AI keys
              </button>
            </section>

            <section hidden={tab !== "sessions"}>
          <div className="mb-3 flex items-center justify-between">
            <h1 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              <InfinityIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Permanent sessions
            </h1>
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
                        <Link to={`/${room.code}`}>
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
            </section>

            <div hidden={tab !== "ai"}>
              {data ? (
                <AgentPanel sessions={data.rooms.map((room) => room.code)} onSessionExpired={sessionExpired} />
              ) : (
                <p className="text-sm text-muted-foreground" role="status">
                  {error || "Loading…"}
                </p>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default AccountPage;
