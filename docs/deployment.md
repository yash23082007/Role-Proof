# Deployment

## Current state

RoleProof has no public deployment. The supported configuration is local development or the provided two-container Compose setup. The local API has no authentication and is not suitable for public exposure.

## Local containers

```sh
docker compose up --build
```

The web app is available at `http://127.0.0.1:3000`. The API binds to `127.0.0.1:8000`; SQLite is held in the `roleproof-data` volume. `docker compose down -v` removes that volume and its reports.

## Before a hosted pilot

Re-check current host pricing and terms. Free plans can sleep, pause, expire, or use ephemeral storage. The current Compose/SQLite setup is not a hosted durability plan. Before accepting real user material, implement and review:

- User authentication and per-record authorization.
- A durable database and tested migrations/backups/deletion.
- Private object storage only if artifact retention is required.
- Secrets management, TLS, restrictive CORS/host settings, and usage limits.
- Data retention terms, incident handling, privacy disclosures, and dependency review.
- SSRF regression tests against the actual host/container network.
- Operational monitoring that never logs raw inputs, excerpts, tokens, or sensitive query strings.

The frontend currently runs as a Next.js server and is not configured for a static export. The initial specification’s static-host option requires adapting the API base URL, export behavior, and route hosting before choosing a static platform. No provider is selected or advertised as permanently free.
