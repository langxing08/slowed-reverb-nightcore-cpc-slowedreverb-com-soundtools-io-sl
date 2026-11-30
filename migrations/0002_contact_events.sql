-- The staging database had the removed auth/pay scaffold applied as 0001;
-- this migration carries the tables the site really uses and retires the
-- scaffold tables. Production applies 0001 + 0002 fresh.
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
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS pay_plans;
DROP TABLE IF EXISTS pay_orders;
