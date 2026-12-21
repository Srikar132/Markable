import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { IndexeddbPersistence } from "y-indexeddb";
import type { Awareness } from "y-protocols/awareness";
import { getSessionToken, type AuthUser } from "@/lib/session";

export const CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,39}$/;
/** Paths that must never become sessions (old routes, assets, API). Keep in sync with the server. */
const RESERVED_CODES = new Set(["editor", "share", "api", "assets", "static", "home", "new", "admin", "privacy", "terms"]);
export const isValidCode = (code: string) => CODE_PATTERN.test(code) && !RESERVED_CODES.has(code);
export const TEXT_NAME = "md"; // text of the first file ("main"); also where pre-multi-file rooms keep their content
export const MAIN_ID = "main";

/** The Y.Text holding one file's content. */
export const textFor = (doc: Y.Doc, id: string) => doc.getText(id === MAIN_ID ? TEXT_NAME : `f:${id}`);

/** Files of a room: `order` lists file ids, `names` maps id -> file name (without ".md"). */
export const fileOrder = (doc: Y.Doc) => doc.getArray<string>("order");
export const fileNames = (doc: Y.Doc) => doc.getMap<string>("names");

/** Rooms made before multi-file support have text but no file list: adopt it as the first file. */
export function ensureMainFile(doc: Y.Doc) {
  if (fileOrder(doc).length > 0) return;
  doc.transact(() => {
    fileNames(doc).set(MAIN_ID, "document");
    fileOrder(doc).push([MAIN_ID]);
  });
}

const apiBase = () => (import.meta.env.VITE_SHARE_API_URL || "/api").replace(/\/$/, "");
export const apiUrl = (path: string) => `${apiBase()}${path}`;

const wsBase = () => {
  const base = apiBase();
  const absolute = /^https?:\/\//i.test(base) ? base : new URL(base, window.location.href).toString().replace(/\/$/, "");
  return `${absolute.replace(/^http/i, "ws")}/ws`;
};

const readError = async (response: Response, fallback: string) => {
  const data: unknown = await response.json().catch(() => null);
  return typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
    ? data.error
    : fallback;
};

export const normalizeCode = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "-");

