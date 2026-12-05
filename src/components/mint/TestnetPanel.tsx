'use client';

import { useMemo, useState } from 'react';
import { ExternalLink, FlaskConical, Loader2, Wallet } from 'lucide-react';
import { useCards } from '@/components/cards/useCards';
import type { useTestnetMint } from './useTestnetMint';

export type MintStatus = {
  configured: boolean;
  network: string;
  signed_in: boolean;
  sandbox_limit: number;
  sandbox_used?: number;
  explorer_tx: string;
  mints: Array<{ id: number; collection: string; asset_name: string; drep_id: string; season_number: number | null; status: string; tx_hash: string | null; created_at: string }>;
  error?: string;
};

type RevealInfo = { name: string; kicker: string; label: string; frame: string; note?: string; txUrl?: string };

const STATUS: Record<string, string> = { built: 'Waiting for your wallet', submitted: 'Confirming…', confirmed: 'In your wallet' };

/**
 * Preprod testnet: pick a wallet, mint test copies of any DRep card (the
 * sandbox), and see your testnet mints. Test cards have no value and are never
 * part of a season set.
 */
export function TestnetPanel({ status, testnet, onMinted }: { status: MintStatus; testnet: ReturnType<typeof useTestnetMint>; onMinted: (r: RevealInfo) => void }) {
  const { cards, loaded } = useCards();
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const used = status.sandbox_used ?? 0;
  const left = Math.max(0, status.sandbox_limit - used);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return Array.from(cards.values())
      .filter((c) => c.registered && c.rank !== null && ((c.name ?? '').toLowerCase().includes(q) || c.drep_id.startsWith(q)))
      .sort((a, b) => (a.rank ?? 9e9) - (b.rank ?? 9e9))
      .slice(0, 8);
  }, [cards, query]);
  const chosen = pick ? cards.get(pick) ?? null : null;

  async function mintSandbox() {
    if (!chosen) return;
    const out = await testnet.mint({ kind: 'sandbox', drep_id: chosen.drep_id });
    if (!out) return;
    onMinted({
      name: chosen.name ?? `${chosen.drep_id.slice(0, 12)}…`,
      kicker: 'Testnet sandbox',
      label: `Test card #${out.serial}`,
      frame: 'from-fuchsia-400 via-violet-500 to-cyan-400',
      note: 'Minted on Preprod. It shows in your wallet within a minute or two.',
      txUrl: `${status.explorer_tx}${out.tx_hash}`,
    });
    setPick(null);
    setQuery('');
  }

  return (
    <section className="space-y-4 rounded-3xl border border-violet-500/40 bg-violet-950/20 p-6">
      <div className="flex flex-wrap items-start gap-3">
        <FlaskConical className="mt-1 h-6 w-6 flex-shrink-0 text-violet-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-white">Testnet minting (Preprod)</h2>
          <p className="text-sm text-slate-300">
            Try the real mint flow with free test ADA. Switch your wallet to <strong>Preprod</strong> in its network settings and get test ADA from the{' '}
            <a href={testnet.faucet} target="_blank" rel="noreferrer" className="text-violet-300 underline">
              Cardano faucet
            </a>
            . Test cards have no value and are never part of a season set.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Wallet className="h-4 w-4 text-slate-300" aria-hidden />
        {testnet.wallets === null ? (
          <button onClick={() => testnet.listWallets()} className="min-h-[44px] rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">
            Choose your Preprod wallet
          </button>
        ) : testnet.wallets.length === 0 ? (
          <p className="text-sm text-slate-300">No Cardano wallet found in this browser. Install Eternl or Lace on a desktop browser.</p>
        ) : (
          testnet.wallets.map((w) => (
            <button
              key={w.id}
              onClick={() => testnet.setWalletId(w.id)}
              aria-pressed={testnet.walletId === w.id}
              className={`flex min-h-[44px] items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${testnet.walletId === w.id ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- wallet-provided data URI icon */}
              <img src={w.icon} alt="" className="h-5 w-5" />
              {w.name}
            </button>
          ))
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold text-white">
          Sandbox: mint a test copy of any DRep card <span className="font-normal text-slate-300">· {left} of {status.sandbox_limit} left</span>
        </h3>
        <div className="flex flex-wrap gap-2">
          <input
            value={chosen ? chosen.name ?? chosen.drep_id : query}
            onChange={(e) => {
              setPick(null);
              setQuery(e.target.value);
            }}
            placeholder={loaded ? 'Search a DRep by name' : 'Loading DReps…'}
            className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-white placeholder:text-slate-400"
            aria-label="Search a DRep to mint"
          />
          <button
            onClick={mintSandbox}
            disabled={!chosen || !testnet.walletId || left === 0 || testnet.busy !== null}
            className="min-h-[44px] rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-300 disabled:opacity-50"
          >
            Mint test card
          </button>
        </div>
        {!chosen && matches.length > 0 && (
          <ul className="max-w-xl divide-y divide-slate-800 rounded-lg border border-slate-700 bg-slate-900">
            {matches.map((c) => (
              <li key={c.drep_id}>
                <button onClick={() => setPick(c.drep_id)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white hover:bg-slate-800">
                  <span className="truncate">{c.name ?? c.drep_id}</span>
                  <span className="text-slate-400">#{c.rank}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {testnet.busy && (
        <p className="flex items-center gap-2 text-sm text-violet-200" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> {testnet.busy}
        </p>
      )}
      {testnet.error && <p className="text-sm text-rose-300" role="alert">{testnet.error}</p>}
      {status.error && <p className="text-sm text-rose-300">{status.error}</p>}

      {status.mints.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-white">Your testnet mints</h3>
          <ul className="space-y-1 text-sm">
            {status.mints.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
                <span className="font-mono text-white">{m.asset_name}</span>
                <span>{cards.get(m.drep_id)?.name ?? m.drep_id.slice(0, 14)}</span>
                <span className={m.status === 'confirmed' ? 'text-emerald-300' : 'text-amber-200'}>{STATUS[m.status] ?? m.status}</span>
                {m.tx_hash && (
                  <a href={`${status.explorer_tx}${m.tx_hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-violet-300 underline">
                    tx <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
