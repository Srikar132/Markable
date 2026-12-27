import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import express, { type ErrorRequestHandler } from "express";
import { Binary, MongoClient, MongoServerError } from "mongodb";
import { WebSocket, WebSocketServer } from "ws";
import * as Y from "yjs";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { registerAgents, type AgentDocument } from "./agents.js";

/** One live document, stored as a Yjs state under a user-chosen code. */
interface RoomDocument {
  _id: string;
  state: Binary;
  createdAt: Date;
  updatedAt: Date;
  /** The room is deleted at this time; every activity pushes it `ttlDays` into the future. */
  expiresAt: Date;
  /** Days of inactivity before deletion: 1, 2 or 3 (missing = 1). 0 = never expires (needs a Google owner). */
  ttlDays?: number;
  /** Google account (`sub`) that owns the room. Set when "never expires" is enabled; only the owner may change settings. */
  ownerSub?: string;
  ownerEmail?: string;
  /** "salt:hash" (scrypt, hex). Missing = no password. */
  passwordHash?: string;
}

const app = express();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
  throw new Error("MONGODB_URI must be set.");
}
const dayMs = 24 * 60 * 60 * 1000;
const allowedTtlDays = [0, 1, 2, 3]; // 0 = never (owner signed in with Google)
const neverExpiresAt = new Date("9999-12-31T00:00:00Z");
const expiryFor = (ttlDays: number) => (ttlDays === 0 ? neverExpiresAt : new Date(Date.now() + ttlDays * dayMs));
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const maxNeverRoomsPerOwner = 10;
const mongo = new MongoClient(mongoUri);
const rooms = mongo.db(process.env.MONGODB_DB ?? "markable").collection<RoomDocument>("rooms");
const allowedOrigins = new Set(
  (process.env.WEB_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const maxMarkdownBytes = 200 * 1024;
const maxDocChars = 400_000; // live edits past this size are refused (connection closed)
const maxConnectionsPerRoom = 50;
const maxConnections = 500;
const codePattern = /^[a-z0-9][a-z0-9_-]{2,39}$/;
// Codes that would collide with site paths (keep in sync with src/lib/room.ts).
const reservedCodes = new Set(["editor", "share", "api", "assets", "static", "home", "new", "admin", "privacy", "terms", "account"]);
const validCode = (code: string) => codePattern.test(code) && !reservedCodes.has(code);
const TEXT_NAME = "md";

const messageSync = 0;
const messageAwareness = 1;

app.disable("x-powered-by");
app.set("trust proxy", "loopback");
app.use((request, response, next) => {
  // JSON only: nothing here should ever be rendered, framed, sniffed or cached.
  response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Cache-Control", "no-store");
  const origin = request.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    response.status(403).json({ error: "This website is not allowed to use the share service." });
    return;
  }

  if (origin) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Credentials", "true"); // the login and room cookies
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (request.method === "OPTIONS") {
    response.sendStatus(204);
    return;
  }

  next();
});
app.use(express.json({ limit: "256kb" }));

// ───────────────────────── Cookies ─────────────────────────
// HttpOnly, so scripts never see the tokens. The website and this API are different sites, hence SameSite=None, and
// Partitioned so the cookie still works where third-party cookies are blocked (it only exists under our website).
// CSRF: browsers send Origin on every cross-origin write and WebSocket, and foreign origins are refused above.

const sessionCookie = "__Host-mk_session";
const roomCookie = (code: string) => `__Host-mk_room_${code}`;

const readCookie = (header: string | undefined, name: string) => {
  for (const part of header?.split(";") ?? []) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
};

/** Sets a cookie for `maxAgeSeconds`; 0 deletes it. Values are our own tokens (no characters that need encoding). */
const setCookie = (response: express.Response, name: string, value: string, maxAgeSeconds: number) => {
  response.append("Set-Cookie", `${name}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`);
};

// ───────────────────────── Passwords ─────────────────────────

const scryptAsync = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, (error, key) => (error ? reject(error) : resolve(key)));
  });

