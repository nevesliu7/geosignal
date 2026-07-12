# Enterprise Deployment

## Supported topology

The included Docker Compose stack is a dedicated single-tenant deployment:

```text
Browser / corporate gateway
          |
        Caddy
          |
      Next.js app ---- PostgreSQL
          |                |
        Redis -------- background worker
```

For production, replace the bundled PostgreSQL and Redis containers with managed private services and place the Caddy endpoint behind the company load balancer, WAF, and identity-aware proxy.

## Requirements

- Docker Engine 26 or later
- Docker Compose v2
- 4 CPU cores and 8 GB RAM for an initial internal deployment
- Outbound HTTPS access to selected model providers and public websites
- A private DNS name and TLS termination for production

## Installation

```bash
git clone <your-internal-repository>
cd geosignal
cp .env.example .env
```

Generate and set:

```dotenv
POSTGRES_PASSWORD=<openssl-rand-hex-32>
APP_ACCESS_TOKEN=<openssl-rand-hex-32>
SESSION_SECRET=<openssl-rand-hex-32>
AUTH_MODE=token
```

Add at least one native-search provider key. Add shared search credentials before enabling China-based providers.

Start:

```bash
docker compose up -d --build
```

Inspect status:

```bash
docker compose ps
docker compose logs -f app worker
curl http://localhost:8080/api/health
```

## Database migrations

Docker Compose runs the one-shot `migrate` service before starting the app. Migrations use a PostgreSQL advisory lock, are idempotent, and are tracked in `schema_migrations`.

Manual execution:

```bash
docker compose run --rm migrate
```

Review every new migration in `db/migrations` and back up the database before applying it in production.

## Scaling

- Scale `app` horizontally behind the load balancer. All durable state lives in PostgreSQL or Redis.
- Scale `worker` based on provider rate limits, not only CPU.
- Keep `WORKER_CONCURRENCY × PROVIDER_CONCURRENCY` below the lowest configured provider’s safe concurrent-request limit.
- Use Redis `noeviction`; evicting queue keys can lose job state.
- Run PostgreSQL and Redis on private networks only.

## Corporate SSO

The built-in token login is a secure deployment fallback. SignalGEO also supports a trusted-header mode for an identity-aware proxy.

Recommended production pattern:

1. Put SignalGEO behind the company’s identity-aware proxy or zero-trust gateway.
2. Enforce SSO, MFA, device policy, and group authorization there.
3. Prefer `AUTH_MODE=trusted-header`, configure a 32+ character `TRUSTED_AUTH_SECRET`, and have the gateway inject the configured user, workspace, and secret headers.
4. Restrict the app service so it is reachable exclusively from that gateway; trusted headers are unsafe on a directly reachable service.
5. Use `AUTH_MODE=none` only with `UPSTREAM_AUTH_CONFIRMED=true` and an upstream layer that cannot be bypassed.
6. Keep `APP_ACCESS_TOKEN` available for automation only if required, and rotate it regularly.

## Kubernetes

Use separate Deployments for `app` and `worker`, one migration Job per release, managed PostgreSQL and Redis, Kubernetes Secrets or an external secret operator, a NetworkPolicy that restricts ingress, and an Ingress integrated with the corporate identity layer. Build the `app-runtime` and `worker-runtime` Docker targets separately.
