# Build and developer runbook

## Requirements

- Python 3.12 or newer
- Node.js 20 or newer and npm
- Optional: Tesseract OCR binary for screenshot OCR
- Optional: Docker Desktop or Docker Engine with Compose

## First setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
npm ci
```

`.env.example` documents optional process environment overrides; local defaults work without copying it. The application uses no paid provider credentials.

Public URL retrieval defaults to off. Set `URL_FETCH_ENABLED=true` in the API process only after reviewing `docs/security.md` and running `python -m pytest services/api/tests/security`.

## Run the application

```powershell
npm run dev:stack
```

The Next.js app is at `http://127.0.0.1:3000`; FastAPI is at `http://127.0.0.1:8000/api/health`. The local SQLite path defaults to `data/roleproof.sqlite3`.

To run only one service:

```powershell
python -m uvicorn services.api.app.main:app --host 127.0.0.1 --port 8000
npm run dev
```

## Checks

```sh
python -m pytest
npm run build
npm run test:e2e
```

The E2E command starts isolated API and web servers on ports 8100 and 3100. A first Playwright run may need `npx playwright install chromium`.

## Storage and cleanup

The local database contains report records, extracted claims, source metadata/excerpts, and findings. Use the report's Delete action for an individual run. For a complete local reset, stop the API, then remove `data/roleproof.sqlite3` and its `-wal`/`-shm` sidecar files. The database is ignored by Git.

## Free-only operation

No paid service is configured. There are no model or search API keys. OCR runs locally when Tesseract is installed. Hosted deployment requires a separate review of current free-tier limits, durable database/storage, authentication, secrets, and privacy controls.
