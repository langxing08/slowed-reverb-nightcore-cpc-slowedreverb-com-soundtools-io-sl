-- Slowed and Reverb: contact inbox + first-party page event log.
-- Applied by hand after every change:
--   npx wrangler d1 migrations apply DB --env preview --remote
--   npx wrangler d1 migrations apply DB --env production --remote
-- This site sells nothing and signs nobody in, so there are no session or
-- order tables (the earlier auth/pay scaffold was removed with the plan).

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
