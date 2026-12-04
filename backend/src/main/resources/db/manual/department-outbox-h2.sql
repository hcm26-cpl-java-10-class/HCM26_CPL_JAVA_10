-- Additive Department transaction outbox for deployments using H2 with ddl-auto=validate/none.

CREATE TABLE IF NOT EXISTS department_outbox_events (
    event_id UUID NOT NULL PRIMARY KEY,
    department_id BIGINT NOT NULL,
    event_type VARCHAR(60) NOT NULL,
    event_key VARCHAR(180) NOT NULL,
    payload_json CLOB NOT NULL,
    status VARCHAR(20) NOT NULL,
    attempt_count INT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    published_at TIMESTAMP NULL,
    CONSTRAINT uk_department_outbox_event_key UNIQUE (event_key)
);

CREATE INDEX IF NOT EXISTS idx_department_outbox_status_created_at
    ON department_outbox_events (status, created_at);