const hashPassword = async (password: string) => {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(password, salt)).toString("hex")}`;
};

const verifyPassword = async (password: string, stored: string) => {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const roomTokenDays = 30;

/** Access token for a protected room, "<expiry>.<HMAC>": keyed by the stored hash, so it also dies when the password changes. */
const tokenFor = (code: string, passwordHash: string, expires = Date.now() + roomTokenDays * 24 * 60 * 60 * 1000) =>
  `${expires}.${createHmac("sha256", passwordHash).update(`room:${code}:${expires}`).digest("hex")}`;

const tokenValid = (code: string, passwordHash: string | undefined, token: unknown) => {
  if (!passwordHash) return true;
  if (typeof token !== "string") return false;
  const expires = Number(token.split(".", 1)[0]);
  if (!Number.isSafeInteger(expires) || expires <= Date.now()) return false;
  const expected = Buffer.from(tokenFor(code, passwordHash, expires));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
};

// ───────────────────────── Google sign-in (ID token verified with Google) ─────────────────────────

interface GoogleIdentity {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

/** Verifies a Google Identity Services ID token. Null when invalid; throws when sign-in is not configured. */
const verifyGoogleCredential = async (credential: unknown): Promise<GoogleIdentity | null> => {
  if (!googleClientId) throw new Error("google-not-configured");
  if (typeof credential !== "string" || credential.length < 20 || credential.length > 4096) return null;
  const result = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!result?.ok) return null;
  const info = (await result.json().catch(() => null)) as Record<string, unknown> | null;
  if (!info) return null;
  const issuerOk = info.iss === "accounts.google.com" || info.iss === "https://accounts.google.com";
  const verified = info.email_verified === true || info.email_verified === "true";
  const unexpired = Number(info.exp) * 1000 > Date.now();
  if (info.aud !== googleClientId || !issuerOk || !verified || !unexpired) return null;
  if (typeof info.sub !== "string" || typeof info.email !== "string") return null;
  return {
    sub: info.sub,
    email: info.email,
    name: typeof info.name === "string" ? info.name.slice(0, 100) : undefined,
    picture: typeof info.picture === "string" && info.picture.startsWith("https://") ? info.picture : undefined,
  };
};

// ───────────────────────── Login sessions (stored server-side, revocable) ─────────────────────────

interface SessionDocument {
  _id: string; // SHA-256 of the token: a database leak does not reveal usable tokens
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  createdAt: Date;
  expiresAt: Date;
}

const sessionDays = 14;
const maxSessionsPerUser = 20;
const sessions = mongo.db(process.env.MONGODB_DB ?? "markable").collection<SessionDocument>("sessions");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Creates a login session and returns the secret token (shown once, only its hash is stored). */
const createSession = async (identity: GoogleIdentity) => {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await sessions.insertOne({
    _id: hashToken(token),
    sub: identity.sub,
    email: identity.email,
    name: identity.name,
    picture: identity.picture,
    createdAt: now,
    expiresAt: new Date(now.getTime() + sessionDays * dayMs),
  });
  // Keep only the newest few per account.
  const stale = await sessions
    .find({ sub: identity.sub }, { projection: { _id: 1 } })
    .sort({ createdAt: -1 })
    .skip(maxSessionsPerUser)
    .toArray();
  if (stale.length) await sessions.deleteMany({ _id: { $in: stale.map((item) => item._id) } });
  return token;
};

/** Identity behind a session token (the session cookie), or null when missing, revoked or expired. */
const readSession = async (token: string | undefined): Promise<GoogleIdentity | null> => {
  if (!token || token.length > 200) return null;
  const found = await sessions.findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } });
  return found ? { sub: found.sub, email: found.email, name: found.name, picture: found.picture } : null;
};

const maskEmail = (email: string | undefined) => {
  if (!email) return undefined;
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(name.length - 2, 6)))}@${domain}`;
};

const maxPasswordLength = 100;
const minPasswordLength = 8;

// ───────────────────────── Room registry (in memory, backed by MongoDB) ─────────────────────────

interface Room {
  code: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, Set<number>>;
  ttlDays: number;
  passwordHash: string | undefined;
  saveTimer: NodeJS.Timeout | null;
  closeTimer: NodeJS.Timeout | null;
  /** Server-side work (AI calls) using the room without a WebSocket; it is not unloaded meanwhile. */
  holds: number;
  /** Encoded state size: exact after load/persist, plus the real size of every update applied since. */
  bytes: number;
}

const normalizeTtl = (value: unknown) => (typeof value === "number" && allowedTtlDays.includes(value) ? value : 1);

const liveRooms = new Map<string, Room>();
const loading = new Map<string, Promise<Room | null>>();

const totalChars = (doc: Y.Doc) => {
  let total = 0;
  doc.share.forEach((type) => {
    total += type._length;
  });
  return total;
};

// Encoded document size (all files, names, tombstones). Large messages are refused once the document would pass
// the soft cap; small ones (typing, deletions) keep working up to the hard cap, so people can still delete.
const softStateBytes = 4 * 1024 * 1024;
const hardStateBytes = 5 * 1024 * 1024;
const maxStoredBytes = 12 * 1024 * 1024; // MongoDB documents are limited to 16 MB
const smallMessageBytes = 1024;
const maxStep1PerConnection = 5;
const maxAwarenessBytes = 8 * 1024;

