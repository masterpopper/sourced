-- Add delivery/confirmation metadata without replacing existing waitlist data.
CREATE TABLE IF NOT EXISTS waitlist_delivery (
  email TEXT PRIMARY KEY REFERENCES waitlist(email) ON DELETE CASCADE,
  confirmation_hash TEXT NOT NULL UNIQUE,
  removal_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK(status IN ('sending','accepted','failed','rate_limited')),
  attempted_at INTEGER NOT NULL,
  sent_at INTEGER,
  confirmed_at INTEGER,
  provider_id TEXT
);
CREATE INDEX IF NOT EXISTS waitlist_delivery_confirmed_idx ON waitlist_delivery(confirmed_at);
