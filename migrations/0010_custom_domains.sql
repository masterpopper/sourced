-- One paid Pro storefront hostname per account. Pending and uncertain requests
-- occupy a slot until Cloudflare confirms removal.
CREATE TABLE IF NOT EXISTS shop_custom_domains (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
 hostname TEXT NOT NULL UNIQUE COLLATE NOCASE,
 cf_id TEXT UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('provisioning','pending','active','error','removing')),
 records_json TEXT NOT NULL DEFAULT '[]',
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shop_custom_domains_status ON shop_custom_domains(status);
