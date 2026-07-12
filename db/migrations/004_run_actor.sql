ALTER TABLE runs
  ADD COLUMN IF NOT EXISTS actor TEXT NOT NULL DEFAULT 'system';

CREATE INDEX IF NOT EXISTS runs_workspace_actor_idx
  ON runs(workspace_id, actor, created_at DESC);
