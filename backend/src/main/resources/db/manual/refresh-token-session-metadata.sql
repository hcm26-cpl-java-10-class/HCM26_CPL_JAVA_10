-- Optional schema update for MySQL deployments using ddl-auto=validate/none.
-- Default development ddl-auto=update creates these columns automatically.
ALTER TABLE refresh_token
    ADD COLUMN ip_address VARCHAR(64) NULL,
    ADD COLUMN user_agent VARCHAR(512) NULL,
    ADD COLUMN device_id VARCHAR(36) NULL;
