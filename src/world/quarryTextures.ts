// The canvas textures of the pit's props: the plant's hardcore pad, rusty plate, the cabin's cladding, the hazard signs and the drums,
// and the lane entrance's bellmouth and its loose tarmac (#1002); and the relics' years of standing (#1003): chalked paint, cracks and moss, rusted
// drums, rust streaks, a worn belt, weathered plastic (the container's hardstanding is kits/concrete.ts).

import { canvasTexture } from './outbuildingProps.ts';
import type { CanvasTexture } from 'three';

type Texture = CanvasTexture<HTMLCanvasElement>;
import { streamFor } from './propStreams.ts';
import { tarmacAt, rutDip, bellmouthHalf, raggedEdge, intoRoad, ENTRANCE } from './pitEntrance.ts';

/** Where the bellmouth's texture lies over it: `v` metres either way along the gate, and from `u0` metres inside the gate to `pad` past the lane's edge; and from where
 * its marks are dealt from the farm's own numbers (`dealt`): what is inside that has numbers of its own, so nothing made after it moves (#1566). */
export const BELLMOUTH_UV = { v: 10, u0: -3.2, dealt: -1.2, pad: 0.6 };

/** The texture's [u, v] at (u, v) in the gate's frame, for a bellmouth reaching `reach` m to the lane. */
export const bellmouthUv = (u: number, v: number, reach: number): number[] => [(v + BELLMOUTH_UV.v) / (2 * BELLMOUTH_UV.v), (u - BELLMOUTH_UV.u0) / (reach + BELLMOUTH_UV.pad - BELLMOUTH_UV.u0)];

/** Old road tarmac for a loose lump of it, one tile 0.5 m square: near black with grey aggregate showing, a pale crazed top. */
export function tarmacTexture(random: () => number): Texture {
  return canvasTexture(64, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#3b3b3d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const v = 70 + Math.floor(random() * 90);
      ctx.fillStyle = `rgba(${v},${v},${v - 4},0.55)`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    ctx.strokeStyle = 'rgba(20,20,20,0.6)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(random() * w, random() * h);
      for (let k = 0; k < 4; k++) ctx.lineTo(random() * w, random() * h);
      ctx.stroke();
    }
  });
}

/**
 * The bellmouth's own painting (#1002), over the whole of it once (`bellmouthUv`): crushed hardcore at the gate breaking up into old tarmac towards the
 * lane in islands with crumbled edges and cracks, two ruts worn muddy through it with damp silt where the puddles stand, an oil stain, chippings fanned
 * out at the lane's edge and grass creeping in at the ragged sides. `plan` is pitEntrance.js `entrancePlan`'s: `reach` (how far the lane is) and its `puddles`.
 */
