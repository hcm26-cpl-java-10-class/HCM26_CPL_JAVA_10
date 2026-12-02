-- Apply before starting the safe-deployment profile (ddl-auto=validate).
-- Development databases using ddl-auto=update receive these changes automatically.

ALTER TABLE student_transfers
    ADD COLUMN reason_category VARCHAR(40) NULL;

CREATE TABLE student_transfer_history (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    is_active BOOLEAN NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    transfer_id BIGINT NOT NULL,
    action VARCHAR(30) NOT NULL,
    previous_status VARCHAR(20) NULL,
    new_status VARCHAR(20) NULL,
    action_by BIGINT NULL,
    action_date DATETIME(6) NOT NULL,
    comment VARCHAR(1000) NULL,
    CONSTRAINT fk_transfer_history_transfer FOREIGN KEY (transfer_id)
        REFERENCES student_transfers(id),
    CONSTRAINT fk_transfer_history_actor FOREIGN KEY (action_by)
        REFERENCES users(id),
    INDEX idx_transfer_history_action_date (transfer_id, action_date)
);
