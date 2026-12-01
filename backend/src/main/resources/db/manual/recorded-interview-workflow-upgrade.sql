-- Additive schema for assigned reviewers and durable AI analysis retries.
-- Development ddl-auto=update creates these columns and the index automatically.
-- Apply this script before starting a database with ddl-auto=validate.

SET @add_assigned_reviewer = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'assigned_reviewer_user_id') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN assigned_reviewer_user_id BIGINT NULL'
);
PREPARE recorded_interview_workflow_schema FROM @add_assigned_reviewer;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_ai_analysis_status = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_analysis_status') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_analysis_status VARCHAR(20) NOT NULL DEFAULT ''NOT_REQUESTED'''
);
PREPARE recorded_interview_workflow_schema FROM @add_ai_analysis_status;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_ai_analysis_attempts = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_analysis_attempts') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_analysis_attempts INT NOT NULL DEFAULT 0'
);
PREPARE recorded_interview_workflow_schema FROM @add_ai_analysis_attempts;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_ai_analysis_next_attempt = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_analysis_next_attempt_at') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_analysis_next_attempt_at DATETIME(6) NULL'
);
PREPARE recorded_interview_workflow_schema FROM @add_ai_analysis_next_attempt;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_ai_analysis_lease = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_analysis_lease_expires_at') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_analysis_lease_expires_at DATETIME(6) NULL'
);
PREPARE recorded_interview_workflow_schema FROM @add_ai_analysis_lease;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_ai_analysis_error = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_analysis_error') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_analysis_error VARCHAR(500) NULL'
);
PREPARE recorded_interview_workflow_schema FROM @add_ai_analysis_error;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_reviewer_fk = IF(
    (SELECT COUNT(*) FROM information_schema.table_constraints
     WHERE constraint_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND constraint_name = 'fk_recorded_interview_assigned_reviewer') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD CONSTRAINT fk_recorded_interview_assigned_reviewer FOREIGN KEY (assigned_reviewer_user_id) REFERENCES users(id)'
);
PREPARE recorded_interview_workflow_schema FROM @add_reviewer_fk;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;

SET @add_ai_queue_index = IF(
    (SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND index_name = 'ix_recorded_interview_ai_queue') > 0,
    'SELECT 1',
    'CREATE INDEX ix_recorded_interview_ai_queue ON recorded_interview_invitations (status, ai_analysis_status, ai_analysis_next_attempt_at)'
);
PREPARE recorded_interview_workflow_schema FROM @add_ai_queue_index;
EXECUTE recorded_interview_workflow_schema;
DEALLOCATE PREPARE recorded_interview_workflow_schema;
