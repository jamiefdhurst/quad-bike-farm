// What an old heap of stone or sand is made of close to (#1595): gravel, sand and the turf that creeps over either, each a page laid over a heap's own paint by
// the detail layer (detailLayer.ts `heapLayerMaterial`), which takes only how much lighter or darker, and of what cast, each texel is
// than the page's mean. Every page repeats both ways, and its foot is down the slope, so a stone's top is its light side and the rills run down it.
// After photographs of old heaps (Geograph 739507, a gravel heap with a clean run down a darker face; 3903240, a sand heap cut by rain), looked at only.

import { canvasTexture, lumpyNoise, paintPixels } from '../canvasPage.ts';
import { HEAP_PAGE, TURF_PAGE } from './detailLayer.ts';
import { sampleRandom, texturePanel, type Kit } from './catalogue.ts';
import type { CanvasTexture } from 'three';

type Texture = CanvasTexture<HTMLCanvasElement>;
type Random = () => number;
type Ctx = CanvasRenderingContext2D;

const P = HEAP_PAGE.pixels / HEAP_PAGE.metres;
const shade = (v: number, warm: number, a = 1): string => `rgba(${Math.round(v + warm)},${Math.round(v + warm * 0.55)},${Math.round(v - warm * 0.75)},${a})`;

/** Draws something `r` across at (x, y), and again over each edge of the page it runs across, so the page repeats. */
function wrapped(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  const over = (v: number): number[] => (v < r ? [v, v + size] : v > size - r ? [v, v - size] : [v]);
  for (const px of over(x)) for (const py of over(y)) draw(px, py);
}

/** One stone: its shadow under its lower side, its body, its lit top and, on a big one, the edge between two faces. */
function stone(ctx: Ctx, size: number, random: Random, x: number, y: number, r: number, v: number, warm: number): void {
  const n = r > 4 ? 6 + Math.floor(random() * 3) : 5;
  const turn = random() * Math.PI * 2;
  const long = 0.68 + random() * 0.32;
  const lean = random() * Math.PI;
  const pts = Array.from({ length: n }, (_, i): [number, number] => {
    const a = turn + ((i + (random() - 0.5) * 0.5) / n) * Math.PI * 2;
    const k = r * (0.84 + random() * 0.26);
    const [u, w] = [Math.cos(a) * k, Math.sin(a) * k * long];
    return [u * Math.cos(lean) - w * Math.sin(lean), u * Math.sin(lean) + w * Math.cos(lean)];
  });
  const split = (random() - 0.5) * 0.5;
  wrapped(size, x, y, r * 1.5 + 2, (px, py) => {
    const poly = (dx: number, dy: number, k: number, style: string): void => {
      ctx.fillStyle = style;
      ctx.beginPath();
      for (const [u, w] of pts) ctx.lineTo(px + dx + u * k, py + dy + w * k);
      ctx.closePath();
      ctx.fill();
    };
    poly(r * 0.1, r * 0.24 + 0.6, 1.08, 'rgba(26,23,18,0.72)');
    poly(0, 0, 1, shade(v * 0.74, warm));
    poly(-r * 0.05, -r * 0.14, 0.84, shade(v, warm));
    if (r > 3) poly(r * split * 0.5, -r * 0.34, 0.5, shade(Math.min(236, v * 1.16), warm, 0.85));
  });
}

/**
 * Graded gravel that has stood for years: stones of 5 to 40 mm, packed, each with a light side and a dark one, over finer grit and the silt washed down between them.
 */
