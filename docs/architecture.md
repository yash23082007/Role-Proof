# Architecture

RoleProof is a small monorepo with a Next.js web app and a FastAPI modular monolith. In local development, the browser uses a same-origin Next rewrite for `/api/*`; the API has no browser-visible model or search provider credentials.

```mermaid
flowchart LR
  Browser --> Web[Next.js App Router]
  Web -->|same-origin /api rewrite| API[FastAPI]
  API --> Extract[PDF / text / optional local OCR]
  Extract --> Claims[Heuristic claim extraction]
  API --> Fetch[Bounded public URL fetch]
  Claims --> Rules[Deterministic rules]
  Fetch --> Rules
  Rules --> Report[Evidence-linked report]
  Report --> SQLite[(Local SQLite)]
  Report --> Web
```

## Request flow

1. The user submits pasted text, a public URL, up to three permitted files, or a combination.
2. The API validates file count/type/size, URL syntax, request body size, and request rate. Public URL retrieval is separately gated by `URL_FETCH_ENABLED` and defaults off.
3. Text is extracted. Original upload bytes are discarded after processing. Source requests use a bounded network budget and revalidate every redirect.
4. Deterministic patterns produce a fixed set of editable claims. Rules produce findings with source IDs and supporting excerpts.
5. The run, claims, source metadata/excerpts, and findings are written to SQLite. The user can reopen, edit, export, or delete the report.

## Persistence and boundaries

SQLite is suitable for a local, single-user demonstration. It is not an account database and provides no row-level authorization. Run status and stage events are persisted and exposed for client polling; execution uses FastAPI background tasks, so it is not a durable queue. ML feature extraction/evaluation helpers exist for future experiments, but no model is trained or used.

## Failure handling

URL failures are recorded as unresolved sources and do not become negative evidence. Unsupported files fail with a specific error. OCR unavailability is reported; PDF/text input remains usable. No error path fabricates source evidence or a confidence score.
