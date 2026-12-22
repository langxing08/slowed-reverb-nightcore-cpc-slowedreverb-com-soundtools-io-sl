// The tables the site's own routes write, in their final shape — the state
// migrations/0003_contact_schema.sql + 0004_pay_orders.sql leave the database
// in. The migration files stay the record and are applied by hand to each
// environment (npx wrangler d1 migrations apply DB --env … --remote); this
// bootstrap exists so a fresh database — the build check's local backend, or
// any new environment before its migrations land — records the site's events,
// contact messages and orders instead of answering 500 "no such table". The
// page's mount-time paywall_shown was the first request a fresh database ever
// saw, which is what surfaced the gap. Idempotent: run once per isolate, on
// the first write-bearing request; a failed attempt clears the promise so the
// next request retries.
let ready = null;

export function ensureSchema(db) {
  if (!ready) {
    ready = db
      .batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_events (
          id TEXT PRIMARY KEY,
          name TEXT,
          path TEXT,
          props TEXT,
          occurred_at TEXT
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
          id TEXT PRIMARY KEY,
          path TEXT,
          payload TEXT,
          created_at TEXT
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_orders (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL,
          mode TEXT NOT NULL,
          checkout_id TEXT NOT NULL UNIQUE,
          plan TEXT,
          period TEXT,
          licence_key TEXT,
          buyer_token TEXT,
          buyer_email TEXT,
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
        )`),
        db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_licence ON shipsite_orders (licence_key)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_buyer_token ON shipsite_orders (buyer_token, status)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_buyer_email ON shipsite_orders (buyer_email, status)`),
      ])
      .catch((err) => {
        ready = null;
        throw err;
      });
  }
  return ready;
}
