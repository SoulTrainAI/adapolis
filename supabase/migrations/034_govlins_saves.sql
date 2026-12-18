-- 034: Govlins saves kept with the player's wallet, so progress follows them
-- between devices. Jason, 2026-12-18.
--
-- One row per signed-in stake address. The save is game progress only (levels,
-- paths, items, cleared quests): Govlins has no points or prizes.
-- Reads and writes go through the service role; no public access.
-- Safe to run more than once. Deletes nothing.

CREATE TABLE IF NOT EXISTS govlins_saves (
  stake_address TEXT PRIMARY KEY,
  save JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE govlins_saves ENABLE ROW LEVEL SECURITY;
GRANT ALL ON govlins_saves TO service_role;
