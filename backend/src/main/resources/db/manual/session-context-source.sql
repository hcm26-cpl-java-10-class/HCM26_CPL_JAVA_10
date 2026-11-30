-- Apply once before starting the safe-deployment profile, which validates the schema.
-- Leave existing rows NULL because a numeric ID does not identify its directory.
ALTER TABLE sessions ADD COLUMN context_source VARCHAR(8)
    CHECK (context_source IN ('INTERNAL', 'EXTERNAL'));
