import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import express, { type ErrorRequestHandler } from "express";
import { Binary, MongoClient, MongoServerError } from "mongodb";
import { WebSocket, WebSocketServer } from "ws";
import * as Y from "yjs";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";

/** One live document, stored as a Yjs state under a user-chosen code. */
interface RoomDocument {
  _id: string;
  state: Binary;
  createdAt: Date;
  updatedAt: Date;
}

const app = express();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
  throw new Error("MONGODB_URI must be set.");
}
const roomTtlSeconds = 24 * 60 * 60; // inactivity window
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
const reservedCodes = new Set(["editor", "share", "api", "assets", "static", "home", "new", "admin"]);
const validCode = (code: string) => codePattern.test(code) && !reservedCodes.has(code);
const TEXT_NAME = "md";

const messageSync = 0;
const messageAwareness = 1;

app.disable("x-powered-by");
app.set("trust proxy", "loopback");
app.use((request, response, next) => {
  const origin = request.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    response.status(403).json({ error: "This website is not allowed to use the share service." });
    return;
  }

  if (origin) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (request.method === "OPTIONS") {
    response.sendStatus(204);
    return;
  }

  next();
});
app.use(express.json({ limit: "256kb" }));

const cutoff = () => new Date(Date.now() - roomTtlSeconds * 1000);

// ───────────────────────── Room registry (in memory, backed by MongoDB) ─────────────────────────

interface Room {
  code: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, Set<number>>;
  saveTimer: NodeJS.Timeout | null;
  closeTimer: NodeJS.Timeout | null;
  /** Encoded state size: exact after load/persist, plus the real size of every update applied since. */
  bytes: number;
}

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
  await rooms.updateOne({ _id: room.code }, { $set: { state: new Binary(state), updatedAt: new Date() } });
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

const hydrate = (code: string, state: Uint8Array): Room => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null); // the server itself is not a participant
  const room: Room = { code, doc, awareness, conns: new Map(), saveTimer: null, closeTimer: null, bytes: state.byteLength };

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
    const stored = await rooms.findOne({ _id: code, updatedAt: { $gt: cutoff() } });
    if (!stored) return null;
    return liveRooms.get(code) ?? hydrate(code, stored.state.buffer);
  })().finally(() => loading.delete(code));
  loading.set(code, promise);
  return promise;
};

const releaseIfEmpty = (room: Room) => {
  if (room.conns.size > 0 || room.closeTimer) return;
  // Keep an idle room in memory briefly so quick reconnects are instant.
  room.closeTimer = setTimeout(() => {
    room.closeTimer = null;
    if (room.conns.size > 0) return;
    persist(room)
      .catch((error) => console.error("Persisting room failed:", error))
      .finally(() => {
        if (room.conns.size === 0) {
          liveRooms.delete(room.code);
          room.awareness.destroy();
          room.doc.destroy();
        }
      });
  }, 30_000);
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

app.get("/api/rooms/:code", async (request, response) => {
  const ip = request.ip ?? "unknown";
  if (tooManyMisses(ip)) {
    response.status(429).json({ error: "Too many unknown codes tried. Wait a few minutes." });
    return;
  }
  const code = request.params.code.toLowerCase();
  if (!validCode(code)) {
    recordMiss(ip);
    response.status(404).json({ error: "Session not found." });
    return;
  }
  const exists = liveRooms.has(code) || (await rooms.countDocuments({ _id: code, updatedAt: { $gt: cutoff() } }, { limit: 1 })) > 0;
  if (!exists) {
    recordMiss(ip);
    response.status(404).json({ error: "Session not found." });
    return;
  }
  response.setHeader("Cache-Control", "no-store");
  response.json({ code });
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
  await rooms.deleteOne({ _id: code, updatedAt: { $lte: cutoff() } });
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
await rooms.createIndex({ updatedAt: 1 }, { expireAfterSeconds: roomTtlSeconds });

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
  wss.handleUpgrade(request, socket, head, (ws) => {
    void connect(ws, code, ip);
  });
});

const connect = async (ws: WebSocket, code: string, ip: string) => {
  totalConnections += 1;
  ws.on("close", () => {
    totalConnections -= 1;
  });
  ws.binaryType = "arraybuffer";

  // Queue messages that arrive while the room loads from MongoDB.
  const queued: ArrayBuffer[] = [];
  let handler: ((data: ArrayBuffer) => void) | null = null;
  ws.on("message", (data: ArrayBuffer) => (handler ? handler(data) : queued.push(data)));

  let room: Room | null = null;
  try {
    room = validCode(code) ? await getRoom(code) : null;
  } catch (error) {
    console.error("Loading room failed:", error);
    ws.close(1011, "Server error");
    return;
  }
  if (!room) {
    recordMiss(ip);
    ws.close(4404, "Session not found");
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
  void rooms.updateOne({ _id: live.code }, { $set: { updatedAt: new Date() } }).catch(() => undefined);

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
  const codes = Array.from(liveRooms.keys());
  if (codes.length === 0) return;
  rooms.updateMany({ _id: { $in: codes } }, { $set: { updatedAt: new Date() } }).catch(() => undefined);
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
