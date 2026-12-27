import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { IndexeddbPersistence } from "y-indexeddb";
import type { Awareness } from "y-protocols/awareness";
import type { AuthUser } from "@/lib/session";

export const CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,39}$/;
/** Paths that must never become sessions (old routes, assets, API). Keep in sync with the server. */
const RESERVED_CODES = new Set(["editor", "share", "api", "assets", "static", "home", "new", "admin", "privacy", "terms", "account"]);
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

/** API call carrying the login and room-access cookies (HttpOnly: this script never sees the tokens). */
const apiFetch = (path: string, init?: RequestInit) => fetch(apiUrl(path), { ...init, credentials: "include" });

const readError = async (response: Response, fallback: string) => {
  const data: unknown = await response.json().catch(() => null);
  return typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
    ? data.error
    : fallback;
};

export const normalizeCode = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "-");

export class RoomError extends Error {
  /** `reason` is the server's machine-readable `code`, when it sends one. */
  constructor(message: string, readonly status: number, readonly reason?: string) {
    super(message);
  }
}

export async function createRoom(code: string, markdown: string): Promise<void> {
  const response = await apiFetch("/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, markdown }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not start a session. Try again later."), response.status);
}

// Earlier versions kept access tokens where scripts could read them.
try {
  Object.keys(localStorage)
    .filter((key) => key.startsWith("markable:token:"))
    .forEach((key) => localStorage.removeItem(key));
} catch {
  // storage unavailable
}
const cookiesBlocked = "Your browser blocked the sign-in cookie. Update your browser or allow cookies for this site.";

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
  const response = await apiFetch(`/rooms/${encodeURIComponent(code)}`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new RoomError(await readError(response, "Could not reach the session service. Try again later."), response.status);
  return (await response.json()) as RoomInfo;
}

/** Trades the password for an access cookie. Throws RoomError (401 = wrong password). */
export async function unlockRoom(code: string, password: string): Promise<void> {
  const response = await apiFetch(`/rooms/${encodeURIComponent(code)}/unlock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not unlock the session."), response.status);
  if (!(await fetchRoomInfo(code))?.authorized) throw new RoomError(cookiesBlocked, 401);
}

export type RoomSettingsPatch = { ttlDays?: number; password?: string | null };
export type RoomSettingsResult = {
  ttlDays: number;
  expiresAt: string | null;
  owned: boolean;
  ownerHint?: string;
  protected: boolean;
};

export async function updateRoomSettings(code: string, patch: RoomSettingsPatch): Promise<RoomSettingsResult> {
  const response = await apiFetch(`/rooms/${encodeURIComponent(code)}/settings`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) {
    const body = (await response.clone().json().catch(() => null)) as { code?: string } | null;
    throw new RoomError(await readError(response, "Could not save the settings."), response.status, body?.code);
  }
  return (await response.json()) as RoomSettingsResult;
}

/** Trades a Google ID token for a Markable login cookie; returns the profile. */
export async function signInWithGoogle(credential: string): Promise<AuthUser> {
  const response = await apiFetch("/auth/google", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Google sign-in failed. Try again."), response.status);
  const { user } = (await response.json()) as { user: AuthUser };
  if (!(await apiFetch("/me")).ok) throw new RoomError(cookiesBlocked, 401);
  return user;
}

/** Revokes the login on the server (this device, or every device). Throws if the server did not confirm it. */
export async function signOutOnServer(everywhere: boolean): Promise<void> {
  const response = await apiFetch("/auth/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ everywhere }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Sign-out failed."), response.status);
}

export type AgentAccess = "none" | "read" | "write";
export type AgentKey = {
  id: string;
  label: string;
  sessions: { code: string; canWrite: boolean }[];
  createdAt: string;
  lastUsedAt: string | null;
  clientName: string | null;
};

/** Where AI apps connect (MCP over HTTP). */
export const mcpUrl = () => new URL(apiUrl("/mcp"), window.location.href).toString();

export async function fetchAgents(): Promise<{ agents: AgentKey[]; max: number }> {
  const response = await apiFetch("/me/agents");
  if (!response.ok) throw new RoomError(await readError(response, "Could not load your AI keys."), response.status);
  return (await response.json()) as { agents: AgentKey[]; max: number };
}

/** The token is returned only here: show it once, never store it. */
export async function createAgent(label: string): Promise<{ token: string }> {
  const response = await apiFetch("/me/agents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not create the key."), response.status);
  return (await response.json()) as { token: string };
}

export async function setAgentAccess(id: string, code: string, access: AgentAccess): Promise<void> {
  const response = await apiFetch(`/me/agents/${encodeURIComponent(id)}/sessions/${encodeURIComponent(code)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ access }),
  });
  if (!response.ok) throw new RoomError(await readError(response, "Could not change the access."), response.status);
}

