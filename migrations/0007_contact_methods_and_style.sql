-- Additive. Legacy shops.contact remains intact; API falls back to it if no new contact row.
CREATE TABLE IF NOT EXISTS shop_contact_methods (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 methods TEXT NOT NULL CHECK(json_valid(methods) AND json_type(methods)='array' AND json_array_length(methods)<=3)
);
CREATE TABLE IF NOT EXISTS shop_design_options (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 card_style TEXT NOT NULL DEFAULT 'classic' CHECK(card_style IN ('classic','bordered','quiet','lifted')),
 header_spacing TEXT NOT NULL DEFAULT 'regular' CHECK(header_spacing IN ('tight','regular','airy','gallery'))
);
