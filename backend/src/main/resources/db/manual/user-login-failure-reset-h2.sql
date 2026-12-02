-- Optional schema update for H2 deployments using ddl-auto=validate/none.
-- Default development ddl-auto=update creates this column automatically.
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_failure_reset_at TIMESTAMP;
