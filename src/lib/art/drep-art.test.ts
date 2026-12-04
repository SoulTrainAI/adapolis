import { describe, expect, it } from 'vitest';
import { makeDrepArt, PARTY_ART, type ArtInput } from './drep-art';
import { partyMix } from './inputs';
import { approvedArt } from './card-art';

const base: ArtInput = {
  drepId: 'drep1' + 'q'.repeat(50),
  season: 3,
  lead: 'guardians',
  mix: { guardians: 0.2, commons: 0.08, decentralists: 0.05 },
  participation: 0.93,
  careerVotes: 155,
  ada: 197_500,
  delegators: 37,
  govscore: 55.9,
  rationaleRate: 0.4,
  early: 2,
  veteran: true,
  tier: 'common',
};

describe('makeDrepArt', () => {
  it('is deterministic', () => {
    expect(makeDrepArt(base).colors).toEqual(makeDrepArt(base).colors);
  });

  it('keeps the grid family of the lead party and changes with the season', () => {
    const a = makeDrepArt(base);
    expect(PARTY_ART.guardians.grids).toContain(a.recipe.type);
    expect(makeDrepArt({ ...base, season: 4 }).colors).not.toEqual(a.colors);
  });

  it('gives the lead party the biggest share of colour', () => {
    const a = makeDrepArt(base);
    expect(a.traits.mix[0].party).toBe('guardians');
    expect(a.traits.mix.reduce((s, m) => s + m.share, 0)).toBeCloseTo(1, 1);
  });

  it('earns a kaleidoscope for a perfect season and none below 50%', () => {
    expect(makeDrepArt({ ...base, participation: 1 }).traits.symmetry).toMatch(/^Kaleido/);
    expect(makeDrepArt({ ...base, participation: 0.4 }).traits.symmetry).toBe('None');
  });

  it('leaves at most a quarter of the tiles empty', () => {
    const a = makeDrepArt({ ...base, participation: 0, veteran: false });
    expect(a.colors.filter((c) => c === null).length / a.colors.length).toBeLessThanOrEqual(0.26);
  });

  it('puts metallic tiles on gold All-Stars and jewel tiles on holo', () => {
    expect(makeDrepArt({ ...base, tier: 'gold' }).colors.some((c) => c?.endsWith('m'))).toBe(true);
    expect(makeDrepArt({ ...base, tier: 'holo' }).colors.some((c) => c?.endsWith('j'))).toBe(true);
    expect(makeDrepArt({ ...base, veteran: false }).colors.some((c) => c?.endsWith('m') || c?.endsWith('j'))).toBe(false);
  });
});

describe('partyMix', () => {
  it('ignores thin and weak matches', () => {
    const mix = partyMix({
      roadmap: { agree: 1, total: 2 },
      guardians: { agree: 40, total: 50 },
      growth: { agree: 10, total: 40 },
      decentralists: { agree: 30, total: 50 },
      commons: { agree: 0, total: 0 },
    });
    expect(Object.keys(mix).sort()).toEqual(['decentralists', 'guardians']);
    expect(mix.guardians!).toBeGreaterThan(mix.decentralists!);
  });
});

describe('approvedArt', () => {
  const row = { drep_id: 'd', image_url: 'https://x/a.png', attested_at: '', withdrawn: false, removed: false, removed_note: null };
  it('uses only the exact attested picture, never after removal or withdrawal', () => {
    expect(approvedArt(row, 'https://x/a.png')).toBe('https://x/a.png');
    expect(approvedArt(row, 'https://x/b.png')).toBeNull();
    expect(approvedArt({ ...row, removed: true }, 'https://x/a.png')).toBeNull();
    expect(approvedArt({ ...row, withdrawn: true }, 'https://x/a.png')).toBeNull();
    expect(approvedArt(undefined, 'https://x/a.png')).toBeNull();
  });
});

describe('artTraits', () => {
  it('turns every art input into a sortable NFT trait', async () => {
    const { artTraits } = await import('./traits');
    const t = artTraits({ card_art: null, party: 'guardians' }, makeDrepArt(base));
    for (const k of ['art_source', 'art_palette', 'art_grid', 'art_pattern', 'art_symmetry', 'art_finish', 'art_arms', 'art_tiles', 'art_turn_deg']) expect(t).toHaveProperty(k);
    expect(t.art_palette).toBe('Treasury Hawks');
    const mix = Object.entries(t).filter(([k]) => k.startsWith('art_mix_'));
    expect(mix).toHaveLength(6);
    expect(mix.reduce((s, [, v]) => s + Number(v), 0)).toBeGreaterThanOrEqual(98);
  });

  it('marks attested DRep art and adds no generated-art traits', async () => {
    const { artTraits } = await import('./traits');
    expect(Object.keys(artTraits({ card_art: 'https://x/a.png', party: 'guardians' }, null))).toEqual(['art_source']);
  });
});
