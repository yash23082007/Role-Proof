# Deploy RoleProof

## Recommended release

Use Docker Compose on one host with persistent storage. The web image serves the [Next.js standalone build](https://nextjs.org/docs/15/app/api-reference/config/next-config-js/output). Only the web service binds to the host, on loopback. The API and Tesseract run in a separate container. SQLite lives in the roleproof-data volume.

For a local preview, run the commands from the extracted project root with Docker running. If port 3000 is occupied, set ROLEPROOF_PORT and ROLEPROOF_ORIGIN together, for example 3210 and http://127.0.0.1:3210.

```sh
docker compose --env-file .env.example config --quiet
docker compose --env-file .env.example up --build --wait
docker compose --env-file .env.example ps
```

Open http://127.0.0.1:3000/demo. To stop containers and keep reports, use `docker compose down`. Keep the same Compose project name across upgrades. Removing volumes also deletes saved data.

## HTTPS host

1. Put an HTTPS reverse proxy on the host in front of 127.0.0.1:3000. Preserve Origin, Cookie and Set-Cookie. Allow 16 MiB request bodies, set timeouts above 60 seconds, limit abuse and disable caching on /api/. Restrict access at the proxy for non-public use.
2. Create a private environment file outside source control. Set ROLEPROOF_ORIGIN to the exact HTTPS site origin without a trailing slash, ROLEPROOF_SECURE_COOKIE=true, ROLEPROOF_PORT=3000 and URL_FETCH_ENABLED=false. Replace .env.example in the commands above with that file. Compose enables isolated history and builds the matching frontend automatically.
3. Use one API replica and one worker. Check /api/health through the web origin for status ok and mode browser. Verify both containers are healthy. Check history in two separate browser profiles with a fictional review. Confirm that the second profile cannot load its URL, then verify editing, downloading and deletion in the first.
4. Take a consistent SQLite backup before each update. Stop writes while copying the complete mounted volume, or use the SQLite backup API. Test restores separately. For rollback restore the previous images and a matching backup while the API is stopped.

## Scope and retention

The hosted configuration uses a 30-day HttpOnly cookie to identify a browser. The database stores a digest. HTTPS deployments require the Secure cookie setting. The cookie expires 30 days after initial creation. Expiration and clearing a cookie remove browser access but do not erase the database. Delete reports before clearing browser storage. Local rows created outside isolation stay separate. Operators have database access. No accounts, recovery, encryption at rest or automatic retention schedule are included. Use synthetic data until access, retention, backups and operational safeguards have been reviewed for your use case. See [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Optional split hosting

The Render blueprint provisions a service and persistent disk that can incur charges. Review the [Render Blueprint settings](https://render.com/docs/blueprint-spec) before provisioning. Use a writable /data disk and set ROLEPROOF_CORS_ORIGINS to the exact public web origin. Render's default hostname is included automatically. Add any custom API hostname to ROLEPROOF_ALLOWED_HOSTS. Keep isolation and secure cookies enabled.

For Vercel choose apps/web as the [monorepo project root](https://vercel.com/docs/monorepos), include external workspace files, and use the Next.js defaults. Set ROLEPROOF_API_URL to the HTTPS Render origin and NEXT_PUBLIC_BROWSER_HISTORY=true at build time. Keep NEXT_PUBLIC_SHARED_DEMO unset. Rebuild after changing either origin. Check proxy cookie forwarding, upload size and timeout limits on your plan before use. The split hosting path has not been deployed or verified against a live provider.
