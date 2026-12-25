CREATE TABLE IF NOT EXISTS waitlist (
 email TEXT PRIMARY KEY,
 seller_type TEXT NOT NULL,
 source TEXT NOT NULL,
 joined_at INTEGER NOT NULL,
 consent_version TEXT NOT NULL,
 removal_hash TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS rate_limits (
 key TEXT PRIMARY KEY,
 count INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS expiry_idx ON rate_limits(expires_at);
