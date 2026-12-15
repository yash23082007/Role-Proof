# RoleProof

RoleProof is an evidence-first workspace for reviewing job and internship opportunities. It organizes claims from supplied messages and documents, compares a bounded set of public pages, highlights inconsistencies, and keeps unanswered questions visible. It does not decide whether an employer or opportunity is fraudulent.

## Using RoleProof

1. Open `/demo` to explore a fictional report, or `/checks/new` to start your own review.
2. Paste a listing, recruiter message, or offer details. You can also attach a PDF, UTF-8 text file, PNG, or JPEG.
3. Optionally add public source URLs. Retrieval is off by default; paste relevant page text instead if it is disabled.
4. Review the extracted claims, findings, source records, and unresolved questions. Edit claims when extraction needs correction; findings recalculate from the saved evidence.
5. Export the report as JSON or CSV, or delete it from local history when finished.

Treat the report as a traceable second look, not a safety verdict. Verify important details through an independently found official channel.

## Run locally

Requirements: Python 3.12+, Node.js 20+, and npm. No account, model API key, paid search provider, or hosted service is required.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
npm ci
npm run dev:stack
```

Open <http://127.0.0.1:3000>. The API listens on <http://127.0.0.1:8000>. Both bind to loopback in local development. Analysis records are stored in `data/roleproof.sqlite3`. Delete a review from its report page to remove its stored record. The local database is not encrypted; do not use this unauthenticated pilot for highly sensitive material.

### Optional OCR

PDF text extraction and PNG/JPEG OCR are available when their Python packages are installed. For OCR, install the free Tesseract binary and make it available on `PATH`. If the binary is unavailable or the screenshot has no readable text, the app explains that extraction could not be completed.

### Containers

```sh
docker compose up --build
```

Open <http://127.0.0.1:3000>. The API and web ports are bound to the local machine. SQLite is stored in a named volume. Run `docker compose down -v` to remove the volume and all saved local review history.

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
- The app has no login, tenant isolation, or encryption at rest. The optional Render/Vercel setup is a shared demo only: all visitors can access and delete all saved reports. Use synthetic, non-sensitive data; do not treat it as a private or production service.
- Input text and file bytes are processed for extraction. The original upload bytes are not persisted; report claims and source excerpts are stored locally until deletion.

## Project map

- `apps/web/`: Next.js App Router frontend, page components, review UI, API client, and browser tests.
- `services/api/`: FastAPI application, ingestion, safe retrieval, rules, persistence, and Python tests.
- `data/`: synthetic sample and dataset governance notes; no real labeled data.
- `ml-evaluation/`: evaluation helper and report template. ML remains disabled.
- `docs/`: architecture, privacy, security, threat model, evaluation, limitations, and deployment notes.
- `BUILD.md`: implementation and developer runbook.

## Developer commands

```sh
python -m pytest
npm run build
npm run test:e2e
```

Playwright installs its Chromium browser in CI. For local runs, install it with `npx playwright install chromium`.

## Deployment status

No public deployment is configured automatically. See [deployment notes](docs/deployment.md) for the optional shared-demo setup on Render and Vercel. Re-check provider pricing and storage limits; this deployment is not suitable for private or sensitive user data.

## License

See [LICENSE](LICENSE). Third-party dependency licenses remain applicable.
