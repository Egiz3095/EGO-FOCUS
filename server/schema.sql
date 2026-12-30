CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reminders (device_id TEXT NOT NULL, rid TEXT NOT NULL, fire_at INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (device_id, rid));
CREATE INDEX IF NOT EXISTS reminders_fire_at ON reminders (fire_at);
-- Encrypted multi-device sync (end-to-end: the server only ever sees ciphertext).
CREATE TABLE IF NOT EXISTS sync_spaces (space TEXT PRIMARY KEY, seq INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sync_items (space TEXT NOT NULL, k TEXT NOT NULL, ts INTEGER NOT NULL, del INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (space, k));
CREATE INDEX IF NOT EXISTS sync_items_seq ON sync_items (space, seq);
-- Every committed change gets the next sequence number of its space, inside
-- the same statement, so a reader paging by seq can never skip a change.
CREATE TRIGGER IF NOT EXISTS sync_items_ins AFTER INSERT ON sync_items BEGIN
  UPDATE sync_spaces SET seq = seq + 1, bytes = bytes + NEW.size, updated_at = NEW.ts WHERE space = NEW.space;
  UPDATE sync_items SET seq = (SELECT seq FROM sync_spaces WHERE space = NEW.space) WHERE space = NEW.space AND k = NEW.k;
END;
CREATE TRIGGER IF NOT EXISTS sync_items_upd AFTER UPDATE OF ts, del, data ON sync_items BEGIN
  UPDATE sync_spaces SET seq = seq + 1, bytes = bytes - OLD.size + NEW.size, updated_at = NEW.ts WHERE space = NEW.space;
  UPDATE sync_items SET seq = (SELECT seq FROM sync_spaces WHERE space = NEW.space) WHERE space = NEW.space AND k = NEW.k;
END;
-- Calendar subscription feeds (opt-in): ICS text at a secret link; only a hash of the link token is stored.
CREATE TABLE IF NOT EXISTS ics_feeds (id TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at INTEGER NOT NULL);
-- 5.7.7: what the scheduler last did (one row per device / one row overall), to tell a silent failure.
CREATE TABLE IF NOT EXISTS push_log (device_id TEXT PRIMARY KEY, at INTEGER NOT NULL, status INTEGER NOT NULL, rid TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cron_log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, due INTEGER NOT NULL, err TEXT NOT NULL DEFAULT '');
-- 5.11.2: devices that share one sync space share one reminders list (stored under owner «s:<space>»),
-- so finishing or postponing a task on one device cancels its reminders on all of them.
CREATE TABLE IF NOT EXISTS device_space (device_id TEXT PRIMARY KEY, space TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS device_space_space ON device_space (space);
