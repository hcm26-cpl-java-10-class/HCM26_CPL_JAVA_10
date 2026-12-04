-- Additive migration for optimistic locking on Department updates.
-- Apply once before deploying with ddl-auto=validate/none.

ALTER TABLE departments ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
