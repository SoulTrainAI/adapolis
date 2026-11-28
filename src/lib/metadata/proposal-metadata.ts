/**
 * Fallback for proposal metadata Koios hasn't resolved yet (meta_json null),
 * which leaves brand-new proposals without a title. Fetches the anchor from a
 * public IPFS gateway and accepts it only if its blake2b-256 hash matches the
 * on-chain anchor hash, so unverified text is never shown.
 */

import { cst } from '@meshsdk/core';
import { IPFS_GATEWAYS } from '@/lib/utils/ipfs';

const GATEWAYS = IPFS_GATEWAYS;

/**
 * Where a few anchors live now that their original URL is gone (a renamed file,
 * a rewritten branch), keyed by the on-chain anchor hash. Every copy is still
 * checked against that hash, so a wrong mirror can never show unverified text.
 */
const MIRRORS: Record<string, string[]> = {
  // 2024-10-21 protocol parameter update: the folder was renamed to 2024-10-21-ppu-x.
  '3e6b1083a637a740d5b84bb6edf1a5119b81440b31ea84907311b6543ebd39eb': [
    'https://raw.githubusercontent.com/IntersectMBO/governance-actions/refs/heads/main/mainnet/2024-10-21-ppu-x/metadata.jsonld',
  ],
  // 2025 liquidity budget, withdrawal 1: the file was later replaced; this commit holds the anchored version.
  'a92807ed4dcf4817d6ae0c87b6bf5815b2baf3aef52609f51bc4bdb402f6429c': [
    'https://raw.githubusercontent.com/theeldermillenial/2025-liquidity-budget/769cdc88fc7ea572e1ed0785f3c1270e2d0f841c/withdrawal-1/data.jsonld',
  ],
};
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 1_000_000;

function candidateUrls(url: string): string[] {
  const ipfs = url.match(/^ipfs:\/\/(?:ipfs\/)?(.+)$/i);
  if (ipfs) return GATEWAYS.map((g) => g + ipfs[1]);
  return /^https:\/\//i.test(url) ? [url] : [];
}

async function fetchBytes(url: string): Promise<{ bytes: Buffer } | { reason: string }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
    if (!res.ok) return { reason: `HTTP ${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length <= MAX_BYTES ? { bytes: buf } : { reason: `too large (${buf.length} bytes)` };
  } catch (error) {
    return { reason: error instanceof Error ? error.name === 'TimeoutError' ? 'timed out' : error.message : String(error) };
  }
}

export type AnchorResult = { json: Record<string, unknown> } | { failure: string };

/** Verified anchor JSON, or why it couldn't be used (unreachable, too large, not JSON, hash mismatch). */
export async function fetchVerifiedAnchor(url: string, expectedHash: string): Promise<AnchorResult> {
  const candidates = [...candidateUrls(url), ...(MIRRORS[expectedHash.toLowerCase()] ?? [])];
  if (candidates.length === 0) return { failure: `unsupported anchor URL scheme: ${url.slice(0, 40)}` };
  const reasons: string[] = [];
  for (const candidate of candidates) {
    const got = await fetchBytes(candidate);
    if ('reason' in got) {
      reasons.push(`${new URL(candidate).host}: ${got.reason}`);
      continue;
    }
    // Some hosts add a final newline the anchored document didn't have (GitHub raw files, for one).
    // Whatever is shown must hash to the on-chain value, so the trimmed bytes are verified the same way.
    const trimmed = Buffer.from(got.bytes.toString('utf8').replace(/\s+$/, ''), 'utf8');
    const hashOf = (b: Buffer) => cst.blake2b.hash(b.toString('hex') as Parameters<typeof cst.blake2b.hash>[0], 32);
    const hash = hashOf(got.bytes);
    if (hash !== expectedHash.toLowerCase() && hashOf(trimmed) === expectedHash.toLowerCase()) got.bytes = trimmed;
    else if (hash !== expectedHash.toLowerCase()) {
      // The URL now serves a different document; a mirror may still hold the anchored one.
      reasons.push(`${new URL(candidate).host}: hash mismatch (expected ${expectedHash.slice(0, 12)}…, got ${hash.slice(0, 12)}…)`);
      continue;
    }
    try {
      const json: unknown = JSON.parse(got.bytes.toString('utf8'));
      return json && typeof json === 'object' ? { json: json as Record<string, unknown> } : { failure: 'anchor is not a JSON object' };
    } catch {
      return { failure: 'anchor is not valid JSON' };
    }
  }
  return { failure: `no gateway returned it (${reasons.join('; ')})` };
}
