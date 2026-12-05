-- Additive fields for consented AI analysis and focus-violation tracking.
-- Default development ddl-auto=update creates these columns automatically.
-- Apply this script before starting a database with ddl-auto=validate.

SET @add_transcript_snapshot = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'transcript_snapshot') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN transcript_snapshot LONGTEXT NULL'
);
PREPARE recorded_interview_ai_schema FROM @add_transcript_snapshot;
EXECUTE recorded_interview_ai_schema;
DEALLOCATE PREPARE recorded_interview_ai_schema;

SET @add_ai_suggestions_snapshot = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_suggestions_snapshot') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_suggestions_snapshot LONGTEXT NULL'
);
PREPARE recorded_interview_ai_schema FROM @add_ai_suggestions_snapshot;
EXECUTE recorded_interview_ai_schema;
DEALLOCATE PREPARE recorded_interview_ai_schema;

SET @add_ai_model_snapshot = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_model_snapshot') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_model_snapshot VARCHAR(120) NULL'
);
PREPARE recorded_interview_ai_schema FROM @add_ai_model_snapshot;
EXECUTE recorded_interview_ai_schema;
DEALLOCATE PREPARE recorded_interview_ai_schema;

SET @add_ai_analyzed_at = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_analyzed_at') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_analyzed_at DATETIME(6) NULL'
);
PREPARE recorded_interview_ai_schema FROM @add_ai_analyzed_at;
EXECUTE recorded_interview_ai_schema;
DEALLOCATE PREPARE recorded_interview_ai_schema;

SET @add_ai_processing_consent = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'ai_processing_consent_at') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN ai_processing_consent_at DATETIME(6) NULL'
);
PREPARE recorded_interview_ai_schema FROM @add_ai_processing_consent;
EXECUTE recorded_interview_ai_schema;
DEALLOCATE PREPARE recorded_interview_ai_schema;

SET @add_focus_violation_count = IF(
    (SELECT COUNT(*) FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'recorded_interview_invitations'
       AND column_name = 'focus_violation_count') > 0,
    'SELECT 1',
    'ALTER TABLE recorded_interview_invitations ADD COLUMN focus_violation_count INT NOT NULL DEFAULT 0'
);
PREPARE recorded_interview_ai_schema FROM @add_focus_violation_count;
EXECUTE recorded_interview_ai_schema;
DEALLOCATE PREPARE recorded_interview_ai_schema;
