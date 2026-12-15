import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import express, { type ErrorRequestHandler } from "express";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";
const dataDirectory = resolve(process.env.SHARES_DATA_DIR ?? "./data");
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

  const id = randomUUID();
  const destination = resolve(dataDirectory, `${id}.json`);
  const temporary = resolve(dataDirectory, `.${id}.${randomUUID()}.tmp`);
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  await writeFile(temporary, JSON.stringify({ markdown }), { encoding: "utf8", mode: 0o600, flag: "wx" });
  await rename(temporary, destination);
  response.status(201).json({ id });
});

app.get("/api/shares/:id", async (request, response) => {
  const { id } = request.params;
  if (!shareIdPattern.test(id)) {
    response.status(404).json({ error: "Shared document not found." });
    return;
  }

  try {
    const stored = JSON.parse(await readFile(resolve(dataDirectory, `${id}.json`), "utf8")) as unknown;
    if (
      typeof stored !== "object" ||
      stored === null ||
      !("markdown" in stored) ||
      typeof stored.markdown !== "string"
    ) {
      throw new Error("Stored share has an invalid shape.");
    }
    response.setHeader("Cache-Control", "public, max-age=60");
    response.json({ markdown: stored.markdown });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      response.status(404).json({ error: "Shared document not found." });
      return;
    }
    throw error;
  }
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

app.listen(port, host, () => {
  console.log(`Markable share API listening on http://${host}:${port}`);
});