const persist = async (room: Room) => {
  if (room.saveTimer) {
    clearTimeout(room.saveTimer);
    room.saveTimer = null;
  }
  const state = Buffer.from(Y.encodeStateAsUpdate(room.doc));
  room.bytes = state.byteLength;
  if (state.byteLength > maxStoredBytes) {
    // Unreachable in practice (growth is refused up front). Keep the last good copy in MongoDB.
    console.error(`Room ${room.code} state is ${state.byteLength} bytes; not overwriting the stored copy.`);
    return;
  }
  await rooms.updateOne(
    { _id: room.code },
    { $set: { state: new Binary(state), updatedAt: new Date(), expiresAt: expiryFor(room.ttlDays) } },
  );
};

const schedulePersist = (room: Room) => {
  if (room.saveTimer) return;
  room.saveTimer = setTimeout(() => {
    persist(room).catch((error) => console.error("Persisting room failed:", error));
  }, 2000);
};

const maxBufferedBytes = 8 * 1024 * 1024;

const send = (ws: WebSocket, message: Uint8Array) => {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > maxBufferedBytes) {
    ws.close(1013, "Too slow");
    return;
  }
  ws.send(message, (error) => {
    if (error) ws.close();
  });
};

const hydrate = (code: string, state: Uint8Array, meta: Pick<Room, "ttlDays" | "passwordHash">): Room => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null); // the server itself is not a participant
  const room: Room = {
    code,
    doc,
    awareness,
    conns: new Map(),
    ttlDays: meta.ttlDays,
    passwordHash: meta.passwordHash,
    saveTimer: null,
    closeTimer: null,
    holds: 0,
    bytes: state.byteLength,
  };

  doc.on("update", (update: Uint8Array) => {
    room.bytes += update.byteLength;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, messageSync);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);
    room.conns.forEach((_ids, conn) => send(conn, message));
    schedulePersist(room);
  });

  awareness.on(
    "update",
    ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin instanceof WebSocket) {
        const owned = room.conns.get(origin);
        if (owned) {
          added.forEach((id) => owned.add(id));
          removed.forEach((id) => owned.delete(id));
        }
      }
      const changed = added.concat(updated, removed);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, messageAwareness);
      encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
      const message = encoding.toUint8Array(encoder);
      room.conns.forEach((_ids, conn) => send(conn, message));
    },
  );

  liveRooms.set(code, room);
  return room;
};

/** Returns the live room, loading it from MongoDB if needed. Null when the code does not exist (or expired). */
const getRoom = (code: string): Promise<Room | null> => {
  const live = liveRooms.get(code);
  if (live) return Promise.resolve(live);
  const pending = loading.get(code);
  if (pending) return pending;

  const promise = (async () => {
    const stored = await rooms.findOne({ _id: code, expiresAt: { $gt: new Date() } });
    if (!stored) return null;
    return (
      liveRooms.get(code) ??
      hydrate(code, stored.state.buffer, { ttlDays: normalizeTtl(stored.ttlDays), passwordHash: stored.passwordHash })
    );
  })().finally(() => loading.delete(code));
  loading.set(code, promise);
  return promise;
};

const inUse = (room: Room) => room.conns.size > 0 || room.holds > 0;

const releaseIfEmpty = (room: Room) => {
  if (inUse(room) || room.closeTimer) return;
  // Keep an idle room in memory briefly so quick reconnects are instant.
  room.closeTimer = setTimeout(() => {
    room.closeTimer = null;
    if (inUse(room)) return;
    persist(room)
      .catch((error) => console.error("Persisting room failed:", error))
      .finally(() => {
        // Someone may have come and gone during the save: then a newer timer owns the room.
        if (!inUse(room) && !room.closeTimer && liveRooms.get(room.code) === room) {
          liveRooms.delete(room.code);
          room.awareness.destroy();
          room.doc.destroy();
        }
      });
  }, 30_000);
};

/** Loads a room and keeps it in memory until `done` is called. Null when it does not exist. */
const holdRoom = async (code: string) => {
  let room = await getRoom(code);
  // It can be unloaded between loading and this line running; then load it again.
  while (room && liveRooms.get(code) !== room) room = await getRoom(code);
  if (!room) return null;
  const held = room;
  held.holds += 1;
  return {
    room: held,
    done: () => {
      held.holds -= 1;
      releaseIfEmpty(held);
    },
  };
};

// ───────────────────────── REST: create / check a code ─────────────────────────

const createLog = new Map<string, number[]>();
const rateLimited = (ip: string) => {
  const now = Date.now();
  const recent = (createLog.get(ip) ?? []).filter((time) => now - time < 60 * 60 * 1000);
  recent.push(now);
  createLog.set(ip, recent);
  return recent.length > 30;
};
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of createLog) {
    if (times.every((time) => now - time >= 60 * 60 * 1000)) createLog.delete(ip);
  }
}, 10 * 60 * 1000).unref();

