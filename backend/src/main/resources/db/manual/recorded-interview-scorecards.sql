-- Additive schema for recorded interview rubric snapshots and reviewer scorecards.
-- Default development ddl-auto=update creates these changes automatically.
-- Apply this script before starting a database with ddl-auto=validate.

SET @has_rubric_snapshot = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'recorded_interview_invitations'
      AND column_name = 'rubric_snapshot'
);
SET @add_rubric_snapshot = IF(
    @has_rubric_snapshot > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN rubric_snapshot LONGTEXT NULL'
);
PREPARE recorded_interview_schema FROM @add_rubric_snapshot;
EXECUTE recorded_interview_schema;
DEALLOCATE PREPARE recorded_interview_schema;

SET @has_feedback_token_hash = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'recorded_interview_invitations'
      AND column_name = 'feedback_token_hash'
);
SET @add_feedback_token_hash = IF(
    @has_feedback_token_hash > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN feedback_token_hash VARCHAR(64) NULL'
);
PREPARE recorded_interview_schema FROM @add_feedback_token_hash;
EXECUTE recorded_interview_schema;
DEALLOCATE PREPARE recorded_interview_schema;

SET @has_feedback_token_unique = (
    SELECT COUNT(*) FROM information_schema.statistics
    WHERE table_schema = DATABASE()
      AND table_name = 'recorded_interview_invitations'
      AND index_name = 'uk_recorded_interview_feedback_token'
);
SET @add_feedback_token_unique = IF(
    @has_feedback_token_unique > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD CONSTRAINT uk_recorded_interview_feedback_token UNIQUE (feedback_token_hash)'
);
PREPARE recorded_interview_schema FROM @add_feedback_token_unique;
EXECUTE recorded_interview_schema;
DEALLOCATE PREPARE recorded_interview_schema;

CREATE TABLE IF NOT EXISTS recorded_interview_scorecards (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    is_active BOOLEAN NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    invitation_id BIGINT NOT NULL,
    reviewer_user_id BIGINT NULL,
    private_notes LONGTEXT NULL,
    overall_feedback LONGTEXT NULL,
    recommendation VARCHAR(40) NULL,
    scores_json LONGTEXT NULL,
    submitted_at DATETIME(6) NULL,
    published_at DATETIME(6) NULL,
    version BIGINT NULL,
    CONSTRAINT uk_recorded_interview_scorecard_invitation UNIQUE (invitation_id),
    CONSTRAINT fk_recorded_interview_scorecard_invitation
        FOREIGN KEY (invitation_id) REFERENCES recorded_interview_invitations(id),
    CONSTRAINT fk_recorded_interview_scorecard_reviewer
        FOREIGN KEY (reviewer_user_id) REFERENCES users(id)
);