export function heapGravel(random: Random): Texture {
  return canvasTexture(HEAP_PAGE.pixels, HEAP_PAGE.pixels, (ctx, w, h) => {
    const lumps = lumpyNoise(random, 9);
    ctx.fillStyle = 'rgb(74,69,59)';
    ctx.fillRect(0, 0, w, h);
    paintPixels(ctx, w, h, (data) => {
      for (let y = 0, k = 0; y < h; y++) {
        for (let x = 0; x < w; x++, k += 4) {
          const v = 66 + lumps(x / w, y / h) * 12 + (random() - 0.5) * 54;
          data[k] = v + 7;
          data[k + 1] = v + 2;
          data[k + 2] = v - 8;
          data[k + 3] = 255;
        }
      }
    });
    for (let i = 0; i < 15000; i++) { // the grit, 3 to 7 mm
      const [x, y, s] = [random() * w, random() * h, 1.2 + random() * 1.7];
      const v = 84 + random() * 82;
      ctx.fillStyle = 'rgba(28,25,20,0.6)';
      ctx.fillRect(x, y + s * 0.5, s, s);
      ctx.fillStyle = shade(v, random() * 12);
      ctx.fillRect(x, y, s, s * 0.85);
    }
    for (let i = 0; i < 17000; i++) { // the stones, packed: most of them 8 to 22 mm and the odd one 40
      const r = ((i < 3600 ? 6 + random() ** 2 * 14 : 4 + random() ** 1.3 * 7) / 1000) * P; // the small ones last, lying over the big ones' edges
      const kind = random();
      const v = kind < 0.05 ? 158 + random() * 24 : kind < 0.25 ? 84 + random() * 22 : 106 + random() * 42;
      stone(ctx, w, random, random() * w, random() * h, r, v, kind < 0.05 ? 4 : random() < 0.35 ? 14 + random() * 16 : random() * 8);
    }
  });
}

/** Old sand: its grain, the odd small stone washed out of it, pocked by rain and cut by fine rills down the slope. */
export function heapSand(random: Random): Texture {
  return canvasTexture(HEAP_PAGE.pixels, HEAP_PAGE.pixels, (ctx, w, h) => {
    const [broad, mid, fine] = [lumpyNoise(random, 7), lumpyNoise(random, 34), lumpyNoise(random, 120)];
    // The rills: each wanders down the page and comes back to where it began, a V a centimetre or two wide with its far side lit.
    const rills = Array.from({ length: 8 }, (_, i) => ({ x: (i + random() * 0.9) / 8, a: 0.004 + random() * 0.007, b: 0.002 + random() * 0.003, f: random() * 6.28, g: random() * 6.28, wide: (0.006 + random() ** 2 * 0.016) * P, deep: 0.35 + random() * 0.65 }));
    ctx.fillStyle = 'rgb(150,136,106)';
    ctx.fillRect(0, 0, w, h);
    paintPixels(ctx, w, h, (data) => {
      for (let y = 0; y < h; y++) {
        const t = (y / h) * Math.PI * 2;
        const cut = new Float32Array(w);
        for (const r of rills) {
          const at = (r.x + r.a * Math.sin(t + r.f) + r.b * Math.sin(t * 4 + r.g)) * w;
          const here = r.deep * (0.25 + 0.75 * Math.sin(t + r.g)) * (0.75 + 0.25 * broad(r.x, y / h)); // it starts, deepens and runs out again
          if (here <= 0) continue;
          for (let d = -Math.ceil(r.wide * 1.6); d <= r.wide * 1.6; d++) {
            const u = d / r.wide;
            const dark = u < 0 ? -44 * Math.max(0, 1 + u / 1.1) : u < 0.5 ? -44 * (1 - u * 2.6) : 15 * Math.max(0, 1 - (u - 0.5));
            const px = (((Math.round(at) + d) % w) + w) % w;
            cut[px] = (cut[px] ?? 0) + dark * here;
          }
        }
        for (let x = 0; x < w; x++) {
          const k = (y * w + x) * 4;
          const [u, v] = [x / w, y / h];
          const g = 142 + broad(u, v) * 9 + mid(u, v) * 10 + fine(u, v) * 9 + (random() - 0.5) * 46 + (cut[x] ?? 0);
          data[k] = g + 13;
          data[k + 1] = g;
          data[k + 2] = g - 27;
          data[k + 3] = 255;
        }
      }
    });
    for (let i = 0; i < 3400; i++) { // the rain's pocks: a dark side, and the rim below it lit
      const [x, y, r] = [random() * w, random() * h, 1.3 + random() * 2];
      wrapped(w, x, y, r + 2, (px, py) => {
        ctx.fillStyle = 'rgba(78,64,42,0.34)';
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,198,160,0.5)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(px, py, r, 0.35, Math.PI - 0.35);
        ctx.stroke();
      });
    }
    const nests = Array.from({ length: 22 }, () => [random() * w, random() * h, 20 + random() * 60]);
    for (let i = 0; i < 1500; i++) { // the stones left standing as the sand washed from round them, more of them in nests, one in a while a big one
      const r = ((1.6 + random() ** 4 * 14) / 1000) * P;
      const [nx = 0, ny = 0, wide = 0] = nests[i % 40] ?? [random() * w, random() * h, 0];
      const [x, y] = [nx + (random() + random() - 1) * wide, ny + (random() + random() - 1) * wide].map((v) => ((v % w) + w) % w);
      stone(ctx, w, random, x ?? 0, y ?? 0, r, 104 + random() * 76, random() * 14);
    }
  });
}

