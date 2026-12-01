-- H2 counterpart for local deployments using ddl-auto=validate/none.
ALTER TABLE role_access_requests ADD COLUMN duration_days INT;
ALTER TABLE role_access_requests ADD COLUMN expires_at TIMESTAMP;

ALTER TABLE role_access_requests
    ALTER COLUMN status ENUM(
        'PENDING',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
        'REVOKED',
        'EXPIRED'
    ) NOT NULL;

CREATE INDEX idx_role_access_request_status_expires
    ON role_access_requests (status, expires_at);
