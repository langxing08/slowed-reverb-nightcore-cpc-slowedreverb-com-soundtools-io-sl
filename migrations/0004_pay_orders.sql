-- Orders (owner-accounts.md, "What the webhook keeps up to date"): one row
-- per completed checkout, written only by the Worker's own payment-webhook
-- code after the provider's signature verifies. The checkout id is unique,
-- so a provider retry records the order — and its checkout_completed event
-- — exactly once. The site sells nothing today (the pricing contract holds
-- sales, "coming soon"), so nothing writes here until the first real
-- checkout lands.
CREATE TABLE IF NOT EXISTS shipsite_orders (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  mode TEXT NOT NULL,
  checkout_id TEXT NOT NULL UNIQUE,
  plan TEXT,
  amount_usd REAL,
  currency TEXT,
  status TEXT NOT NULL,
  account_id TEXT,
  provider_customer TEXT,
  provider_subscription TEXT,
  provider_payment TEXT,
  provider_invoice TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
