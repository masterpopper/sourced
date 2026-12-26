-- Additive and safe to rerun. Existing single-photo listings become galleries.
CREATE TABLE IF NOT EXISTS product_gallery (
 product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 image_id TEXT NOT NULL,
 photo_key TEXT NOT NULL UNIQUE,
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 7),
 PRIMARY KEY(product_id,image_id),
 UNIQUE(product_id,position)
);
-- Preserve existing cover images, including legacy R2-backed images.
INSERT OR IGNORE INTO product_gallery(product_id,image_id,photo_key,position)
 SELECT id,id,photo_key,0 FROM products WHERE photo_key IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM product_gallery g WHERE g.product_id=products.id);
