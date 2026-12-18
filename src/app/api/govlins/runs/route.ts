import { z } from 'zod';
import { signedInJson } from '@/lib/govlins/api';
import { startQuest } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** POST { quest, party } → a checked quest: its dice seed and the party as the server sees it. */
export async function POST(request: Request) {
  return signedInJson(request, z.object({ quest: z.string().max(20), party: z.array(z.string().max(80)).max(5) }), 'govlins_run_start_failed', (stake, b) => startQuest(deps, stake, b.quest, b.party));
}
