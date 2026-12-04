/**
 * Default card art for every DRep, drawn on the Tessera engine from public data only:
 * no likeness, no one else's IP. Deterministic: the same DRep, season and stats always
 * give the same piece, so nothing needs storing and a minted card can be redrawn from
 * its recipe.
 *
 * Stable across seasons (the DRep's identity): palette, grid, signature motif and twist,
 * all from the DRep ID.
 * Re-drawn each season from the DRep's numbers: Yes / No / Abstain split → share of the
 * palette's main, contrast and muted colours; participation → symmetry and how complete
 * the piece is; power → motif size;
 * delegators → arms; GovScore → saturation; career votes → tile detail; early votes →
 * jewel sparks; rationale rate → share of glossy jewel tiles (every tile is bevelled);
 * veteran → metallic frame; tier → finish.
 */

import { createHash } from 'node:crypto';
import { GRIDS, getGrid, type TesseraGrid, type TesseraRecipe } from './tessera-engine';

export type ArtTier = 'common' | 'gold' | 'silver' | 'bronze' | 'holo';
export type VoteBand = 'yes' | 'no' | 'abstain';

export interface ArtInput {
  drepId: string;
  /** Season window number: turns the grid and shifts the motif's phase each season */
  season: number;
  /** Career vote counts: Yes → the palette's main colour, No → its contrast, Abstain → a muted neighbour */
  votes: Record<VoteBand, number>;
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
 * A vivid five-step ramp, dark → light, for one hue. Painterly hue shifting: darks lean toward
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

/**
 * Sixteen palettes, one per DRep for good (picked by their DRep ID). Hues are spaced to look evenly
 * different rather than evenly spaced on the wheel: greens, which the eye lumps together, get fewer
 * and softer slots, so no colour family crowds the set.
 */
export const PALETTES: Array<{ name: string; hue: number; sat: number }> = [
  { name: 'Ruby', hue: 350, sat: 0.85 },
  { name: 'Coral', hue: 10, sat: 0.9 },
  { name: 'Amber', hue: 30, sat: 0.95 },
  { name: 'Gold', hue: 45, sat: 0.95 },
  { name: 'Moss', hue: 85, sat: 0.6 },
  { name: 'Emerald', hue: 140, sat: 0.72 },
  { name: 'Teal', hue: 168, sat: 0.8 },
  { name: 'Aqua', hue: 186, sat: 0.85 },
  { name: 'Sky', hue: 202, sat: 0.85 },
  { name: 'Cobalt', hue: 218, sat: 0.9 },
  { name: 'Indigo', hue: 236, sat: 0.8 },
  { name: 'Violet', hue: 256, sat: 0.8 },
  { name: 'Amethyst', hue: 276, sat: 0.8 },
  { name: 'Orchid', hue: 296, sat: 0.75 },
  { name: 'Magenta', hue: 316, sat: 0.85 },
  { name: 'Rose', hue: 334, sat: 0.8 },
];

/** The palette's three colour ramps: main (its own), contrast (the palette opposite) and muted (a neighbour, desaturated). */
function voteRamps(k: number): Record<VoteBand, [string, string, string, string, string]> {
  const main = PALETTES[k], contrast = PALETTES[(k + 8) % 16], near = PALETTES[(k + 2) % 16];
  return { yes: ramp(main.hue, main.sat), no: ramp(contrast.hue, contrast.sat), abstain: ramp(near.hue, near.sat * 0.5) };
}

/** Grids that can hold a kaleidoscope (so a perfect season can earn one); each DRep keeps one for good. */
const KALEIDO_GRIDS = Object.keys(GRIDS).filter((t) => Object.keys(getGrid(t, GRIDS[t].def, '1:1', true, 0).syms ?? {}).some((x) => x.startsWith('kaleido')));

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
  traits: { palette: string; grid: string; motif: string; symmetry: string; finish: string; tiles: number; arms: number; mix: Record<VoteBand, number> };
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

  // Palette and grid: the DRep's own, from their ID, the same every season whatever their numbers.
  const paletteIndex = id[24] % PALETTES.length;
  const ramps = voteRamps(paletteIndex);
  const type = KALEIDO_GRIDS[id.readUInt16BE(0) % KALEIDO_GRIDS.length];

  // Vote shares, biggest first. Main colour always shows (a DRep with no votes yet is all main colour); slivers under 6% are dropped.
  const total = input.votes.yes + input.votes.no + input.votes.abstain;
  const raw: Array<[VoteBand, number]> = total > 0 ? (['yes', 'no', 'abstain'] as const).map((k) => [k, input.votes[k] / total]) : [['yes', 1]];
  const shares = raw.filter(([k, v]) => k === 'yes' || v >= 0.06).sort((a, b) => b[1] - a[1]);
  const shareSum = shares.reduce((a, [, v]) => a + v, 0) || 1;
  shares.forEach((v) => (v[1] /= shareSum));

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

  // Rank the tiles along the motif, then deal them out by exact share: 60% Yes votes = 60% main-colour tiles.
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
  const bands: Array<[VoteBand | 'accent', number]> = [];
  if (accentShare) bands.push(['accent', accentShare]);
  for (const [band, s] of shares) bands.push([band, s * (1 - accentShare)]);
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
        colors[ci] = saturate(ramps[band][Math.min(4, Math.floor(t * 3) + (stripe ? 2 : 0))], vib);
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
      if (Math.max(Math.abs(c.cx), Math.abs(c.cy)) > 500 - grid.cellSize * 0.55) finished[i] = ramps.yes[1] + 'm';
    });
  }

  const symLabel = sym ? (sym.kind === 'mirror' ? 'Mirror' : `${sym.kind === 'kaleido' ? 'Kaleido' : 'Spin'} ×${sym.d}`) : 'None';
  return {
    grid,
    colors: finished,
    paper: mix('#05070c', ramps.yes[0], 0.45),
    traits: {
      palette: PALETTES[paletteIndex].name,
      grid: G.name,
      motif: motif[0].toUpperCase() + motif.slice(1),
      symmetry: symLabel,
      finish: { s: 'Shadow', m: 'Metallic', j: 'Jewel' }[tier.finish],
      tiles: cells.length,
      arms,
      mix: { yes: 0, no: 0, abstain: 0, ...Object.fromEntries(shares.map(([k, v]) => [k, Math.round(v * 100) / 100])) },
    },
    recipe: toRecipe(type, n, rot, mix('#05070c', ramps.yes[0], 0.45), finished),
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