export function bellmouthTexture(random: () => number, { reach, puddles }: { reach: number; puddles: Array<{ u: number; v: number; len: number }> }): Texture {
  const W = 1024; // about 50 pixels a metre
  const H = 1024;
  const span = reach + BELLMOUTH_UV.pad - BELLMOUTH_UV.u0;
  const toPx = (u: number, v: number): [number, number] => [((v + BELLMOUTH_UV.v) / (2 * BELLMOUTH_UV.v)) * W, H * (1 - (u - BELLMOUTH_UV.u0) / span)];
  const pxPerM = W / (2 * BELLMOUTH_UV.v);
  return canvasTexture(W, H, (ctx: CanvasRenderingContext2D) => {
    // The hardcore: crushed stone in greys and buff.
    ctx.fillStyle = '#8b8578';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 36000; i++) {
      const v = 90 + Math.floor(random() * 90);
      ctx.fillStyle = `rgba(${v + 10},${v + 4},${v - 10},0.55)`;
      ctx.fillRect(random() * W, random() * H, 1.5 + random() * 3, 1.5 + random() * 2.5);
    }
    // The tarmac, cell by cell where it still holds, with a crumbled grey rim where it is breaking up.
    // Each cell a little bigger than its spacing and knocked off the grid, so the broken edge reads as crumbled stone and not as squares.
    const cell = 0.07;
    for (let u = BELLMOUTH_UV.dealt; u < reach + BELLMOUTH_UV.pad; u += cell) {
      for (let v = -BELLMOUTH_UV.v; v < BELLMOUTH_UV.v; v += cell) {
        const t = tarmacAt(u, v, reach) + (random() - 0.5) * 0.07;
        if (t < 0.42) continue;
        const [x, y] = toPx(u + (random() - 0.5) * cell, v + (random() - 0.5) * cell);
        const g = 54 + Math.floor(random() * 6);
        const r = (cell * pxPerM * (1.2 + random() * 0.6)) / 2; // round crumbs, not squares
        ctx.fillStyle = t < 0.48 ? `rgb(${g + 40},${g + 37},${g + 32})` : `rgb(${g},${g},${g + 2})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Aggregate showing through the tarmac, and its cracks.
    for (let i = 0; i < 9000; i++) {
      const u = BELLMOUTH_UV.dealt + random() * (reach + 1);
      const v = (random() - 0.5) * 2 * BELLMOUTH_UV.v;
      if (tarmacAt(u, v, reach) < 0.55) continue;
      const [x, y] = toPx(u, v);
      const c = 85 + Math.floor(random() * 60);
      ctx.fillStyle = `rgba(${c},${c},${c - 3},0.6)`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(18,18,18,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      let u = reach * (0.45 + random() * 0.55);
      let v = (random() - 0.5) * 2 * bellmouthHalf(u, reach);
      ctx.beginPath();
      ctx.moveTo(...toPx(u, v));
      for (let k = 0; k < 5; k++) {
        u += (random() - 0.5) * 0.9;
        v += (random() - 0.5) * 0.9;
        ctx.lineTo(...toPx(u, v));
      }
      ctx.stroke();
    }
    // The ruts: worn muddy lines through it all, darkest in the middle of each.
    for (let u = BELLMOUTH_UV.dealt; u < reach; u += 0.06) {
      for (let v = -ENTRANCE.rut - 0.4; v <= ENTRANCE.rut + 0.4; v += 0.06) {
        const d = rutDip(v) / ENTRANCE.rutDip;
        if (d < 0.05) continue;
        const [x, y] = toPx(u, v);
        const on = 1 - 0.5 * tarmacAt(u, v, reach);
        ctx.fillStyle = `rgba(${78 + random() * 14},${66 + random() * 10},${48 + random() * 8},${0.75 * d * on})`;
        ctx.fillRect(x, y, 0.06 * pxPerM + 0.5, 0.06 * pxPerM + 0.5);
      }
    }
    // Damp silt where the puddles stand, with a paler rim where they have dried back.
    // Each a run of overlapping blobs along the rut, so its edge is uneven and not a drawn oval.
    for (const { u, v, len } of puddles) {
      for (const [col, grow] of [['rgba(176,166,140,0.16)', 0.12], ['rgba(62,54,42,0.5)', 0]] satisfies Array<[string, number]>) {
        for (let k = 0; k < 7; k++) {
          const along = (k / 6 - 0.5) * len * 0.8;
          const [x, y] = toPx(u + along, v + (random() - 0.5) * 0.08);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(x, y, (ENTRANCE.rutHalf * (0.8 + random() * 0.4) + grow) * pxPerM, (len * 0.17 + grow) * pxPerM, (random() - 0.5) * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // An oil stain where something stood.
    {
      const [x, y] = toPx(reach * 0.55, -1.8);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 0.8 * pxPerM);
      g.addColorStop(0, 'rgba(20,18,16,0.55)');
      g.addColorStop(1, 'rgba(20,18,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - pxPerM, y - pxPerM, pxPerM * 2, pxPerM * 2);
    }
    // Chippings fanned out at the lane's edge, and grass creeping in at the ragged sides.
    for (let i = 0; i < 1600; i++) {
      const u = reach - 1.5 + Math.pow(random(), 0.6) * 2;
      const v = (random() - 0.5) * 2 * (bellmouthHalf(u, reach) - 0.5);
      const [x, y] = toPx(u, v);
      const c = 118 + Math.floor(random() * 60);
      ctx.fillStyle = `rgba(${c},${c - 6},${c - 18},${0.45 + random() * 0.3})`;
      ctx.fillRect(x, y, 1.5 + random() * 2, 1.5 + random() * 2);
    }
    paintIntoRoad(ctx, toPx, pxPerM);
    // Moss and grass in the cracks at the very edge, where nothing runs over it.
    for (let i = 0; i < 2400; i++) {
      const u = BELLMOUTH_UV.dealt + random() * (reach + 1);
      const side = random() < 0.5 ? -1 : 1;
      const v = side * (bellmouthHalf(u, reach) + raggedEdge(u, side) - random() * random() * 0.35);
      const [x, y] = toPx(u, v);
      ctx.fillStyle = `rgba(${66 + random() * 30},${92 + random() * 36},${42 + random() * 18},${0.3 + random() * 0.35})`;
      ctx.fillRect(x, y, 2 + random() * 2, 2 + random() * 3);
    }
  });
}

/**
 * The hardcore inside the gate going over to the haul road (#1566): crumbs of the road's pale gravel, thicker and thicker over the grey, and its ruts coming in
 * from the lorries' track to where the haul road's own are painted (groundTexture.ts `paintHaulRoad`), whose colours these are.
 */
function paintIntoRoad(ctx: CanvasRenderingContext2D, toPx: (u: number, v: number) => [number, number], pxPerM: number): void {
  const random = streamFor('pitBellmouthInner');
  const step = 0.06;
  const crumb = (u: number, v: number, size: number, colour: string): void => {
    const [x, y] = toPx(u + (random() - 0.5) * step, v + (random() - 0.5) * step);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, (size * pxPerM) / 2, 0, Math.PI * 2);
    ctx.fill();
  };
  const wide = ENTRANCE.hardcore + 0.5;
  for (let u = BELLMOUTH_UV.u0; u < 0.8; u += step) {
    const over = intoRoad(u);
    const rut = ENTRANCE.rut + (0.8 - ENTRANCE.rut) * over;
    // The road's gravel as it is painted there, soft, and loose crumbs of it only where it is thinning out over the hardcore.
    const [x0, y0] = toPx(u, -wide);
    ctx.fillStyle = `rgba(191,180,149,${over ** 1.5})`;
    ctx.fillRect(x0, y0 - step * pxPerM, 2 * wide * pxPerM, step * pxPerM);
    for (let v = -wide; v < wide; v += step) {
      const g = (random() - 0.5) * 14;
      const patch = 0.16 * Math.sin(u * 5.1 + v * 3.3) + 0.12 * Math.sin(v * 7.7 - u * 2.9);
      if (random() < over * 1.25 + (over > 0.02 ? patch : 0)) crumb(u, v, step * (0.8 + random() * 0.9), `rgba(${191 + g},${180 + g},${149 + g},${0.95 - 0.55 * over})`);
      const d = Math.abs(Math.abs(v) - rut);
      if (over > 0.05 && d < 0.3) crumb(u, v, step * 2.2, `rgba(${138 + g * 0.4},${125 + g * 0.4},${98 + g * 0.4},${0.42 * over * (1 - (d / 0.3) ** 2)})`);
    }
  }
  // Its stones, light and dark, as the haul road's flecks.
  for (let i = 0; i < 170; i++) {
    const u = BELLMOUTH_UV.u0 + random() * 3.4;
    const v = (random() - 0.5) * 2 * wide;
    if (random() < intoRoad(u)) crumb(u, v, 0.06 + random() * 0.1, random() < 0.5 ? 'rgba(238,232,214,0.45)' : 'rgba(96,86,68,0.4)');
  }
  for (let i = 0; i < 260; i++) {
    const u = BELLMOUTH_UV.u0 + random() * (BELLMOUTH_UV.dealt - BELLMOUTH_UV.u0);
    const side = random() < 0.5 ? -1 : 1;
    crumb(u, side * (ENTRANCE.hardcore + raggedEdge(u, side) - random() * random() * 0.35), 0.05 + random() * 0.04, `rgba(${66 + random() * 30},${92 + random() * 36},${42 + random() * 18},${0.3 + random() * 0.35})`);
  }
}

/** A rusty steel plate texture, one tile 2 m square: orange and brown blotches, streaks, and the odd pale patch of old paint. */
export function rustTexture(random: () => number, base = '#7a4a30'): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 8 + random() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col = random() < 0.5 ? '150,78,34' : random() < 0.5 ? '70,38,24' : '176,120,64';
      g.addColorStop(0, `rgba(${col},0.4)`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 40; i++) {
      const x = random() * w;
      const y = random() * h * 0.6;
      const len = 20 + random() * 120;
      const g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, 'rgba(90,40,18,0.5)');
      g.addColorStop(1, 'rgba(90,40,18,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 1 + random() * 5, len);
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(190,170,110,0.28)';
      ctx.fillRect(random() * w, random() * h, 10 + random() * 40, 6 + random() * 24);
    }
  });
}

/**
 * Cracks, moss and weeds over a stone or concrete surface left for years (#1003), drawn from `wear`: dark cracks that wander and fork, green-black
 * moss along them and in patches, a few bright tufts of grass in the cracks, and damp dark stains where water stands.
 */
export function crackAndMoss(ctx: CanvasRenderingContext2D, w: number, h: number, wear: () => number, { cracks = 7, moss = 1 }: { cracks?: number; moss?: number } = {}): void {
  for (let i = 0; i < 6; i++) {
    const x = wear() * w;
    const y = wear() * h;
    const r = 16 + wear() * 34;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(48,46,40,0.32)'); // damp, where the water stands
    g.addColorStop(1, 'rgba(48,46,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const crack = (x: number, y: number, a: number, len: number, width: number, depth: number): void => {
    ctx.strokeStyle = `rgba(34,32,28,${0.35 + wear() * 0.3})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const pts = [];
    for (let s = 0; s < len; s += 5) {
      a += (wear() - 0.5) * 0.8;
      x += Math.cos(a) * 5;
      y += Math.sin(a) * 5;
      ctx.lineTo(x, y);
      pts.push([x, y]);
    }
    ctx.stroke();
    for (const [px, py] of pts) {
      if (wear() < 0.25 * moss) {
        ctx.fillStyle = `rgba(${52 + wear() * 30},${74 + wear() * 30},${30 + wear() * 14},${0.45 + wear() * 0.3})`; // moss along it
        ctx.fillRect(px - 2, py - 2, 3 + wear() * 4, 3 + wear() * 4);
      }
      if (wear() < 0.06 * moss) {
        ctx.strokeStyle = `rgba(${86 + wear() * 40},${120 + wear() * 30},${40 + wear() * 20},0.85)`; // a tuft of grass in it
        ctx.lineWidth = 1;
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + (wear() - 0.5) * 8, py + (wear() - 0.5) * 8);
          ctx.stroke();
        }
      }
      if (depth > 0 && wear() < 0.05) crack(px, py, a + (wear() < 0.5 ? 1 : -1) * (0.6 + wear() * 0.6), len * 0.45, Math.max(1, width - 1), depth - 1);
    }
  };
  for (let i = 0; i < cracks; i++) crack(wear() * w, wear() * h, wear() * Math.PI * 2, 60 + wear() * 160, 0.7 + wear() * 0.8, 1);
  for (let i = 0; i < 10 * moss; i++) {
    const x = wear() * w;
    const y = wear() * h;
    const r = 6 + wear() * 18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${60 + wear() * 30},${82 + wear() * 30},${36},0.5)`);
    g.addColorStop(1, 'rgba(60,82,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/**
 * The plant's hardcore pad, one tile 3 m square: crushed stone in greys and buff, with dark oil stains and a few pale dust patches; with `wear`, cracked,
 * mossed and weedy from years of standing (`crackAndMoss`, #1003).
 */
export function hardcoreTexture(random: () => number, { wear = null }: { wear?: (() => number) | null } = {}): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#8d877b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      const v = 95 + Math.floor(random() * 80);
      ctx.fillStyle = `rgba(${v + 10},${v + 4},${v - 8},0.5)`;
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 0.8 + random() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 14 + random() * 36;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, random() < 0.7 ? 'rgba(28,24,20,0.5)' : 'rgba(205,196,170,0.4)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (wear) crackAndMoss(ctx, w, h, wear);
  });
}

/**
 * Years out in the weather over a painted tile (#1003), drawn from `wear` (its own stream, so a texture's first draws stay as they were): `chalk` 0..1
 * the paint's bloom gone pale and powdery, heaviest at the top where the sun and rain fall; `rust` 0..1 more rust breaking through in patches and runs;
 * `grime` 0..1 green-grey algae and dirt washed down from the top and up from the foot. v up (the canvas's top is a face's top).
 */
export function weatherPaint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  wear: () => number,
  { chalk = 0, rust = 0, grime = 0 }: { chalk?: number; rust?: number; grime?: number } = {},
): void {
  if (chalk) {
    ctx.fillStyle = `rgba(214,206,178,${0.1 * chalk})`; // the whole coat a little paler and flatter
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = wear() * w;
      const y = wear() ** 1.6 * h; // more towards the top
      const r = 10 + wear() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(232,226,204,${(0.08 + wear() * 0.12) * chalk})`);
      g.addColorStop(1, 'rgba(232,226,204,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(240,234,214,${0.06 * chalk + wear() * 0.08})`; // the powder itself
      ctx.fillRect(wear() * w, wear() * h, 1, 1);
    }
  }
  if (rust) {
    for (let i = 0; i < 28 * rust; i++) {
      ctx.fillStyle = `rgba(${wear() < 0.5 ? '128,64,28' : '96,50,26'},${0.35 + wear() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(wear() * w, wear() * h, 2 + wear() * 10, 1.5 + wear() * 6, wear() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 34 * rust; i++) {
      const x = wear() * w;
      const y = wear() * h * 0.8;
      const len = 20 + wear() * 120;
      const g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, `rgba(118,56,22,${0.3 + 0.3 * rust})`);
      g.addColorStop(1, 'rgba(118,56,22,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 1 + wear() * 3, len);
    }
  }
  if (grime) {
    ctx.fillStyle = `rgba(96,98,80,${0.12 * grime})`; // dingy all over
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      const x = wear() * w;
      const len = h * (0.2 + wear() * 0.6);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(72,84,52,${0.4 * grime})`);
      g.addColorStop(1, 'rgba(72,84,52,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 3 + wear() * 12, len);
    }
    const foot = ctx.createLinearGradient(0, h * 0.65, 0, h);
    foot.addColorStop(0, 'rgba(70,78,48,0)');
    foot.addColorStop(1, `rgba(70,78,48,${0.55 * grime})`);
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  }
}

