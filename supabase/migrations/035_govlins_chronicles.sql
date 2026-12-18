-- 035: Card stories (chronicles) and server-checked quests for Govlins.
-- Jason, 2026-12-18: each NFT copy keeps its own level, path and bosses beaten,
-- stored by ADApolis (not in the NFT). Progress moves into a card only after the
-- server has checked it. Needs 034. Safe to run more than once. Deletes nothing.

-- One row per minted card copy that has a story. Public reads, so buyers can
-- check a card's level before trading; writes by the service role only.
CREATE TABLE IF NOT EXISTS govlins_chronicles (
  policy_id TEXT NOT NULL,
  asset_name TEXT NOT NULL,
  network TEXT NOT NULL,
  drep_id TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  path TEXT,
  hits TEXT[] NOT NULL DEFAULT '{}',
  quests INTEGER NOT NULL DEFAULT 0,
  bound BOOLEAN NOT NULL DEFAULT FALSE,
  history JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (policy_id, asset_name)
);
CREATE INDEX IF NOT EXISTS govlins_chronicles_drep ON govlins_chronicles (drep_id);
ALTER TABLE govlins_chronicles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS govlins_chronicles_read ON govlins_chronicles;
CREATE POLICY govlins_chronicles_read ON govlins_chronicles FOR SELECT USING (true);
GRANT SELECT ON govlins_chronicles TO anon, authenticated;
GRANT ALL ON govlins_chronicles TO service_role;

-- Quests started by signed-in players: the dice seed and the party as it was,
-- so the server can replay the player's moves when the quest ends.
CREATE TABLE IF NOT EXISTS govlins_runs (
  id TEXT PRIMARY KEY,
  stake_address TEXT NOT NULL,
  quest TEXT NOT NULL,
  seed TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled', 'void')),
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS govlins_runs_open ON govlins_runs (stake_address) WHERE status = 'open';
ALTER TABLE govlins_runs ENABLE ROW LEVEL SECURITY;
GRANT ALL ON govlins_runs TO service_role;

-- XP earned while signed in, per DRep: the only free progress that can move into a card.
ALTER TABLE govlins_saves ADD COLUMN IF NOT EXISTS verified JSONB NOT NULL DEFAULT '{}';
