import { z } from 'zod';
import { signedInJson } from '@/lib/govlins/api';
import { choosePathServer } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** POST { drep_id, path } → a hero (or the card playing for them) takes a path. */
export async function POST(request: Request) {
  return signedInJson(request, z.object({ drep_id: z.string().max(80), path: z.string().max(40) }), 'govlins_path_failed', (stake, b) => choosePathServer(deps, stake, b.drep_id, b.path));
}
