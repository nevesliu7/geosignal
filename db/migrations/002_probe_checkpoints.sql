ALTER TABLE observations ADD COLUMN IF NOT EXISTS probe_key TEXT;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS repetition INTEGER NOT NULL DEFAULT 1;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS usage JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE observations SET probe_key = CONCAT(provider, ':legacy:', id) WHERE probe_key IS NULL;
ALTER TABLE observations ALTER COLUMN probe_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS observations_run_probe_key_idx ON observations(run_id, probe_key);
