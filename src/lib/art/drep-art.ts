/**
 * Default card art for every DRep, drawn on the Tessera engine from public data only:
 * no likeness, no one else's IP. Deterministic: the same DRep, season and stats always
 * give the same piece, so nothing needs storing and a minted card can be redrawn from
 * its recipe.
 *
 * Stable across seasons (the DRep's identity): grid within their lead party's family,
 * signature motif and twist, all from the DRep ID.
 * Re-drawn each season from that season's numbers: party mix → share of each party's
 * colour; participation → symmetry and how complete the piece is; power → motif size;
 * delegators → arms; GovScore → saturation; career votes → tile detail; early votes →
 * jewel sparks; rationale rate → share of glossy jewel tiles (every tile is bevelled);
 * veteran → metallic frame; tier → finish.
 */

import { createHash } from 'node:crypto';
import { GRIDS, getGrid, type TesseraGrid, type TesseraRecipe } from './tessera-engine';
import type { Affiliation } from '@/lib/parties/platforms';

export type ArtTier = 'common' | 'gold' | 'silver' | 'bronze' | 'holo';

export interface ArtInput {
  drepId: string;
  /** Season window number: turns the grid and shifts the motif's phase each season */
  season: number;
  /** Lead party (declared, else placed by votes); 'independent' for Wildcards */
  lead: Affiliation;
  /** Relative weight per party; the lead is always the largest */
  mix: Partial<Record<Affiliation, number>>;
  /** This season's share of actions voted on, 0..1 */
  participation: number;
  careerVotes: number;
  ada: number;
  delegators: number;
  govscore: number | null;
  rationaleRate: number | null;
  early: number;
  veteran: boolean;
  tier: ArtTier;
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => {
  const A = rgb(a), B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
};
function hsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return hex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/** Scale a colour's saturation (1 = unchanged), keeping its hue and lightness. */
function saturate(c: string, k: number): string {
  const [r, g, b] = rgb(c).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return c;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = ((h * 60 + 360) % 360) / 360;
  return hsl(h, Math.min(1, s * k), l);
}

/**
 * A vivid five-step ramp, dark → light, for one party hue. Painterly hue shifting: darks lean toward
 * blue-violet and lights toward warm yellow, which reads richer than one hue darkened and lightened.
 */
function ramp(hue: number, sat = 0.88): [string, string, string, string, string] {
  const L = [0.3, 0.44, 0.56, 0.68, 0.82];
  const S = [sat * 0.92, sat, sat, sat * 0.95, sat * 0.85];
  const toward = (h: number, target: number, amt: number) => {
    const d = ((target - h + 540) % 360) - 180;
    return (h + d * amt + 360) % 360;
  };
  return L.map((l, i) => hsl(toward(hue, i < 2 ? 255 : 55, [0.12, 0.05, 0, 0.06, 0.14][i]) / 360, S[i], l)) as [string, string, string, string, string];
}

/** Each party's look: shades dark → light, and the grid family that suits its platform. */
export const PARTY_ART: Record<Affiliation, { shades: [string, string, string, string, string]; grids: string[] }> = {
  // Engineered Archimedean tilings for the protocol builders. Electric blue.
  roadmap: { shades: ramp(214, 0.9), grids: ['octagons', 'snubsquare', 'trunctri', 'dodecagons', 'mosaic', 'kagome'] },
  // Masonry, like a vault wall, for the careful spenders. Gold.
  guardians: { shades: ramp(40, 0.95), grids: ['square', 'bricks', 'basket', 'herring', 'rows', 'cairo'] },
  // Arrows and kites: motion. Emerald to lime.
  growth: { shades: ramp(148, 0.8), grids: ['arrows', 'kites', 'tri', 'prism', 'rhombille'] },
  // Tilings that never repeat and have no centre. Violet.
  decentralists: { shades: ramp(272, 0.85), grids: ['penrose', 'rhombs', 'hat', 'spectre'] },
  // Flowers and sacred geometry for the public-goods gardeners. Coral.
  commons: { shades: ramp(352, 0.9), grids: ['florets', 'flower', 'hexagram', 'hex', 'octagram'] },
  // A mix of families. Aqua.
  independent: { shades: ramp(182, 0.85), grids: ['snubhex', 'kagome', 'cairo', 'kites', 'penrose', 'florets'] },
};

const TIER_ART: Record<ArtTier, { finish: 's' | 'm' | 'j'; accent: string[] | 'holo' | null }> = {
  common: { finish: 's', accent: null },
  gold: { finish: 'm', accent: ['#8a6010', '#d4a017', '#ffd86b', '#fff3c4'] },
  silver: { finish: 'm', accent: ['#5d6670', '#a7b0ba', '#dde3ea', '#ffffff'] },
  bronze: { finish: 'm', accent: ['#5c3317', '#a0582c', '#d98d55', '#f5c79e'] },
  holo: { finish: 'j', accent: 'holo' },
};

const MOTIFS = ['rings', 'spiral', 'petals', 'waves', 'burst', 'cells', 'diamond', 'ripple'] as const;


export interface DrepArt {
  grid: TesseraGrid;
  colors: Array<string | null>;
  paper: string;
  /** Card and NFT traits */
  traits: { grid: string; motif: string; symmetry: string; finish: string; tiles: number; arms: number; mix: Array<{ party: Affiliation; share: number }> };
  /** The piece as a Tessera recipe: the Tessera Viewer (and the on-chain Tessera Codex) redraws it exactly. */
  recipe: TesseraRecipe;
}

/** Tessera's on-chain recipe limit, with headroom. */
const RECIPE_BUDGET = 11_500;

export function makeDrepArt(input: ArtInput): DrepArt {
  // Very detailed seasons (fine tiles, lots of gloss) can outgrow a recipe; step the grid down until it fits.
  let art = composeArt(input, Infinity);
  for (let cap = art.recipe.n - 1; recipeString(art.recipe).length > RECIPE_BUDGET && cap >= GRIDS[art.recipe.g].min; cap--) art = composeArt(input, cap);
  return art;
}

function composeArt(input: ArtInput, maxN: number): DrepArt {
  const id = createHash('sha256').update(input.drepId).digest();
  const seasonSeed = createHash('sha256').update(`${input.drepId}|${input.season}`).digest();
  const u = (b: number) => b / 255;
  const p = Math.max(0, Math.min(1, input.participation));

  // Party shares, biggest first; the lead always on top.
  const entries = (Object.entries(input.mix) as Array<[Affiliation, number]>).filter(([, v]) => v > 0);
  if (!entries.some(([k]) => k === input.lead)) entries.push([input.lead, 1]);
  const top = Math.max(...entries.map(([, v]) => v));
  const weighted = entries.map(([k, v]): [Affiliation, number] => [k, k === input.lead ? Math.max(v, top * 1.05) : v]);
  const sum = weighted.reduce((a, [, v]) => a + v, 0);
  const shares = weighted
    .map(([k, v]): [Affiliation, number] => [k, v / sum])
    .filter(([k, s]) => k === input.lead || s >= 0.06)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const shareSum = shares.reduce((a, [, s]) => a + s, 0);
  shares.forEach((s) => (s[1] /= shareSum));
  const lead = input.lead;

  // Grid: the DRep's own pick from the lead party's family. A good season earns symmetry,
  // so skip family grids that can't hold the kind it earned.
  const fam = PARTY_ART[lead].grids;
  let type = fam[id[0] % fam.length];
  if (p >= 0.75) {
    for (let k = 0; k < fam.length; k++) {
      const t = fam[(id[0] + k) % fam.length];
      const ks = Object.keys(getGrid(t, GRIDS[t].def, '1:1', true, 0).syms ?? {});
      if (p >= 0.9 ? ks.some((x) => x.startsWith('kaleido')) : ks.length) {
        type = t;
        break;
      }
    }
  }
  const G = GRIDS[type];
  const xp = Math.min(1, input.careerVotes / 160);
  const n = Math.max(G.min, Math.min(G.max, maxN, Math.round(G.def * (0.75 + 0.9 * xp))));

  // Each season turns the grid differently; a 90%+ season only lands on turns that keep a kaleidoscope.
  const rotStep = G.spin === 5 ? 18 : 15;
  const steps = Math.max(1, Math.round(360 / G.spin / rotStep));
  let grid = getGrid(type, n, '1:1', true, 0);
  let rot = 0;
  for (let k = 0; k < steps; k++) {
    rot = ((seasonSeed[0] + k) % steps) * rotStep;
    grid = getGrid(type, n, '1:1', true, rot);
    if (p < 0.9 || Object.keys(grid.syms ?? {}).some((x) => x.startsWith('kaleido'))) break;
  }

  // Symmetry: participation sets how far up the ladder this grid's symmetries reach.
  const ladder: Array<[string, number]> = [['kaleido', 6], ['kaleido', 5], ['kaleido', 4], ['kaleido', 3], ['kaleido', 2], ['spin', 6], ['spin', 5], ['spin', 4], ['spin', 3], ['spin', 2], ['mirror', 1]];
  const syms = grid.syms ?? {};
  const supported = ladder.filter(([k, d]) => syms[k === 'mirror' ? 'mirror' : `${k}${d}`]);
  const reach = p >= 0.98 ? 0 : p >= 0.9 ? 0.3 : p >= 0.75 ? 0.55 : p >= 0.5 ? 0.85 : 1;
  const choice = reach >= 1 || !supported.length ? null : supported[Math.min(supported.length - 1, Math.floor(reach * supported.length))];
  const sym = choice ? { kind: choice[0], d: choice[1] } : null;

  const motif = MOTIFS[id[1] % MOTIFS.length];
  const scale = 0.55 + 0.6 * Math.min(1, Math.log10(Math.max(10, input.ada)) / 8.5);
  const order = sym ? sym.d : 1;
  const arms = order * Math.max(1, Math.round((2 + Math.log2(1 + input.delegators)) / order));
  const tw = (u(id[2]) - 0.5) * 2;
  const ph = u(seasonSeed[1]) * Math.PI * 2;
  const seeds = Array.from({ length: 7 }, (_, k) => [(u(id[3 + k]) - 0.5) * 900, (u(id[10 + k]) - 0.5) * 900]);

  const fold = (x: number, y: number): [number, number, number, number] => {
    const r = Math.hypot(x, y);
    let a = Math.atan2(y, x);
    if (sym?.kind === 'mirror') {
      const mx = Math.abs(x);
      return [mx, y, Math.hypot(mx, y), Math.atan2(y, mx)];
    }
    if (sym) {
      const w = (Math.PI * 2) / sym.d;
      a = ((a % w) + w) % w;
      if (sym.kind === 'kaleido' && a > w / 2) a = w - a;
    }
    return [r * Math.cos(a), r * Math.sin(a), r, a];
  };
  const field = (x0: number, y0: number): number => {
    const [x, y, r, a] = fold(x0, y0);
    const R = r / (500 * scale);
    switch (motif) {
      case 'rings': return R * 3 + 0.25 * Math.sin(a * arms + ph);
      case 'spiral': return R * 2.2 + ((a * arms) / (Math.PI * 2)) * (0.6 + tw * 0.3) + ph / 6.28;
      case 'petals': return R * 2.5 - 0.6 * Math.abs(Math.cos((a * arms) / 2 + tw));
      case 'waves': return Math.sin(x / (90 * scale) + ph) + Math.sin((y / (110 * scale)) * (1 + tw * 0.5)) + R;
      case 'burst': return Math.abs(Math.sin((a * arms) / 2 + tw)) * 0.7 + R * 1.6;
      case 'cells': {
        let d = 1e9, d2 = 1e9;
        for (const [sx, sy] of seeds) {
          const q = Math.hypot(x - sx * scale, y - sy * scale);
          if (q < d) { d2 = d; d = q; } else if (q < d2) d2 = q;
        }
        return (d2 - d) / 140 + R * 0.4;
      }
      case 'diamond': return (Math.abs(x) + Math.abs(y)) / (380 * scale) + 0.2 * Math.cos(a * arms);
      default: return Math.sin(R * 9 - ph) * 0.5 + R + 0.15 * Math.cos(a * arms);
    }
  };

  // Rank the tiles along the motif, then deal them out by exact share: 55% Hawks = 55% gold tiles.
  const cells = grid.cells;
  const ord = cells.map((c, i): [number, number] => [field(c.cx, c.cy), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const rank = new Int32Array(cells.length);
  ord.forEach((ci, k) => { rank[ci] = k; });
  // Missed votes leave negative space at the far end of the motif (capped so every card still looks finished).
  const empty = Math.min(0.25, (1 - p) * 0.5);
  const paintedN = Math.round(cells.length * (1 - empty));
  const tier = TIER_ART[input.tier];
  const accentShare = tier.accent ? 0.14 : 0;
  const accentN = Math.round(paintedN * accentShare);
  // GovScore → how saturated the colours are (never grey: even a low score stays colourful).
  const vib = 0.72 + 0.28 * Math.min(1, (input.govscore ?? 50) / 90);
  const colors: Array<string | null> = new Array(cells.length).fill(null);
  const bands: Array<[Affiliation | 'accent', number]> = [];
  if (accentShare) bands.push(['accent', accentShare]);
  for (const [party, s] of shares) bands.push([party, s * (1 - accentShare)]);
  let at = 0;
  for (const [band, s] of bands) {
    const count = Math.round(paintedN * s);
    const slice = ord.slice(at, Math.min(paintedN, at + count));
    slice.forEach((ci, k) => {
      const t = slice.length > 1 ? k / (slice.length - 1) : 0.5;
      if (band === 'accent') {
        if (tier.accent === 'holo') {
          const c = cells[ci];
          // 36 hues keep the recipe's palette small.
          colors[ci] = hsl(Math.round(((Math.atan2(c.cy, c.cx) / (Math.PI * 2) + c.cx / 1400 + 1.5) % 1) * 36) / 36, 0.85, 0.62);
        } else if (tier.accent) colors[ci] = tier.accent[Math.min(3, Math.floor(t * 4))];
      } else {
        // Alternate light and dark inside a band so the motif reads as stripes, not a blur.
        // The ramp's darkest step is a rich colour, not black, so the full range keeps contrast and stays bright.
        const stripe = Math.floor(t * 6) % 2;
        colors[ci] = saturate(PARTY_ART[band].shades[Math.min(4, Math.floor(t * 3) + (stripe ? 2 : 0))], vib);
      }
    });
    at += count;
  }
  // Early votes: white sparks along the middle of the motif.
  const sparks = Math.min(24, input.early);
  if (sparks) {
    const orbit = ord.slice(Math.floor(paintedN * 0.35), Math.floor(paintedN * 0.65));
    for (let k = 0; k < sparks * 3 && k < orbit.length; k++) colors[orbit[(k * 7919 + id[20]) % orbit.length]] = '#ffffff';
  }
  // Texture: every tile is bevelled (shadow); rationales add glossy jewel tiles; sparks are jewels.
  const rr = input.rationaleRate ?? 0;
  const finished = colors.map((c, i) => {
    if (!c) return c;
    if (rank[i] < accentN) return c + tier.finish;
    if (c === '#ffffff') return c + 'j';
    return ((i * 2654435761) % 1000) / 1000 < rr * 0.45 ? c + 'j' : c + 's';
  });
  if (input.veteran) {
    cells.forEach((c, i) => {
      if (Math.max(Math.abs(c.cx), Math.abs(c.cy)) > 500 - grid.cellSize * 0.55) finished[i] = PARTY_ART[lead].shades[1] + 'm';
    });
  }

  const symLabel = sym ? (sym.kind === 'mirror' ? 'Mirror' : `${sym.kind === 'kaleido' ? 'Kaleido' : 'Spin'} ×${sym.d}`) : 'None';
  return {
    grid,
    colors: finished,
    paper: mix('#05070c', PARTY_ART[lead].shades[0], 0.45),
    traits: {
      grid: G.name,
      motif: motif[0].toUpperCase() + motif.slice(1),
      symmetry: symLabel,
      finish: { s: 'Shadow', m: 'Metallic', j: 'Jewel' }[tier.finish],
      tiles: cells.length,
      arms,
      mix: shares.map(([party, share]) => ({ party, share: Math.round(share * 100) / 100 })),
    },
    recipe: toRecipe(type, n, rot, mix('#05070c', PARTY_ART[lead].shades[0], 0.45), finished),
  };
}

// Tessera's own encoding (the Studio's encodeRecipe/recipeString): palette, run lists in base 36, finishes 1 shadow 2 jewel 3 metal.
const rle = (idx: number[]) => {
  const runs: string[] = [];
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j < idx.length && idx[j] === idx[i]) j++;
    runs.push(idx[i].toString(36) + (j - i > 1 ? '*' + (j - i).toString(36) : ''));
    i = j;
  }
  return runs.join('.');
};
const FIN_NUM: Record<string, number> = { s: 1, j: 2, m: 3 };

function toRecipe(type: string, n: number, rot: number, paper: string, colors: Array<string | null>): TesseraRecipe {
  const pal: string[] = [];
  const at = new Map<string, number>();
  const idx = colors.map((c) => {
    if (!c) return 0;
    const base = c.slice(0, 7);
    let k = at.get(base);
    if (k === undefined) {
      pal.push(base);
      k = pal.length;
      at.set(base, k);
    }
    return k;
  });
  const fin = colors.map((c) => (c && c.length > 7 ? FIN_NUM[c[7]] ?? 0 : 0));
  // Key order is part of the format: Tessera checks recipes against this exact layout.
  return Object.assign(
    { v: 1 as const, g: type, n, a: '1:1' as const },
    rot ? { r: rot } : {},
    { bg: paper, pal, t: colors.length, c: rle(idx) },
    fin.some(Boolean) ? { x: rle(fin) } : {}
  );
}

/** The recipe as the exact string Tessera stores on-chain and the Viewer reads. */
export const recipeString = (r: TesseraRecipe): string => JSON.stringify(r);

/** Open a piece in the Tessera Viewer (the recipe rides in the link; nothing is sent to a server). */
export function viewerUrl(r: TesseraRecipe, base = 'https://tesseraart.com/viewer'): string {
  return `${base}#r=${Buffer.from(recipeString(r)).toString('base64url')}`;
}
