-- 031: testnet minting (Preprod). Jason, 2026-12-04.
--
-- One row per NFT ADApolis has co-signed. A row reserves its serial the moment
-- the transaction is built; if the player never submits it, the reservation
-- lapses at expires_at (the transaction's own deadline) and stops counting
-- towards their limits. Rows are never deleted: they are the mint record.
--
-- network: 'preprod' only for now. Mainnet minting is a hard checkpoint.
-- Wallet-to-claim links stay private: no public read policy.
-- Safe to run more than once. Deletes nothing.

CREATE TABLE IF NOT EXISTS mints (
  id BIGSERIAL PRIMARY KEY,
  network TEXT NOT NULL DEFAULT 'preprod' CHECK (network IN ('preprod')),
  collection TEXT NOT NULL,                          -- 'sandbox' or 'season-<n>'
  policy_id TEXT NOT NULL,
  serial INTEGER NOT NULL CHECK (serial > 0),
  asset_name TEXT NOT NULL,
  drep_id TEXT NOT NULL REFERENCES dreps(drep_id),
  season_number INTEGER REFERENCES seasons(season_number),
  claimant TEXT,                                     -- the claim this mint counts against (stake address, DRep ID or 'adapolis')
  claimant_type TEXT CHECK (claimant_type IN ('drep', 'team', 'delegator', 'house')),
  minted_by TEXT NOT NULL,                           -- signed-in stake address that requested it
  address TEXT NOT NULL,                             -- testnet address the NFT was sent to
  status TEXT NOT NULL DEFAULT 'built' CHECK (status IN ('built', 'submitted', 'confirmed', 'expired', 'failed')),
  tx_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (network, collection, serial)
);

CREATE INDEX IF NOT EXISTS idx_mints_minted_by ON mints(minted_by, collection);
CREATE INDEX IF NOT EXISTS idx_mints_claim ON mints(season_number, drep_id, claimant, claimant_type);
CREATE INDEX IF NOT EXISTS idx_mints_status ON mints(status) WHERE status IN ('built', 'submitted');

ALTER TABLE mints ENABLE ROW LEVEL SECURITY;
-- No public policies: reads and writes go through the service role.
GRANT ALL ON mints TO service_role;
GRANT USAGE, SELECT ON SEQUENCE mints_id_seq TO service_role;

-- The royalty (CIP-27) token minted once per policy.
CREATE TABLE IF NOT EXISTS mint_policies (
  network TEXT NOT NULL DEFAULT 'preprod' CHECK (network IN ('preprod')),
  collection TEXT NOT NULL,
  policy_id TEXT NOT NULL,
  closes_at TIMESTAMPTZ NOT NULL,
  royalty_tx_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (network, collection)
);

ALTER TABLE mint_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "mint_policies_select_public" ON mint_policies;
CREATE POLICY "mint_policies_select_public" ON mint_policies FOR SELECT USING (true);
GRANT ALL ON mint_policies TO service_role;
GRANT SELECT ON mint_policies TO anon, authenticated;
