-- H2 counterpart for local databases using the H2 dialect.
ALTER TABLE role_access_requests
    ALTER COLUMN status ENUM(
        'PENDING',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
        'REVOKED'
    ) NOT NULL;
