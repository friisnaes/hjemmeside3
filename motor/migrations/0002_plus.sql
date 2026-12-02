-- Abonnement+: én time med Thomas pr. kvartal. Plan på abonnement og invitation, og samtalerne.
ALTER TABLE subscriptions ADD COLUMN plan TEXT NOT NULL DEFAULT 'basis';
ALTER TABLE invites ADD COLUMN plan TEXT NOT NULL DEFAULT 'basis';

CREATE TABLE IF NOT EXISTS samtaler (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kvartal TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'bestilt',
  note TEXT,
  requested_at INTEGER NOT NULL,
  booked_at INTEGER,
  held_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS samtaler_user ON samtaler(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS samtaler_user_kvartal ON samtaler(user_id, kvartal);
