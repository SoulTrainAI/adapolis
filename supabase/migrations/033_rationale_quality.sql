-- 033: rationale quality (Jason, 2026-12-12).
--
-- A rationale's quality is scored with published rules, no AI
-- (src/lib/rationale/quality.ts, explained on /methodology). It feeds game
-- points and GovScore. It never depends on how the DRep voted.
--
-- rationale_documents: the argument text of each rationale document, keyed by
-- the blake2b-256 hash recorded on-chain with the vote. Documents can't change
-- once their hash is on-chain, so each is read once. Text comes from Koios when
-- it has the document, otherwise ADApolis fetches the anchor itself and only
-- keeps it if the hash matches.
--
-- vote_rationale_quality: the score of each vote's current rationale. Rebuilt
-- after every sync (whether text is new depends on what was posted before it).
--
-- Public governance data: anyone can read, only the service role writes.
-- Safe to run more than once. Deletes nothing.

CREATE TABLE IF NOT EXISTS rationale_documents (
  rationale_hash TEXT PRIMARY KEY,
  url TEXT,
  -- ok: text stored · pending: not read yet, retried · unreadable: gave up after repeated failures or a hash mismatch
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('ok', 'pending', 'unreadable')),
  body_text TEXT,
  sections TEXT[] NOT NULL DEFAULT '{}',
  reference_count INTEGER NOT NULL DEFAULT 0,
  source TEXT CHECK (source IN ('koios', 'anchor')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  last_attempt_at TIMESTAMPTZ,
  fetched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rationale_documents_pending ON rationale_documents(status, last_attempt_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS vote_rationale_quality (
  drep_id TEXT NOT NULL REFERENCES dreps(drep_id),
  proposal_id TEXT NOT NULL REFERENCES proposals(proposal_id),
  rationale_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('token', 'brief', 'substantive', 'detailed', 'pending', 'unreadable')),
  score SMALLINT CHECK (score BETWEEN 0 AND 100),
  words INTEGER NOT NULL DEFAULT 0,
  raw_words INTEGER NOT NULL DEFAULT 0,
  flags TEXT[] NOT NULL DEFAULT '{}',
  scored_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (drep_id, proposal_id)
);
CREATE INDEX IF NOT EXISTS idx_vote_rationale_quality_proposal ON vote_rationale_quality(proposal_id);

ALTER TABLE rationale_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE vote_rationale_quality ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "rationale_documents_select_public" ON rationale_documents FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "vote_rationale_quality_select_public" ON vote_rationale_quality FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

GRANT SELECT ON rationale_documents, vote_rationale_quality TO anon, authenticated;
GRANT ALL ON rationale_documents, vote_rationale_quality TO service_role;
