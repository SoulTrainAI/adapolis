import { describe, expect, it, beforeAll } from 'vitest';
import { MeshTxBuilder, stringToHex } from '@meshsdk/core';
import { chunk, cip25, cip27 } from './metadata';

const KEY = '5820' + '11'.repeat(32);

describe('metadata', () => {
  it('splits strings over 64 bytes on character boundaries', () => {
    expect(chunk('short')).toBe('short');
    const long = 'x'.repeat(130);
    expect(chunk(long)).toEqual(['x'.repeat(64), 'x'.repeat(64), 'xx']);
    const jp = '長崎'.repeat(20); // 3 bytes a character
    const parts = chunk(jp) as string[];
    expect(parts.every((p) => Buffer.byteLength(p) <= 64)).toBe(true);
    expect(parts.join('')).toBe(jp);
  });

  it('builds CIP-25 v1 with chunked image, traits and no stray name trait', () => {
    const m = cip25({ policyId: 'ab'.repeat(28), assetName: 'ADPTEST000001', name: 'Card', image: `https://adapolis.net/api/cards/${'d'.repeat(60)}/image`, description: 'Test', attributes: { name: 'dup', govscore: 91.8, art_recipe: 'r'.repeat(200) } }) as Record<string, Record<string, Record<string, unknown>>>;
    const nft = m['ab'.repeat(28)].ADPTEST000001;
    expect(Array.isArray(nft.image)).toBe(true);
    expect(nft.name).toBe('Card');
    expect(nft.govscore).toBe('91.8');
    expect((nft.art_recipe as string[]).length).toBe(4);
    expect(m.version).toBe('1.0');
  });

  it('builds CIP-27 royalty metadata', () => {
    const r = cip27('0.05', 'addr_test1' + 'q'.repeat(98)) as { rate: string; addr: string[] };
    expect(r.rate).toBe('0.05');
    expect(r.addr.join('')).toHaveLength(108);
  });
});

describe('config', () => {
  beforeAll(() => {
    process.env.MINT_POLICY_SKEY = KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'x';
  });

  it('names assets per collection under 32 bytes', async () => {
    const { assetName, SANDBOX, seasonCollection } = await import('./config');
    expect(assetName(SANDBOX, 42)).toBe('ADPTEST000042');
    expect(assetName(seasonCollection(1, 'Season 1', Date.now()), 7)).toBe('ADPS1-00007');
  });

  it('gives the house wallet a testnet twin with the same keys', async () => {
    const { houseTestnetAddress } = await import('./config');
    const { ADAPOLIS_WALLET } = await import('@/lib/site/social');
    const t = houseTestnetAddress();
    expect(t.startsWith('addr_test1q')).toBe(true);
    expect(t.length).toBe(ADAPOLIS_WALLET.length + 5);
  });

  it('time-locks each collection to its own policy', async () => {
    const { policyFor, SANDBOX, seasonCollection } = await import('./config');
    const a = await policyFor(SANDBOX);
    const b = await policyFor(seasonCollection(0, 'Preseason', Date.parse('2026-01-20T00:00:00Z')));
    expect(a.id).toMatch(/^[0-9a-f]{56}$/);
    expect(a.id).not.toBe(b.id);
    expect(a.script).toMatchObject({ type: 'all' });
  });

  it('builds a mint the policy key can co-sign, offline', async () => {
    const { policyFor, policyKeyHash, policyWallet, SANDBOX, assetName, slotAt } = await import('./config');
    const p = await policyFor(SANDBOX);
    const to = 'addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp';
    const name = stringToHex(assetName(SANDBOX, 1));
    const tx = new MeshTxBuilder();
    tx.mint('1', p.id, name)
      .mintingScript(p.cbor)
      .txOut(to, [{ unit: p.id + name, quantity: '1' }])
      .metadataValue(721, cip25({ policyId: p.id, assetName: assetName(SANDBOX, 1), name: 'Test', image: 'https://adapolis.net/x.png', description: 'd', attributes: {} }))
      .invalidHereafter(slotAt(Date.now() + 600_000))
      .requiredSignerHash(await policyKeyHash())
      .changeAddress(to)
      .selectUtxosFrom([{ input: { txHash: 'a'.repeat(64), outputIndex: 0 }, output: { address: to, amount: [{ unit: 'lovelace', quantity: '20000000' }] } }]);
    const unsigned = await tx.complete();
    const signed = await (await policyWallet()).signTx(unsigned, true);
    expect(signed.length).toBeGreaterThan(unsigned.length);
  });
});