/** The cabin's ribbed wall as its texture covers it, in metres: a whole long wall wide and its height, so nothing on it is drawn out of shape or comes round again. */
export const RIBBED_WALL = { wide: 3.6, high: 2.65, foot: 0.47 };

/**
 * A portable office's ribbed steel wall left for years (#1594), `RIBBED_WALL` across: a rib every 15 cm, a lap between sheets with its row of screws, rust run
 * down from some of the screws and come up along the laps and the foot, and dirt washed down from the eaves. All of it drawn from `r`.
 */
export function ribbedWall(r: () => number, base = '#aba48a'): Texture {
  const { wide, high, foot } = RIBBED_WALL;
  return canvasTexture(1536, 1024, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const [px, py] = [w / wide, h / high];
    const ground = (high - foot) * py; // where its bottom edge is
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const soft = (x: number, y: number, size: number, colour: string, alpha: number, tall = 1): void => {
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
    for (let i = 0; i < 90; i++) soft(r() * w, r() * h, 40 + r() * 130, r() < 0.55 ? '222,216,192' : '112,104,78', 0.06 + r() * 0.13, 0.7 + r());
    for (let x = 0; x < w; x += 0.15 * px) { // the ribs, lit from one side
      const g = ctx.createLinearGradient(x, 0, x + 0.15 * px, 0);
      for (const [at, c] of [[0, 'rgba(255,255,255,0.17)'], [0.45, 'rgba(255,255,255,0.03)'], [0.5, 'rgba(0,0,0,0.24)'], [1, 'rgba(0,0,0,0.04)']] as const) g.addColorStop(at, c);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 0.15 * px, h);
    }
    for (let i = 0; i < 70; i++) { // dirt and green washed down from the eaves, mostly in the ribs
      const x = (Math.floor(r() * 24) * 0.15 + 0.075 + r() * 0.05) * px;
      const len = (0.15 + r() ** 2 * 1.6) * py;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      const colour = r() < 0.5 ? '70,76,50' : '78,68,48';
      g.addColorStop(0, `rgba(${colour},${0.14 + r() * 0.24})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + r() * 12, len);
    }
    const run = (x: number, y: number, len: number, thick: number, strong: number): void => { // rust run down from a place, wandering, narrowing and fading
      let at = x;
      for (let k = 0; k < len; k += 4) {
        const t = k / len;
        at += (r() - 0.5) * 0.9;
        ctx.fillStyle = `rgba(${t < 0.3 ? '104,54,28' : '124,76,42'},${strong * (1 - t) ** 1.3})`;
        ctx.fillRect(at - (thick * (1 - t * 0.6)) / 2, y + k, thick * (1 - t * 0.6), 4.5);
      }
    };
    for (const row of [0.07, 0.95, 1.5, high - foot - 0.1]) for (let n = 0; n < 24; n++) { // the screws, every other rib but along the top and the foot
      if (row > 0.5 && row < 2 && n % 2) continue;
      const [x, y] = [(n * 0.15 + 0.036) * px, row * py];
      const bad = r();
      if (bad > 0.42) soft(x, y, 7 + bad * 12, '118,64,34', 0.35 + bad * 0.3);
      if (bad > 0.55) run(x, y, (0.05 + (bad - 0.55) ** 1.5 * 2.6 * r()) * py, 2 + bad * 3, 0.4 + r() * 0.3);
      ctx.fillStyle = bad > 0.3 ? '#5b4031' : '#76746a';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const lap of [0.9, 1.8, 2.7]) { // the laps between its sheets
      ctx.fillStyle = 'rgba(52,44,34,0.55)';
      ctx.fillRect(lap * px, 0, 2, h);
      for (let y = r() * 60; y < ground; y += 20 + r() * 190) {
        const long = 8 + r() ** 2 * 120;
        for (let k = 0; k < long; k += 5) soft(lap * px + r() * 5, y + k, 3 + r() * 9, '112,60,32', 0.4);
      }
    }
    let [deep, to] = [0.06, 0.06]; // the foot, rusted in a ragged band: a hand deep here and hardly at all there
    for (let x = 0; x < w; x += 3) {
      if (r() < 0.05) to = 0.015 + r() ** 2.2 * 0.24;
      deep += (to - deep) * 0.08 + (r() - 0.5) * 0.008;
      const d = Math.max(0.006, deep) * py;
      const g = ctx.createLinearGradient(0, ground - d * 1.9, 0, ground);
      g.addColorStop(0, 'rgba(128,76,42,0)');
      g.addColorStop(0.5, 'rgba(116,64,34,0.5)');
      g.addColorStop(1, 'rgba(84,46,28,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(x, ground - d * 1.9, 3.5, d * 1.9 + (h - ground));
    }
    for (let i = 0; i < 44; i++) { // and where a knock took the coat off, more of them low down
      const [x, y, s] = [r() * w, ground * (1 - r() ** 1.8), 1.5 + r() ** 3 * 9];
      for (const [k, c] of [[1.4, 'rgba(150,140,116,0.6)'], [1, 'rgba(104,56,32,0.85)']] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        for (let a = 0; a < 9; a++) ctx.lineTo(x + Math.cos(a * 0.7) * s * k * (0.6 + r() * 0.7), y + Math.sin(a * 0.7) * s * k * (0.6 + r() * 0.7));
        ctx.closePath();
        ctx.fill();
      }
      if (s > 4) run(x, y, 20 + r() * 110, 2 + r() * 2, 0.4);
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = r() < 0.5 ? `rgba(236,230,208,${0.05 + r() * 0.12})` : `rgba(74,60,40,${0.05 + r() * 0.14})`;
      ctx.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
    }
  });
}

/** A site cabin's ribbed steel cladding: one tile 0.6 m wide and as tall as the cabin (2.65 m), four ribs across it, v up, rusty at the foot. */
export function cladding(
  random: () => number,
  base = '#c9c3a8',
  { wear = null, chalk = 0, rust = 0, grime = 0 }: { wear?: (() => number) | null; chalk?: number; rust?: number; grime?: number } = {},
): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = (i * w) / 4;
      const lit = ctx.createLinearGradient(x, 0, x + w / 4, 0);
      lit.addColorStop(0, 'rgba(255,255,255,0.18)');
      lit.addColorStop(0.45, 'rgba(255,255,255,0.04)');
      lit.addColorStop(0.5, 'rgba(0,0,0,0.22)');
      lit.addColorStop(1, 'rgba(0,0,0,0.04)');
      ctx.fillStyle = lit;
      ctx.fillRect(x, 0, w / 4, h);
    }
    for (let i = 0; i < 30; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 12 + random() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${random() < 0.5 ? '90,70,40' : '255,250,230'},0.1)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const foot = ctx.createLinearGradient(0, h * 0.8, 0, h);
    foot.addColorStop(0, 'rgba(120,62,28,0)');
    foot.addColorStop(1, 'rgba(120,62,28,0.6)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
    for (let i = 0; i < 14; i++) {
      const x = random() * w;
      const y = random() * h * 0.6;
      const len = 20 + random() * 90;
      const g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, 'rgba(100,52,22,0.4)');
      g.addColorStop(1, 'rgba(100,52,22,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 1 + random() * 3, len);
    }
    if (wear) weatherPaint(ctx, w, h, wear, { chalk, rust, grime });
  });
}

/** A small painted notice (the container's number plate, the cabin's door sign): `lines` in `fg` on `bg`, with a border. */
export function plateTexture(
  lines: string[],
  { bg = '#e9e5d6', fg = '#1d2a22', w = 256, h = 128, size = 34 }: { bg?: string; fg?: string; w?: number; h?: number; size?: number } = {},
): Texture {
  return canvasTexture(w, h, (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
    const gap = (h - 16) / (lines.length + 1);
    lines.forEach((l, i) => ctx.fillText(l, w / 2, 8 + gap * (i + 1) + size * 0.35));
  });
}

/** The stencilled owner code and size marks of a shipping container, white on its steel (drawn on a transparent canvas). */
export function stencilTexture(lines: string[]): Texture {
  return canvasTexture(512, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(235,232,220,0.85)';
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px Arial, Helvetica, sans-serif';
    lines.forEach((l, i) => ctx.fillText(l, w / 2, 52 + i * 56));
  });
}

/** A steel drum's painted skin, one tile covering the whole drum (u round it, v up): rolling hoops, the bottom and top rims, and wear. */
export function drumTexture(random: () => number): Texture {
  return canvasTexture(64, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e6e6e6';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 6 + random() * 18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${random() < 0.5 ? '120,64,30' : '60,56,50'},${0.2 + random() * 0.3})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (const f of [0.34, 0.66]) ctx.fillRect(0, h * f - 2, w, 3);
    const foot = ctx.createLinearGradient(0, h * 0.85, 0, h);
    foot.addColorStop(0, 'rgba(110,56,24,0)');
    foot.addColorStop(1, 'rgba(110,56,24,0.55)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.85, w, h * 0.15);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w * 0.12, h * 0.42, w * 0.3, 10);
  });
}

/**
 * A drum left out for years (#1003), one tile round the whole drum (u round it, v up), with its colour in it: what is left of the paint (`paint`) in
 * islands over rust, the label long gone, the rims and hoops rusted through, rust running down from the lid and a brown crust at the foot. From `wear`.
 */
export function rustedDrumTexture(wear: () => number, paint: string): Texture {
  return canvasTexture(64, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#74462a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${wear() < 0.5 ? '140,76,36' : '88,50,30'},${0.3 + wear() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(wear() * w, wear() * h, 2 + wear() * 7, 2 + wear() * 6, wear() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = paint; // the paint that is left, flaking, more of it in the middle band away from the rims
    for (let i = 0; i < 30; i++) {
      ctx.globalAlpha = 0.55 + wear() * 0.35;
      ctx.beginPath();
      ctx.ellipse(wear() * w, h * (0.18 + wear() * 0.64), 3 + wear() * 9, 3 + wear() * 12, wear() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(226,220,198,0.16)'; // the paint chalked by the sun
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(92,48,24,0.75)'; // the hoops and rims, rubbed to bare rusted steel
    for (const f of [0.34, 0.66]) ctx.fillRect(0, h * f - 3, w, 5);
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 6, w, 6);
    for (let i = 0; i < 18; i++) {
      const x = wear() * w;
      const len = 14 + wear() * 50;
      const g = ctx.createLinearGradient(0, 4, 0, 4 + len);
      g.addColorStop(0, 'rgba(108,50,20,0.6)');
      g.addColorStop(1, 'rgba(108,50,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 4, 1 + wear() * 2, len);
    }
    const foot = ctx.createLinearGradient(0, h * 0.78, 0, h);
    foot.addColorStop(0, 'rgba(84,62,38,0)');
    foot.addColorStop(1, 'rgba(84,62,38,0.7)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
  });
}

/** A rust streak to hang under a pin or a bolt (#1003), on a transparent canvas: a few runs of rust from the top, fading as they go down. v up. */
export function rustStreakTexture(wear: () => number): Texture {
  return canvasTexture(64, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    const g0 = ctx.createRadialGradient(w / 2, 6, 0, w / 2, 6, w * 0.45);
    g0.addColorStop(0, 'rgba(112,54,22,0.85)'); // the stain round the pin itself
    g0.addColorStop(1, 'rgba(112,54,22,0)');
    ctx.fillStyle = g0;
    ctx.fillRect(0, 0, w, w * 0.5);
    for (let i = 0; i < 6; i++) {
      const x = w * (0.28 + wear() * 0.44);
      const len = h * (0.45 + wear() * 0.55);
      const wd = 5 + wear() * 9;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      const c = wear() < 0.5 ? '104,48,18' : '132,66,26';
      g.addColorStop(0, `rgba(${c},${0.8 + wear() * 0.15})`);
      g.addColorStop(0.6, `rgba(${c},${0.45 + wear() * 0.2})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); // a run that narrows as it goes
      ctx.moveTo(x - wd / 2, 2);
      ctx.lineTo(x + wd / 2, 2);
      ctx.lineTo(x + wd * 0.15, len);
      ctx.lineTo(x - wd * 0.15, len);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/** A conveyor belt's worn rubber, one tile 1 m square: near black with grey dust in its grooves along the run, scuffs and cracked edges. */
export function beltTexture(wear: () => number): Texture {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#262523';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      ctx.fillStyle = `rgba(150,142,124,${0.06 + wear() * 0.08})`; // stone dust in the grooves
      ctx.fillRect(0, y, w, 2);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${wear() < 0.6 ? '160,150,130' : '12,12,12'},${0.1 + wear() * 0.2})`;
      ctx.fillRect(wear() * w, wear() * h, 4 + wear() * 30, 1 + wear() * 3);
    }
    ctx.strokeStyle = 'rgba(8,8,8,0.6)';
    for (let i = 0; i < 6; i++) {
      const y = wear() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(4 + wear() * 10, y + (wear() - 0.5) * 6); // the edge cracking
      ctx.stroke();
    }
  });
}

/** White moulded plastic left out for years (#1003), one tile 0.5 m: gone grey and chalky, green algae in streaks and a dirty foot. */
export function weatheredPlasticTexture(wear: () => number, base = '#b4b2a5'): Texture {
  return canvasTexture(64, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(${wear() < 0.5 ? '96,104,74' : '120,112,96'},${0.08 + wear() * 0.18})`;
      ctx.fillRect(wear() * w, wear() * h, 2 + wear() * 6, 4 + wear() * 22);
    }
    weatherPaint(ctx, w, h, wear, { grime: 0.8 });
  });
}

