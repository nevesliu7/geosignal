# Operations and Recovery

## Health

`GET /api/health` reports application version, sanitized PostgreSQL and Redis status, queue mode, and configured/ready provider counts. Provider names and credentials are not exposed by this public probe. Set `REQUIRE_ENTERPRISE_SERVICES=true` to return HTTP 503 when PostgreSQL, Redis, or every provider is unavailable.

## Logs

App and worker logs are JSON-compatible where operational events are emitted. Collect stdout and stderr with the company logging agent. Alert on:

- `run.failed`
- `worker.error`
- PostgreSQL or Redis health failures
- Provider failure rate above the team threshold
- Run latency above the expected window
- Queue depth or oldest-job age
- Scheduled-run lag
- Probe checkpoint growth

## Backups

Back up PostgreSQL at least daily and before schema migrations. Test point-in-time recovery. Redis contains queue state and uses append-only persistence in the bundled stack, but PostgreSQL remains the system of record for completed runs.

Example logical backup for the bundled stack:

```bash
docker compose exec -T postgres pg_dump -U signalgeo -d signalgeo -Fc > signalgeo.dump
```

Restore into a new database and validate `/api/health` before switching traffic.

## Upgrades

1. Back up PostgreSQL.
2. Review dependency and model changes.
3. Build and scan the new image.
4. Run tests and migrations in staging.
5. Validate at least one demo run, website audit, and limited live run.
6. Deploy app, run migrations once, then deploy workers.
7. Monitor failure rate, queue depth, latency, and provider cost.

## Provider incidents

Provider failures are stored separately from absent brand mentions. Do not interpret timeouts, refusals, rate limits, or search failures as zero visibility. Disable an unhealthy provider or reduce concurrency, then rerun the fixed sample after service recovery.

Each successful provider observation is checkpointed before aggregation. A retried BullMQ job loads checkpoints and reruns only missing probes. `PROVIDER_TIMEOUT_MS`, `PROVIDER_MAX_RESPONSE_BYTES`, and `PROBE_ATTEMPTS` bound upstream work.

## Scheduling

The worker polls due schedules using a transaction and `FOR UPDATE SKIP LOCKED`. This permits multiple workers without duplicate schedule claims. Monitor `schedule.enqueued` and `schedule.error` events and keep worker clocks synchronized.

## Data deletion

Completed run data is linked through foreign keys. Implement organization-specific retention automation against `runs`, `site_audits`, and `audit_log`. Deleting a run cascades to observations and citations.
