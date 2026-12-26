-- Additive. Legacy active users retain Plus until a verified Stripe sync updates them.
CREATE TABLE IF NOT EXISTS user_plan_tiers(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 plus_until INTEGER NOT NULL DEFAULT 0, pro_until INTEGER NOT NULL DEFAULT 0,
 sync_version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS billing_checkout_locks(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 lock_id TEXT NOT NULL, expires_at INTEGER NOT NULL
);
