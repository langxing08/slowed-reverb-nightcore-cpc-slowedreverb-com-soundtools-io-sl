-- 001_init: Slowed and Reverb — Google sessions, plan catalog, Waffo orders,
-- contact inbox, first-party event log. Idempotent, append-only.
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_google_sub ON sessions(google_sub);

CREATE TABLE IF NOT EXISTS pay_plans (
  tier TEXT PRIMARY KEY,
  price_usd REAL,
  limits_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
INSERT OR REPLACE INTO pay_plans (tier, price_usd, limits_json, active) VALUES
  ('free', NULL, '{"usage_per_month":20,"max_file_mb":50,"batch_size":null,"formats":["mp3-192"]}', 1),
  ('pro', 3, '{"usage_per_month":100,"max_file_mb":200,"batch_size":10,"formats":["mp3-192","mp3-320","wav-16","wav-24"]}', 1);

CREATE TABLE IF NOT EXISTS pay_orders (
  id TEXT PRIMARY KEY,
  buyer_google_sub TEXT,
  tier TEXT NOT NULL,
  amount_usd REAL,
  status TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_order_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  webhook_updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_pay_orders_buyer ON pay_orders(buyer_google_sub, status);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contact_created ON shipsite_contact_messages(created_at);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at INTEGER NOT NULL,
  visitor TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_time ON shipsite_events(occurred_at);
