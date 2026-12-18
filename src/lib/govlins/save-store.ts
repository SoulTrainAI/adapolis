/** Govlins saves kept with the player's wallet. Server-only. */

import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { EMPTY_SAVE, SaveSchema, mergeSaves, type Save } from './save';

const MISSING_TABLE = 'The govlins_saves table is missing. Run supabase/migrations/034_govlins_saves.sql in the Supabase SQL editor.';

function explain(message: string): string {
  return /govlins_saves/.test(message) && /does not exist|schema cache|not find/i.test(message) ? MISSING_TABLE : `${message}. Check Supabase status.`;
}

export async function loadSave(stakeAddress: string): Promise<Save | null> {
  const { data, error } = await supabaseAdmin.from('govlins_saves').select('save').eq('stake_address', stakeAddress).maybeSingle();
  if (error) throw new Error(`Couldn't load the Govlins save: ${explain(error.message)}`);
  if (!data) return null;
  const parsed = SaveSchema.safeParse((data as { save: unknown }).save);
  return parsed.success ? parsed.data : null;
}

/** Merges with whatever is stored, so two devices saving at once never lose each other's progress. */
export async function storeSave(stakeAddress: string, incoming: Save): Promise<Save> {
  const current = await loadSave(stakeAddress);
  const merged = mergeSaves(current ?? EMPTY_SAVE, incoming);
  const { error } = await supabaseAdmin
    .from('govlins_saves')
    .upsert({ stake_address: stakeAddress, save: merged, updated_at: new Date().toISOString() }, { onConflict: 'stake_address' });
  if (error) throw new Error(`Couldn't store the Govlins save: ${explain(error.message)}`);
  return merged;
}