// ---- The walls, the stones and the tyres (#1004) ----

/**
 * The pit's beds, from the lip down (#1004): sands and gravels of a terrace, buff, sandy, grey-buff and pale, close in tone so the bands are faint, as
 * an old face weathers; the review found the old ones saturated orange, grey and cream that read as stripes.
 */
export const PIT_BEDS = [[174, 158, 122], [160, 146, 112], [154, 148, 134], [180, 168, 138], [164, 146, 114], [170, 160, 136]];
/** How the walls are coloured: metres a bed is thick, how it dips across the pit (metres a metre), the topsoil's depth, and the iron's and scree's tones. */
export const PIT_WALL = { bed: 0.75, dip: [0.012, 0.007], topsoil: 0.8, topsoilColour: [52, 40, 28], iron: [148, 92, 52], screeColour: [142, 138, 128] };

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mixRgb = (c: number[], d: number[], t: number): number[] => [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t, c[2] + (d[2] - c[2]) * t];

/**
 * The colour of the pit's wall at (x, z), `depth` metres below the lip's level and `u` of the way from the lip (0) to the floor (1), `a` its angle round
 * the pit and `v` a speck of grain (0..1): [r, g, b]. The beds go by depth, which is height in the world, so they run level round the bowl whatever the
 * slope, with a slight dip across the pit and a slow swell, and fade into each other; iron staining in patches and streaks below them; the dark topsoil
 * at the lip with a ragged foot; and the paler, greyer scree over the lower part of the bank and in a skirt out onto the floor (`u` over 1).
 */
