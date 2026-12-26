-- One seller-owned PNG logo; no new storage binding or database.
CREATE TABLE IF NOT EXISTS shop_logos (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 data BLOB NOT NULL CHECK(length(data)<=102400),
 revision TEXT NOT NULL
);
-- An upsert may run both insert and update triggers. The insert guard checks
-- only truly new records so that replacement is charged by its byte delta.
CREATE TRIGGER IF NOT EXISTS shop_logos_limit_insert BEFORE INSERT ON shop_logos
WHEN NOT EXISTS(SELECT 1 FROM shop_logos WHERE user_id=NEW.user_id)
 AND (SELECT bytes FROM photo_storage WHERE id=1)+length(NEW.data)>314572800
BEGIN SELECT RAISE(ABORT,'photo_storage_limit'); END;
CREATE TRIGGER IF NOT EXISTS shop_logos_limit_update BEFORE UPDATE OF data ON shop_logos
WHEN length(NEW.data)>length(OLD.data)
 AND (SELECT bytes FROM photo_storage WHERE id=1)+length(NEW.data)-length(OLD.data)>314572800
BEGIN SELECT RAISE(ABORT,'photo_storage_limit'); END;
CREATE TRIGGER IF NOT EXISTS shop_logos_insert AFTER INSERT ON shop_logos
BEGIN UPDATE photo_storage SET bytes=bytes+length(NEW.data) WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS shop_logos_update AFTER UPDATE OF data ON shop_logos
BEGIN UPDATE photo_storage SET bytes=bytes+length(NEW.data)-length(OLD.data) WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS shop_logos_delete AFTER DELETE ON shop_logos
BEGIN UPDATE photo_storage SET bytes=MAX(0,bytes-length(OLD.data)) WHERE id=1; END;
