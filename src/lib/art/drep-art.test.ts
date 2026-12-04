import { describe, expect, it } from 'vitest';
import { makeDrepArt, PALETTES, type ArtInput } from './drep-art';
import { approvedArt } from './card-art';

const base: ArtInput = {
  drepId: 'drep1' + 'q'.repeat(50),
  season: 3,
  votes: { yes: 90, no: 50, abstain: 15 },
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

  it('keeps the same grid whatever the season’s participation', () => {
    const grids = [1, 0.95, 0.8, 0.6, 0.3].map((p) => makeDrepArt({ ...base, participation: p }).recipe.g);
    expect(new Set(grids).size).toBe(1);
  });

  it('keeps the DRep’s palette and grid whatever their votes, and changes with the season', () => {
    const a = makeDrepArt(base);
    const b = makeDrepArt({ ...base, votes: { yes: 10, no: 140, abstain: 0 }, participation: 0.5, govscore: 20 });
    expect([b.traits.palette, b.recipe.g]).toEqual([a.traits.palette, a.recipe.g]);
    expect(PALETTES.map((p) => p.name)).toContain(a.traits.palette);
    expect(makeDrepArt({ ...base, season: 4 }).colors).not.toEqual(a.colors);
  });

  it('spreads palettes and grids evenly across DReps', () => {
    const arts = Array.from({ length: 192 }, (_, i) => makeDrepArt({ ...base, drepId: `drep1test${i}`, careerVotes: 0 }));
    const palettes = new Map<string, number>();
    for (const a of arts) palettes.set(a.traits.palette, (palettes.get(a.traits.palette) ?? 0) + 1);
    expect(palettes.size).toBe(16);
    expect(Math.max(...Array.from(palettes.values()))).toBeLessThan(26);
    expect(new Set(arts.map((a) => a.recipe.g)).size).toBeGreaterThan(15);
  });

  it('shares colour out by Yes / No / Abstain votes', () => {
    const a = makeDrepArt(base);
    expect(a.traits.mix.yes).toBeCloseTo(90 / 155, 1);
    expect(a.traits.mix.no).toBeCloseTo(50 / 155, 1);
    expect(a.traits.mix.yes + a.traits.mix.no + a.traits.mix.abstain).toBeCloseTo(1, 1);
    expect(makeDrepArt({ ...base, votes: { yes: 0, no: 0, abstain: 0 } }).traits.mix).toEqual({ yes: 1, no: 0, abstain: 0 });
  });

  it('earns a kaleidoscope for a perfect season and none below 50%', () => {
    expect(makeDrepArt({ ...base, participation: 1 }).traits.symmetry).toMatch(/^Kaleido/);
    expect(makeDrepArt({ ...base, participation: 0.4 }).traits.symmetry).toBe('None');
  });

  it('leaves at most a quarter of the tiles empty', () => {
    const a = makeDrepArt({ ...base, participation: 0, veteran: false });
    expect(a.colors.filter((c) => c === null).length / a.colors.length).toBeLessThanOrEqual(0.26);
  });

  it('puts metallic tiles on gold All-Stars and rainbow jewels on holo', () => {
    expect(makeDrepArt({ ...base, tier: 'gold' }).colors.some((c) => c?.endsWith('m'))).toBe(true);
    expect(makeDrepArt({ ...base, tier: 'holo' }).colors.some((c) => c?.endsWith('j'))).toBe(true);
    expect(makeDrepArt({ ...base, veteran: false }).colors.some((c) => c?.endsWith('m'))).toBe(false);
  });

  it('textures every tile: bevels, plus jewels for rationales and sparks only', () => {
    const plain = makeDrepArt({ ...base, veteran: false, rationaleRate: 0, early: 0 }).colors.filter(Boolean);
    expect(plain.every((c) => c!.endsWith('s'))).toBe(true);
    const explained = makeDrepArt({ ...base, veteran: false, rationaleRate: 1, early: 0 }).colors.filter(Boolean);
    const jewels = explained.filter((c) => c!.endsWith('j')).length / explained.length;
    expect(jewels).toBeGreaterThan(0.3);
    expect(jewels).toBeLessThan(0.6);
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
    const art = makeDrepArt(base);
    const t = artTraits({ card_art: null }, art);
    for (const k of ['art_source', 'art_palette', 'art_grid', 'art_pattern', 'art_symmetry', 'art_finish', 'art_arms', 'art_tiles', 'art_turn_deg', 'art_yes', 'art_no', 'art_abstain']) expect(t).toHaveProperty(k);
    expect(t.art_palette).toBe(art.traits.palette);
    expect(Number(t.art_yes) + Number(t.art_no) + Number(t.art_abstain)).toBeGreaterThanOrEqual(98);
    expect(Object.keys(t).some((k) => k.startsWith('art_mix_'))).toBe(false);
  });

  it('marks attested DRep art and adds no generated-art traits', async () => {
    const { artTraits } = await import('./traits');
    expect(Object.keys(artTraits({ card_art: 'https://x/a.png' }, null))).toEqual(['art_source']);
  });
});

describe('Tessera recipe', () => {
  const variety: ArtInput[] = [
    base,
    { ...base, tier: 'gold', participation: 1, votes: { yes: 120, no: 30, abstain: 20 }, careerVotes: 170, delegators: 2400, ada: 3e8 },
    { ...base, tier: 'holo', votes: { yes: 60, no: 90, abstain: 40 }, careerVotes: 400, rationaleRate: 1, early: 24 },
    { ...base, drepId: 'drep1-other', votes: { yes: 5, no: 0, abstain: 0 }, participation: 0.3, veteran: false, early: 0 },
  ];

  it('decodes with Tessera’s own decoder to exactly the same tiles', async () => {
    const { decodeRecipe } = await import('./tessera-engine');
    for (const input of variety) {
      const art = makeDrepArt(input);
      const d = decodeRecipe(JSON.parse(JSON.stringify(art.recipe)));
      expect(d.grid.cells.length).toBe(art.grid.cells.length);
      expect(d.colors).toEqual(art.colors);
    }
  });

  it('fits Tessera’s recipe rules (canonical key order, size, palette)', async () => {
    const { recipeString } = await import('./drep-art');
    for (const input of variety) {
      const r = makeDrepArt(input).recipe;
      const s = recipeString(r);
      expect(Object.keys(JSON.parse(s))).toEqual(['v', 'g', 'n', 'a', ...(r.r ? ['r'] : []), 'bg', 'pal', 't', 'c', ...(r.x ? ['x'] : [])]);
      expect(s.length).toBeLessThanOrEqual(12000);
      expect(r.pal.length).toBeLessThanOrEqual(512);
    }
  });

  it('renders pixel for pixel the same as the Tessera Viewer would', async () => {
    const { decodeRecipe, drawArt } = await import('./tessera-engine');
    const { renderArtPng } = await import('./render');
    const { createCanvas } = await import('@napi-rs/canvas');
    for (const input of variety) {
      const art = makeDrepArt(input);
      // The Viewer's paint(): k = px / max(W, H), seam 1.2 / k, no outlines.
      const d = decodeRecipe(JSON.parse(JSON.stringify(art.recipe)));
      const k = 600 / Math.max(d.grid.W, d.grid.H);
      const cv = createCanvas(Math.round(d.grid.W * k), Math.round(d.grid.H * k));
      drawArt(cv.getContext('2d'), k, cv.width / 2, cv.height / 2, { grid: d.grid, colors: d.colors, paper: art.recipe.bg, seam: 1.2 / k, lines: false });
      expect(renderArtPng(art, 600).equals(cv.toBuffer('image/png'))).toBe(true);
    }
  });
});
