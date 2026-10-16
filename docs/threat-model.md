# Threat model

## Assets

- Submitted opportunity text and extracted claims.
- Source URLs, excerpts, findings, feedback, and report history in local SQLite.
- Local machine and browser session.

## Trust boundaries

The browser sends user input to the local Next.js app, which proxies API requests to FastAPI. Text, uploaded files, URL input, and retrieved web content are untrusted. The API has no accounts and is intended for a single local user on loopback.

## Threats and mitigations

| Threat | Controls | Remaining risk |
| --- | --- | --- |
| SSRF through supplied URLs | HTTP(S) only, standard ports, public address checks, pinned connection IPs, redirect revalidation, time/byte/request budgets | Resolver behavior and unusual network setups still need review; re-test in any hosted network |
| Malformed or oversized uploads | Supported extensions only, 5 MB each, at most 3 files, PDF page and image pixel limits, extracted text cap | Parser and OCR bugs remain possible; uploads are not a malware scanning service |
| Browser-origin request abuse | Allowed origins, trusted hosts, body caps, process-local request limits | Not authentication; process-local limits do not coordinate across workers |
| Spreadsheet formula execution | CSV cells beginning with formula markers are prefixed with an apostrophe | Consumers may transform exports after download |
| Prompt injection in retrieved pages | No model or agent consumes instructions; page content is treated as text only | Text can still contain deceptive claims and excerpts |
| Unauthorized report access | Local-only operating boundary; high-entropy run IDs | There is no per-user authorization; do not expose the service publicly |
| Local data exposure | File bytes are discarded; deletion removes records | SQLite is unencrypted and excerpts can contain private details; OS backups may retain deleted bytes |

## Operational boundary

The project has no hosted deployment, authentication, encryption at rest, durable queue, managed secret store, public security contact, or independent penetration test. Keep the services on loopback. Before a hosted pilot, implement user ownership checks, durable data controls, backup/deletion behavior, network-specific SSRF tests, security logging without inputs, and incident handling.
