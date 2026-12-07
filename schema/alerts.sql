-- Startboard job alerts (Cloudflare D1, free tier). Safe to re-run.
CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',      -- pending | active | unsubscribed | bounced
  keywords TEXT NOT NULL DEFAULT '[]',         -- JSON array of strings
  depts TEXT NOT NULL DEFAULT '[]',            -- JSON array (Engineering, Product, ...)
  levels TEXT NOT NULL DEFAULT '[]',           -- JSON array (Junior, Mid, Senior, ...)
  workplace TEXT NOT NULL DEFAULT 'any',       -- any | Remote | Hybrid | On-site
  locations TEXT NOT NULL DEFAULT '[]',        -- JSON array of city/state strings
  include_remote INTEGER NOT NULL DEFAULT 0,
  confirm_hash TEXT,
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  unsub_at TEXT,
  last_feed_at TEXT,                           -- generatedAt of the last job feed processed for this person
  last_sent_at TEXT,
  last_sent_day TEXT,                          -- YYYY-MM-DD (America/New_York) of last digest
  err_count INTEGER NOT NULL DEFAULT 0,
  consent_at TEXT,
  consent_kind TEXT,
  signup_src TEXT
);
CREATE INDEX IF NOT EXISTS idx_sub_status ON subscribers(status, last_sent_day);
CREATE INDEX IF NOT EXISTS idx_sub_confirm ON subscribers(confirm_hash);

CREATE TABLE IF NOT EXISTS sent (
  sub_id INTEGER NOT NULL,
  job_id TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (sub_id, job_id)
);

CREATE TABLE IF NOT EXISTS rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

-- Only written when MAIL_MODE=dryrun (the would-be emails). Pruned after 3 days.
CREATE TABLE IF NOT EXISTS dry_emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  to_addr TEXT NOT NULL,
  subject TEXT NOT NULL,
  text_body TEXT NOT NULL,
  html_body TEXT NOT NULL,
  headers TEXT NOT NULL
);
