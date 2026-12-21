# Markable: SEO and Google setup guide

Production site: https://markablee.vercel.app (change `SITE_URL` in `src/components/landing/content.ts`,
`index.html`, `public/sitemap.xml` and `public/robots.txt` if you move to a custom domain).

## What is already in the code

| Item | Where |
|---|---|
| Title, description, keywords, canonical, Open Graph, Twitter card | `index.html` |
| Structured data (WebApplication, Organization, FAQPage JSON-LD) | `index.html` |
| `robots.txt`, `sitemap.xml`, web manifest | `public/` |
| Social preview image 1200x630 | `public/og-image.jpg` |
| Landing page is indexable, session pages (`/<code>`) and 404 are `noindex` | `src/lib/seo.ts` |
| No-JavaScript fallback text | `<noscript>` in `index.html` |
| Semantic headings (one `h1`), alt text, lazy and sized images | `src/components/landing/` |

Session URLs are private working documents, so they are deliberately kept out of search.

## 1. Add the site to Google Search Console

1. Open https://search.google.com/search-console and sign in with the Google account that should own the site.
2. Click **Add property**. Choose **URL prefix** and enter `https://markablee.vercel.app/`.
3. Choose **HTML file** (download the `googleXXXX.html` file and put it in `public/`) or **HTML tag** verification. Google shows `<meta name="google-site-verification" content="TOKEN" />`.
4. In `index.html`, uncomment the `google-site-verification` line and paste your token. Commit and push to `main`
   (Vercel redeploys on its own). Wait for the deploy to finish.
5. Back in Search Console press **Verify**.
   (For a custom domain, use the **Domain** property with a DNS TXT record instead.)

## 2. Submit the sitemap

1. Search Console, left menu, **Sitemaps**.
2. Enter `sitemap.xml` and press **Submit**. Status should become **Success**.
3. Confirm https://markablee.vercel.app/sitemap.xml and https://markablee.vercel.app/robots.txt open in a browser.

## 3. Ask Google to index the landing page

1. Search Console, **URL inspection**, paste `https://markablee.vercel.app/`.
2. Press **Test live URL**, check it says the page is available, then **Request indexing**.
3. First indexing usually takes a few days to two weeks. Check **Pages** for problems.

## 4. Check quality

- Rich results test: https://search.google.com/test/rich-results with your URL (FAQ and app data should pass).
- Lighthouse in Chrome DevTools (aim for SEO 100, Performance 90+).
- Share the link in Slack or WhatsApp to confirm the preview image appears.
  After changing OG tags, refresh caches with https://developers.facebook.com/tools/debug/.

## 5. Growing rankings (off-page, you do these)

- Add the link to your GitHub repo README, profile, and any social bios.
- Post on Product Hunt, Hacker News (Show HN), Reddit r/markdown, dev.to with a short demo.
- Target keywords already used on the page: "online markdown editor", "markdown live preview",
  "collaborative markdown editor", "markdown to pdf".
- Later, add content pages such as a Markdown cheat sheet at its own URL (more indexable pages = more search entry points).
  Because this is a client-rendered SPA, consider pre-rendering those pages if they become important.

---

# Google sign-in setup (for "Never expires" sessions)

Needed once. Guests never sign in; only the person who turns on **Never** does.

1. Go to https://console.cloud.google.com, create (or pick) a project, for example `markable`.
2. **APIs & Services, OAuth consent screen**: choose **External**, set app name `Markable`, support email,
   authorized domain `markablee.vercel.app` (`vercel.app` is a shared domain; use your own custom domain if you get one), developer contact. Add scopes `openid`, `email`, `profile` (defaults).
   Press **Publish app** so any Google user can sign in (basic scopes need no verification).
3. **APIs & Services, Credentials, Create credentials, OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins**: `https://markablee.vercel.app` and `http://localhost:5173`
   - No redirect URI is needed (the sign-in button uses Google Identity Services).
4. Copy the **Client ID** (`123...apps.googleusercontent.com`). It is public; there is no secret to store.
5. Frontend: in Vercel, Project, Settings, Environment Variables, add `VITE_GOOGLE_CLIENT_ID` = the client ID,
   then redeploy. Locally put it in `.env.local`.
6. API server (EC2): add `GOOGLE_CLIENT_ID=<same client ID>` to `/etc/markable-share-api.env`
   (never print this file), then `sudo systemctl restart markable-share-api`.
   Deploy the new API build first, see the deploy steps in `CLAUDE.local.md`.
7. Test: open a session, Settings, choose **Never**, sign in with Google, confirm the message
   "This session now never expires". Reload and confirm the settings now ask for the owner's Google sign-in.

Rules enforced by the API: the ID token is verified with Google (audience, issuer, expiry, verified email),
the first account to choose Never becomes the owner, only the owner can change settings after that,
and one account can hold up to 10 permanent sessions. Choosing 1 to 3 days again releases the owner lock.
