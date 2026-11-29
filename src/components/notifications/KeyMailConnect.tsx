'use client';

import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- JSX typing for the <keymail-button> custom element
  namespace JSX {
    interface IntrinsicElements {
      'keymail-button': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { for?: string; label?: string; submit?: string };
    }
  }
}

/**
 * KeyMail on Cardano (keymail-me.com), set up exactly as its "For websites"
 * guide says: the embed script, an email box, and <keymail-button for="#…">.
 * The address it fills in is saved for this wallet.
 */
export function KeyMailConnect() {
  const [saved, setSaved] = useState<string | null | undefined>(undefined);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    fetch('/api/me/keymail')
      .then((r) => r.json() as Promise<{ address: string | null }>)
      .then((d) => setSaved(d.address ?? null))
      .catch(() => setSaved(null));
  }, []);
  useEffect(load, [load]);

  const save = useCallback(
    async (address: string | null) => {
      setStatus(null);
      const res = await fetch('/api/me/keymail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return setStatus({ kind: 'error', text: body.error ?? `HTTP ${res.status}` });
      setStatus({ kind: 'ok', text: address ? `Connected: ${address}` : 'Disconnected.' });
      load();
    },
    [load]
  );

  // The button fills the box itself; its event is the reliable signal that a new address arrived.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onAddress = (e: Event) => {
      const address = (e as CustomEvent<{ address: string }>).detail?.address;
      if (address) void save(address);
    };
    el.addEventListener('keymail:address', onAddress);
    return () => el.removeEventListener('keymail:address', onAddress);
  }, [save, saved]);

  return (
    <section className="space-y-3">
      <Script src="https://keymail-me.com/embed.js" strategy="afterInteractive" />
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <Mail className="h-5 w-5 text-sky-300" aria-hidden /> KeyMail on Cardano <span className="rounded bg-amber-900/50 px-2 py-0.5 text-xs font-semibold text-amber-200">Test</span>
      </h2>
      <div ref={box} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p className="text-sm text-slate-300">
          Connect a receive-only KeyMail address made just for ADApolis. KeyMail signs you in with your wallet and gives each site its own
          address, so you can switch it off any time.
        </p>
        {saved ? (
          <p className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-slate-400">Connected:</span>
            <span className="font-mono text-sky-200">{saved}</span>
            <button type="button" onClick={() => void save(null)} className="min-h-[44px] text-violet-300 hover:text-violet-200">
              Disconnect
            </button>
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={input}
              id="keymail-email"
              name="email"
              type="email"
              readOnly
              placeholder="Your KeyMail address appears here"
              className="min-h-[44px] w-full max-w-sm rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
            <keymail-button for="#keymail-email" label="ADApolis notifications" />
          </div>
        )}
        {status && <p className={`text-sm ${status.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>{status.text}</p>}
      </div>
    </section>
  );
}
