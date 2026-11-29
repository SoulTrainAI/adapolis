import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentStakeAddress } from '@/lib/auth/current';
import { isSameOriginJson } from '@/lib/auth/same-origin';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { isMissingSchema } from '@/lib/season/schema';

export const dynamic = 'force-dynamic';

const MIGRATION = 'Run supabase/migrations/027_keymail.sql in the Supabase SQL Editor.';
/** Only KeyMail addresses: ADApolis doesn't collect ordinary email addresses. */
const Address = z.string().trim().toLowerCase().max(120).regex(/^[a-z0-9._+-]+@keymail-me\.com$/);

/** GET → { address } connected by the signed-in wallet, or null. */
export async function GET() {
  const stake = currentStakeAddress();
  if (!stake) return NextResponse.json({ signed_in: false, address: null });
  const { data, error } = await supabaseAdmin.from('notification_keymail').select('address, connected_at').eq('stake_address', stake).maybeSingle();
  if (error && !isMissingSchema(error)) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ signed_in: true, address: data?.address ?? null, connected_at: data?.connected_at ?? null });
}

/** POST { address } saves it; { address: null } disconnects. */
export async function POST(request: Request) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Bad request origin.' }, { status: 400 });
  const stake = currentStakeAddress();
  if (!stake) return NextResponse.json({ error: 'Sign in with your wallet first.' }, { status: 401 });
  const body = z.object({ address: Address.nullable() }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'That isn’t a KeyMail address (…@keymail-me.com).' }, { status: 400 });
  const { error } = body.data.address
    ? await supabaseAdmin.from('notification_keymail').upsert({ stake_address: stake, address: body.data.address, connected_at: new Date().toISOString() })
    : await supabaseAdmin.from('notification_keymail').delete().eq('stake_address', stake);
  if (error) return NextResponse.json({ error: isMissingSchema(error) ? `KeyMail isn't set up yet. ${MIGRATION}` : error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