// Failed lookups (unknown codes) are limited per IP so codes can't be enumerated.
const missLog = new Map<string, number[]>();
const missWindowMs = 10 * 60 * 1000;
const maxMisses = 30;
const tooManyMisses = (ip: string) => {
  const now = Date.now();
  return (missLog.get(ip) ?? []).filter((time) => now - time < missWindowMs).length >= maxMisses;
};
const recordMiss = (ip: string) => {
  const now = Date.now();
  const recent = (missLog.get(ip) ?? []).filter((time) => now - time < missWindowMs);
  recent.push(now);
  missLog.set(ip, recent);
  return now;
};
/**
 * Counts an attempt as failed BEFORE any await, so parallel requests cannot all pass the limit check.
 * Returns null when the IP is over the limit; otherwise call the result when the attempt turns out fine.
 */
const takeAttempt = (ip: string) => {
  if (tooManyMisses(ip)) return null;
  const time = recordMiss(ip);
  return () => {
    const times = missLog.get(ip);
    const index = times?.indexOf(time) ?? -1;
    if (times && index >= 0) times.splice(index, 1);
  };
};
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of missLog) {
    if (times.every((time) => now - time >= missWindowMs)) missLog.delete(ip);
  }
}, missWindowMs).unref();
const upgradeIp = (request: IncomingMessage) => {
  const forwarded = request.headers["x-forwarded-for"];
  const chain = (Array.isArray(forwarded) ? forwarded.join(",") : (forwarded ?? ""))
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const remote = request.socket.remoteAddress ?? "unknown";
  // Only trust the header when the peer is our local reverse proxy, and then only the LAST entry:
  // that is the address the proxy itself saw. Earlier entries are client-supplied and spoofable.
  return chain.length > 0 && /^(127\.|::1$|::ffff:127\.)/.test(remote) ? chain[chain.length - 1] : remote;
};

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

/** The stored room, if it exists and has not expired. */
const findRoom = (code: string) => rooms.findOne({ _id: code, expiresAt: { $gt: new Date() } });

app.get("/api/rooms/:code", async (request, response) => {
  const refund = takeAttempt(request.ip ?? "unknown");
  if (!refund) {
    response.status(429).json({ error: "Too many unknown codes tried. Wait a few minutes." });
    return;
  }
  const code = request.params.code.toLowerCase();
  const stored = validCode(code) ? await findRoom(code) : null;
  if (stored) refund();
  if (!stored) {
    response.status(404).json({ error: "Session not found." });
    return;
  }
  const live = liveRooms.get(code);
  const passwordHash = live ? live.passwordHash : stored.passwordHash;
  const ttlDays = live ? live.ttlDays : normalizeTtl(stored.ttlDays);
  const authorized = tokenValid(code, passwordHash, readCookie(request.headers.cookie, roomCookie(code)));
  const viewer = await readSession(readCookie(request.headers.cookie, sessionCookie));
  response.json({
    code,
    protected: Boolean(passwordHash),
    authorized,
    ...(authorized
      ? {
          ttlDays,
          expiresAt: ttlDays === 0 ? null : stored.expiresAt.toISOString(),
          // Only the fact that it is owned: the owner's address is never shown to visitors.
          owned: Boolean(stored.ownerSub),
          isOwner: Boolean(stored.ownerSub && viewer?.sub === stored.ownerSub),
        }
      : {}),
  });
});

// Exchange the room password for an access cookie (rate limited like unknown-code lookups).
app.post("/api/rooms/:code/unlock", async (request, response) => {
  const refund = takeAttempt(request.ip ?? "unknown");
  if (!refund) {
    response.status(429).json({ error: "Too many attempts. Wait a few minutes." });
    return;
  }
  const code = request.params.code.toLowerCase();
  const password: unknown = request.body?.password;
  const stored = validCode(code) ? await findRoom(code) : null;
  if (!stored) {
    response.status(404).json({ error: "Session not found." });
    return;
  }
  const passwordHash = liveRooms.get(code)?.passwordHash ?? stored.passwordHash;
  if (!passwordHash) {
    refund();
    response.json({ ok: true });
    return;
  }
  if (typeof password !== "string" || password.length > maxPasswordLength || !(await verifyPassword(password, passwordHash))) {
    response.status(401).json({ error: "Wrong password." });
    return;
  }
  refund();
  setCookie(response, roomCookie(code), tokenFor(code, passwordHash), roomTokenDays * 86400);
  response.json({ ok: true });
});