export function pitWallColour(x: number, z: number, depth: number, u: number, a: number, v = 0.5): number[] {
  const W = PIT_WALL;
  const level = depth / W.bed + (x * W.dip[0] + z * W.dip[1]) / W.bed + 0.18 * Math.sin(x * 0.045 + z * 0.031) + 0.08 * Math.sin(x * 0.13 - z * 0.11);
  const k = Math.floor(level);
  const f = level - k;
  const bed = (i: number): number[] => PIT_BEDS[((i % PIT_BEDS.length) + PIT_BEDS.length) % PIT_BEDS.length];
  let col = mixRgb(bed(k), bed(k + 1), smooth(0.78, 1, f));
  // A thin darker parting at the foot of each bed, where a clay band holds the damp.
  col = col.map((c) => c * (1 - 0.12 * smooth(0.86, 0.96, f) * (1 - smooth(0.98, 1, f))));
  // Iron: rusty patches a few metres high and ten or more along, following a bed or two, mottled inside.
  const blob = Math.sin(a * 9.3 + 1.1 + Math.sin(depth * 0.7) * 0.8) * Math.sin(depth * 1.3 + a * 2.1 + 0.4);
  const patch = 0.5 + 0.5 * blob * (0.65 + 0.35 * Math.sin(a * 3.7 + 0.6));
  const mottle = 0.6 + 0.4 * Math.sin(a * 71 + depth * 5.3) * Math.sin(a * 43 - depth * 3.1);
  const iron = smooth(0.6, 0.8, patch) * mottle * smooth(0.3, 1.2, depth);
  col = mixRgb(col, W.iron, iron * 0.72);
  // The topsoil: dark at the lip, its foot ragged where roots and turf hang over.
  const soil = W.topsoil * (0.75 + 0.35 * Math.sin(a * 17 + 0.4) * Math.sin(a * 5.3));
  col = mixRgb(col, W.topsoilColour, 1 - smooth(soil * 0.7, soil * 1.15, depth));
  // The scree skirt: loose stone fallen from above, paler and greyer, over the lower bank and fanning a little out onto the floor.
  const scree = u <= 1 ? smooth(0.6, 0.92, u) : 1 - smooth(1, 1.12, u);
  col = mixRgb(col, W.screeColour.map((c) => c * (0.86 + v * 0.28)), scree * 0.7); // loose stone, each speck its own tone
  const grain = 0.94 + v * 0.1;
  return col.map((c) => c * grain);
}

