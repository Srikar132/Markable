# Markable

Markable is a focused Markdown editor with a live preview, read-only sharing, and PDF export.

## Routes

- `/` — product landing page
- `/editor` — Markdown workspace
- `/:code` — live session: opens it, or creates it when the code is new (synced in real time)

React Router handles client-side routes. `vercel.json` rewrites direct requests to the SPA entry point so `/:code` works when opened directly or refreshed.

Drafts are saved in browser `localStorage`. Share links use random UUIDs backed by the Express API and MongoDB; shares are deleted automatically 24 hours after creation (TTL index). Legacy Base64 share links are no longer supported.

## Development

```bash
npm ci
npm run dev
npm run build
npm run lint
```

In another terminal, run the API locally:

```bash
cd server
npm ci
npm run dev
```

Vite proxies `/api` to `http://127.0.0.1:3001`. Set `SHARE_API_PROXY_TARGET` to override the local API address.

## Share API on EC2

The TypeScript/Express API is under `server/`. It binds to `127.0.0.1:3001` by default, stores live sessions in MongoDB (`MONGODB_URI`, database `markable`, collection `rooms`, 24 hours of inactivity TTL), syncs them over WebSockets (Yjs), and exposes:

- `GET /api/health`
- `POST /api/rooms` — creates a session under a chosen code, optionally seeded with Markdown.
- `GET /api/rooms/:code` — checks that a session exists.
- `WS /api/ws/:code` — live document sync. Make sure your reverse proxy forwards WebSocket upgrades (Caddy does by default; Nginx needs `proxy_set_header Upgrade`/`Connection`).

### One-time EC2 setup

The API can run on the same instance as Spring Boot: the Node service listens on `127.0.0.1:3001`, while Spring Boot can keep its current port (commonly `8080`). Nginx can route the API and Spring Boot by hostname/path. Don't open either application port to the public internet; only expose SSH from your IP and HTTP/HTTPS for Nginx.

On a new Ubuntu EC2 instance, install Node.js 22 and Nginx:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get update
sudo apt-get install -y nodejs nginx git
node --version
```

Check out only the API and install the service unit and persistent data directory:

```bash
git clone --filter=blob:none --no-checkout --depth 1 --branch main https://github.com/Srikar132/Markable.git Markable
cd Markable
git sparse-checkout init --cone
git sparse-checkout set server
sudo useradd --system --home /opt/markable-share-api --shell /usr/sbin/nologin markable
sudo mkdir -p /opt/markable-share-api
sudo chown -R markable:markable /opt/markable-share-api
sudo install -m 0644 server/deploy/markable-share-api.service /etc/systemd/system/markable-share-api.service
printf 'WEB_ORIGIN=https://your-site.example\n' | sudo tee /etc/markable-share-api.env
sudo chmod 0640 /etc/markable-share-api.env
sudo systemctl daemon-reload
sudo systemctl enable markable-share-api
```

The GitHub Actions deploy workflow is not on `main`; it is kept on the `deploy-workflow` branch. To use it, add the secrets below, then restore the file with `git fetch origin && git checkout origin/deploy-workflow -- .github/workflows/deploy-share-api.yml`, commit and push to `main` (merging the branch will not bring the file back). After that, pushes to `main` that change `server/**` deploy automatically, and you can also run **Actions → Deploy share API to EC2 → Run workflow**.

Add these repository Actions secrets in GitHub:

- `EC2_HOST` — the instance's public DNS name (preferably a stable Elastic IP/custom API hostname).
- `EC2_USER` — the SSH login user, such as `ubuntu`.
- `EC2_SSH_KEY` — the private SSH deployment key.
- `EC2_KNOWN_HOSTS` — the verified SSH host-key line for the instance.

Verify the host fingerprint through a trusted channel before saving the output of `ssh-keyscan -H <host>` as `EC2_KNOWN_HOSTS`. The SSH user needs non-interactive `sudo` access for the deployment commands.

Point an `api.example.com` DNS record at the instance, install `server/deploy/nginx-markable-share-api.conf.example` as an Nginx site after replacing the example hostname, and obtain a TLS certificate:

```bash
sudo cp server/deploy/nginx-markable-share-api.conf.example /etc/nginx/sites-available/markable-share-api
sudo ln -s /etc/nginx/sites-available/markable-share-api /etc/nginx/sites-enabled/markable-share-api
sudo nginx -t
sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.example.com
```

The sample proxies `/api/` to `http://127.0.0.1:3001/api/` and applies basic request limiting. Keep port 3001 private.

Set `VITE_SHARE_API_URL=https://api.example.com/api` in the Vercel project's production environment and redeploy the frontend. Set `WEB_ORIGIN=https://your-site.example` in `/etc/markable-share-api.env` to the exact frontend origin.

The systemd service uses `/usr/bin/node`; if `command -v node` reports a different path, update `ExecStart` in `server/deploy/markable-share-api.service` before installing it. Start MongoDB with `server/deploy/docker-compose.mongo.yml` (create `.env` next to it with `MONGO_INITDB_ROOT_USERNAME` and `MONGO_INITDB_ROOT_PASSWORD`) and put `MONGODB_URI=mongodb://USER:PASS@127.0.0.1:27017/markable?authSource=admin` in `/etc/markable-share-api.env`.

To run the service manually instead of GitHub Actions, the equivalent commands are:

```bash
cd Markable/server
npm ci
npm run build
mkdir -p ./data
HOST=127.0.0.1 PORT=3001 WEB_ORIGIN=https://your-site.example MONGODB_URI=mongodb://127.0.0.1:27017/markable npm start
```

Idle sessions expire through a MongoDB TTL index on `updatedAt` (24 hours of inactivity); lookups also reject expired rooms because the TTL sweep runs about once a minute.
