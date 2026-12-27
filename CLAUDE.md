# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Markable: a Markdown editor with live preview, live shared sessions (join by code), and PDF/Markdown export.
Frontend (Vite SPA) deploys to Vercel. A small Express API in `server/` runs on an EC2 instance with MongoDB.

## Commands

```bash
npm ci && npm run dev      # frontend, http://localhost:5173 (proxies /api to 127.0.0.1:3001)
npm run build              # tsc -b && vite build
npm run lint               # ESLint (one known warning in components/ui/button.tsx)

cd server && npm ci && npm run dev    # API on 127.0.0.1:3001, needs MONGODB_URI
cd server && npm run build            # tsc
```

No test framework. Verify by building and exercising the running app/API.

## Routes (React Router, `src/App.tsx`)

- `/` landing page, shown only to first-time visitors. Returning visitors are redirected to `/editor`
  (flag `markable:visited` in localStorage). `/?home` always shows the landing page; logos link there.
- `/editor` workspace. Draft is saved in `localStorage.MARKDOWN`.
- `/:code` a session. Opens it if it exists (preview-only first, drag the rail to edit); if the code is new, the session is
  created on the spot, seeded with the old local draft (`localStorage.MARKDOWN`) or the guide, in split view.
  Everyone with the code edits live (Yjs over WebSocket). Reserved codes (`editor`, `share`, `api`, `account`, ...) are not sessions.
- `/account` (`components/account/AccountPage.tsx`) only what belongs to the signed-in user: profile, permanent sessions,
  sign out (here or everywhere). Session tools stay in `SessionDialog`. The avatar menu (`UserButton`) links to it and signs out.
  Signed-in users appear to others under their Google name (self-reported through awareness, not verified); guests get a
  random name. The status bar lists who is online.
- A session holds several `.md` files (tabs). Active file is `?file=<name>` (omitted when there is one file).
  Data model in the Y.Doc: `order` (Y.Array of file ids), `names` (Y.Map id -> name without ".md"), one Y.Text per file:
  id `main` uses text `md` (so pre-multi-file rooms migrate automatically as `document.md`), others use `f:<id>`.
- Landing "Open editor" and returning visitors go to `/<random 8-char code>`.

## Frontend

React 18, TypeScript, Tailwind, shadcn/ui (Radix). Markdown: marked + highlight.js + DOMPurify.
Path alias `@` -> `src/`.

- `src/App.tsx` routes, `EditorWorkspace` (state, layout, export, session)
- `src/components/landing/` landing page sections (content in `content.ts`, SVGs in `illustrations.tsx`); `src/lib/seo.ts` robots meta;
  SEO/Google setup guide in `docs/SEO.md`; `VITE_GOOGLE_CLIENT_ID` enables Google sign-in (`GoogleSignIn.tsx`)
- `src/components/` `Editor` (CodeMirror 6 + y-codemirror.next), `Preview`, `Header` (Export dropdown, layout buttons),
  `StatusBar`, `SessionDialog` (start/join), `LandingPage`
- `src/lib/markdown.ts` marked renderer (heading slugs, code copy button, scrollable tables); `src/lib/room.ts` session hook
- `src/index.css` all markdown/preview styles and the print stylesheet
- `VITE_SHARE_API_URL` base URL of the API (falls back to `/api`)

**PDF export** = `window.print()` ("Save as PDF"). A `beforeprint` handler adds the `pdf-export` class to the
preview and sets `document.title` to the filename. Print CSS (end of `index.css`) hides everything but the
preview and forces a light theme. Do not reintroduce html2pdf: it froze the tab and produced no file on long docs.

**Layout**: `--editor-pct` (0-100) is the editor's share of the width; rail drag, arrow keys and the three header
buttons (editor / split / preview) only change widths, nothing is hidden or unmounted.

**Live sessions**: `useRoom` does `GET /api/rooms/:code`, and on 404 `POST /api/rooms` (409 = someone else created it, just join).
Offline-first: the Y.Doc is persisted in IndexedDB (`markable:room:<code>`), so the editor/preview work with the server or
WebSocket down; sync retries with backoff, on `online`, and when the server reports 4404 (expired room is recreated from the
local copy). There is no local-only mode; the old `/editor` route and local autosave were removed.

**Heading links**: headings get GitHub-style ids (`data-slug` -> `id` after DOMPurify); `Preview` scrolls to `location.hash`
once the heading exists (session content arrives late).

## Share API (`server/src/index.ts`)

Express 5 + `ws` + Yjs + MongoDB driver. Binds `127.0.0.1:3001`.

