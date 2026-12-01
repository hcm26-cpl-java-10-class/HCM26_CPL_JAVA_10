-- Optional schema update for MySQL deployments using ddl-auto=validate/none.
-- Default development ddl-auto=update creates these columns automatically.
ALTER TABLE role_access_requests
    ADD COLUMN duration_days INT NULL,
    ADD COLUMN expires_at DATETIME(6) NULL;

ALTER TABLE role_access_requests
    MODIFY COLUMN status ENUM(
        'PENDING',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
        'REVOKED',
        'EXPIRED'
    ) NOT NULL;

CREATE INDEX idx_role_access_request_status_expires
    ON role_access_requests (status, expires_at);
