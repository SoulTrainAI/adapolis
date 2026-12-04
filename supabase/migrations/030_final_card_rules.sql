-- Final card rules (Jason, 2026-12-04; docs/GAME.md 2.3). DRep All-Stars mint up
-- to 10 copies of their own card, so a claim can now hold 1–10 copies.
-- Safe to run more than once. Deletes nothing.

ALTER TABLE season_claims DROP CONSTRAINT IF EXISTS season_claims_copies_check;
ALTER TABLE season_claims ADD CONSTRAINT season_claims_copies_check CHECK (copies BETWEEN 1 AND 10);
