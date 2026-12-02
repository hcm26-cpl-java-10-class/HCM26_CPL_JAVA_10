-- Nullable login timestamp required by User.lastLoginAt.
-- Apply to the reviewed existing H2 database after taking an offline backup.
-- Existing users retain NULL until their next successful login.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP(6);