/** Where a tyre's texture lies along its section (#1004): the outside from bead to bead takes `outer`, the inner liner `inner`, of the texture's height. */
export const TYRE_UV = { outer: [0, 0.8], inner: [0.82, 1], tread: [0.3, 0.5], shoulders: [0.26, 0.54], beads: 0.04 };

/**
 * An old car tyre's rubber (#1004), 512 tall along its section and 256 round it once (`TYRE_UV`): the beads, sidewalls gone grey-brown in the
 * weather with moulded rings, cracks and scuffs, shoulder blocks, a tread of blocks between three grooves with sipes across them, worn smooth in the
 * middle, and the inner liner, darker and smooth with the mould's fine ribs, dirt and a green tide line where water has stood in it.
 */
export function tyreTexture(random: () => number): Texture {
  return canvasTexture(256, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const band = (v0: number, v1: number, fill: string): void => {
      ctx.fillStyle = fill;
      ctx.fillRect(0, v0 * h, w, (v1 - v0) * h);
    };
    const U = TYRE_UV;
    // Sidewalls and beads.
    band(U.outer[0], U.outer[1], '#3b3936');
    for (const [v0, v1] of [[U.outer[0], U.beads], [U.outer[1] - U.beads, U.outer[1]]]) band(v0, v1, '#1c1b1a');
    for (const [a, b] of [[U.beads, U.shoulders[0]], [U.shoulders[1], U.outer[1] - U.beads]]) {
      for (let i = 0; i < 4; i++) {
        const v = a + ((i + 1) / 5) * (b - a);
        band(v - 0.002, v + 0.002, 'rgba(24,23,22,0.6)'); // moulded rings
      }
      for (let i = 0; i < 26; i++) {
        // Raised blocks of the maker's moulding, worn too far to read.
        ctx.fillStyle = 'rgba(30,29,28,0.5)';
        ctx.fillRect(random() * w, (a + (b - a) * (0.35 + random() * 0.3)) * h, 3 + random() * 6, 4 + random() * 4);
      }
    }
    // Weathering: grey bloom and brown dust over the rubber, and fine cracks.
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '110,104,96' : '92,78,62'},${0.05 + random() * 0.12})`;
      ctx.fillRect(random() * w, random() * U.outer[1] * h, 2 + random() * 6, 1 + random() * 3);
    }
    ctx.strokeStyle = 'rgba(14,13,12,0.6)';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 70; i++) {
      const x = random() * w;
      const y = (U.beads + random() * (U.outer[1] - 2 * U.beads)) * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 8, y + (random() - 0.5) * 3);
      ctx.stroke();
    }
    // The shoulders and the tread: blocks between grooves, 30 round the tyre.
    const [t0, t1] = U.tread;
    band(t0, t1, '#2a2927');
    const blocks = 30;
    const bw = w / blocks;
    for (let i = 0; i < blocks; i++) {
      const x = i * bw;
      for (const [v0, v1] of [[U.shoulders[0], t0 + 0.01], [t0 + 0.02, t0 + 0.085], [t0 + 0.105, t1 - 0.105], [t1 - 0.085, t1 - 0.02], [t1 - 0.01, U.shoulders[1]]]) {
        const skew = (i % 2 ? 1 : -1) * 2;
        ctx.fillStyle = '#3a3835';
        ctx.fillRect(x + 1.5 + skew, v0 * h, bw - 3, (v1 - v0) * h);
        ctx.fillStyle = 'rgba(70,68,64,0.5)'; // the block's lit edge
        ctx.fillRect(x + 1.5 + skew, v0 * h, bw - 3, 1.5);
        ctx.fillStyle = 'rgba(16,15,14,0.7)'; // a sipe across it
        ctx.fillRect(x + bw * 0.45 + skew, v0 * h + 2, 1, (v1 - v0) * h - 4);
      }
    }
    // Worn smooth along the middle, and grit in the grooves.
    ctx.fillStyle = 'rgba(74,72,68,0.35)';
    ctx.fillRect(0, (t0 + 0.06) * h, w, (t1 - t0 - 0.12) * h);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '120,108,88' : '150,140,118'},0.5)`;
      ctx.fillRect(random() * w, (t0 + random() * (t1 - t0)) * h, 1.2, 1.2);
    }
    // The inner liner: smooth, darker, with the mould's fine diagonal ribs, dirt settled low and a green line where rain stood.
    const [i0, i1] = U.inner;
    band(i0, i1, '#242322');
    ctx.strokeStyle = 'rgba(48,46,44,0.55)';
    ctx.lineWidth = 1;
    for (let x = -h; x < w + h; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, i0 * h);
      ctx.lineTo(x + (i1 - i0) * h * 0.6, i1 * h);
      ctx.stroke();
    }
    const low = i0 + (i1 - i0) * 0.62;
    const g = ctx.createLinearGradient(0, low * h, 0, i1 * h);
    g.addColorStop(0, 'rgba(70,80,44,0.5)');
    g.addColorStop(0.15, 'rgba(84,70,48,0.45)');
    g.addColorStop(1, 'rgba(96,84,62,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, low * h, w, (i1 - low) * h);
  });
}
