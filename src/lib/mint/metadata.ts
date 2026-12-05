/**
 * CIP-25 (label 721) and CIP-27 (label 777) metadata. Cardano metadata strings
 * are capped at 64 bytes, so longer values (image URLs, the Tessera recipe,
 * long names) become arrays of chunks, split on character boundaries.
 */

type Value = string | number;

export function chunk(text: string, max = 64): string | string[] {
  if (Buffer.byteLength(text, 'utf8') <= max) return text;
  const parts: string[] = [];
  let current = '';
  for (const ch of Array.from(text)) {
    if (Buffer.byteLength(current + ch, 'utf8') > max) {
      parts.push(current);
      current = '';
    }
    current += ch;
  }
  if (current) parts.push(current);
  return parts;
}

function fit(v: Value): string | number | string[] {
  if (typeof v === 'number') return Number.isInteger(v) ? v : String(v);
  return chunk(v);
}

export interface NftInput {
  policyId: string;
  assetName: string;
  name: string;
  image: string;
  description: string;
  /** Card and art traits; long strings are chunked. */
  attributes: Record<string, Value>;
}

/** One NFT's CIP-25 v1 metadata, ready for metadataValue(721, …). */
export function cip25(input: NftInput): Record<string, unknown> {
  const attributes = Object.fromEntries(
    Object.entries(input.attributes)
      .filter(([k]) => k !== 'name')
      .map(([k, v]) => [k, fit(v)])
  );
  return {
    [input.policyId]: {
      [input.assetName]: {
        name: chunk(input.name),
        image: chunk(input.image),
        mediaType: 'image/png',
        description: chunk(input.description),
        files: [{ name: chunk(input.name), mediaType: 'image/png', src: chunk(input.image) }],
        ...attributes,
      },
    },
    version: '1.0',
  };
}

/** CIP-27 royalty metadata, minted once per policy on the token with an empty name. */
export function cip27(rate: string, address: string): Record<string, unknown> {
  return { rate, addr: chunk(address) };
}