// Change the expiry window and/or the password. Needs access to the room (token when it is protected).
app.patch("/api/rooms/:code/settings", async (request, response) => {
  const ip = request.ip ?? "unknown";
  if (tooManyMisses(ip)) {
    response.status(429).json({ error: "Too many attempts. Wait a few minutes." });
    return;
  }
  const code = request.params.code.toLowerCase();
  const refund = takeAttempt(ip);
  if (!refund) {
    response.status(429).json({ error: "Too many attempts. Wait a few minutes." });
    return;
  }
  const stored = validCode(code) ? await findRoom(code) : null;
  if (!stored) {
    response.status(404).json({ error: "Session not found." });
    return;
  }
  refund();
  const live = liveRooms.get(code);
  const currentHash = live ? live.passwordHash : stored.passwordHash;
  const session = await readSession(readCookie(request.headers.cookie, sessionCookie));
  const isOwner = Boolean(session && stored.ownerSub && session.sub === stored.ownerSub);
  // The owner manages their room from the dashboard without needing its password.
  if (!isOwner && !tokenValid(code, currentHash, readCookie(request.headers.cookie, roomCookie(code)))) {
    recordMiss(ip);
    response.status(401).json({ error: "Password required." });
    return;
  }
  const body: unknown = request.body;
  const ttlInput = typeof body === "object" && body !== null && "ttlDays" in body ? body.ttlDays : undefined;
  const passwordInput = typeof body === "object" && body !== null && "password" in body ? body.password : undefined;
  if (ttlInput !== undefined && !(typeof ttlInput === "number" && allowedTtlDays.includes(ttlInput))) {
    response.status(400).json({ error: "Expiry must be never, or 1, 2 or 3 days." });
    return;
  }
  if (
    passwordInput !== undefined &&
    passwordInput !== null &&
    (typeof passwordInput !== "string" || passwordInput.length < minPasswordLength || passwordInput.length > maxPasswordLength)
  ) {
    response.status(400).json({ error: `Password must be ${minPasswordLength}–${maxPasswordLength} characters.` });
    return;
  }
  if (passwordInput !== undefined && rateLimited(ip)) {
    response.status(429).json({ error: "Too many changes. Try again later." });
    return;
  }

  // "Never expires" needs a Google account; once a room has an owner, only that account may change its settings.
  const credential = typeof body === "object" && body !== null && "credential" in body ? body.credential : undefined;
  let identity: GoogleIdentity | null = session;
  if (stored.ownerSub || ttlInput === 0) {
    try {
      identity ??= await verifyGoogleCredential(credential);
    } catch {
      response.status(503).json({ error: "Google sign-in is not configured on the server." });
      return;
    }
    if (!identity) {
      recordMiss(ip);
      response.status(401).json({ error: "Sign in with Google to change this setting.", code: "google_required" });
      return;
    }
    if (stored.ownerSub && identity.sub !== stored.ownerSub) {
      response.status(403).json({ error: "Only the account that made this session permanent can change its settings." });
      return;
    }
    if (!stored.ownerSub && (await rooms.countDocuments({ ownerSub: identity.sub })) >= maxNeverRoomsPerOwner) {
      response.status(409).json({ error: `One account can keep up to ${maxNeverRoomsPerOwner} sessions forever.` });
      return;
    }
  }

  const set: Partial<RoomDocument> = {};
  const unset: Record<string, ""> = {};
  const ttlDays = typeof ttlInput === "number" ? ttlInput : live ? live.ttlDays : normalizeTtl(stored.ttlDays);
  set.ttlDays = ttlDays;
  set.expiresAt = expiryFor(ttlDays);
  set.updatedAt = new Date();
  let ownerSub = stored.ownerSub;
  let ownerEmail = stored.ownerEmail;
  if (ttlDays === 0 && identity && !stored.ownerSub) {
    ownerSub = set.ownerSub = identity.sub;
    ownerEmail = set.ownerEmail = identity.email;
  } else if (ttlDays !== 0 && stored.ownerSub) {
    // Back to a normal expiry: the room is no longer permanent, so the owner lock is released.
    ownerSub = ownerEmail = undefined;
    unset.ownerSub = "";
    unset.ownerEmail = "";
  }
  let passwordHash = currentHash;
  if (typeof passwordInput === "string") {
    passwordHash = await hashPassword(passwordInput);
    set.passwordHash = passwordHash;
  } else if (passwordInput === null) {
    passwordHash = undefined;
    unset.passwordHash = "";
  }
  // Write only if ownership is still what was checked above (two requests racing to claim or release the room).
  const written = await rooms.updateOne(
    { _id: code, ownerSub: stored.ownerSub ?? { $exists: false } },
    Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set },
  );
  if (written.matchedCount === 0) {
    response.status(409).json({ error: "This session's owner changed while saving. Reload and try again." });
    return;
  }

  // AI connections belong to a permanent room and its owner: they end with it.
  if (stored.ownerSub && !ownerSub) await aiAccess.dropRoom(code);

  // A room may have been loaded from MongoDB while we were hashing/writing, from data older than this change:
  // wait for any load in flight, then apply the change to whatever is live now.
  await loading.get(code)?.catch(() => null);
  const current = liveRooms.get(code);
  if (current) {
    current.ttlDays = ttlDays;
    if (passwordInput !== undefined) {
      current.passwordHash = passwordHash;
      // Old tokens are void now: everyone connected has to come back in with the new password.
      current.conns.forEach((_ids, conn) => conn.close(4401, "Password changed"));
    }
  }
  if (passwordInput !== undefined) {
    const value = passwordHash ? tokenFor(code, passwordHash) : "";
    setCookie(response, roomCookie(code), value, passwordHash ? roomTokenDays * 86400 : 0);
  }
  response.json({
    ttlDays,
    expiresAt: ttlDays === 0 ? null : set.expiresAt.toISOString(),
    owned: Boolean(ownerSub),
    ownerHint: maskEmail(ownerEmail),
    protected: Boolean(passwordHash),
  });
});

