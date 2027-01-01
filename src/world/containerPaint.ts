// The Old Pit's container's steel (#1596): two pages of worn paint (kits/wornSteel.ts), one for its sheets and one for its frame, and the galvanising of its door
// gear gone brown. Each side, the blind end and each leaf has a part of the page of its own, in its real proportions, with the wear such a sheet has: green
// washed down its troughs, the coat flaked off its crests low down, rust up from the rail. The stencils and the approval plate are painted into it, so they
// follow the corrugations and wear with the coat. After photographs of a pair left in a field at Hatfield Broad Oak, Essex (Wikimedia Commons), looked at only.

import * as THREE from 'three';
import { context2d } from '../core/pageElement.ts';
import { plateTexture, stencilTexture } from './quarryTextures.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { flake, paintPage, run, type Page, type Rect } from './kits/wornSteel.ts';

type Random = () => number;
type Ctx = CanvasRenderingContext2D;

/** The sheets: the two sides, the blind end and the two leaves, 300 px to the metre; and the approval plate. */
export const SKIN: Page = {
  w: 2560, h: 1536, trim: [0, 1412, 1700, 50], trimM: 5, bare: 0.94,
  parts: { sideA: [0, 0, 1740, 700], sideB: [0, 704, 1740, 700], end: [1744, 0, 660, 700], leafA: [1744, 704, 281, 620], leafB: [2030, 704, 281, 620] },
};
/** The approval plate's part of the sheets' page. */
export const PLATE: Rect = [1744, 1408, 256, 128];

/** The frame: the roof, the sills and headers, the castings and the long rails, 340 px to the metre; posts and everything narrow take the trim. */
export const FRAME: Page = {
  w: 2048, h: 704, trim: [0, 620, 2048, 72], trimM: 6, bare: 0.97,
  parts: {
    roof: [0, 0, 1200, 460], sillA: [1204, 0, 736, 56], sillB: [1204, 60, 736, 56], headA: [1204, 120, 736, 68], headB: [1204, 192, 736, 68],
    castA: [1204, 264, 150, 136], castB: [1358, 264, 150, 136], castC: [1512, 264, 150, 136], castD: [1666, 264, 150, 136], railA: [0, 464, 1965, 54], railB: [0, 522, 1965, 54],
  },
};

