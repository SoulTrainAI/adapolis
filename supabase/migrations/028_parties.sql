-- Parties (2026-11-30): five governance platforms plus Independent.
-- Each DRep is placed in the party whose platform best matches their votes,
-- from public proposal tags, and can declare a different party with their
-- DRep key. Display, card traits and matching only: never scoring (Cardinal Rule).
-- Safe to run more than once. Deletes nothing.

-- What each proposal is, so platforms can predict a vote on it.
CREATE TABLE IF NOT EXISTS proposal_tags (
  proposal_id TEXT PRIMARY KEY REFERENCES proposals(proposal_id),
  founding_entity BOOLEAN NOT NULL,          -- proposed or run by IO, EMURGO, the Cardano Foundation, Intersect or the Midnight Foundation
  purpose TEXT NOT NULL CHECK (purpose IN ('core_research', 'integrations_defi', 'marketing_events', 'public_goods', 'governance_ops', 'other')),
  withdrawal_ada NUMERIC,                     -- treasury withdrawals: total ADA requested, from the chain
  accountability TEXT NOT NULL CHECK (accountability IN ('strong', 'weak')),  -- milestones, escrow/oversight or open bidding = strong
  reason TEXT,                                -- one line explaining the tags, shown publicly
  source TEXT NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'admin')),
  model TEXT,
  input_hash TEXT,
  tagged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The computed placement, with the evidence behind it.
CREATE TABLE IF NOT EXISTS drep_parties (
  drep_id TEXT PRIMARY KEY REFERENCES dreps(drep_id),
  party TEXT NOT NULL,                        -- a party id or 'independent'
  scores JSONB NOT NULL,                      -- { party_id: { agree, total } }
  scorable INTEGER NOT NULL,                  -- votes that at least one platform has a stance on
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- What the DRep says, signed in with their DRep key.
CREATE TABLE IF NOT EXISTS drep_party_declarations (
  drep_id TEXT PRIMARY KEY REFERENCES dreps(drep_id),
  party TEXT NOT NULL,
  declared_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE proposal_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE drep_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE drep_party_declarations ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "proposal_tags_select_public" ON proposal_tags FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "drep_parties_select_public" ON drep_parties FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "drep_party_declarations_select_public" ON drep_party_declarations FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT ALL ON proposal_tags, drep_parties, drep_party_declarations TO service_role;
GRANT SELECT ON proposal_tags, drep_parties, drep_party_declarations TO anon, authenticated;