// Sign in: trade a Google ID token for a Markable session cookie (14 days) and the profile to show.
app.post("/api/auth/google", async (request, response) => {
  const refund = takeAttempt(request.ip ?? "unknown");
  if (!refund) {
    response.status(429).json({ error: "Too many attempts. Wait a few minutes." });
    return;
  }
  let identity: GoogleIdentity | null;
  try {
    identity = await verifyGoogleCredential(request.body?.credential);
  } catch {
    response.status(503).json({ error: "Google sign-in is not configured on the server." });
    return;
  }
  if (!identity) {
    response.status(401).json({ error: "Google sign-in failed. Try again." });
    return;
  }
  refund();
  setCookie(response, sessionCookie, await createSession(identity), sessionDays * 86400);
  response.json({
    user: { email: identity.email, name: identity.name ?? identity.email, picture: identity.picture ?? null },
  });
});

// Sign out: revoke this login (or every login of the account) on the server.
app.post("/api/auth/logout", async (request, response) => {
  const token = readCookie(request.headers.cookie, sessionCookie);
  // The cookie is cleared only once the database has dropped the login, so a failed request can be retried.
  if (request.body?.everywhere === true) {
    const session = await readSession(token);
    if (!session) {
      setCookie(response, sessionCookie, "", 0);
      response.status(401).json({ error: "Sign in again to sign out of all devices." });
      return;
    }
    // AI keys are another way into the account's sessions, so "everywhere" ends them too (before the logins,
    // so that a failure here can still be retried).
    await aiAccess.revokeAll(session.sub);
    await sessions.deleteMany({ sub: session.sub });
  } else if (token) {
    await sessions.deleteOne({ _id: hashToken(token) });
  }
  setCookie(response, sessionCookie, "", 0);
  response.json({ ok: true });
});

// Dashboard data: the signed-in user's permanent rooms.
app.get("/api/me", async (request, response) => {
  const session = await readSession(readCookie(request.headers.cookie, sessionCookie));
  if (!session) {
    response.status(401).json({ error: "Signed out." });
    return;
  }
  const owned = await rooms
    .find({ ownerSub: session.sub, expiresAt: { $gt: new Date() } }, { projection: { state: 0 } })
    .sort({ updatedAt: -1 })
    .limit(maxNeverRoomsPerOwner * 5)
    .toArray();
  response.json({
    user: { email: session.email, name: session.name ?? session.email, picture: session.picture ?? null },
    maxRooms: maxNeverRoomsPerOwner,
    rooms: owned.map((room) => ({
      code: room._id,
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
      protected: Boolean(room.passwordHash),
    })),
  });
});

// AI assistants over MCP, for permanent rooms only.
const agentConnections = mongo.db(process.env.MONGODB_DB ?? "markable").collection<AgentDocument>("agents");
const aiAccess = registerAgents<Room>(app, {
  agents: agentConnections,
  viewer: (request) => readSession(readCookie(request.headers.cookie, sessionCookie)),
  ownsRoom: async (code, sub) => validCode(code) && Boolean(await rooms.findOne({ _id: code, ownerSub: sub }, { projection: { _id: 1 } })),
  holdRoom,
  liveRoom: (code) => liveRooms.get(code),
  persist,
  takeAttempt,
  limits: { chars: maxDocChars, bytes: softStateBytes },
});

