import { z } from 'zod';
import { signedInJson } from '@/lib/govlins/api';
import { bindProgress } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** POST { policy_id, asset_name } → moves checked free progress for that DRep into this blank card. */
export async function POST(request: Request) {
  return signedInJson(request, z.object({ policy_id: z.string().max(64), asset_name: z.string().max(64) }), 'govlins_bind_failed', (stake, b) => bindProgress(deps, stake, b.policy_id, b.asset_name));
}
