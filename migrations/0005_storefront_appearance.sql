-- Additive, idempotent. Existing shop styles, inventory, waitlist, and purchases stay intact.
CREATE TABLE IF NOT EXISTS shop_appearance (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 header_style TEXT NOT NULL DEFAULT 'classic' CHECK(header_style IN ('classic','centered','banner')),
 density TEXT NOT NULL DEFAULT 'standard' CHECK(density IN ('standard','compact','spacious')),
 image_shape TEXT NOT NULL DEFAULT 'landscape' CHECK(image_shape IN ('landscape','square','portrait')),
 button_style TEXT NOT NULL DEFAULT 'solid' CHECK(button_style IN ('solid','outline')),
 tagline TEXT NOT NULL DEFAULT 'Independent seller',
 collection_title TEXT NOT NULL DEFAULT 'Browse products',
 cta TEXT NOT NULL DEFAULT 'Contact seller',
 footer_note TEXT NOT NULL DEFAULT 'Contact seller to arrange purchase.',
 monogram INTEGER NOT NULL DEFAULT 0 CHECK(monogram IN (0,1)),
 hide_brand INTEGER NOT NULL DEFAULT 0 CHECK(hide_brand IN (0,1))
);
