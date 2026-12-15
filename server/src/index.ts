import { createHash, randomUUID } from "node:crypto";
import express, { type ErrorRequestHandler } from "express";
import { MongoClient, MongoServerError } from "mongodb";

interface ShareDocument {
  _id: string;
  markdown: string;
  contentHash?: string;
  createdAt: Date;
}

const app = express();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
  throw new Error("MONGODB_URI must be set.");
}
const shareTtlSeconds = 24 * 60 * 60;
const mongo = new MongoClient(mongoUri);
const shares = mongo.db(process.env.MONGODB_DB ?? "markable").collection<ShareDocument>("shares");
const allowedOrigins = new Set(
  (process.env.WEB_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const maxMarkdownBytes = 200 * 1024;
const shareIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

app.disable("x-powered-by");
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

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.post("/api/shares", async (request, response) => {
  const markdown: unknown = request.body?.markdown;
  if (typeof markdown !== "string" || markdown.trim().length === 0) {
    response.status(400).json({ error: "Markdown must not be empty." });
    return;
  }

  if (Buffer.byteLength(markdown, "utf8") > maxMarkdownBytes) {
    response.status(413).json({ error: "Markdown must be 200 KB or smaller." });
    return;
  }

  // Identical content maps to one document. A repeat post returns the existing id and must not
  // extend its lifetime, so third parties cannot keep someone else's share alive.
  const contentHash = createHash("sha256").update(markdown, "utf8").digest("hex");
  // An expired document the TTL sweep hasn't removed yet must not be handed out again.
  await shares.deleteOne({ contentHash, createdAt: { $lte: new Date(Date.now() - shareTtlSeconds * 1000) } });
  const upsertShare = () =>
    shares.findOneAndUpdate(
      { contentHash },
      { $setOnInsert: { _id: randomUUID(), markdown, contentHash, createdAt: new Date() } },
      { upsert: true, returnDocument: "after" },
    );

  let share;
  try {
    share = await upsertShare();
  } catch (error) {
    // Two identical requests can race on the unique index; the retry then finds the winner.
    if (error instanceof MongoServerError && error.code === 11000) {
      share = await upsertShare();
    } else {
      throw error;
    }
  }
  if (!share) throw new Error("Share upsert returned no document.");
  response.status(201).json({ id: share._id });
});

app.get("/api/shares/:id", async (request, response) => {
  const { id } = request.params;
  if (!shareIdPattern.test(id)) {
    response.status(404).json({ error: "Shared document not found." });
    return;
  }

  // The TTL monitor only sweeps about once a minute, so also reject expired documents here.
  const oldestValid = new Date(Date.now() - shareTtlSeconds * 1000);
  const stored = await shares.findOne({ _id: id, createdAt: { $gt: oldestValid } });
  if (!stored) {
    response.status(404).json({ error: "Shared document not found." });
    return;
  }

  response.setHeader("Cache-Control", "public, max-age=60");
  response.json({ markdown: stored.markdown });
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

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

await mongo.connect();
await shares.createIndex({ createdAt: 1 }, { expireAfterSeconds: shareTtlSeconds });
// Partial so documents created before dedupe existed (no contentHash) don't collide.
await shares.createIndex(
  { contentHash: 1 },
  { unique: true, partialFilterExpression: { contentHash: { $exists: true } } },
);

const server = app.listen(port, host, () => {
  console.log(`Markable share API listening on http://${host}:${port}`);
});

const shutdown = () => {
  server.close(() => {
    void mongo.close().finally(() => process.exit(0));
  });
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
