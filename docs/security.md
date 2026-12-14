# Security controls and operating boundary

The local app is a single-user demonstration and should stay on loopback. An optional hosted setup is described in `deployment.md`; it is a shared demo only, with no login or per-user authorization. Anyone can read, alter, export, or delete saved reports. Use synthetic data only and do not submit personal or confidential material.

## Implemented controls

- Public URL retrieval is disabled by default with `URL_FETCH_ENABLED=false`. Enable it only after reviewing this file and passing the SSRF security tests.
- HTTP/HTTPS only, no URL userinfo, standard ports only, and URL length caps.
- DNS/IP validation blocks loopback, private, link-local, multicast, and reserved destinations; the selected public IP is pinned for the connection.
- Redirects are limited and revalidated; response content types, bytes, reads, total requests, and elapsed analysis time are bounded.
- File count, extension, and per-file size are restricted; extracted text is capped; file bytes are not stored.
- Host and browser-origin checks, request-size checks, and a simple per-client rate cap are enabled.
- CSV cells beginning with spreadsheet formula characters are escaped.

## Remaining boundaries

There is no authentication, per-user data authorization, encrypted storage, audit service, durable queue, managed secrets deployment, or external penetration test. Local rate limiting is process memory and is not distributed. OCR and heuristics can be wrong. Re-review all controls in the deployed network before a hosted pilot.

## Untrusted page content

The application has no LLM or agent that follows retrieved-page instructions. Page content is treated only as text evidence and cannot trigger tool calls, account actions, or external communications.
