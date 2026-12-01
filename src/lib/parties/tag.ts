/**
 * Tags treasury withdrawals so party platforms can predict a vote on them:
 * who proposed it (founding entity or not), what it funds, and whether it has
 * milestones, escrow, oversight or open bidding. The size comes from the
 * chain. The AI only classifies the proposal's own published text; an admin
 * can correct any tag, and corrected tags are never overwritten.
 */

import { createHash } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { koiosFetch } from '@/lib/koios/client';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { DEFAULT_STATEMENTS_MODEL, priceFor } from '@/lib/statements/summarize';
import type { Purpose } from './platforms';

const PER_RUN = 40;
const RUN_BUDGET_USD = 0.5;
const MAX_TEXT = 12_000;

const PURPOSES: Purpose[] = ['core_research', 'integrations_defi', 'marketing_events', 'public_goods', 'governance_ops', 'other'];

const SYSTEM = `You classify one Cardano treasury withdrawal proposal from its own published text. Be literal and neutral; do not judge whether it is good.

- founding_entity: true if it is proposed, administered or delivered by Input Output (IO/IOG/IOHK), EMURGO, the Cardano Foundation, Intersect or the Midnight Foundation. False otherwise, including community teams those organisations merely endorse.
- purpose, the main thing the money pays for:
  core_research: protocol development, node and consensus work, scaling, cryptography, formal research
  integrations_defi: DeFi, stablecoins, oracles, bridges, custody, exchange or wallet integrations, commercial infrastructure
  marketing_events: marketing, conferences, events, sponsorships, business development, advertising
  public_goods: open-source developer tools, education, community hubs, documentation, small grants, ecosystem programmes run by the community
  governance_ops: running governance itself: budgets for Intersect committees, treasury administration, voting tools, constitutional work
  other: none of these
- accountability: "strong" if the text commits to at least one of: milestone-based payments, escrow or a treasury smart contract, an independent oversight or audit body, or competitive/open bidding for the work. Otherwise "weak".
- reason: one neutral sentence (max 30 words) naming the evidence for your tags.

Call record_tags exactly once.`;

const TOOL: Anthropic.Tool = {
  name: 'record_tags',
  description: 'Record the classification of this treasury withdrawal.',
  input_schema: {
    type: 'object',
    properties: {
      founding_entity: { type: 'boolean' },
      purpose: { type: 'string', enum: PURPOSES },
      accountability: { type: 'string', enum: ['strong', 'weak'] },
      reason: { type: 'string' },
    },
    required: ['founding_entity', 'purpose', 'accountability', 'reason'],
  },
};

const TagOutput = z.object({
  founding_entity: z.boolean(),
  purpose: z.enum(PURPOSES as [Purpose, ...Purpose[]]),
  accountability: z.enum(['strong', 'weak']),
  reason: z.string().max(400),
});

const WithdrawalList = z.array(z.object({
  proposal_id: z.string(),
  withdrawal: z.array(z.object({ amount: z.union([z.string(), z.number()]) }).passthrough()).nullable(),
}));

let client: Anthropic | null = null;
function ai(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set. Add it in Railway → adapolis → Variables to enable party tagging.');
    client = new Anthropic({ apiKey });
  }
  return client;
}

/** Total ADA requested by each treasury withdrawal, from Koios. */
async function withdrawalSizes(): Promise<Map<string, number>> {
  const raw = await koiosFetch<unknown>('/proposal_list?proposal_type=eq.TreasuryWithdrawals&select=proposal_id,withdrawal', { method: 'GET' });
  const sizes = new Map<string, number>();
  for (const p of WithdrawalList.parse(raw)) {
    const lovelace = (p.withdrawal ?? []).reduce((sum, w) => sum + Number(w.amount), 0);
    if (Number.isFinite(lovelace)) sizes.set(p.proposal_id, lovelace / 1_000_000);
  }
  return sizes;
}