app.post("/api/rooms", async (request, response) => {
  const code: unknown = typeof request.body?.code === "string" ? request.body.code.trim().toLowerCase() : undefined;
  const markdown: unknown = request.body?.markdown ?? "";
  if (typeof code !== "string" || !validCode(code)) {
    response
      .status(400)
      .json({ error: "Use 3–40 characters: letters, numbers, dashes or underscores. No spaces." });
    return;
  }
  if (typeof markdown !== "string") {
    response.status(400).json({ error: "Markdown must be text." });
    return;
  }
  if (Buffer.byteLength(markdown, "utf8") > maxMarkdownBytes) {
    response.status(413).json({ error: "Markdown must be 200 KB or smaller." });
    return;
  }
  if (rateLimited(request.ip ?? "unknown")) {
    response.status(429).json({ error: "Too many sessions created. Try again later." });
    return;
  }

  // A code whose session expired but was not yet swept by the TTL monitor is free again.
  await rooms.deleteOne({ _id: code, expiresAt: { $lte: new Date() } });
  if (liveRooms.has(code)) {
    response.status(409).json({ error: "That code is already taken. Pick another." });
    return;
  }

  const doc = new Y.Doc();
  doc.getText(TEXT_NAME).insert(0, markdown);
  const now = new Date();
  try {
    await rooms.insertOne({
      _id: code,
      state: new Binary(Buffer.from(Y.encodeStateAsUpdate(doc))),
      createdAt: now,
      updatedAt: now,
      expiresAt: expiryFor(1),
      ttlDays: 1,
    });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      response.status(409).json({ error: "That code is already taken. Pick another." });
      return;
    }
    throw error;
  } finally {
    doc.destroy();
  }
  response.status(201).json({ code });
});

app.use((_request, response) => {
  response.status(404).json({ error: "Not found." });
});

const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  void _next;
  if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
    response.status(413).json({ error: "Request body must be 256 KB or smaller." });
    return;
  }
  if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed") {
    response.status(400).json({ error: "Request body must be valid JSON." });
    return;
  }

  console.error("Share API request failed:", error);
  response.status(500).json({ error: "Internal server error." });
};
app.use(handleError);

// ───────────────────────── WebSocket: /api/ws/:code ─────────────────────────

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

await mongo.connect();
await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
await sessions.createIndex({ sub: 1 });
await agentConnections.createIndex({ ownerSub: 1 });
await agentConnections.createIndex({ "grants.room": 1 });
await agentConnections.createIndex({ id: 1 });
// Expiry is per room (`expiresAt`). Rooms from before that field existed get 24h after their last activity.
await rooms.updateMany({ expiresAt: { $exists: false } }, [
  { $set: { expiresAt: { $dateAdd: { startDate: "$updatedAt", unit: "day", amount: 1 } } } },
]);
await rooms.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
await rooms.dropIndex("updatedAt_1").catch(() => undefined); // the old fixed 24h sweep would delete 2-3 day rooms

const server = app.listen(port, host, () => {
  console.log(`Markable API listening on http://${host}:${port}`);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
let totalConnections = 0;

const reject = (socket: Duplex, status: string) => {
  socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
};

server.on("upgrade", (request: IncomingMessage, socket: Duplex, head: Buffer) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const match = /^\/api\/ws\/([^/]+)$/.exec(url.pathname);
  if (!match) {
    reject(socket, "404 Not Found");
    return;
  }
  const origin = request.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    reject(socket, "403 Forbidden");
    return;
  }
  if (totalConnections >= maxConnections) {
    reject(socket, "503 Service Unavailable");
    return;
  }
  const ip = upgradeIp(request);
  if (tooManyMisses(ip)) {
    reject(socket, "429 Too Many Requests");
    return;
  }
  let code: string;
  try {
    code = decodeURIComponent(match[1]).toLowerCase();
  } catch {
    reject(socket, "400 Bad Request");
    return;
  }
  const roomToken = readCookie(request.headers.cookie, roomCookie(code));
  wss.handleUpgrade(request, socket, head, (ws) => {
    void connect(ws, code, ip, roomToken);
  });
});