export class RoomError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function createRoom(code: string, markdown: string): Promise<void> {
  const response = await fetch(apiUrl("/rooms"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, markdown }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not start a session. Try again later."), response.status);
}

// ── Access token for password-protected sessions (kept per code on this device) ──
const tokenKey = (code: string) => `markable:token:${code}`;
export const getToken = (code: string): string | null => {
  try {
    return localStorage.getItem(tokenKey(code));
  } catch {
    return null;
  }
};
export const storeToken = (code: string, token: string | null) => {
  try {
    if (token) localStorage.setItem(tokenKey(code), token);
    else localStorage.removeItem(tokenKey(code));
  } catch {
    // storage unavailable; the token lasts until the page closes
  }
};
const authHeaders = (token: string | null): Record<string, string> => ({
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  ...(getSessionToken() ? { "X-Markable-Session": getSessionToken() as string } : {}),
});

/** Days of inactivity before deletion. 0 = never (the owner signs in with Google). */
export const EXPIRY_OPTIONS = [1, 2, 3] as const;
export const NEVER_EXPIRES = 0;
export type RoomInfo = {
  code: string;
  protected: boolean;
  authorized: boolean;
  ttlDays?: number;
  expiresAt?: string | null;
  owned?: boolean;
  ownerHint?: string;
  /** The signed-in viewer owns this (permanent) session. */
  isOwner?: boolean;
};

/** Null when the session does not exist. */
export async function fetchRoomInfo(code: string, signal?: AbortSignal): Promise<RoomInfo | null> {
  const response = await fetch(apiUrl(`/rooms/${encodeURIComponent(code)}`), { signal, headers: authHeaders(getToken(code)) });
  if (response.status === 404) return null;
  if (!response.ok) throw new RoomError(await readError(response, "Could not reach the session service. Try again later."), response.status);
  return (await response.json()) as RoomInfo;
}

/** Trades the password for an access token. Throws RoomError (401 = wrong password). */
export async function unlockRoom(code: string, password: string): Promise<string | null> {
  const response = await fetch(apiUrl(`/rooms/${encodeURIComponent(code)}/unlock`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not unlock the session."), response.status);
  const data = (await response.json()) as { token: string | null };
  return data.token;
}

export type RoomSettingsPatch = { ttlDays?: number; password?: string | null };
export type RoomSettingsResult = {
  ttlDays: number;
  expiresAt: string | null;
  owned: boolean;
  ownerHint?: string;
  protected: boolean;
  token: string | null;
};

export async function updateRoomSettings(code: string, patch: RoomSettingsPatch): Promise<RoomSettingsResult> {
  const response = await fetch(apiUrl(`/rooms/${encodeURIComponent(code)}/settings`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(getToken(code)) },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not save the settings."), response.status);
  return (await response.json()) as RoomSettingsResult;
}

/** Trades a Google ID token for a Markable login (session token + profile). */
export async function signInWithGoogle(credential: string): Promise<{ token: string; user: AuthUser }> {
  const response = await fetch(apiUrl("/auth/google"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Google sign-in failed. Try again."), response.status);
  return (await response.json()) as { token: string; user: AuthUser };
}

/** Revokes the login on the server (this device, or every device). Best effort: the caller clears local state anyway. */
export async function signOutOnServer(everywhere: boolean): Promise<void> {
  await fetch(apiUrl("/auth/logout"), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(null) },
    body: JSON.stringify({ everywhere }),
  });
}

export type DashboardData = {
  user: AuthUser;
  maxRooms: number;
  rooms: { code: string; createdAt: string; updatedAt: string; protected: boolean }[];
};

/** The signed-in user's permanent sessions. Throws RoomError (401 = login expired). */
export async function fetchDashboard(): Promise<DashboardData> {
  const response = await fetch(apiUrl("/me"), { headers: authHeaders(null) });
  if (!response.ok) throw new RoomError(await readError(response, "Could not load your sessions."), response.status);
  return (await response.json()) as DashboardData;
}

/** Short random code (8 chars, ~40 bits, CSPRNG). Unknown-code lookups are rate limited server-side. */
export function randomCode() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"; // 31 symbols
  const limit = 248; // 8 * 31: rejection sampling keeps the distribution uniform
  let out = "";
  while (out.length < 8) {
    for (const n of crypto.getRandomValues(new Uint8Array(16))) {
      if (n < limit && out.length < 8) out += alphabet[n % 31];
    }
  }
  return out;
}

// ── Identity shown to collaborators ──
const ADJECTIVES = ["Swift", "Quiet", "Brave", "Lucky", "Mellow", "Bright", "Nimble", "Calm", "Witty", "Gentle"];
const ANIMALS = ["Otter", "Falcon", "Panda", "Lynx", "Heron", "Fox", "Koala", "Orca", "Gecko", "Badger"];
const COLORS = ["#3574f0", "#e5603a", "#2fb86b", "#c26be0", "#d9a21b", "#17a2b8", "#e0507a", "#7a8cff"];

const pickFrom = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

function loadIdentity() {
  try {
    const stored = localStorage.getItem("markable:user");
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (
        typeof parsed === "object" && parsed !== null &&
        "name" in parsed && typeof parsed.name === "string" &&
        "color" in parsed && typeof parsed.color === "string"
      ) {
        return { name: parsed.name, color: parsed.color };
      }
    }
  } catch {
    // fall through to a fresh identity
  }
  const identity = { name: `${pickFrom(ADJECTIVES)} ${pickFrom(ANIMALS)}`, color: pickFrom(COLORS) };
  try {
    localStorage.setItem("markable:user", JSON.stringify(identity));
  } catch {
    // storage unavailable; identity lasts for this tab
  }
  return identity;
}

export type Peer = { clientId: number; name: string; color: string; typing: boolean };
export type RoomStatus = "loading" | "connecting" | "connected" | "disconnected" | "missing" | "error" | "locked";

export interface RoomSession {
  doc: Y.Doc;
  ytext: Y.Text;
  awareness: Awareness;
  provider: WebsocketProvider;
}

const seenKey = (code: string) => `markable:seen:${code}`;
const hasSeen = (code: string) => {
  try {
    return localStorage.getItem(seenKey(code)) === "1";
  } catch {
    return false;
  }
};
const markSeen = (code: string) => {
  try {
    localStorage.setItem(seenKey(code), "1");
  } catch {
    // storage unavailable
  }
};

const withTimeout = (signal: AbortSignal, ms: number) => AbortSignal.any([signal, AbortSignal.timeout(ms)]);

/**
 * Opens the session `code`, creating it when it does not exist yet. Offline-first: the document is kept in
 * IndexedDB, so the editor and preview work with no server; syncing happens in the background and retries
 * (also when the browser comes back online or the WebSocket drops).
 *
 * `created` is true for a brand-new session, or one this browser has opened before.
 */
export function useRoom(code: string, getSeed: () => string) {
  const [session, setSession] = useState<RoomSession | null>(null);
  const [status, setStatus] = useState<RoomStatus>("loading");
  const [created, setCreated] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [peers, setPeers] = useState<Peer[]>([]);
  const [me] = useState(loadIdentity);
  const [reload, setReload] = useState(0);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const typingTimer = useRef<number>();
  const getSeedRef = useRef(getSeed);
  getSeedRef.current = getSeed;

  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    setStatus("loading");
    setError("");
    setCreated(null);
    setSession(null);
    setPeers([]);

    const doc = new Y.Doc();
    const ytext = doc.getText(TEXT_NAME);
    const local = new IndexeddbPersistence(`markable:room:${code}`, doc);
    const provider = new WebsocketProvider(wsBase(), code, doc, { connect: false, maxBackoffTime: 8000 });
    providerRef.current = provider;
    // The access token never goes in the URL: it is sent as the first WebSocket message (type 2) on every
    // connection. The server ignores it for rooms without a password.
    let wsToken = getToken(code);
    const applyTokenParam = () => {
      wsToken = getToken(code);
    };
    const sendToken = () => {
      wsToken = getToken(code); // always the latest (it changes when this device sets a new password)
      const socket = provider.ws;
      if (!wsToken || !socket || socket.readyState !== WebSocket.OPEN) return;
      const bytes = new TextEncoder().encode(wsToken);
      const message = new Uint8Array(bytes.length + 2);
      message[0] = 2; // messageAuth
      message[1] = bytes.length; // tokens are 64 hex chars: a one-byte varint
      message.set(bytes, 2);
      socket.send(message);
    };
    const awareness = provider.awareness;
    awareness.setLocalStateField("user", { name: me.name, color: me.color, colorLight: `${me.color}33` });
    awareness.setLocalStateField("typing", false);

    const updatePeers = () => {
      const next: Peer[] = [];
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === doc.clientID) return;
        const user = (typeof state.user === "object" && state.user !== null ? state.user : {}) as {
          name?: unknown;
          color?: unknown;
        };
        // Remote data: only plain names and strict hex colors ever reach the DOM or CSS (including the
        // editor's remote-cursor styles, which read this same state). Always rewritten, never skipped.
        const name =
          (typeof user.name === "string" ? user.name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 40) : "") || "Guest";
        const color = typeof user.color === "string" && /^#[0-9a-f]{6}$/i.test(user.color) ? user.color : "#888888";
        state.user = { name, color, colorLight: `${color}33` };
        next.push({ clientId, name, color, typing: state.typing === true });
      });
      setPeers(next);
    };
    awareness.on("change", updatePeers);

    // Local edits (origin is not the provider) flag us as typing for a moment.
    const onUpdate = (_update: Uint8Array, origin: unknown) => {
      if (origin === provider) return;
      awareness.setLocalStateField("typing", true);
      window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => awareness.setLocalStateField("typing", false), 1500);
    };
    doc.on("update", onUpdate);

    let retryTimer: number | undefined;
    let attempt = 0;
    let started = false; // editor shown
    let full = false;

    const scheduleRetry = () => {
      if (disposed || full) return;
      window.clearTimeout(retryTimer);
      attempt += 1;
      retryTimer = window.setTimeout(() => void goOnline().then((ok) => ok || scheduleRetry()), Math.min(30_000, 2000 * attempt));
    };

    /** Makes sure the session exists on the server, then connects the WebSocket. Returns false if unreachable. */
    const goOnline = async (): Promise<boolean | "new" | "existing" | "locked"> => {
      if (disposed) return false;
      try {
        let outcome: "new" | "existing" = "existing";
        const info = await fetchRoomInfo(code, withTimeout(controller.signal, 4000));
        if (info && info.protected && !info.authorized) {
          storeToken(code, null); // stale token (password changed)
          return "locked";
        }
        applyTokenParam();
        if (!info) {
          try {
            // Empty on purpose: our local copy is pushed by the sync, so nothing is duplicated.
            await createRoom(code, "");
            outcome = "new";
          } catch (e) {
            if (!(e instanceof RoomError && e.status === 409)) throw e; // lost a race: just join
          }
        }
        if (disposed) return false;
        attempt = 0;
        provider.connect();
        return outcome;
      } catch (e) {
        if (disposed || controller.signal.aborted) return false;
        // 4xx other than "missing" (rate limit etc.) is surfaced; network failures are just "offline".
        if (e instanceof RoomError && e.status === 429) setError(e.message);
        return false;
      }
    };

    provider.on("status", ({ status: s }: { status: string }) => {
      if (s === "connected") sendToken(); // runs before y-websocket sends its first sync message
      if (disposed || !started) return;
      setStatus(s === "connected" ? "connected" : s === "connecting" ? "connecting" : "disconnected");
    });
    // Once the server state has arrived, adopt old single-document rooms as "document.md".
    provider.on("sync", (isSynced: boolean) => {
      if (isSynced && !disposed) ensureMainFile(doc);
    });
    provider.on("connection-close", (event: CloseEvent | null) => {
      if (disposed || !event) return;
      if (event.code === 4401) {
        // Password set or changed. Use a newer token if we have one, otherwise ask again.
        provider.disconnect();
        const used = wsToken;
        // Brief grace period: the device that changed the password is handed its new token a moment later.
        window.setTimeout(() => {
          if (disposed) return;
          if (getToken(code) && getToken(code) !== used) {
            applyTokenParam();
            if (!provider.wsconnected) provider.connect();
          } else {
            storeToken(code, null);
            setReload((n) => n + 1);
          }
        }, 1200);
      } else if (event.code === 4404) {
        // The session expired on the server: recreate it from our local copy.
        provider.disconnect();
        setStatus("disconnected");
        void goOnline().then((ok) => ok || scheduleRetry());
      } else if (event.code === 4429) {
        full = true;
        provider.disconnect();
        setError("This session is full. You can keep editing offline, but changes won't sync.");
        setStatus("disconnected");
      }
    });
    const onBrowserOnline = () => {
      if (!provider.wsconnected) void goOnline().then((ok) => ok || scheduleRetry());
    };
    window.addEventListener("online", onBrowserOnline);

    (async () => {
      // 1. Local copy first (fast), so the editor never waits on the network for existing documents.
      await Promise.race([local.whenSynced, new Promise((resolve) => setTimeout(resolve, 1500))]);
      if (disposed) return;
      const hadLocal = ytext.length > 0 || fileOrder(doc).length > 0;

      // 2. One bounded attempt to reach the server so the first paint already knows new vs. existing.
      const outcome = await goOnline();
      if (disposed) return;

      if (outcome === "locked") {
        // Nothing is shown (or seeded) until the password is entered.
        setStatus("locked");
        return;
      }

      if (!hadLocal && outcome !== "existing") {
        // Brand-new document (created now, or server unreachable): seed it locally.
        ytext.insert(0, getSeedRef.current());
        ensureMainFile(doc);
      }
      setCreated(outcome === "new" || (!hadLocal && outcome === false) || hasSeen(code));
      markSeen(code);
      started = true;
      setSession({ doc, ytext, awareness, provider });
      setStatus(!outcome ? "disconnected" : provider.wsconnected ? "connected" : "connecting");
      if (!outcome) scheduleRetry();
    })();

    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(retryTimer);
      window.clearTimeout(typingTimer.current);
      window.removeEventListener("online", onBrowserOnline);
      doc.off("update", onUpdate);
      awareness.off("change", updatePeers);
      providerRef.current = null;
      provider.destroy();
      void local.destroy();
      doc.destroy();
    };
  }, [code, me, reload]);

  /** Password prompt: returns an error message, or null when unlocked. */
  const unlock = async (password: string): Promise<string | null> => {
    try {
      const token = await unlockRoom(code, password);
      storeToken(code, token);
      setReload((n) => n + 1);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Could not unlock the session.";
    }
  };

  /** After this device changed the password: adopt the new token and reconnect. */
  const adoptToken = (token: string | null) => {
    storeToken(code, token);
    const provider = providerRef.current;
    if (!provider) return;
    provider.disconnect();
    provider.connect();
  };

  return { session, status, error, peers, me, created, unlock, adoptToken };
}
