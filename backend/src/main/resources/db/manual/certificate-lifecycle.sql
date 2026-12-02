-- Optional manual SQL migration for deployments using spring.jpa.hibernate.ddl-auto=validate/none.
-- Additive only: preserves all existing certificates as ACTIVE.

ALTER TABLE certificates ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'ACTIVE';
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMP NULL;
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS revoked_reason VARCHAR(500) NULL;
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS revoked_by VARCHAR(120) NULL;

UPDATE certificates SET status = 'ACTIVE' WHERE status IS NULL;
