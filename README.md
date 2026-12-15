# Markable

Markable is a focused Markdown editor with a live preview, read-only sharing, and PDF export.

## Routes

- `/` — product landing page
- `/editor` — Markdown workspace
- `/share/:id` — read-only rendered document

The client currently stores drafts in browser `localStorage`. Share IDs are URL-safe Base64-encoded Markdown, so they work without a server but are long and are not private or encrypted. The app also continues to open legacy `/#share=...` links.

Configure the production host to serve `index.html` for `/editor` and `/share/*` so client-side routes load on direct visits.

## Development

```bash
npm ci
npm run dev
npm run build
npm run lint
```

## Future share service

For short, durable share links, add a small same-origin API backed by managed Postgres (for example, Supabase):

- `POST /api/shares` validates and stores the Markdown, then returns a random opaque ID.
- `GET /api/shares/:id` returns the document for the read-only `/share/:id` page.
- Render `/share/:id` on the server or at the edge with document-specific Open Graph metadata so messaging apps can show accurate link previews.
- Add size limits, rate limits, and optional expiry or deletion as needed.

Keep database credentials server-side. The current Base64 URL format is an implementation detail and should not be treated as encryption or access control.