export async function removeAgent(id: string): Promise<void> {
  const response = await apiFetch(`/me/agents/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) throw new RoomError(await readError(response, "Could not remove the key."), response.status);
}

export type DashboardData = {
  user: AuthUser;
  maxRooms: number;
  rooms: { code: string; createdAt: string; updatedAt: string; protected: boolean }[];
};

/** The signed-in user's permanent sessions. Throws RoomError (401 = login expired). */
export async function fetchDashboard(): Promise<DashboardData> {
  const response = await apiFetch("/me");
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

/** Names come from other browsers: letters (with their vowel marks), numbers and simple punctuation only. */
const cleanName = (name: string) => name.replace(/[^\p{L}\p{M}\p{N} _.'-]/gu, "").trim().slice(0, 40);

const presence = (name: string, color: string) => ({ name, color, colorLight: `${color}33` });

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

/** Which AI a member is (self-reported by its client); absent for people. */
export type AgentKind = "claude" | "openai" | "other";
export type Peer = { clientId: number; name: string; color: string; typing: boolean; agent?: AgentKind };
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
 * `signedInName` replaces the random guest name that others see.
 */
export function useRoom(code: string, getSeed: () => string, signedInName?: string) {
  const [session, setSession] = useState<RoomSession | null>(null);
  const [status, setStatus] = useState<RoomStatus>("loading");
  const [created, setCreated] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [peers, setPeers] = useState<Peer[]>([]);
  const [guest] = useState(loadIdentity);
  const myName = cleanName(signedInName ?? "") || guest.name;
  const myNameRef = useRef(myName);
  myNameRef.current = myName;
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
    const awareness = provider.awareness;
    awareness.setLocalStateField("user", presence(myNameRef.current, guest.color));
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
        const name = (typeof user.name === "string" ? cleanName(user.name) : "") || "Guest";
        const color = typeof user.color === "string" && /^#[0-9a-f]{6}$/i.test(user.color) ? user.color : "#888888";
        state.user = presence(name, color);
        const agent = state.agent === "claude" || state.agent === "openai" || state.agent === "other" ? state.agent : undefined;
        next.push({ clientId, name, color, typing: state.typing === true, agent });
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
          return "locked";
        }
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
        // Password set or changed. If this device already holds the new cookie, reconnect; otherwise ask again.
        provider.disconnect();
        // Brief grace period: the device that changed the password receives its cookie a moment later.
        window.setTimeout(async () => {
          if (disposed) return;
          const info = await fetchRoomInfo(code, controller.signal).catch(() => null);
          if (disposed) return;
          if (info?.authorized) {
            if (!provider.wsconnected) provider.connect();
          } else {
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
  }, [code, guest, reload]);

  // Signing in or out renames this person for everyone, without reconnecting.
  useEffect(() => {
    session?.awareness.setLocalStateField("user", presence(myName, guest.color));
  }, [session, myName, guest]);

  /** Password prompt: returns an error message, or null when unlocked. */
  const unlock = async (password: string): Promise<string | null> => {
    try {
      await unlockRoom(code, password);
      setReload((n) => n + 1);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Could not unlock the session.";
    }
  };

  /** After this device changed the password (it now holds the new cookie): reconnect. */
  const reconnect = () => {
    const provider = providerRef.current;
    if (!provider) return;
    provider.disconnect();
    provider.connect();
  };

  return { session, status, error, peers, me: { name: myName, color: guest.color }, created, unlock, reconnect };
}
