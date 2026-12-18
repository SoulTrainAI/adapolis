import { z } from 'zod';
import { signedInJson } from '@/lib/govlins/api';
import { lootBossServer } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** POST { proposal_id } → opens a beaten boss's chest, checked against real votes. */
export async function POST(request: Request) {
  return signedInJson(request, z.object({ proposal_id: z.string().max(120) }), 'govlins_loot_failed', (stake, b) => lootBossServer(deps, stake, b.proposal_id));
}