/** Short turf and moss, as it creeps over an old heap: blades a few centimetres long over cushions of moss, the dead ones straw. */
export function heapTurf(random: Random): Texture {
  const size = TURF_PAGE.pixels;
  return canvasTexture(size, size, (ctx, w, h) => {
    const lumps = lumpyNoise(random, 11);
    ctx.fillStyle = 'rgb(62,76,36)';
    ctx.fillRect(0, 0, w, h);
    paintPixels(ctx, w, h, (data) => {
      for (let y = 0, k = 0; y < h; y++) {
        for (let x = 0; x < w; x++, k += 4) {
          const v = 60 + lumps(x / w, y / h) * 16 + (random() - 0.5) * 34;
          data[k] = v * 0.86;
          data[k + 1] = v * 1.1;
          data[k + 2] = v * 0.5;
          data[k + 3] = 255;
        }
      }
    });
    for (let i = 0; i < 9000; i++) {
      const [x, y, len] = [random() * w, random() * h, 8 + random() * 18];
      const a = -Math.PI / 2 + lumps(x / w, y / h) * 1.5 + (random() - 0.5) * 1.3; // laid over a tuft at a time
      const bend = (random() - 0.5) * 6;
      const v = 62 + (i / 9000) * 46 + random() * 42; // the lowest first, and darkest
      const dead = random() < 0.13;
      ctx.strokeStyle = dead ? `rgba(${Math.round(v * 1.1)},${Math.round(v * 1.14)},${Math.round(v * 0.5)},0.9)` : `rgba(${Math.round(v * 0.82)},${Math.round(v * 1.1)},${Math.round(v * 0.42)},0.92)`;
      ctx.lineWidth = 0.9 + random() * 0.9;
      wrapped(w, x, y, len + 2, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + Math.cos(a) * len * 0.5 + bend, py + Math.sin(a) * len * 0.5, px + Math.cos(a) * len, py + Math.sin(a) * len);
        ctx.stroke();
      });
    }
  });
}

/** What the heaps' kit holds (catalogue.ts). */
export const KIT: Kit = {
  name: 'Heap stone',
  about: 'What an old heap of gravel or sand is made of close to, as pages for the detail layer',
  pieces: [
    { name: 'heapGravel', about: 'Graded gravel that has stood for years: packed stones of 5 to 40 mm over grit and silt, 2.4 m a tile', takes: 'random', sample: () => texturePanel(heapGravel(sampleRandom()), HEAP_PAGE.metres, HEAP_PAGE.metres) },
    { name: 'heapSand', about: 'Old sand, pocked by rain and cut by fine rills, a few small stones standing out of it, 2.4 m a tile', takes: 'random', sample: () => texturePanel(heapSand(sampleRandom()), HEAP_PAGE.metres, HEAP_PAGE.metres) },
    { name: 'heapTurf', about: 'Short turf and moss as it creeps over an old heap, 1.2 m a tile', takes: 'random', sample: () => texturePanel(heapTurf(sampleRandom()), TURF_PAGE.metres, TURF_PAGE.metres) },
  ],
};