const connect = async (ws: WebSocket, code: string, ip: string, roomToken: string | undefined) => {
  totalConnections += 1;
  ws.on("close", () => {
    totalConnections -= 1;
  });
  ws.binaryType = "arraybuffer";

  // Queue messages that arrive while the room loads from MongoDB.
  const queued: ArrayBuffer[] = [];
  let handler: ((data: ArrayBuffer) => void) | null = null;
  ws.on("message", (data: ArrayBuffer) => {
    if (handler) handler(data);
    else if (queued.length < 20) queued.push(data);
  });

  const refund = takeAttempt(ip);
  if (!refund) {
    ws.close(1013, "Too many unknown codes");
    return;
  }
  let room: Room | null = null;
  try {
    room = validCode(code) ? await getRoom(code) : null;
  } catch (error) {
    refund();
    console.error("Loading room failed:", error);
    ws.close(1011, "Server error");
    return;
  }
  if (!room) {
    ws.close(4404, "Session not found");
    return;
  }
  refund();
  // Protected room: without a valid access cookie the socket gets nothing and never joins.
  if (!tokenValid(code, room.passwordHash, roomToken)) {
    ws.close(4401, "Password required");
    return;
  }
  if (room.conns.size >= maxConnectionsPerRoom) {
    ws.close(4429, "Session is full");
    return;
  }
  const live = room;
  if (live.closeTimer) {
    clearTimeout(live.closeTimer);
    live.closeTimer = null;
  }
  live.conns.set(ws, new Set());
  void rooms
    .updateOne({ _id: live.code }, { $set: { updatedAt: new Date(), expiresAt: expiryFor(live.ttlDays) } })
    .catch(() => undefined);

  let step1Count = 0;
  handler = (data) => {
    try {
      const decoder = decoding.createDecoder(new Uint8Array(data));
      const type = decoding.readVarUint(decoder);
      if (type === messageSync) {
        // Sync step 1 is a read-only request ("what do you have?"): always allowed. Everything else can grow the
        // document, so refuse it BEFORE applying when it would pass the caps. The size estimate only grows
        // by real applied updates, so no-op frames cannot inflate it.
        const peek = decoding.createDecoder(new Uint8Array(data));
        decoding.readVarUint(peek);
        if (decoding.readVarUint(peek) === syncProtocol.messageYjsSyncStep1) {
          // Each step 1 makes the server compute and send a diff, so a connection only gets a few (normal
          // clients send exactly one, right after connecting).
          step1Count += 1;
          if (step1Count > maxStep1PerConnection) {
            ws.close(1008, "Too many sync requests");
            return;
          }
        } else {
          const size = data.byteLength;
          const small = size < smallMessageBytes;
          const overChars = totalChars(live.doc) + size > maxDocChars && !(small && totalChars(live.doc) <= maxDocChars * 1.05);
          const overBytes = small ? live.bytes > hardStateBytes : live.bytes + size > softStateBytes;
          if (overChars || overBytes) {
            ws.close(1009, "Document too large");
            return;
          }
        }
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, messageSync);
        syncProtocol.readSyncMessage(decoder, encoder, live.doc, ws);
        // Updates whose dependencies we don't have are buffered by Yjs without being applied (so they never
        // show up in the size estimate). Drop them and make the client resync from scratch.
        const store = live.doc.store;
        if (store.pendingStructs !== null || store.pendingDs !== null) {
          store.pendingStructs = null;
          store.pendingDs = null;
          ws.close(1008, "Out-of-order update");
          return;
        }
        if (encoding.length(encoder) > 1) send(ws, encoding.toUint8Array(encoder));
      } else if (type === messageAwareness) {
        if (data.byteLength > maxAwarenessBytes) return;
        awarenessProtocol.applyAwarenessUpdate(live.awareness, decoding.readVarUint8Array(decoder), ws);
      }
    } catch (error) {
      // A malformed or half-applied message: drop anything Yjs buffered from it and disconnect the sender.
      console.error("Bad websocket message:", error);
      live.doc.store.pendingStructs = null;
      live.doc.store.pendingDs = null;
      ws.close(1008, "Bad message");
    }
  };
  queued.splice(0).forEach(handler);

  ws.on("close", () => {
    const owned = live.conns.get(ws);
    live.conns.delete(ws);
    if (owned && owned.size > 0) {
      awarenessProtocol.removeAwarenessStates(live.awareness, Array.from(owned), null);
    }
    releaseIfEmpty(live);
  });

  // Heartbeat so dead peers (closed laptops, dropped networks) get cleaned up.
  let alive = true;
  ws.on("pong", () => {
    alive = true;
  });
  const ping = setInterval(() => {
    if (!alive) {
      ws.terminate();
      return;
    }
    alive = false;
    ws.ping();
  }, 30_000);
  ws.on("close", () => clearInterval(ping));

  // Handshake: sync step 1 + current awareness.
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, messageSync);
  syncProtocol.writeSyncStep1(encoder, live.doc);
  send(ws, encoding.toUint8Array(encoder));
  const states = live.awareness.getStates();
  if (states.size > 0) {
    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, messageAwareness);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(live.awareness, Array.from(states.keys())),
    );
    send(ws, encoding.toUint8Array(awarenessEncoder));
  }
};

// Active rooms count as "in use": refresh their expiry every 30 minutes.
setInterval(() => {
  for (const room of liveRooms.values()) {
    rooms
      .updateOne({ _id: room.code }, { $set: { updatedAt: new Date(), expiresAt: expiryFor(room.ttlDays) } })
      .catch(() => undefined);
  }
}, 30 * 60 * 1000).unref();

const shutdown = () => {
  wss.clients.forEach((client) => client.close(1001, "Server restarting"));
  server.close(() => {
    Promise.allSettled(Array.from(liveRooms.values()).map(persist)).finally(() => {
      void mongo.close().finally(() => process.exit(0));
    });
  });
  setTimeout(() => process.exit(0), 8000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
