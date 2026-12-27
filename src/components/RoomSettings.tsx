import { useEffect, useRef, useState } from "react";
import { KeyRound, Lock, LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import GoogleSignIn from "@/components/GoogleSignIn";
import { useAuth } from "@/lib/auth";
import { EXPIRY_OPTIONS, NEVER_EXPIRES, RoomError, fetchRoomInfo, updateRoomSettings, type RoomSettingsPatch } from "@/lib/room";

const inputClass =
  "w-full border border-border bg-background px-3 py-2 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary";
const label = "mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground";

const RoomSettings = ({ roomCode, onPasswordChange }: { roomCode: string; onPasswordChange: () => void }) => {
  const [ttlDays, setTtlDays] = useState<number | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [owned, setOwned] = useState(false);
  const [ownerHint, setOwnerHint] = useState<string | undefined>();
  const { user, signIn, sessionExpired } = useAuth();
  const [isOwner, setIsOwner] = useState(false);
  // A change waiting for the user to sign in with Google.
  const [pending, setPending] = useState<RoomSettingsPatch | null>(null);
  const pendingNote = useRef("");
  const [isProtected, setIsProtected] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editingPassword, setEditingPassword] = useState(false);
  const [password, setPassword] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchRoomInfo(roomCode, controller.signal)
      .then((info) => {
        if (!info) return setLoadError("Session not found.");
        setTtlDays(info.ttlDays ?? 1);
        setExpiresAt(info.expiresAt ?? null);
        setOwned(Boolean(info.owned));
        setIsOwner(Boolean(info.isOwner));
        setOwnerHint(info.ownerHint);
        setIsProtected(info.protected);
      })
      .catch(() => !controller.signal.aborted && setLoadError("Can't reach the server. Settings need a connection."));
    return () => controller.abort();
  }, [roomCode]);

  // Once signed in, run the change that was waiting for it.
  const retry = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (user && pending) retry.current();
  }, [user, pending]);

  const save = async (patch: RoomSettingsPatch, done: string) => {
    // Never-expire rooms and owned rooms need a Google account: ask for it first.
    if ((patch.ttlDays === NEVER_EXPIRES || owned) && !user) {
      setPending(patch);
      pendingNote.current = done;
      setError("");
      setMessage("");
      return false;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await updateRoomSettings(roomCode, patch);
      setPending(null);
      setIsOwner(result.owned);
      setTtlDays(result.ttlDays);
      setExpiresAt(result.expiresAt);
      setOwned(result.owned);
      setOwnerHint(result.ownerHint);
      setIsProtected(result.protected);
      if (patch.password !== undefined) onPasswordChange();
      setEditingPassword(false);
      setPassword("");
      setMessage(done);
      return true;
    } catch (e) {
      if (e instanceof RoomError && e.reason === "google_required" && user) {
        // The login expired: forget it so the sign-in prompt comes back, and retry after signing in again.
        sessionExpired();
        setPending(patch);
        pendingNote.current = done;
      }
      setError(e instanceof Error ? e.message : "Could not save the settings.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  retry.current = () => {
    if (pending) void save(pending, pendingNote.current || "Settings saved.");
  };

  if (loadError) return <p className="text-sm text-muted-foreground">{loadError}</p>;
  if (ttlDays === null) {
    // Same shape as the loaded form so the dialog does not jump when the data arrives.
    const bar = "animate-pulse bg-muted-foreground/15";
    return (
      <div className="space-y-5" role="status" aria-label="Loading settings">
        <div>
          <div className={`mb-1.5 h-3 w-36 ${bar}`} />
          <div className="flex">
            <div className={`h-[38px] flex-1 ${bar}`} />
            <div className={`h-[38px] flex-1 border-x border-background ${bar}`} />
            <div className={`h-[38px] flex-1 ${bar}`} />
          </div>
          <div className={`mt-2 h-3 w-56 ${bar}`} />
        </div>
        <div>
          <div className={`mb-1.5 h-3 w-20 ${bar}`} />
          <div className={`h-[42px] w-full ${bar}`} />
          <div className={`mt-2 h-3 w-64 max-w-full ${bar}`} />
        </div>
      </div>
    );
  }

  const expiryOptions = [...EXPIRY_OPTIONS, NEVER_EXPIRES] as const;
  const optionLabel = (days: number) => (days === NEVER_EXPIRES ? "Never" : `${days} day${days > 1 ? "s" : ""}`);

  return (
    <div className="space-y-5">
      <div>
        <span className={label}>Delete after inactivity</span>
        <div className="flex" role="group" aria-label="Session expiry">
          {expiryOptions.map((days) => (
            <button
              key={days}
              type="button"
              disabled={busy}
              aria-pressed={ttlDays === days}
              onClick={() =>
                ttlDays !== days &&
                void save({ ttlDays: days }, days === NEVER_EXPIRES ? "This session now never expires." : `Expiry set to ${optionLabel(days)}.`)
              }
              className={`flex-1 border border-border px-3 py-2 text-sm transition-colors [&:not(:first-child)]:border-l-0 ${
                ttlDays === days ? "border-primary bg-primary/20 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {optionLabel(days)}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {ttlDays === NEVER_EXPIRES ? (
            <>This session never expires{ownerHint ? <> and belongs to {ownerHint}</> : null}. Only that Google account can change its settings. Never means no automatic deletion, not a backup: export the Markdown to keep your own copy.</>
          ) : (
            <>
              {expiresAt && <>Expires {new Date(expiresAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} unless someone uses it. </>}
              Any activity resets the timer. Choose Never (Google sign-in) to keep it permanently.
            </>
          )}
        </p>
        {!user && (pending || owned) && (
          <div className="mt-3 space-y-2 border border-border p-3">
            <p className="text-xs text-muted-foreground">
              {pending
                ? "Sign in with Google to make this change. Sessions that never expire belong to your Google account."
                : "Sign in with the owner's Google account to change these settings."}
            </p>
            <GoogleSignIn onCredential={(token) => void signIn(token).catch(() => undefined)} />
          </div>
        )}
        {user && owned && !isOwner && (
          <p className="mt-3 border border-border p-3 text-xs text-muted-foreground">
            This session belongs to another Google account. Only its owner can change these settings.
          </p>
        )}
      </div>

      <div>
        <span className={label}>Password</span>
        {editingPassword ? (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              void save({ password }, isProtected ? "Password changed." : "Password set.");
            }}
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={100}
              placeholder="New password (8+ characters)"
              aria-label="New password"
              className={inputClass}
              autoFocus
            />
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={busy || password.length < 8}
                className="h-9 flex-1 rounded-none bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/85"
              >
                {isProtected ? "Change password" : "Set password"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditingPassword(false);
                  setPassword("");
                  setError("");
                }}
                className="h-9 rounded-none border border-border px-4 text-sm hover:bg-accent"
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-3 border border-border px-3 py-2">
            <span className="flex items-center gap-2 text-sm">
              {isProtected ? <Lock className="h-4 w-4 text-emerald-400" /> : <LockOpen className="h-4 w-4 text-muted-foreground" />}
              {isProtected ? "Protected" : "No password"}
            </span>
            <span className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEditingPassword(true);
                  setError("");
                  setMessage("");
                }}
                className="h-7 rounded-none px-2 text-xs hover:bg-accent"
              >
                <KeyRound className="mr-1 h-3.5 w-3.5" />
                {isProtected ? "Change" : "Set"}
              </Button>
              {isProtected && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void save({ password: null }, "Password removed.")}
                  className="h-7 rounded-none px-2 text-xs text-rose-300 hover:bg-accent hover:text-rose-300"
                >
                  Remove
                </Button>
              )}
            </span>
          </div>
        )}
        <p className="mt-1.5 text-xs text-muted-foreground">
          {isProtected
            ? "People need the password to open this session. Changing it signs everyone else out."
            : "Anyone with the code can open this session. Add a password to require one."}
        </p>
      </div>

      {message && <p role="status" className="text-sm text-emerald-400">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  );
};

export default RoomSettings;
