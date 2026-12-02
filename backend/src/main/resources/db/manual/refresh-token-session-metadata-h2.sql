-- Optional schema update for H2 deployments using ddl-auto=validate/none.
-- Default development ddl-auto=update creates these columns automatically.
ALTER TABLE refresh_token ADD COLUMN ip_address VARCHAR(64);
ALTER TABLE refresh_token ADD COLUMN user_agent VARCHAR(512);
ALTER TABLE refresh_token ADD COLUMN device_id VARCHAR(36);
