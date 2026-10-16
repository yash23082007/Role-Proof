# Security policy

## Supported use

The current build is a local, single-user pilot. It has no login, tenant isolation, encrypted database, or production incident response service. Keep both services on loopback and do not expose them to the public internet.

## Reporting a vulnerability

Do not include private job documents, personal data, or live credentials in a report. Until a private contact is configured, open a security issue in the repository with a minimal reproduction and avoid posting sensitive details publicly. Remove any accidentally committed secrets immediately and rotate them with the provider.

## Security controls in this build

- User-provided URLs are restricted to HTTP/HTTPS on standard ports and public IP addresses.
- DNS results are checked and connections pinned; redirect targets are revalidated.
- Fetch time, bytes, redirects, pages, URLs, and requests are bounded.
- Upload file count, extension, size, and content extraction are constrained; uploaded bytes are not stored.
- Request body sizes, browser origins, host headers, and local request rates are bounded.
- CSV exports neutralize formula-like cells.
- Source page text is treated as untrusted data; no instructions in it are executed.

These controls reduce risk but do not make an unauthenticated public deployment safe. Re-review SSRF behavior, container networking, dependencies, database permissions, and deletion before any hosted pilot.
