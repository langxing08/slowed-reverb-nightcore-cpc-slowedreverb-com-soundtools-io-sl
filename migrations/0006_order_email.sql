-- 0006: the buyer email on orders, for purchase restore.
--
-- A guest checkout collects the buyer's email at the provider's hosted
-- page; the paid webhook stores it on the order row. A signed-in buyer's
-- verified session email rides along at checkout start. Signing in with
-- that same Google account on any device then matches the paid order
-- server-side (/api/auth/me) and restores the entitlement — the order
-- itself is never granted from a URL.
ALTER TABLE shipsite_orders ADD COLUMN email TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_email ON shipsite_orders (email, status);
