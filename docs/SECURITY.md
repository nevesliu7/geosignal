# Security Model

## Controls included in this repository

- HTTP-only, SameSite-strict signed sessions for token login
- Bearer-token support for API automation
- Constant-time access-token comparison
- Fail-closed production authentication and a 32-character secret minimum
- Node.js Proxy protection for token and trusted-header SSO modes
- Same-origin enforcement for cookie-authenticated state changes
- Redis-backed rate limits with an in-process fallback
- Public health endpoint for infrastructure probes
- Caddy request-size limit and defensive response headers
- Provider credentials restricted to server and worker environments
- SSRF protections for website audits: protocol validation, credential rejection, DNS-pinned connections, IPv4/IPv6 private-address blocking, redirect revalidation, timeout, and streaming response-size limits
- PostgreSQL parameterized queries and transactional observation persistence
- Queue retries, bounded concurrency, and explicit failure state
- Raw evidence and audit-log tables for reviewability

## Required deployment controls

- Corporate SSO and MFA through an upstream identity-aware proxy
- TLS 1.2 or later at the corporate gateway
- Private networking for PostgreSQL and Redis
- Encryption at rest for databases, backups, logs, and secret stores
- Egress allowlists for selected provider endpoints
- Secret manager injection instead of plaintext `.env` files in production
- Central logging with prompt and response redaction policy
- Vulnerability scanning for images and dependencies
- Documented retention and deletion policy
- Provider data-processing and regional-use review

## Data classification

Do not place personal data, confidential customer records, unpublished product data, credentials, or regulated data in prompt themes. SignalGEO is designed for public brand and category research. Raw responses and citations can still contain third-party content and should follow the organization’s retention policy.

## Authentication modes

- `AUTH_MODE=none`: local development or a network that is already strongly protected by an upstream identity layer.
- `AUTH_MODE=token`: built-in UI login and bearer API authentication. Requires `APP_ACCESS_TOKEN` and `SESSION_SECRET`.
- `AUTH_MODE=trusted-header`: corporate identity mode. Requires `TRUSTED_AUTH_SECRET`; the private upstream gateway supplies user and workspace headers.

Production defaults to token mode when `AUTH_MODE` is omitted. `AUTH_MODE=none` additionally requires `UPSTREAM_AUTH_CONFIRMED=true` in production. Never expose `none` or trusted-header mode to a network path that can bypass the identity gateway.

## Reporting a security issue

For an internal deployment, replace this section with the company security contact, incident queue, and disclosure process before distribution.