function proposalText(p: { title: string | null; abstract: string | null; metadata: unknown }): string {
  const body = (p.metadata as { body?: Record<string, unknown> } | null)?.body ?? {};
  const authors = (p.metadata as { authors?: Array<{ name?: string }> } | null)?.authors ?? [];
  const parts = [
    `Title: ${p.title ?? body.title ?? ''}`,
    `Authors: ${authors.map((a) => a?.name).filter(Boolean).join(', ')}`,
    `Abstract: ${p.abstract ?? body.abstract ?? ''}`,
    `Motivation: ${typeof body.motivation === 'string' ? body.motivation : ''}`,
    `Rationale: ${typeof body.rationale === 'string' ? body.rationale : ''}`,
  ];
  return parts.join('\n\n').slice(0, MAX_TEXT);
}

export interface TagRunResult { checked: number; tagged: number; sizes_updated: number; spent_usd: number; errors: number; last_error: string | null }

export async function runProposalTags(): Promise<TagRunResult> {
  const result: TagRunResult = { checked: 0, tagged: 0, sizes_updated: 0, spent_usd: 0, errors: 0, last_error: null };
  const model = process.env.ANTHROPIC_STATEMENTS_MODEL || DEFAULT_STATEMENTS_MODEL;
  const price = priceFor(model);

  const [sizes, proposals, existing] = await Promise.all([
    withdrawalSizes(),
    supabaseAdmin.from('proposals').select('proposal_id, title, abstract, metadata').eq('action_type', 'TreasuryWithdrawals'),
    supabaseAdmin.from('proposal_tags').select('proposal_id, source, input_hash, withdrawal_ada'),
  ]);
  if (proposals.error) throw new Error(`Couldn't read proposals for tagging: ${proposals.error.message}`);
  if (existing.error) throw new Error(`Couldn't read proposal_tags (${existing.error.message}). Run supabase/migrations/028_parties.sql in Supabase.`);
  const have = new Map((existing.data ?? []).map((t) => [t.proposal_id as string, t as { source: string; input_hash: string | null; withdrawal_ada: number | null }]));

  for (const p of proposals.data ?? []) {
    result.checked++;
    const size = sizes.get(p.proposal_id) ?? null;
    const prior = have.get(p.proposal_id);
    if (prior && size !== null && Number(prior.withdrawal_ada) !== size) {
      await supabaseAdmin.from('proposal_tags').update({ withdrawal_ada: size }).eq('proposal_id', p.proposal_id);
      result.sizes_updated++;
    }
    if (prior?.source === 'admin') continue;
    const text = proposalText(p);
    const hash = createHash('sha256').update(text).digest('hex').slice(0, 32);
    if (prior?.input_hash === hash) continue;
    if (result.tagged >= PER_RUN || result.spent_usd >= RUN_BUDGET_USD) break;
    try {
      const response = await ai().messages.create({
        model,
        max_tokens: 400,
        system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: 'tool', name: TOOL.name },
        messages: [{ role: 'user', content: text }],
      });
      result.spent_usd += (response.usage.input_tokens * price.input + response.usage.output_tokens * price.output) / 1_000_000;
      const call = response.content.find((c) => c.type === 'tool_use');
      const out = TagOutput.safeParse(call && 'input' in call ? call.input : null);
      if (!out.success) throw new Error(`Unexpected tag output for ${p.proposal_id}: ${out.error.message}`);
      const { error } = await supabaseAdmin.from('proposal_tags').upsert({
        proposal_id: p.proposal_id, ...out.data, withdrawal_ada: size, source: 'ai', model, input_hash: hash, tagged_at: new Date().toISOString(),
      });
      if (error) throw new Error(`Couldn't save tags for ${p.proposal_id}: ${error.message}`);
      result.tagged++;
    } catch (e) {
      result.errors++;
      result.last_error = e instanceof Error ? e.message : String(e);
    }
  }
  console.log(JSON.stringify({ event: 'proposal_tags', ...result }));
  return result;
}
