-- KeyMail on Cardano (test integration, Jason 2026-11-29): the receive-only
-- address a wallet connected for ADApolis notifications. One per wallet.
-- Private: server only. Safe to run more than once. Deletes nothing.
CREATE TABLE IF NOT EXISTS notification_keymail (
  stake_address TEXT PRIMARY KEY CHECK (stake_address ~ '^stake1u[02-9ac-hj-np-z]{52}$'),
  address TEXT NOT NULL CHECK (address ~ '^[a-z0-9._+-]+@keymail-me\.com$' AND length(address) <= 120),
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE notification_keymail ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notification_keymail FROM anon, authenticated;
GRANT ALL ON notification_keymail TO service_role;
