-- Align shipsite_contact_messages with the documented contract
-- (owner-accounts.md, Studio contact inbox): one row per message, id
-- msg_ + 16 hex chars, the page it was sent from, the form's fields as a JSON
-- payload, and the stored time as an ISO string. shipsite_events moves its
-- time to the same ISO shape. The site is pre-launch with no stored rows, so
-- both tables are recreated.
DROP TABLE IF EXISTS shipsite_contact_messages;
CREATE TABLE shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);

DROP TABLE IF EXISTS shipsite_events;
CREATE TABLE shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT
);
