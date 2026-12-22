-- Restore purchase by verified identity: remember the signed-in buyer's
-- Google email on the order, so the same identity on another device can be
-- matched to its paid order server-side (backend/pay.mjs verifiedBuyer).
ALTER TABLE shipsite_orders ADD COLUMN buyer_email TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_buyer_email ON shipsite_orders (buyer_email, status);
