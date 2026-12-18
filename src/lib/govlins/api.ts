/** Shared handling for the signed-in Govlins routes. Server-only. */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentStakeAddress } from '@/lib/auth/current';
import { isSameOriginJson } from '@/lib/auth/same-origin';
import { GameError } from './server';

const MAX_BYTES = 400_000;

/** Runs a POST/PUT for the signed-in wallet with a zod-checked body; game rule failures become plain messages. */
export async function signedInJson<T>(request: Request, schema: z.ZodType<T>, event: string, handle: (stake: string, body: T) => Promise<unknown>) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Send JSON from adapolis.net.' }, { status: 403 });
  const stake = currentStakeAddress();
  if (!stake) return NextResponse.json({ error: 'Sign in with your wallet first.' }, { status: 401 });
  const text = await request.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: 'That request is too large.' }, { status: 413 });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'That isn’t valid JSON.' }, { status: 400 });
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: `That request doesn’t look right: ${parsed.error.issues[0]?.message ?? 'unknown problem'}.` }, { status: 400 });
  try {
    return NextResponse.json(await handle(stake, parsed.data));
  } catch (error) {
    if (error instanceof GameError) return NextResponse.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event, error: message }));
    return NextResponse.json({ error: 'The game server is having trouble. Try again in a few minutes.' }, { status: 503 });
  }
}

const Move = z.union([
  z.object({ type: z.enum(['strike', 'skill']), heroId: z.string().max(80), foeKey: z.string().max(40).optional() }),
  z.object({ type: z.literal('end') }),
]);

export const StepSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('enter'), room: z.enum(['fight', 'elite', 'treasure', 'event', 'camp', 'king']) }),
  z.object({ t: z.literal('move'), move: Move }),
  z.object({ t: z.literal('finish') }),
  z.object({ t: z.literal('take'), id: z.string().max(40) }),
  z.object({ t: z.literal('try'), option: z.number().int().min(0).max(1), heroId: z.string().max(80) }),
  z.object({ t: z.literal('on') }),
]);
