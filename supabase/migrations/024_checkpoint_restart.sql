ALTER TABLE households
  ADD COLUMN IF NOT EXISTS checkpoint_month TEXT
    CHECK (checkpoint_month IS NULL OR checkpoint_month ~ '^\d{4}-\d{2}$');

COMMENT ON COLUMN households.checkpoint_month IS
  'Restart month (YYYY-MM). Transactions dated before this month are archived history.';
