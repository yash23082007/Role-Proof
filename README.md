# Offerstet

Offerstet is a multi-source forensic job-offer auditor that compares recruiter emails, PDFs, screenshots, and career URLs side-by-side to catch domain spoofs, fee traps, and contradicting terms. It organizes claims from supplied artifacts, highlights inconsistencies, and keeps unanswered questions visible without inventing a "Safe" or fraud verdict.

## Using Offerstet

1. Open `/demo` to explore a fictional report, or `/checks/new` to start your own review.
2. Paste a listing, recruiter message, or offer details in separate tabs to compare them as distinct sources. You can also attach a PDF, UTF-8 text file, PNG, or JPEG.
3. Optionally add public source URLs. Retrieval is off by default; paste relevant page text instead if it is disabled.
4. Review extracted claims, then open the report. Inspect the evidence map, findings and source records, or choose follow-up questions to prepare an inquiry draft. Edit claims when extraction needs correction; findings recalculate from the saved evidence.
5. Preview and download JSON or CSV, print a masked receipt, or delete a report by typing its ID in the confirmation dialog.

Treat the report as a traceable second look, not a safety verdict. Verify important details through an independently found official channel.

## Run locally

Requirements: Python 3.12+, Node.js 22.12+, and npm. No account, model API key, paid search provider, or hosted service is required.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
npm ci
npm run dev:stack
```

On macOS / Linux:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
npm ci
npm run dev:stack
```

Open <http://127.0.0.1:3000>. The API listens on <http://127.0.0.1:8000>. Both bind to loopback in local development. Analysis records are stored in `data/roleproof.sqlite3`. Delete a review from its report page to remove its stored record. The local database is not encrypted; do not use this unauthenticated pilot for highly sensitive material.

### Screenshot OCR

For PNG and JPEG screenshots the API uses a local Tesseract binary when available, otherwise the Node worker and bundled English language data installed by `npm ci`. The Docker API image includes Tesseract. Check the result against the original screenshot. PDFs require selectable text.

### Containers

```sh
docker compose up --build
```

Open <http://127.0.0.1:3000>. Only the web port is published, on loopback. The container API isolates reports by browser cookie. SQLite is stored in a named volume. Use `docker compose down` to stop the stack while preserving data.

## Included features

- Synthetic, no-account demo.
- Text, public URL, PDF, UTF-8 text, PNG, and JPEG input (maximum 3 files, 5 MB each).
- Structured extraction for company, role, location/work mode, compensation, deadline, application URL, email, payment language, experience, and broad promises.
- Optional bounded public page retrieval with SSRF protections, network budgets, time limits, and redirect revalidation. It is disabled by default; set `URL_FETCH_ENABLED=true` after reviewing the security controls.
- Transparent findings with rule IDs, source records, timestamps, excerpts, and unresolved items.
- Editable claims, JSON/CSV export, saved local reports, and deletion.
- Privacy and methodology pages; unit/API/security and Playwright end-to-end test suites; GitHub Actions CI.

## Trust and scope

- No fraud labels, probability score, or enabled ML model.
- A domain difference, personal email, payment mention, conflict, or missing page is not proof of wrongdoing.
- Public source ownership is not authenticated; important facts should be checked through an independently found official channel.
- Native development uses a shared local archive. Docker and the Render blueprint use a per-browser history cookie. Clearing cookies or moving devices loses access. There is no login, account recovery or application-level encryption at rest. Use non-sensitive data.
- Input text and file bytes are processed for extraction. The original upload bytes are not persisted; report claims and source excerpts are stored locally until deletion.

## Project map

- `apps/web/`: Next.js App Router frontend, page components, review UI, API client, and browser tests.
- `services/api/`: FastAPI application, ingestion, safe retrieval, rules, persistence, and Python tests.
- `data/`: synthetic sample and dataset governance notes; no real labeled data.
- `ml-evaluation/`: evaluation helper and report template. ML remains disabled.
- [Deployment guide](DEPLOYMENT.md) covers configuration, verification, storage, and rollback.

## Developer commands

```sh
python -m pytest
npm run build
npm run test:e2e
```

Playwright installs its Chromium browser in CI. For local runs, install it with `npx playwright install chromium`.

## License

See [LICENSE](LICENSE). Third-party dependency licenses remain applicable.
