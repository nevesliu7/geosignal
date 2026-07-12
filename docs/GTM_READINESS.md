# Enterprise and GTM Readiness

## Current release position

SignalGEO 0.4 is an enterprise self-hosted release candidate. A company can deploy a dedicated stack, add provider credentials, protect it with token or upstream SSO identity, run or schedule asynchronous scans, persist raw evidence, compare historical runs, and export reports and action plans.

The organization operating SignalGEO remains responsible for provider contracts, allowed use, retention requirements, SSO gateway configuration, infrastructure monitoring, and legal review.

## Implemented enterprise capabilities

- Dedicated single-tenant deployment
- PostgreSQL persistence and versioned SQL migrations
- Redis queue and independent background worker
- Run progress, retries, bounded concurrency, and failure capture
- Probe-level checkpoints that avoid duplicate successful calls on job retry
- Exact alias/domain entity matching and attributed official citations
- Valid-provider scoring and clustered confidence intervals
- Projects, run history, recurring schedules, and durable recommendation status
- Raw model-response and citation retention
- Audit logging foundation
- Token authentication for UI and APIs
- Trusted-header SSO mode, workspace context, Origin checks, and rate limits
- Reverse-proxy security headers and request-body limits
- SSRF protections for website audits
- Provider readiness and runtime health checks
- Demo/live data labeling
- Shared retrieval for providers without native search
- English-only product and distribution
- CI, OpenAPI, automated Docker smoke testing, SBOM/provenance build flags, and proprietary license

## Organization-specific production gates

Before exposing the service beyond an internal pilot, the deploying company should complete:

1. Place the app behind the corporate SSO, identity-aware proxy, or zero-trust gateway.
2. Store all secrets in the corporate secret manager and inject them at runtime.
3. Configure managed PostgreSQL and Redis with backups, encryption, and private networking.
4. Set retention periods for raw prompts, responses, citations, and audit logs.
5. Connect application logs and health checks to the corporate observability platform.
6. Review every model provider’s data-processing, geographic, and acceptable-use terms.
7. Run representative cost, rate-limit, and repeated-sampling tests before scheduling scans.
8. Define incident ownership, recovery objectives, and an internal support channel.

## Recommended rollout

1. **Internal validation:** one brand, two providers, five prompts, weekly scans.
2. **Design partner:** three to five brands, controlled provider budget, human review of every recommendation.
3. **Department rollout:** managed database and Redis, corporate SSO, scheduled runs, formal retention rules.
4. **Company-wide availability:** documented service owner, monitoring, backups, chargeback, and SLA/SLO.

## Success criteria

- First website audit in less than ten minutes from deployment
- First live cross-model report within thirty minutes of provider setup
- At least 70% of P0/P1 recommendations judged specific and actionable by brand stakeholders
- Repeat-run movement remains consistent with the reported confidence interval
- At least one implemented action produces directional improvement in mention, citation, or rank within four weeks
