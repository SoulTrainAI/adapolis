-- DRep card art (2026-12-04). Cards use ADApolis-generated Tessera art by default.
-- A DRep's own picture appears on their cards only after they attest, signed in
-- with their DRep key, that it is their own IP (or they hold the rights). The
-- attestation covers one exact image: changing the picture needs a new one.
-- ADApolis can remove card art at any time; removals go to the public audit log.
-- Safe to run more than once. Deletes nothing.

CREATE TABLE IF NOT EXISTS drep_card_art (
  drep_id TEXT PRIMARY KEY REFERENCES dreps(drep_id),
  image_url TEXT NOT NULL CHECK (length(image_url) <= 500),
  statement TEXT NOT NULL,                   -- the exact wording the DRep agreed to
  attested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn BOOLEAN NOT NULL DEFAULT FALSE,  -- the DRep switched back to generated art
  removed BOOLEAN NOT NULL DEFAULT FALSE,    -- set by ADApolis; the DRep's attestation is kept for the record
  removed_note TEXT CHECK (removed_note IS NULL OR length(removed_note) <= 300),
  removed_at TIMESTAMPTZ
);

ALTER TABLE drep_card_art ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "drep_card_art_select_public" ON drep_card_art FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT ALL ON drep_card_art TO service_role;
GRANT SELECT ON drep_card_art TO anon, authenticated;
