-- Additive migration for optimistic locking on Department updates.
-- Local H2 development with ddl-auto=update applies this column automatically.

ALTER TABLE departments ADD COLUMN IF NOT EXISTS version BIGINT DEFAULT 0 NOT NULL;
UPDATE departments SET version = 0 WHERE version IS NULL;