- `GET /api/health`
- `POST /api/rooms` body `{ code, markdown? }` (code `^[a-z0-9][a-z0-9_-]{2,39}$`, markdown max 200 KB) -> `{ code }`, 409 if taken,
  429 after 30 creations/hour/IP. Unknown-code lookups (GET and WS 4404) are limited to 30 per 10 min per IP (429).
- `GET /api/rooms/:code` -> 200 or 404
- `WS /api/ws/:code` y-websocket protocol (sync + awareness); closes with 4404 if the room does not exist, 4429 if full.

Storage rules:
- Collection `markable.rooms`: `{ _id: code, state (Yjs update), createdAt, updatedAt }`. Y.Text name is `md`.
- TTL index on `updatedAt`, 24h of inactivity. Activity (connect, edits, 30 min heartbeat while connected) refreshes it.
  GET/WS also reject docs older than 24h (the TTL sweep runs ~1/min).
- Preview task checkboxes (`input.task-checkbox[data-task=N]`) rewrite the Nth `[ ]`/`[x]` marker in the Y.Text (`findTaskMarker` in `lib/markdown.ts`).
- Codes are first come, first served; everyone with the code can edit, so a code is effectively a password (the default random
  code is ~79 bits; custom codes are only as strong as the user makes them). Rooms stay in memory while connected and are
  persisted (debounced 2s, and on last disconnect/shutdown).
- The old `shares` collection / `/api/shares` endpoints and `/share/:id`, `/editor` and `/s/:code` routes were removed; old links no longer work.
- CORS (and the WebSocket `Origin` check) allow only origins in `WEB_ORIGIN` (comma separated).

- Settings `PATCH /api/rooms/:code/settings` accepts `ttlDays` 0 (never), 1, 2, 3. `ttlDays: 0` needs `credential` (Google ID token,
  verified via Google tokeninfo against `GOOGLE_CLIENT_ID`); the account becomes `ownerSub`/`ownerEmail` and is then the only one
  allowed to change settings (max 10 permanent rooms per account). Picking 1-3 days releases the owner. Never = `expiresAt` year 9999.

- AI over MCP (`server/src/agents.ts`): `POST /api/mcp` (Streamable HTTP, JSON replies, no SDK), bearer key, collection
  `markable.agents` (key hash only). One key per AI app, made on the account page (`/api/me/agents`, max 5); the owner
  chooses there which permanent sessions it may read or edit (`PUT /api/me/agents/:id/sessions/:code`, never through
  MCP). A session is dropped from all keys when it stops being permanent;
  "sign out of all devices" deletes the keys. Tools take `session`; `list_sessions` shows
  only chosen ones. Assistants show in awareness with an `agent` field where they are working. ChatGPT web needs OAuth,
  which is not implemented.

Env: `GOOGLE_CLIENT_ID` (enables Never expiry), `MONGODB_URI` (required), `MONGODB_DB` (default `markable`), `WEB_ORIGIN`, `HOST`, `PORT`.

## Security rules

- Tokens live only in `HttpOnly; Secure; SameSite=None; Partitioned` cookies set by the API (`__Host-mk_session`, 14 days;
  `__Host-mk_room_<code>`, 30 days). Never return them in a response body or keep them in localStorage. API calls use
  `apiFetch` (`credentials: "include"`). The WebSocket is authorized by the room cookie on the upgrade request. CSRF protection is
  the `Origin` check. Safari older than 26.2 cannot sign in or unlock.
- One exception to "no tokens in response bodies": a new AI key is returned once for the owner to copy.
  It is never stored in the browser. Document text given to an AI is labelled as data (prompt injection).
- Rate-limited attempts are counted before any `await` (`takeAttempt`), so parallel requests cannot slip through.
- Markdown is untrusted: `renderMarkdown` strips styles, forms, text fields and any class the renderer/highlighter did not emit.
  A new renderer class must be added to `allowedClass`.
- CSP is a meta tag generated at build time (`vite.config.ts`, API origin from `VITE_SHARE_API_URL`); other headers are in
  `vercel.json`. A new external script, style, font or API host must be added to the CSP. Passwords are 8+ characters.

## Production

The API runs on a shared EC2 instance behind Caddy with MongoDB in Docker; the frontend is on Vercel.
Host details, deploy steps and the production layout are in `CLAUDE.local.md` (gitignored, private to this machine).
If that file is missing, ask the user for the instance and access details. Never put hosts, IPs or secrets in this file.

## Working agreements

- Work in `E:\TechVault\Markable`. Commit to `main` only when the user asks.
- Ask before anything outward-facing or hard to reverse (AWS security groups, Caddy reloads, DB deletes, pushes).
- Test over the real HTTPS URL after deploying the API.
