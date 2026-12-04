-- Optional manual SQL migration for deployments using spring.jpa.hibernate.ddl-auto=validate/none.
-- Default development ddl-auto=update creates this table automatically from CertificatePredictionHistory.
-- Additive only: does not alter or delete existing certificates, enrollments, progress, or user data.

CREATE TABLE IF NOT EXISTS certificate_prediction_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    enrollment_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    course_id BIGINT NOT NULL,
    completion_probability DOUBLE NOT NULL,
    certificate_probability DOUBLE NOT NULL,
    risk_level VARCHAR(16) NOT NULL,
    predicted_completion_date DATE NULL,
    prediction_horizon_days INT NOT NULL,
    model_version VARCHAR(64) NOT NULL,
    prediction_factors TEXT NULL,
    snapshot_date DATE NOT NULL,
    predicted_at TIMESTAMP NOT NULL,
    CONSTRAINT uk_cert_pred_enrollment_date_model UNIQUE (enrollment_id, snapshot_date, model_version),
    CONSTRAINT fk_cert_pred_enrollment FOREIGN KEY (enrollment_id)
        REFERENCES course_enrollments(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cert_pred_enrollment_time
    ON certificate_prediction_history (enrollment_id, predicted_at);

CREATE INDEX IF NOT EXISTS idx_cert_pred_course_date
    ON certificate_prediction_history (course_id, snapshot_date);

CREATE INDEX IF NOT EXISTS idx_cert_pred_risk_date
    ON certificate_prediction_history (risk_level, snapshot_date);
