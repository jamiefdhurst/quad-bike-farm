// The farm's concrete, by kind (#1414): one maker, `concreteTexture(random, kind)`, for every concrete surface, so no place draws its own copy (the rule of
// two, .claude/rules/looks.md). Each kind is the texture its first place drew, unchanged. The worn slab's marks are painted by concretePaint.js beside it.
//
//   floor     a barn floor: grit, a few oil stains and an expansion joint (`repeat` sets the tiling; the barn)
//   slab      a worn yard slab, joints every 4 m, stains, tread and blade marks, cracks and a patch (`metres` a tile; the neighbour's yard, the village)
//   poured    pale poured concrete with pits, a hairline crack and damp at the foot (the village, the lane, the bridges, the Moor)
//   precast   weathered precast with air holes, damp streaks, algae at the foot and a shutter seam (the yard's kit, the entrance, the bays, the fuel tank)
//   scraped   scraped and hosed every day, the blade's ridges and long damp streaks (the dairy)
//   panel     twelve of a slurry store's precast wall panels in one texture, no two alike: grooves, joints, weeps, a spill and green at the foot (the dairy)
//   hardstanding  an old slab gone grey-green, cracked and mossed, a broken corner (`wear` its weathering stream; the Old Pit's container)
//   bays      the farmstead yard's slab close to (#1404): 12 m of it at 85 px a metre, grey about the middle, laid over the ground by its shader as
//             light and shade: four 6 m bays brushed across, tarred expansion joints at its edges, a saw-cut across the middle, hairline cracks, pop-outs
//   shuttered a wall poured against boards: their marks and grain, tie holes, damp from the foot (`metres` the wall's height; the barn's pit, #738)
//
//   sillMaterial   on its own too: a doorway's poured sill whole, scuffed by tyres (#1510: the small farm's barn)
//   laidYardMaterial   on its own as well: a whole yard as it was laid (laidYard.ts), every bay and mark its own (#1513: the small farm's yard)
//   castConcreteTexture   on its own, as it is two parts of a thing in one tile: a damp green foot under a plain face, seamless round a tank (the slurry store)

import { canvasTexture, paintPixels } from '../outbuildingProps.ts';
import { MeshStandardMaterial, type Mesh, NoColorSpace, PlaneGeometry, RepeatWrapping, type CanvasTexture } from 'three';
import { streamFor } from '../propStreams.ts';
import { context2d } from '../../core/pageElement.ts';
import { paintConcrete, paintLaidYard } from './concretePaint.ts';
import { layYard, type LaidYard } from '../laidYard.ts';
import { crackAndMoss } from '../quarryTextures.ts';
import { texturePanel, sampleMesh, sampleRandom, type Kit } from './catalogue.ts';

type Texture = CanvasTexture<HTMLCanvasElement>;
/** What a kind takes: floor's `repeat`, slab's and shuttered's `metres`, hardstanding's `wear`. */
export interface ConcreteOptions { repeat?: [number, number]; metres?: number; wear?: () => number }

const rgb = (r: number, g: number, b: number): string => `rgb(${r},${g},${b})`;
const grain = (ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, n: number, alpha = 0.08): void => {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${alpha * (0.4 + random())})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
  }
};

