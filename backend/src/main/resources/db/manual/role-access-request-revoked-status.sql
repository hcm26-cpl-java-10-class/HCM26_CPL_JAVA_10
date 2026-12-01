-- MySQL 8 migration: allow requests to transition to REVOKED.
ALTER TABLE role_access_requests
    MODIFY COLUMN status ENUM(
        'PENDING',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
        'REVOKED'
    ) NOT NULL;