const soft = (ctx: Ctx, x: number, y: number, size: number, colour: string, alpha: number, tall = 1): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, tall);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  g.addColorStop(0, `rgba(${colour},${alpha})`);
  g.addColorStop(1, `rgba(${colour},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(-size, -size, size * 2, size * 2);
  ctx.restore();
};

/** A place where the coat has gone: the steel under it pitted light and dark, rust bled into the paint round it, and as a rule a run down from it. */
function rusted(ctx: Ctx, r: Random, x: number, y: number, size: number, tall: number, runs: number): void {
  if (size > 2.5) soft(ctx, x, y + size * 0.4, size * 2.4, '120,66,36', 0.4, tall);
  if (r() < runs) run(ctx, r, x + (r() - 0.5) * size, y, size * (4 + r() * 7), 1.5 + size * 0.3, 0);
  flake(ctx, r, x, y, size, tall, 0.97);
  for (let i = 0; i < size * 1.6; i++) soft(ctx, x + (r() - 0.5) * size * 1.3, y + (r() - 0.5) * size * 1.3 * tall, 1 + r() * size * 0.4, ['62,34,26', '150,86,46', '104,54,30'][i % 3], 0.35 + r() * 0.35);
}

/** What only happens within `rect`. */
function within(ctx: Ctx, [x, y, w, h]: Rect, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  draw();
  ctx.restore();
}

/** Rust up from the foot of a sheet, where the wet lies on the rail: a hand deep here and hardly at all there. `bad` is how far along it is at its worst. */
function rustedFoot(ctx: Ctx, r: Random, [x0, y0, w, h]: Rect, bad: number): void {
  let [deep, to] = [14, 14];
  for (let x = 0; x < w; x += 3) {
    if (r() < 0.06) to = 5 + r() ** 2.4 * 44 * (1 + 1.6 * Math.exp(-(((x / w - bad) / 0.13) ** 2)));
    deep += (to - deep) * 0.1 + (r() - 0.5) * 3;
    const d = Math.max(2, deep);
    const g = ctx.createLinearGradient(0, y0 + h - d * 1.7, 0, y0 + h);
    g.addColorStop(0, 'rgba(126,72,40,0)');
    g.addColorStop(0.45, 'rgba(112,60,34,0.6)');
    g.addColorStop(1, 'rgba(74,42,28,0.95)');
    ctx.fillStyle = g;
    ctx.fillRect(x0 + x, y0 + h - d * 1.7, 3, d * 1.7);
    if (r() < 0.12) soft(ctx, x0 + x, y0 + h - d * (0.5 + r() * 1.2), 3 + r() * 9, r() < 0.5 ? '70,38,26' : '140,80,44', 0.5); // not one smooth edge, but patches
  }
}

/** An upright-ribbed sheet's years: `n` ribs across it, as `corrugatedGeometry` lays them, each with its crest in the middle of its pitch. */
function weatherSheet(ctx: Ctx, r: Random, rect: Rect, n: number, bad: number): void {
  const [x0, y0, w, h] = rect;
  const pitch = w / n;
  within(ctx, rect, () => {
    for (let k = 0; k <= n; k++) { // green and dirt washed down the troughs, further down some than others
      for (let i = 0; i < 3; i++) {
        const len = h * (0.25 + r() * 0.75);
        const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
        const colour = ['66,78,36', '52,54,38', '84,88,46'][i];
        g.addColorStop(0, `rgba(${colour},${0.16 + r() * 0.3})`);
        g.addColorStop(0.6, `rgba(${colour},${0.08 + r() * 0.16})`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x0 + (k - 0.16 + r() * 0.26) * pitch, y0, 3 + r() * 11, len);
      }
    }
    rustedFoot(ctx, r, rect, bad);
    for (let k = 0; k < n; k++) { // the crests, rubbed and flaked, mostly low down and worst near `bad`
      const worse = Math.exp(-((((k + 0.5) / n - bad) / 0.2) ** 2));
      const flakes = Math.floor(r() ** 1.6 * 9 + worse * 9);
      for (let i = 0; i < flakes; i++) {
        const y = y0 + h * (1 - r() ** 1.6 * (0.42 + worse * 0.3));
        rusted(ctx, r, x0 + (k + 0.28 + r() * 0.44) * pitch, y, 1.5 + r() ** 3 * 12, 0.9 + r() * 1.3, 0.5);
      }
      if (r() < 0.45) run(ctx, r, x0 + (k + (r() < 0.5 ? 0.25 : 0.75)) * pitch, y0 + 2, h * (0.08 + r() ** 2 * 0.5), 2 + r() * 4, 0); // off the weld under the top rail
    }
  });
}

/** A leaf's years: ribs across it, so the wet lies along the top of each and rusts there. `n` ribs up it, from `foot` to `head` as shares of its height. */
function weatherLeaf(ctx: Ctx, r: Random, rect: Rect, n: number): void {
  const [x0, y0, w, h] = rect;
  within(ctx, rect, () => {
    for (let i = 0; i < 16; i++) soft(ctx, x0 + r() * w, y0 + r() * h, 20 + r() * 50, r() < 0.5 ? '66,78,36' : '54,52,38', 0.14 + r() * 0.16, 1 + r());
    for (let k = 0; k < n; k++) {
      const y = y0 + h * (0.03 + (0.94 * (k + 0.3)) / n); // the top of a rib
      const g = ctx.createLinearGradient(0, y - 18, 0, y + 16); // dirt lies along it
      for (const [at, alpha] of [[0, 0], [0.35, 0.5], [0.7, 0.5], [1, 0]]) g.addColorStop(at, `rgba(58,66,44,${alpha})`);
      ctx.fillStyle = g;
      ctx.fillRect(x0, y - 18, w, 34);
      for (let i = 0; i < 9; i++) {
        const x = x0 + r() * w;
        if (r() < 0.75) rusted(ctx, r, x, y + r() * 8, 1.5 + r() ** 3 * 8, 0.5 + r() * 0.5, 0.7);
      }
    }
    rustedFoot(ctx, r, rect, r());
  });
}

/** Lettering sprayed on through a stencil, `w` px wide with its middle at (x, y), the coat gone from under some of it. */
function stencilled(ctx: Ctx, r: Random, x: number, y: number, w: number, lines: string[]): void {
  ctx.globalAlpha = 0.72;
  const tex = stencilTexture(lines);
  ctx.drawImage(tex.image, x - w / 2, y - w / 8, w, w / 4);
  tex.dispose();
  ctx.globalAlpha = 1;
  for (let i = 0; i < 130; i++) { // worn back to the green
    ctx.fillStyle = `rgba(108,130,112,${0.4 + r() * 0.5})`;
    ctx.fillRect(x + (r() - 0.5) * w, y + (r() - 0.5) * w * 0.25, 1 + r() * 7, 1 + r() * 4);
  }
  for (let i = 0; i < 9; i++) flake(ctx, r, x + (r() - 0.5) * w, y + (r() - 0.5) * w * 0.22, 1 + r() ** 2 * 6, 1, 0.94);
}

const CODE = ['GRVL 204118 6', '22G1'];

/** The sheets' page painted: `ribs` how many each side, the end and a leaf have. */
export function skinTexture(r: Random, ribs: { side: number; end: number; leaf: number }): THREE.CanvasTexture {
  const tex = paintPage(r, SKIN, '#647d6a', 0.5);
  const ctx = context2d(tex.image, "the container's sheets");
  const { sideA, sideB, end, leafA, leafB } = SKIN.parts;
  ctx.fillStyle = 'rgba(118,140,120,0.34)'; // chalked over, so the coat's own light and dark doesn't show as blotches this size
  ctx.fillRect(0, 0, SKIN.w, SKIN.h);
  stencilled(ctx, r, sideA[0] + sideA[2] - 320, sideA[1] + 92, 470, CODE);
  stencilled(ctx, r, sideB[0] + sideB[2] - 320, sideB[1] + 92, 470, CODE);
  stencilled(ctx, r, end[0] + end[2] / 2, end[1] + 120, 340, CODE);
  weatherSheet(ctx, r, sideA, ribs.side, 0.2);
  weatherSheet(ctx, r, sideB, ribs.side, 0.86);
  weatherSheet(ctx, r, end, ribs.end, 0.7);
  weatherLeaf(ctx, r, leafA, ribs.leaf);
  weatherLeaf(ctx, r, leafB, ribs.leaf);
  const plate = plateTexture(['CSC SAFETY', 'APPROVAL', 'GB/6047'], { bg: '#a9a793', fg: '#2e352f' });
  const [x, y, w, h] = PLATE;
  ctx.drawImage(plate.image, x, y, w, h);
  plate.dispose();
  within(ctx, PLATE, () => {
    for (let i = 0; i < 20; i++) soft(ctx, x + r() * w, y + r() * h, 10 + r() * 36, r() < 0.5 ? '96,70,44' : '78,82,58', 0.15 + r() * 0.25);
    for (const [cx, cy] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { // each rivet has bled
      soft(ctx, x + cx, y + cy, 20, '108,58,30', 0.8);
      run(ctx, r, x + cx, y + cy, 30 + r() * 50, 4, 0);
    }
  });
  return tex;
}

/** The frame's page painted, with the roof's sheet ponded and rusted where the wet has lain on it. */
export function frameTexture(r: Random): THREE.CanvasTexture {
  const tex = paintPage(r, FRAME, '#5b7262', 0.38);
  const ctx = context2d(tex.image, "the container's frame");
  ctx.globalCompositeOperation = 'multiply'; // the whole of it dirtied down, the bare primer most, as that is the palest
  ctx.fillStyle = '#c8c6b4';
  ctx.fillRect(0, 0, FRAME.w, FRAME.h);
  ctx.globalCompositeOperation = 'source-over';
  const { roof } = FRAME.parts;
  const [x, y, w, h] = roof;
  within(ctx, roof, () => {
    for (let i = 0; i < 70; i++) { // ponds dried out, one over another about a few low places
      const at = [[0.62, 0.4], [0.2, 0.66], [0.85, 0.75]][i % 3];
      soft(ctx, x + w * (at[0] + (r() - 0.5) * 0.26), y + h * (at[1] + (r() - 0.5) * 0.4), 16 + r() * 60, ['112,62,34', '84,48,32', '136,88,52'][Math.floor(r() * 3)], 0.25 + r() * 0.3);
    }
    for (let i = 0; i < 60; i++) flake(ctx, r, x + r() * w, y + r() * h, 1 + r() ** 3 * 12, 1, 0.94);
  });
  return tex;
}

/** The door gear's galvanising, one tile half a metre square: weathered grey gone through to brown in patches. */
export function gearTexture(r: Random): THREE.CanvasTexture {
  const tex = galvanisedTexture(r, 'weathered');
  const ctx = context2d(tex.image, "the container's door gear");
  const { width: w, height: h } = tex.image;
  const round = (x: number, y: number, size: number, colour: string, alpha: number): void => { // carried on across the tile's edges
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx > -size && x + dx < w + size && y + dy > -size && y + dy < h + size) soft(ctx, x + dx, y + dy, size, colour, alpha);
  };
  for (let i = 0; i < 95; i++) round(r() * w, r() * h, 6 + r() * 26, ['112,66,38', '92,56,36', '134,90,56', '72,66,54'][Math.floor(r() * 4)], 0.3 + r() * 0.4);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = r() < 0.65 ? `rgba(88,48,28,${0.25 + r() * 0.5})` : `rgba(186,184,170,${0.15 + r() * 0.3})`;
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2.2, 1 + r() * 2.2);
  }
  return tex;
}
