-- The licence-key sale (pricing contract, 2026-12): the site sells Pro as a
-- licence key (SRV-XXXXX-XXXXX-XXXXX-XXXXX), no account needed — the buyer
-- pays on Waffo's hosted checkout and receives the key in the browser.
-- Three columns join that model onto shipsite_orders:
--   period      monthly | annual — which price the checkout charged
--   licence_key the granted key (unique, written only by the grant, once
--               per paid checkout, so a provider retry cannot mint another)
--   buyer_token the opaque guest session token the checkout was opened with
--               (Set-Cookie at checkout, read on return) — binds the buyer
--               to their pending order without an account
-- Applied to preview and production with:
--   npx wrangler d1 migrations apply DB --env preview --remote
--   npx wrangler d1 migrations apply DB --env production --remote
ALTER TABLE shipsite_orders ADD COLUMN period TEXT;
ALTER TABLE shipsite_orders ADD COLUMN licence_key TEXT;
ALTER TABLE shipsite_orders ADD COLUMN buyer_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_licence ON shipsite_orders (licence_key);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_token ON shipsite_orders (buyer_token, status);
