/** Draws DRep art to PNG on the server. Pure CPU, no network: about 0.1 s a card. */

import { createCanvas } from '@napi-rs/canvas';
import { drawArt } from './tessera-engine';
import { makeDrepArt, type ArtInput, type DrepArt } from './drep-art';

export function renderArtPng(art: DrepArt, px = 900): Buffer {
  const canvas = createCanvas(px, px);
  drawArt(canvas.getContext('2d'), px / 1000, px / 2, px / 2, {
    grid: art.grid,
    colors: art.colors,
    paper: art.paper,
    seam: 0.8,
    lines: true,
    lineColor: art.paper,
    lineW: 2.2,
  });
  return canvas.toBuffer('image/png');
}

export function drepArtPng(input: ArtInput, px = 900): Buffer {
  return renderArtPng(makeDrepArt(input), px);
}
