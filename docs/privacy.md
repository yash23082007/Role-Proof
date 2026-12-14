# Privacy

## Local pilot

No account is required. In local use, the API stores a report in SQLite on the machine where it runs. Stored report data includes extracted claims, source URLs with common credential-like query parameters removed, source excerpts, rule findings, and timestamps. The original uploaded file bytes and raw pasted body are not stored after extraction, though excerpts may contain user-provided text.

The app does not encrypt the database, provide user-level authorization, or guarantee secure deletion from operating-system backups. Protect the device and delete reports when finished. Avoid identity documents, financial account data, passwords, and government identifiers.

The versioned API has an optional usefulness feedback endpoint. Submitted categories and a short optional note are stored alongside the report and removed when that report is deleted. The UI does not submit feedback automatically.

## Public sources

When a user supplies a URL and `URL_FETCH_ENABLED=true`, the API makes a bounded read-only request. Retrieval is disabled by default. It does not log in or contact the employer. Public page content may be sent over the network to the target site as a normal HTTP request. A retrieved page can be stale, incomplete, or impersonated.

## Deletion and export

The report page includes a delete action that removes the run and related claims, sources, and findings from SQLite. JSON/CSV exports are downloaded to the user's device and are outside the app's deletion control.

## Hosted shared demo

The optional Render/Vercel setup is an account-free shared demo. Every visitor can access, change, export, and delete every saved report. The API stores reports in SQLite on the configured Render persistent disk. The app does not encrypt that database or provide per-user access controls. Use synthetic examples only; do not submit personal, confidential, identity, financial, or credential data. Removing the Render service or disk removes saved reports.

Before accepting real user data, publish a deployment-specific notice describing the actual provider, region, retention period, subprocessors, access controls, and deletion behavior.
