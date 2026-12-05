'use client';

import { useCallback, useState } from 'react';

export type MintBody = { kind: 'sandbox' | 'claim'; drep_id: string; season_number?: number; claimant_type?: string };
export type MintResult = { tx_hash: string; asset_name: string; policy_id: string; serial: number };
type Wallet = { id: string; name: string; icon: string };

const FAUCET = 'https://docs.cardano.org/cardano-testnets/tools/faucet';

async function errorText(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? `HTTP ${res.status}`;
}

/**
 * Mints on Preprod from the player's browser wallet: the server builds and
 * co-signs, the wallet signs and submits, then the server records the hash.
 */
export function useTestnetMint() {
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const listWallets = useCallback(async () => {
    const { BrowserWallet } = await import('@meshsdk/core');
    const found = BrowserWallet.getInstalledWallets().map((w) => ({ id: w.id, name: w.name, icon: w.icon }));
    setWallets(found);
    if (found.length === 1) setWalletId(found[0].id);
    return found;
  }, []);

  const mint = useCallback(
    async (body: MintBody): Promise<MintResult | null> => {
      setError(null);
      if (!walletId) {
        setError('Choose a wallet first.');
        return null;
      }
      try {
        setBusy('Connecting to your wallet…');
        const { BrowserWallet } = await import('@meshsdk/core');
        const wallet = await BrowserWallet.enable(walletId);
        if ((await wallet.getNetworkId()) !== 0) {
          throw new Error('Your wallet is on mainnet. Switch it to the Preprod testnet in its settings (network), then try again.');
        }
        const [utxos, address] = await Promise.all([wallet.getUtxos(), wallet.getChangeAddress()]);
        if (!utxos.length) throw new Error(`This Preprod wallet has no test ADA. Get some free from the Cardano faucet (${FAUCET}), wait a minute, then try again.`);

        setBusy('Building your card…');
        const res = await fetch('/api/mint/build', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, address, utxos }),
        });
        if (!res.ok) throw new Error(await errorText(res));
        const built = (await res.json()) as { mint_id: number; tx: string; asset_name: string; policy_id: string; serial: number };

        setBusy('Sign in your wallet…');
        const signed = await wallet.signTx(built.tx, true);
        setBusy('Sending to Preprod…');
        const txHash = await wallet.submitTx(signed);
        await fetch('/api/mint/submitted', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mint_id: built.mint_id, tx_hash: txHash }),
        });
        return { tx_hash: txHash, asset_name: built.asset_name, policy_id: built.policy_id, serial: built.serial };
      } catch (e) {
        const message = e instanceof Error ? e.message : typeof e === 'object' && e && 'info' in e ? String((e as { info: unknown }).info) : String(e);
        setError(/declined|cancel|refused|user/i.test(message) && message.length < 80 ? 'You cancelled in your wallet. Nothing was minted.' : message);
        return null;
      } finally {
        setBusy(null);
      }
    },
    [walletId]
  );

  return { wallets, walletId, setWalletId, listWallets, mint, busy, error, setError, faucet: FAUCET };
}
