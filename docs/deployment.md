# Deployment

## Current state

No public deployment is configured automatically. The supported configurations are local development, the provided two-container Compose setup, and the optional shared demo described below.

## Supported hosted demo

The hosted setup is an account-free **shared demo**, not a private service:

- The FastAPI API runs on Render using the repository's `render.yaml` Blueprint. It uses a persistent disk for shared SQLite reports.
- The Next.js web app runs on Vercel from the repository root using `vercel.json`.
- The frontend proxies `/api/*` to the Render API using Next.js rewrites. Set `ROLEPROOF_API_URL` in Vercel to the public Render API origin, such as `https://roleproof-api.onrender.com`.
- Set `NEXT_PUBLIC_SHARED_DEMO=true` in Vercel for every deployment environment. This displays the shared-data warning and updates privacy and homepage copy.
- When Render prompts for `ROLEPROOF_CORS_ORIGINS`, set it to the deployed Vercel origin, for example `https://your-project.vercel.app`. Add preview/custom origins only if they should access the shared API.
- Keep `URL_FETCH_ENABLED=false`; bounded URL retrieval remains disabled by default.

### Deploy steps

1. Push the repository to GitHub and choose the Vercel project slug you intend to use. Create the Render service from the repository Blueprint (`render.yaml`), setting `ROLEPROOF_CORS_ORIGINS` to `https://<project-slug>.vercel.app` when prompted; note the public API URL.
2. Create a Vercel project for the same repository using that slug and the repository root as the project root. The included Vercel config runs `npm ci` and `npm run build`.
3. In Vercel project environment variables, set `ROLEPROOF_API_URL` to the Render API origin and `NEXT_PUBLIC_SHARED_DEMO=true`; deploy or redeploy so the public notice is included.
4. In Render, set `ROLEPROOF_CORS_ORIGINS` to the Vercel origin (comma-separated if adding approved preview/custom origins). Confirm `https://<render-api-host>/api/health` returns status `ok`.
5. Test creation, listing, editing, export, and deletion of a synthetic report through the Vercel URL. Confirm the shared-demo warning and privacy page text are visible.

Render's persistent disk requires a paid web service plan; check current pricing and limits before provisioning. Removing the service or disk deletes saved demo reports. Every visitor shares the same report database and can read, alter, export, or delete every report. Do not invite users to submit real personal or confidential information. This is not a production-ready private app.

`ROLEPROOF_ALLOWED_HOSTS` is configured for the default `roleproof-api.onrender.com` hostname. If using a different Render service name or custom API domain, update it to include that hostname. The web app should call the API through its same-origin `/api/*` proxy; do not expose the API origin directly in browser code.

## Local containers

```sh
docker compose up --build
```

The web app is available at `http://127.0.0.1:3000`. The API binds to `127.0.0.1:8000`; SQLite is held in the `roleproof-data` volume. `docker compose down -v` removes that volume and its reports.

## Before accepting real user data

The shared demo is not approved for real user material. Before accepting real user data, implement and review:

- User authentication and per-record authorization.
- A durable database and tested migrations/backups/deletion.
- Private object storage only if artifact retention is required.
- Secrets management, TLS, restrictive CORS/host settings, and usage limits.
- Data retention terms, incident handling, privacy disclosures, and dependency review.
- SSRF regression tests against the actual host/container network.
- Operational monitoring that never logs raw inputs, excerpts, tokens, or sensitive query strings.

The frontend currently runs as a Next.js server and is not configured for a static export. The initial specification’s static-host option requires adapting the API base URL, export behavior, and route hosting before choosing a static platform. No provider is selected or advertised as permanently free.
