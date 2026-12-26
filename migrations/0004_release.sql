-- Additive only. Existing waitlist, customer, and catalog data stay intact.
CREATE TABLE IF NOT EXISTS auth_challenges (
 email TEXT PRIMARY KEY,
 nonce TEXT NOT NULL,
 code_hash TEXT NOT NULL,
 store_name TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS auth_challenges_expiry ON auth_challenges(expires_at);
CREATE TABLE IF NOT EXISTS product_photos (
 photo_key TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS product_photos_user ON product_photos(user_id);
CREATE TABLE IF NOT EXISTS shop_styles (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 theme TEXT NOT NULL DEFAULT 'light' CHECK(theme IN ('light','dark','linen')),
 layout TEXT NOT NULL DEFAULT 'grid' CHECK(layout IN ('grid','list')),
 corners TEXT NOT NULL DEFAULT 'rounded' CHECK(corners IN ('rounded','square')),
 font TEXT NOT NULL DEFAULT 'modern' CHECK(font IN ('modern','classic'))
);
CREATE TABLE IF NOT EXISTS photo_storage (
 id INTEGER PRIMARY KEY CHECK(id=1),
 bytes INTEGER NOT NULL
);
INSERT OR IGNORE INTO photo_storage(id,bytes) SELECT 1,COALESCE(SUM(length(data)),0) FROM product_photos;
CREATE TRIGGER IF NOT EXISTS photo_storage_limit BEFORE INSERT ON product_photos
WHEN (SELECT bytes FROM photo_storage WHERE id=1)+length(NEW.data)>314572800
BEGIN SELECT RAISE(ABORT,'photo_storage_limit'); END;
CREATE TRIGGER IF NOT EXISTS photo_storage_insert AFTER INSERT ON product_photos
BEGIN UPDATE photo_storage SET bytes=bytes+length(NEW.data) WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS photo_storage_delete AFTER DELETE ON product_photos
BEGIN UPDATE photo_storage SET bytes=MAX(0,bytes-length(OLD.data)) WHERE id=1; END;
