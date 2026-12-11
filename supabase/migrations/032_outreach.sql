-- Conversation finder (2026-12-11).
-- The scanner looks through recent Cardano Forum and r/cardano posts for people
-- asking things ADApolis genuinely helps with, and drafts a reply for Jason to
-- review. Nothing is ever posted automatically: a human copies the draft and
-- posts it themselves.
-- Server-only (service role): these are notes about other people's posts, not
-- public data. Every post the scanner judged is kept, so it is never re-scored.
-- Safe to run more than once. Deletes nothing.

CREATE TABLE IF NOT EXISTS outreach_leads (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('forum', 'reddit')),
  external_id TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL,
  relevance SMALLINT NOT NULL CHECK (relevance BETWEEN 0 AND 10),
  reason TEXT,
  feature TEXT,
  draft TEXT,
  -- new: waiting for review · replied: Jason posted a reply · dismissed: not worth it · skipped: judged not relevant
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'dismissed', 'skipped')),
  found_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acted_at TIMESTAMPTZ,
  UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS idx_outreach_leads_status ON outreach_leads(status, relevance DESC, found_at DESC);

CREATE TABLE IF NOT EXISTS outreach_runs (
  id BIGSERIAL PRIMARY KEY,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scanned INT NOT NULL DEFAULT 0,
  judged INT NOT NULL DEFAULT 0,
  new_leads INT NOT NULL DEFAULT 0,
  spent_usd NUMERIC(10, 4) NOT NULL DEFAULT 0,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_outreach_runs_ran ON outreach_runs(ran_at DESC);

ALTER TABLE outreach_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON outreach_leads, outreach_runs FROM anon, authenticated;
GRANT ALL ON outreach_leads, outreach_runs TO service_role;
GRANT USAGE, SELECT ON SEQUENCE outreach_leads_id_seq, outreach_runs_id_seq TO service_role;
