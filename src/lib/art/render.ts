/** Draws DRep art to PNG on the server. Pure CPU, no network: about 0.1 s a card. */

import { createCanvas } from '@napi-rs/canvas';
import { drawArt } from './tessera-engine';
import { makeDrepArt, type ArtInput, type DrepArt } from './drep-art';

/** Drawn exactly as the Tessera Viewer draws a recipe (same scale, seams and no outlines), so the two match pixel for pixel. */
export function renderArtPng(art: DrepArt, px = 900): Buffer {
  const g = art.grid;
  const k = px / Math.max(g.W, g.H);
  const canvas = createCanvas(Math.round(g.W * k), Math.round(g.H * k));
  drawArt(canvas.getContext('2d'), k, canvas.width / 2, canvas.height / 2, { grid: g, colors: art.colors, paper: art.paper, seam: 1.2 / k, lines: false });
  return canvas.toBuffer('image/png');
}

export function drepArtPng(input: ArtInput, px = 900): Buffer {
  return renderArtPng(makeDrepArt(input), px);
}
