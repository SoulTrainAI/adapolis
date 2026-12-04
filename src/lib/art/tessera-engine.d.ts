/** Types for the copied Tessera engine (tessera-engine.js). */

export interface TesseraGridInfo {
  name: string;
  note: string;
  group: string;
  min: number;
  max: number;
  def: number;
  /** Rotational order of the tiling: the grid repeats every 360/spin degrees. */
  spin: number;
}

export interface TesseraCell {
  /** Centre, in a 1000-unit-wide frame centred on 0,0 */
  cx: number;
  cy: number;
  /** Polygon corners, flat: x0, y0, x1, y1, … */
  p: number[];
}

export interface TesseraGrid {
  cells: TesseraCell[];
  /** Symmetries this grid holds at this rotation, e.g. mirror, spin4, kaleido6 */
  syms: Record<string, unknown>;
  cellSize: number;
  W: number;
  H: number;
}

/** Minimal 2D context the engine draws with (the browser's and @napi-rs/canvas's both fit). */
export type TesseraContext = unknown;

export const GRIDS: Record<string, TesseraGridInfo>;

/** Tessera's own recipe decoder (as the Viewer and Codex use it): grid plus tile colours with finish suffixes. */
export function decodeRecipe(r: TesseraRecipe): { grid: TesseraGrid; colors: Array<string | null> };

/** A Tessera piece in the canonical on-chain recipe format (v1, still image). */
export interface TesseraRecipe {
  v: 1;
  g: string;
  n: number;
  a: '1:1' | '4:5' | '9:16' | '16:9';
  r?: number;
  bg: string;
  pal: string[];
  t: number;
  c: string;
  x?: string;
}

export function getGrid(type: string, n: number, aspect: '1:1' | '4:5' | '9:16' | '16:9', withSyms: boolean, rot: number): TesseraGrid;

/**
 * Draws a piece. Colours are hex strings, optionally suffixed with a finish:
 * s shadow, m metallic, j jewel. Null leaves the tile empty (paper shows).
 */
export function drawArt(
  ctx: TesseraContext,
  scale: number,
  ox: number,
  oy: number,
  opts: { grid: TesseraGrid; colors: Array<string | null>; paper: string; seam: number; lines?: boolean; lineColor?: string; lineW?: number }
): void;
