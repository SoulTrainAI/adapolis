import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { isSameOriginJson } from '@/lib/auth/same-origin';
import { SaveSchema } from '@/lib/govlins/save';
import { loadSave, storeSave } from '@/lib/govlins/save-store';

export const dynamic = 'force-dynamic';

/** Saves are small: a few hundred heroes and items at most. */
const MAX_BYTES = 200_000;

function failed(event: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(JSON.stringify({ event, error: message }));
  return NextResponse.json({ error: message }, { status: 503 });
}

/** GET → the signed-in wallet's Govlins save, or null if it has none yet. */
export async function GET() {
  const me = currentStakeAddress();
  if (!me) return NextResponse.json({ signed_in: false, save: null });
  try {
    return NextResponse.json({ signed_in: true, save: await loadSave(me) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return failed('govlins_save_load_failed', error);
  }
}

/** PUT { save } → merged with the stored copy; returns the result. */
export async function PUT(request: Request) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Send JSON from adapolis.net.' }, { status: 403 });
  const me = currentStakeAddress();
  if (!me) return NextResponse.json({ error: 'Sign in with your wallet to save your progress there.' }, { status: 401 });
  const text = await request.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: 'That save is too large.' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'The save isn’t valid JSON.' }, { status: 400 });
  }
  const parsed = SaveSchema.safeParse((body as { save?: unknown } | null)?.save);
  if (!parsed.success) return NextResponse.json({ error: `The save doesn’t look right: ${parsed.error.issues[0]?.message ?? 'unknown problem'}.` }, { status: 400 });
  try {
    return NextResponse.json({ save: await storeSave(me, parsed.data) });
  } catch (error) {
    return failed('govlins_save_store_failed', error);
  }
}
