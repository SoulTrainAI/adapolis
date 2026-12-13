'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

/**
 * Whether the signed-in wallet is an admin wallet. Rechecked when someone signs
 * in or out. Only hides or shows the button: the admin page and its API check
 * the wallet on the server either way.
 */
export function useIsAdmin(): boolean {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () =>
      fetch('/api/auth/me')
        .then((r) => r.json() as Promise<{ admin?: boolean }>)
        .then((me) => live && setAdmin(me.admin === true))
        .catch(() => live && setAdmin(false));
    void check();
    window.addEventListener('adapolis:auth', check);
    return () => {
      live = false;
      window.removeEventListener('adapolis:auth', check);
    };
  }, []);
  return admin;
}

/** Shield button in the header, shown only to the admin wallet. */
export function AdminLink() {
  const admin = useIsAdmin();
  if (!admin) return null;
  return (
    <Link
      href="/admin"
      aria-label="Admin"
      title="Admin"
      className="flex h-11 w-11 items-center justify-center rounded-lg text-amber-300 hover:bg-slate-800 hover:text-amber-200"
    >
      <ShieldCheck className="h-5 w-5" />
    </Link>
  );
}

/** Full-width Admin row at the top of the phone menu, shown only to the admin wallet. */
export function AdminMenuRow({ onPick }: { onPick: () => void }) {
  const admin = useIsAdmin();
  if (!admin) return null;
  return (
    <Link
      href="/admin"
      onClick={onPick}
      className="mb-2 flex min-h-[52px] items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-base font-semibold text-amber-200"
    >
      <ShieldCheck className="h-5 w-5" /> Admin
    </Link>
  );
}
