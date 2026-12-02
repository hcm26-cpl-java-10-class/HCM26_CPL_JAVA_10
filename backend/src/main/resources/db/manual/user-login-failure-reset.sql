-- Optional schema update for MySQL deployments using ddl-auto=validate/none.
-- Default development ddl-auto=update creates this column automatically.
ALTER TABLE users
    ADD COLUMN login_failure_reset_at DATETIME(6) NULL;