function floor(random: () => number, { repeat = [1, 1] }: ConcreteOptions = {}): Texture {
  const tex = canvasTexture(
    256,
    256,
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#8b8a85';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = 100 + random() * 60;
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.18 + random() * 0.25})`;
        ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 3);
      }
      // A few oil stains and an expansion joint.
      for (let i = 0; i < 5; i++) {
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 8 + random() * 20);
        g.addColorStop(0, 'rgba(40,36,30,0.45)');
        g.addColorStop(1, 'rgba(40,36,30,0)');
        ctx.save();
        ctx.translate(random() * w, random() * h);
        ctx.fillStyle = g;
        ctx.fillRect(-30, -30, 60, 60);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(30,30,30,0.5)';
      ctx.fillRect(0, h / 2 - 1, w, 2);
    },
  );
  tex.repeat.set(...repeat);
  return tex;
}

/**
 * Worn concrete (concretePaint.js): joints every 4 m, ragged oil and diesel stains, damp, slime, tread and blade marks, cracks and a patched square.
 * One tile is `metres` square, 4 to begin with; the yard's slab takes four of 16 m so no mark repeats within sight.
 */
function slab(random: () => number, { metres = 4 }: ConcreteOptions = {}): Texture {
  const px = metres > 8 ? 1024 : 512;
  return canvasTexture(px, px, (ctx: CanvasRenderingContext2D) => paintConcrete(ctx, px, metres, random));
}

/** Poured concrete, one tile 1 m square: pale grey, mottled, with a few pits, a hairline crack and a green-black stain of damp along the bottom edge. */
function poured(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#9b9a93';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '70,70,64' : '200,198,188'},${0.05 + random() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 8 + random() * 26, 6 + random() * 18, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    grain(ctx, w, h, random, 700, 0.14);
    ctx.fillStyle = 'rgba(40,40,36,0.6)';
    for (let i = 0; i < 18; i++) ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2); // pits
    ctx.strokeStyle = 'rgba(50,50,46,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let x = random() * w;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < h * 0.7) {
      x += (random() - 0.5) * 18;
      y += 8 + random() * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    const damp = ctx.createLinearGradient(0, h * 0.72, 0, h);
    damp.addColorStop(0, 'rgba(48,58,40,0)');
    damp.addColorStop(1, 'rgba(48,58,40,0.55)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  });
}

/** Weathered precast concrete: mid grey with fine grit, a few air holes, damp streaks down it and green at the foot, a shuttering seam across the middle. */
function precast(random: () => number): Texture {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgb(136, 135, 130);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '190,188,180' : '70,70,68'},${0.08 + random() * 0.2})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = 'rgba(40,40,38,0.45)';
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 0.6 + random() * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 6; i++) {
      const x = random() * w;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(60,60,56,0)');
      g.addColorStop(1, 'rgba(60,64,52,0.35)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + random() * 5, h);
    }
    // Algae: thickest at the foot and gone a third of the way up, in patches that climb higher in some places than others. Worked out, not drawn from `random`, so what comes after is dealt as it was.
    for (let x = 0; x < w; x += 2) {
      const turn = (x / w) * Math.PI * 2; // (a whole number of waves across, so it meets itself round the tile)
      const climb = h * (0.25 + 0.06 * Math.sin(turn * 2 + 1) + 0.04 * Math.sin(turn * 5) + 0.03 * Math.sin(turn * 11 + 2));
      for (let y = 0; y < climb; y += 2) {
        const patch = 0.7 + 0.3 * Math.sin(turn * 7 + y * 0.31) * Math.sin(turn * 3 - y * 0.47 + 1);
        ctx.fillStyle = `rgba(70,92,56,${(0.55 * (1 - y / climb) ** 1.2 * patch).toFixed(3)})`;
        ctx.fillRect(x, h - y - 2, 2, 2);
      }
    }
    ctx.fillStyle = 'rgba(30,30,28,0.35)'; // the seam where the shutter was
    ctx.fillRect(0, h / 2, w, 1);
  });
}

/**
 * Concrete scraped and hosed down every day: grey with shallow ridges along z where the scraper's blade has run, long damp streaks (drawn as strokes, not
 * blobs, #912) darker where the water lies, pale where it dries, and a joint round the tile. One tile is 4 m.
 */
function scraped(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#8e8c85';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4 + random() * 4) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,250' : '40,38,32'},${0.04 + random() * 0.06})`;
      ctx.fillRect(x, 0, 1 + random() * 2, h);
    }
    for (let i = 0; i < 46; i++) {
      const x = random() * w;
      const len = 60 + random() * 260;
      const y = random() * h;
      ctx.fillStyle = `rgba(${random() < 0.65 ? '48,42,30' : '215,212,200'},${0.06 + random() * 0.12})`;
      ctx.fillRect(x, y, 3 + random() * 14, len);
    }
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(35,30,22,${0.05 + random() * 0.08})`;
      ctx.fillRect(random() * w, random() * h, 6 + random() * 40, 1 + random() * 3);
    }
    ctx.strokeStyle = 'rgba(40,38,34,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, w, h);
  });
}

/**
 * The sand in a concrete face, over everything painted on it: every pixel a little lighter or darker. The canvas draws a soft gradient with a regular
 * dither, and a few laid over one another add up to a fine woven grid you can see from a metre off (#1489); this breaks it up.
 */
function sand(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void {
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  paintPixels(context2d(tile, 'sand'), size, size, (data) => {
    for (let i = 0; i < size * size; i++) {
      const v = random() + random() - 1;
      data.fill(v > 0 ? 255 : 0, i * 4, i * 4 + 3);
      data[i * 4 + 3] = Math.abs(v) * 34;
    }
  });
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) ctx.drawImage(tile, x, y);
}

/** How the `panel` kind lays its panels out: `cols` by `rows` cells, each one whole panel, `u` across it and `v` up it. */
export const PANEL_CELLS: { cols: number; rows: number } = { cols: 4, rows: 3 };
const CELL = { w: 320, h: 480 }; // px a panel: 136 a metre on a panel 2.36 m wide

/** One precast panel painted into a cell `w` by `h` at the origin, everything about it from `random`: how dark it cast, its weeps, joints, spill and foot. */
function paintPanel(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void {
  const rnd = (a: number, b: number): number => a + random() * (b - a);
  /** A run down the face from (x, y), `len` long: strongest down its middle, its head rounded, its foot ragged and both dying away. */
  const run = (x: number, y: number, len: number, wide: number, colour: string, alpha: number): void => {
    for (let dx = -wide / 2; dx < wide / 2; dx += 2) {
      const off = (dx * 2) / wide;
      const strength = (1 - off * off) * (0.65 + random() * 0.35);
      const top = y + off * off * wide * 0.7;
      const down = len * (0.45 + 0.55 * strength) * (0.75 + random() * 0.25);
      const g = ctx.createLinearGradient(0, top, 0, top + down);
      g.addColorStop(0, `rgba(${colour},0)`);
      g.addColorStop(0.18, `rgba(${colour},${alpha * strength})`);
      g.addColorStop(0.5, `rgba(${colour},${alpha * strength * 0.6})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(Math.round(x + dx), top, 2, down); // on whole pixels, or each strip's edge shows as a line
    }
  };
  const tone = rnd(-13, 11); // each cast from its own batch
  const warm = rnd(-1, 3);
  ctx.fillStyle = rgb(Math.round(160 + tone + warm), Math.round(158 + tone), Math.round(149 + tone - warm));
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { // the cloudy patches of a face cast flat, pale and dark
    const x = random() * w;
    const y = random() * h;
    const r = rnd(28, 120);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = random() < 0.5 ? '214,211,200' : '92,90,80';
    g.addColorStop(0, `rgba(${c},${rnd(0.05, 0.17)})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 70; i++) { // air holes
    ctx.fillStyle = `rgba(48,46,40,${rnd(0.25, 0.6)})`;
    const s = rnd(1, 2.6);
    ctx.fillRect(random() * w, random() * h, s, s);
  }
  // The mould's level grooves, at the same heights on every panel so they run on round the store: a dark line with its lower lip catching the light.
  for (const v of [0.2, 0.42, 0.63, 0.83]) {
    const y = Math.round(h * v);
    ctx.fillStyle = `rgba(44,42,36,${rnd(0.5, 0.75)})`;
    ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = `rgba(226,224,214,${rnd(0.2, 0.42)})`;
    ctx.fillRect(0, y + 4, w, 2);
    const weeps = Math.floor(rnd(0, 4.5));
    for (let k = 0; k < weeps; k++) run(random() * w, y + 3, rnd(24, 120), rnd(4, 15), random() < 0.72 ? '72,62,44' : '222,220,210', rnd(0.12, 0.34));
  }
  const cast = Math.floor(rnd(1, 4)); // hairline cracks, a panel or two with none to speak of
  for (let i = 0; i < cast; i++) {
    let x = random() * w;
    let y = random() * h;
    ctx.strokeStyle = `rgba(56,52,44,${rnd(0.2, 0.45)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += rnd(-9, 9);
      y += rnd(5, 20);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Slurry gone over the top: a bad one on one panel in three or so, a few thin runs on the rest.
  const bad = random() < 0.34;
  const from = rnd(0.1, 0.9) * w;
  const runs = Math.floor(bad ? rnd(14, 26) : rnd(3, 8));
  for (let i = 0; i < runs; i++) {
    const x = bad ? from + (random() + random() - 1) * w * 0.34 : random() * w;
    run(x, -4, bad ? rnd(0.2, 0.85) * h : rnd(0.08, 0.4) * h, rnd(5, bad ? 26 : 14), '62,48,29', bad ? rnd(0.2, 0.42) : rnd(0.1, 0.28));
  }
  // The upright joints, half on each panel: mortar, lighter or darker than the panel, thick and thin, with damp or lime coming out of it.
  for (const side of [0, 1]) {
    const pale = random() < 0.5;
    let t = rnd(6, 10);
    const phase = rnd(0, 6);
    for (let y = 0; y < h; y += 2) {
      t = Math.min(11, Math.max(6, t + rnd(-0.2, 0.2))); // its edge wanders a little as it was trowelled
      ctx.fillStyle = `rgba(${pale ? '178,175,164' : '104,101,92'},${0.72 + 0.12 * Math.sin(y * 0.03 + phase)})`;
      ctx.fillRect(side ? w - t : 0, y, t, 2);
      ctx.fillStyle = 'rgba(48,45,38,0.55)'; // the panel's own edge, in shadow behind the mortar
      ctx.fillRect(side ? w - t - 1.5 : t, y, 1.5, 2);
    }
    const leaks = Math.floor(rnd(0, 5));
    for (let k = 0; k < leaks; k++) run(side ? w - rnd(2, 14) : rnd(2, 14), random() * h * 0.7, rnd(40, 190), rnd(8, 24), pale ? '224,222,212' : '60,54,38', rnd(0.18, 0.4));
  }
  // The foot: damp soaking up and green on it, higher in some places than others and on some panels than others.
  const damp = rnd(0.6, 1.5);
  let height = rnd(0.1, 0.2);
  for (let x = 0; x < w; x += 2) {
    height = Math.min(0.25, Math.max(0.05, height + rnd(-0.009, 0.009)));
    const up = damp * h * (height + 0.04 * Math.sin(x * 0.021 + tone) + 0.012 * random());
    const g = ctx.createLinearGradient(0, h, 0, h - up);
    const green = 0.65 + 0.35 * Math.sin(x * 0.019 + tone * 2); // from brown damp to green growth and back, never at a line
    const c = `${Math.round(66 + 8 * green)},${Math.round(62 + 26 * green)},48`;
    g.addColorStop(0, `rgba(${c},0.8)`);
    g.addColorStop(0.5, `rgba(${c},0.42)`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, h - up, 2, up);
  }
  grain(ctx, w, h, random, 2600, 0.06);
}

/**
 * A slurry store's precast wall panels (#1489), twelve of them in one texture (`PANEL_CELLS`), so a ring of panels takes one material and no two that
 * meet are alike. Each cell is one whole panel, 2.4 m across by 3.6 m, its upright joints at its edges and the mould's grooves at the same heights on all.
 */
function panel(random: () => number): Texture {
  return canvasTexture(CELL.w * PANEL_CELLS.cols, CELL.h * PANEL_CELLS.rows, (ctx: CanvasRenderingContext2D) => {
    for (let row = 0; row < PANEL_CELLS.rows; row++) {
      for (let col = 0; col < PANEL_CELLS.cols; col++) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(col * CELL.w, row * CELL.h, CELL.w, CELL.h);
        ctx.clip();
        ctx.translate(col * CELL.w, row * CELL.h);
        paintPanel(ctx, CELL.w, CELL.h, random);
        ctx.restore();
      }
    }
    sand(ctx, CELL.w * PANEL_CELLS.cols, CELL.h * PANEL_CELLS.rows, random);
  });
}

/** The parts of `castConcreteTexture`, as [v0, v1]: a band with damp and green growing up it from its foot, for an upstand, and the plain face above it. */
export const CAST_BANDS: { foot: [number, number]; face: [number, number] } = { foot: [0.01, 0.26], face: [0.34, 0.99] };

/**
 * Concrete cast round a tank (#1489), with no crack, joint or edge to come round again: clouds, ragged damp and grit that carry on from one tile to the
 * next across `u`. Up `v` it is two bands (`CAST_BANDS`), so an upstand and the slab at its foot take one material. One tile is about 6.4 m across.
 */
export function castConcreteTexture(random: () => number): Texture {
  return canvasTexture(1024, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const rnd = (a: number, b: number): number => a + random() * (b - a);
    const cloud = (x: number, y: number, r: number, colour: string, alpha: number): void => {
      for (const dx of [-w, 0, w]) {
        if (x + dx + r < 0 || x + dx - r > w) continue;
        const g = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        g.addColorStop(0, `rgba(${colour},${alpha})`);
        g.addColorStop(0.5, `rgba(${colour},${alpha * 0.55})`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y - r, r * 2, r * 2);
      }
    };
    ctx.fillStyle = '#a3a097';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) cloud(random() * w, random() * h, rnd(30, 130), random() < 0.5 ? '206,203,192' : '98,96,86', rnd(0.05, 0.14));
    for (let i = 0; i < 26; i++) { // damp and old spills: a straggle of soft blots, never one round one
      let x = random() * w;
      let y = random() * h * 0.66;
      const colour = random() < 0.6 ? '78,70,54' : '92,92,84';
      const alpha = rnd(0.05, 0.13);
      for (let k = 0; k < 9; k++) {
        cloud((x + w) % w, y, rnd(6, 26), colour, alpha);
        x += rnd(-24, 24);
        y += rnd(-12, 12);
      }
    }
    const footTop = h * (1 - CAST_BANDS.foot[1]);
    for (let x = 0; x < w; x += 2) { // the upstand's foot, its waves whole ones across the tile so they meet
      const t = (x / w) * Math.PI * 2;
      const up = (h - footTop) * (0.62 + 0.16 * Math.sin(t * 3 + 1) + 0.1 * Math.sin(t * 7) + 0.06 * Math.sin(t * 17 + 2) + 0.05 * random());
      const green = 0.6 + 0.4 * Math.sin(t * 5 + 0.7);
      const g = ctx.createLinearGradient(0, h, 0, h - up);
      const c = `${Math.round(66 + 6 * green)},${Math.round(62 + 24 * green)},46`;
      g.addColorStop(0, `rgba(${c},0.72)`);
      g.addColorStop(0.45, `rgba(${c},0.4)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, h - up, 2, up);
    }
    const [out, back] = CAST_BANDS.face.map((v) => h * (1 - v)); // soil trodden and washed in over the slab's edge, and silt lying in the corner at its back
    for (let x = 0; x < w; x += 2) {
      const t = (x / w) * Math.PI * 2;
      const wave = 0.55 + 0.25 * Math.sin(t * 4 + 2) + 0.2 * Math.sin(t * 11) + 0.25 * random();
      for (const [y, up, c, alpha] of [[out, -h * 0.075 * wave, '70,58,38', 0.62], [back, h * 0.06 * wave, '58,56,36', 0.7]] satisfies [number, number, string, number][]) {
        const g = ctx.createLinearGradient(0, y, 0, y + up);
        g.addColorStop(0, `rgba(${c},${alpha})`);
        g.addColorStop(0.4, `rgba(${c},${alpha * 0.55})`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, Math.min(y, y + up), 2, Math.abs(up));
      }
    }
    grain(ctx, w, h, random, 9000, 0.08);
    sand(ctx, w, h, random);
    for (let i = 0; i < 260; i++) { // pits
      ctx.fillStyle = `rgba(52,50,44,${rnd(0.2, 0.5)})`;
      const s = rnd(1, 2.4);
      ctx.fillRect(random() * w, random() * h, s, s);
    }
  });
}

/**
 * The container's hardstanding (#1003), one tile 4 m square: an old concrete slab gone grey-green, cracked and mossed, weeds in the cracks, a broken
 * corner showing the hardcore under it and rust stains where something stood.
 */
function hardstanding(random: () => number, { wear }: ConcreteOptions = {}): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#817f74';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 20 + random() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${random() < 0.5 ? '84,96,60' : '62,60,52'},0.35)`); // green and dark weathering in broad patches
      g.addColorStop(1, 'rgba(70,80,56,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '178,176,166' : '82,82,76'},${0.08 + random() * 0.2})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    for (let i = 0; i < 4; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 14 + random() * 22;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(118,62,30,0.35)'); // rust stains
      g.addColorStop(1, 'rgba(118,62,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(60,58,52,0.5)'; // the bay joint
    ctx.fillRect(w / 2 - 1, 0, 2, h);
    if (!wear) throw new TypeError('concrete: the hardstanding needs its `wear` stream');
    crackAndMoss(ctx, w, h, wear, { cracks: 9, moss: 1.4 });
  });
}

/**
 * A wall poured against timber shuttering (#738): the boards' marks in horizontal bands about 15 cm deep, each a shade of its own with the grain
 * printed along it, a fin where two boards met and their butt joints staggered; the shutter ties' plugged holes in rows; damp climbing from the
 * foot with a tide line at its top. One tile is 2 m wide and `metres` tall (the wall's height, so the damp is only ever at its foot).
 */
function shuttered(random: () => number, { metres = 1.2 }: ConcreteOptions = {}): Texture {
  const px = 256; // pixels a metre
  return canvasTexture(512, Math.round(px * metres), (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgb(158, 155, 146);
    ctx.fillRect(0, 0, w, h);
    const boards = Math.max(1, Math.round(metres / 0.15));
    const bh = h / boards;
    for (let b = 0; b < boards; b++) {
      const y = b * bh;
      const tone = (random() - 0.5) * 18;
      ctx.fillStyle = `rgba(${tone > 0 ? '200,196,186' : '70,68,62'},${Math.abs(tone) / 60})`; // each board took the water its own way
      ctx.fillRect(0, y, w, bh);
      for (let i = 0; i < 26; i++) { // its grain, printed into the face
        const gy = y + random() * bh;
        ctx.strokeStyle = `rgba(${random() < 0.5 ? '96,92,84' : '196,192,182'},${0.12 + random() * 0.14})`;
        ctx.lineWidth = 0.6 + random();
        ctx.beginPath();
        const x0 = random() * w;
        ctx.moveTo(x0, gy);
        ctx.bezierCurveTo(x0 + 40, gy + (random() - 0.5) * 3, x0 + 90, gy + (random() - 0.5) * 3, x0 + 60 + random() * 120, gy + (random() - 0.5) * 2);
        ctx.stroke();
      }
      if (random() < 0.5) { // a knot in the board
        const kx = random() * w;
        const ky = y + bh * (0.3 + random() * 0.4);
        ctx.strokeStyle = 'rgba(92,88,80,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 5 + random() * 4, 2 + random() * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(206,202,192,0.55)'; // the fin where two boards met, and the shadow under it
      ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = 'rgba(60,58,52,0.4)';
      ctx.fillRect(0, y + 1, w, 1);
      const butt = ((b * 0.37) % 1) * w; // the boards' ends, staggered
      ctx.fillStyle = 'rgba(70,68,62,0.45)';
      ctx.fillRect(butt, y, 1.5, bh);
    }
    for (const ty of [0.3, 0.75]) { // the ties' holes, plugged with mortar
      for (let tx = 0; tx < 4; tx++) {
        const x = (tx + 0.5) * (w / 4);
        const y = h * ty;
        ctx.fillStyle = 'rgba(120,116,106,0.9)';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,58,52,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    grain(ctx, w, h, random, 2400, 0.1);
    for (let i = 0; i < 14; i++) { // blowholes
      ctx.fillStyle = 'rgba(52,50,46,0.5)';
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 0.6 + random() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const top = h * (0.55 + random() * 0.08); // the damp, up from the foot, a tide line at its top
    const damp = ctx.createLinearGradient(0, top, 0, h);
    damp.addColorStop(0, 'rgba(62,60,50,0.12)');
    damp.addColorStop(0.5, 'rgba(58,58,46,0.3)');
    damp.addColorStop(1, 'rgba(46,50,38,0.55)');
    ctx.fillStyle = damp;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) ctx.lineTo(x, top + Math.sin(x * 0.03) * 6 + (random() - 0.5) * 8);
    ctx.lineTo(w, h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,210,196,0.35)'; // salts left at the tide line
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) ctx.lineTo(x, top - 2 + Math.sin(x * 0.03) * 6);
    ctx.stroke();
    for (let i = 0; i < 7; i++) { // runs of damp down from the top, where water has come over
      const x = random() * w;
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.6);
      g.addColorStop(0, 'rgba(60,60,52,0.3)');
      g.addColorStop(1, 'rgba(60,60,52,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 3 + random() * 6, h * (0.25 + random() * 0.35));
    }
  });
}

/**
 * The yard's slab close to (#1404), as light and shade about a mid grey (0.5 is no change), not a colour: the ground's paint gives the colour, the stains
 * and the patches, and this the sharpness from the seat. 12 m square, so its edges and its middle fall on the bays' 6 m joints however it is mirrored.
 */
function bays(random: () => number): Texture {
  const px = 1024;
  const tex = canvasTexture(px, px, (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = rgb(128, 128, 128);
    ctx.fillRect(0, 0, px, px);
    for (const [bx, by] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x0 = bx * px / 2;
      const y0 = by * px / 2;
      const across = (bx + by) % 2 === 0; // each bay brushed across its width, the next the other way, as they were laid alternately
      // The brushed finish: fine ridges a couple of millimetres apart, wavering a little where the brush was dragged.
      for (let t = 0; t < px / 2; t += 1.5 + random() * 2.5) {
        ctx.strokeStyle = random() < 0.5 ? `rgba(255,255,255,${0.03 + random() * 0.04})` : `rgba(0,0,0,${0.03 + random() * 0.05})`;
        ctx.lineWidth = 0.8 + random() * 0.8;
        ctx.beginPath();
        const wob = (random() - 0.5) * 3;
        for (let u = 0; u <= px / 2; u += 32) {
          const a = t + Math.sin(u * 0.02 + wob) * 1.2;
          if (across) ctx.lineTo(x0 + u, y0 + a);
          else ctx.lineTo(x0 + a, y0 + u);
        }
        ctx.stroke();
      }
      grain(ctx, px, px, random, 2200, 0.1);
      // Pop-outs: a stone near the top spalled out, leaving a small dark pit with a pale rim.
      for (let i = 0; i < 6; i++) {
        const x = x0 + 20 + random() * (px / 2 - 40);
        const y = y0 + 20 + random() * (px / 2 - 40);
        const r = 0.8 + random() * 1.4;
        ctx.fillStyle = 'rgba(225,225,225,0.25)';
        ctx.beginPath(); ctx.arc(x, y, r + 1.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(60,60,60,0.45)';
        ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.5 + random() * 0.5), random() * Math.PI, 0, Math.PI * 2); ctx.fill();
      }
      // Hairline cracks: one or two to a bay, wandering in from a joint or a corner.
      const cracks = 1 + Math.floor(random() * 2);
      for (let i = 0; i < cracks; i++) {
        let x = x0 + (random() < 0.5 ? 2 : random() * px / 2);
        let y = y0 + (x === x0 + 2 ? random() * px / 2 : 2);
        let a = Math.atan2(y0 + px / 4 - y, x0 + px / 4 - x) + (random() - 0.5) * 1.2;
        ctx.strokeStyle = `rgba(30,30,30,${0.55 + random() * 0.3})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const steps = 10 + Math.floor(random() * 18);
        for (let k = 0; k < steps; k++) {
          a += (random() - 0.5) * 0.9;
          x += Math.cos(a) * (6 + random() * 8);
          y += Math.sin(a) * (6 + random() * 8);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    // The saw-cut across the middle each way: a dark kerf about 5 mm wide with its arrises a little chipped and paler.
    for (const horizontal of [true, false]) {
      for (const [w, style] of [[3.4, 'rgba(200,200,200,0.55)'], [1.3, 'rgba(26,26,26,0.95)']] as const) {
        ctx.fillStyle = style;
        if (horizontal) ctx.fillRect(0, px / 2 - w / 2, px, w);
        else ctx.fillRect(px / 2 - w / 2, 0, w, px);
      }
      for (let u = 0; u < px; u += 8 + random() * 30) { // chips out of the arris
        ctx.fillStyle = 'rgba(60,60,60,0.6)';
        const c = 1 + random() * 2;
        if (horizontal) ctx.fillRect(u, px / 2 + (random() < 0.5 ? -c - 0.5 : 0.5), c * 2, c);
        else ctx.fillRect(px / 2 + (random() < 0.5 ? -c - 0.5 : 0.5), u, c, c * 2);
      }
    }
    // The tarred expansion joints at its edges, half on each side so two tiles side by side make one: black sealant about 2 cm across with a pale lip.
    for (const [w, style] of [[4.2, 'rgba(190,190,190,0.3)'], [2.2, 'rgba(34,32,30,0.9)']] as const) {
      ctx.fillStyle = style;
      ctx.fillRect(0, 0, px, w);
      ctx.fillRect(0, px - w, px, w);
      ctx.fillRect(0, 0, w, px);
      ctx.fillRect(px - w, 0, w, px);
    }
  });
  tex.colorSpace = NoColorSpace; // light and shade, read as it is
  return tex;
}

const KINDS: Record<string, ((random: () => number, options?: ConcreteOptions) => Texture) | undefined> = { floor, slab, poured, precast, scraped, panel, hardstanding, shuttered, bays };
export const CONCRETE_KINDS = Object.keys(KINDS);

/** A concrete texture of `kind` (one of `CONCRETE_KINDS`), drawn from `random`; `options` go to the kind (floor's `repeat`, slab's `metres`, hardstanding's `wear`). */
export function concreteTexture(random: () => number, kind: string, options?: ConcreteOptions): Texture {
  const make = KINDS[kind];
  if (!make) throw new Error(`no concrete of kind "${kind}": ${CONCRETE_KINDS.join(', ')}`);
  return make(random, options);
}

let yardBays: Texture | null = null;
/** The yard slab's bays, drawn once and shared by the ground's shader (terrain.ts) and the drain's gutter (yardKit.ts), so the two are one concrete. */
export function yardBaysTexture(): Texture {
  if (!yardBays) {
    yardBays = concreteTexture(streamFor('yardBays'), 'bays');
    yardBays.wrapS = yardBays.wrapT = RepeatWrapping; // the gutter's uvs run on past one tile; the ground's shader takes its own fract
  }
  return yardBays;
}

/** What the sill's page covers: the sill's width across the doorway and its depth from the yard's edge (the page's foot) in under the doors, m. */
export const SILL_PAGE = { across: 4, along: 1.83 };

let sill: MeshStandardMaterial | null = null;

/**
 * A farm doorway's poured concrete sill (#1510), the whole of it a page (`SILL_PAGE`): pale and pitted, black rubber scuffed across it in the two lines the wheels take, the
 * tread's bars showing at their edges, mud trodden in between them and against the doors, and its lip chipped. One shared material from its own stream; never change it.
 */
export function sillMaterial(): MeshStandardMaterial {
  if (sill) return sill;
  const page = typeof document !== 'undefined';
  const random = streamFor('concrete sill');
  const map = page ? canvasTexture(1024, 468, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#87847b';
    ctx.fillRect(0, 0, w, h);
    const daub = (x: number, y: number, rx: number, ry: number, style: string): void => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    for (let i = 0; i < 90; i++) daub(random() * w, random() * h, 14 + random() * 50, 6 + random() * 22, `rgba(${random() < 0.5 ? '78,74,66' : '208,204,192'},${0.04 + random() * 0.07})`);
    grain(ctx, w, h, random, 2600, 0.12);
    for (const track of [0.29, 0.71]) {
      for (let i = 0; i < 150; i++) { // the rubber: long smears the way the wheels go, thick in the middle of the track
        const off = (random() + random() - 1) * w * 0.062;
        ctx.fillStyle = `rgba(28,27,26,${0.06 + random() * 0.13})`;
        ctx.fillRect(track * w + off, random() * h - h * 0.25, 2 + random() * 9, h * (0.25 + random() * 0.7));
      }
      for (let y = -10; y < h; y += 17) { // the tread's bars, each side of it
        for (const s of [-1, 1]) {
          if (random() < 0.25) continue;
          ctx.fillStyle = `rgba(34,31,28,${0.14 + random() * 0.2})`;
          ctx.save();
          ctx.translate(track * w + s * w * 0.036, y);
          ctx.rotate(s * 0.5);
          ctx.fillRect(-17, 0, 34, 7);
          ctx.restore();
        }
      }
    }
    for (let i = 0; i < 260; i++) { // mud: most against the doors, some trodden across
      const y = random() < 0.6 ? random() ** 2 * h * 0.4 : random() * h;
      daub(random() * w, y, 2 + random() * 12, 1.5 + random() * 5, `rgba(${84 + random() * 24},${68 + random() * 18},${46 + random() * 12},${0.12 + random() * 0.3})`);
    }
    for (let i = 0; i < 46; i++) daub(random() * w, h - random() * 12, 3 + random() * 9, 1.5 + random() * 3, `rgba(${random() < 0.6 ? '70,66,58' : '176,170,156'},0.4)`); // its lip, chipped
    ctx.strokeStyle = 'rgba(48,45,40,0.6)'; // a crack across the corner
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let x = w * 0.83;
    ctx.moveTo(x, h);
    for (let y = h; y > h * 0.2; y -= 12) ctx.lineTo(x += random() * 14 - 3, y);
    ctx.stroke();
  }) : null;
  sill = new MeshStandardMaterial({ color: page ? 0xffffff : 0x7d7a72, map, roughness: 0.93 });
  sill.name = 'concrete sill';
  return sill;
}

/** What `laidYardMaterial` paints at: px a metre for the yard's own picture, and the brushed grain over it, m a tile and its pixels. */
const LAID = { px: 52, grain: 3, grainPx: 512 };

/** The brushed face of new-laid concrete close to: fine ridges across it and its grit, light and shade about a mid grey, with no mark in it that you could know again. */
function brushedGrain(random: () => number): Texture {
  const px = LAID.grainPx;
  const tex = canvasTexture(px, px, (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = rgb(128, 128, 128);
    ctx.fillRect(0, 0, px, px);
    for (let y = 0; y < px; y += 1.6 + random() * 2.2) { // right across, so it meets itself at the tile's edge
      ctx.strokeStyle = random() < 0.5 ? `rgba(255,255,255,${0.05 + random() * 0.08})` : `rgba(0,0,0,${0.05 + random() * 0.09})`;
      ctx.lineWidth = 0.8 + random() * 0.9;
      const turn = random() * Math.PI * 2;
      ctx.beginPath();
      for (let x = 0; x <= px; x += 32) ctx.lineTo(x, y + Math.sin((x / px) * Math.PI * 4 + turn) * 1.1);
      ctx.stroke();
    }
    grain(ctx, px, px, random, 9000, 0.16);
  });
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Where on a laid yard's picture its joints' tar is painted: a swatch this many m across at its north-west corner, which `tar` asks for clear of anything seen. */
export const TAR_SWATCH = 0.5;

/**
 * A whole yard's concrete as one picture (#1513), painted from its plan (laidYard.ts) and laid over it once, its uv 0 to 1 across the yard, so no mark comes round
 * again; over it the brushed grain close to, turned and shifted in every bay so it doesn't either. `tar` is where on the yard the joints' tar is painted, under
 * something standing on it. A material for each yard: never one to share.
 */
export function laidYardMaterial(yard: LaidYard, tar: { x: number, z: number }): MeshStandardMaterial {
  const page = typeof document !== 'undefined';
  const mat = new MeshStandardMaterial({ color: page ? 0xffffff : 0x85817a, roughness: 0.94 });
  mat.name = 'laid concrete yard';
  if (!page) return mat;
  mat.map = canvasTexture(Math.round(yard.wide * LAID.px), Math.round(yard.deep * LAID.px), (ctx: CanvasRenderingContext2D) => paintLaidYard(ctx, LAID.px, yard, { ...tar, size: TAR_SWATCH }, streamFor('laid yard grit')));
  mat.map.flipY = false; // its v runs down the yard as its z does
  mat.map.anisotropy = 8;
  const close = brushedGrain(streamFor('laid yard grain'));
  const first = yard.bays[0];
  const bay = first ? [first.w, first.d] : [6, 6];
  mat.onBeforeCompile = (shader): void => {
    shader.uniforms.laidGrain = { value: close };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D laidGrain;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec2 laidAt = vMapUv * vec2(${yard.wide.toFixed(3)}, ${yard.deep.toFixed(3)});
    vec2 laidBay = floor(laidAt / vec2(${(bay[0] ?? 6).toFixed(4)}, ${(bay[1] ?? 6).toFixed(4)}));
    vec2 laidShift = fract(sin(vec2(dot(laidBay, vec2(12.7, 31.1)), dot(laidBay, vec2(26.9, 18.3)))) * 437.585);
    vec2 laidUv = (mod(laidBay.x + laidBay.y, 2.0) > 0.5 ? laidAt.yx : laidAt) / ${LAID.grain.toFixed(1)} + laidShift;
    diffuseColor.rgb *= 0.35 + 1.3 * texture2D(laidGrain, laidUv).r;
  }`);
  };
  mat.customProgramCacheKey = (): string => `laidYard ${yard.wide.toFixed(3)} ${yard.deep.toFixed(3)} ${bay.map((v) => v.toFixed(4)).join(' ')}`;
  return mat;
}

/** What the concrete kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Concrete',
  about: 'Poured, precast and slab concrete textures, by kind',
  helpers: { yardBaysTexture: 'The yard slab\'s bays drawn once, so the ground\'s shader and the drain\'s gutter share one texture and match' },
  pieces: [
    {
      name: 'concreteTexture', about: 'A concrete texture of a kind, drawn from a random stream', takes: 'random, kind, { repeat, metres, wear }',
      kinds: CONCRETE_KINDS, sample: (kind = 'poured') => texturePanel(concreteTexture(sampleRandom(), kind, { wear: sampleRandom() }), 2, 2),
    },
    {
      name: 'castConcreteTexture', about: 'Concrete cast round a tank, seamless across: a damp green foot and a plain face above it (`CAST_BANDS`), with no crack to repeat', takes: 'random',
      sample: () => texturePanel(castConcreteTexture(sampleRandom()), 6.4, 3.2),
    },
    {
      name: 'sillMaterial', about: 'A farm doorway\'s poured sill, scuffed by tyres and muddy at the doors, the whole sill a page (`SILL_PAGE`), one shared material', takes: 'nothing',
      sample: () => sampleMesh(new PlaneGeometry(SILL_PAGE.across, SILL_PAGE.along).rotateX(-Math.PI / 2).translate(0, 0.02, 0), sillMaterial()),
    },
    {
      name: 'laidYardMaterial', about: 'A whole yard\'s concrete as it was laid (`layYard`, laidYard.ts): bays of their own tone, cracks, patches, oil, tyre marks and mud, painted over it once so none repeats', takes: 'the laid yard, where its joints\' tar is painted',
      sample: (): Mesh => {
        const yard = layYard(sampleRandom(), { wide: 8, deep: 8, bay: 4, ways: [[[0, 4], [8, 4]]], walls: [] });
        return sampleMesh(new PlaneGeometry(8, 8).rotateX(-Math.PI / 2).translate(0, 0.02, 0), laidYardMaterial(yard, { x: 0, z: 0 }));
      },
    },
  ],
};
