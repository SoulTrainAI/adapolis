import { z } from 'zod';
import { StepSchema, signedInJson } from '@/lib/govlins/api';
import { MAX_STEPS } from '@/lib/govlins/replay';
import { settleQuest } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** POST { id, steps } → replays the quest and, if it checks out, adds its XP and loot. */
export async function POST(request: Request) {
  return signedInJson(request, z.object({ id: z.string().max(60), steps: z.array(StepSchema).max(MAX_STEPS) }), 'govlins_run_settle_failed', (stake, b) => settleQuest(deps, stake, b.id, b.steps));
}
