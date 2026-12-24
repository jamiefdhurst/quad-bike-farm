// The farm's tarmac, by kind (#1471): one maker, `tarmacTexture(random, kind)`, for every tarmac a road is laid or painted in, so no place draws its
// own copy (the rule of two, .claude/rules/looks.md). The pit's broken tarmac (quarryTextures.ts) is a third, still its own.
//
//   lane   the lane's, the village street's and the A-road's carriageway: speckle, darker wheel tracks, a pale gritty edge, and a look's repairs,
//          tar bands and crumbling edges (`tarmacPixels`, roadMesh.ts), seeded by the look rather than drawn from `random`, as it always was
//   drive  old farm-drive tarmac, a strip across the drive that repeats along it: grey-black chippings in a worn binder, the stones showing where
//          the wheels have worn it, laid over the drive's and her track's paint as a detail layer (tarmacTracks.ts)

import * as THREE from 'three';
import { canvasTexture } from '../outbuildingProps.ts';
import { roadTexture, type TarmacLook } from '../roadMesh.ts';
import { texturePanel, sampleRandom, type Kit } from './catalogue.ts';

/** The drive's tarmac's tile in metres: across the drive and its broken edges (the drive is 6 m), and along it before it repeats. */
export const TARMAC_TILE = { across: 6.5, along: 6.5 };

export const TARMAC_KINDS = ['lane', 'drive'];

const rgba = (r: number, g: number, b: number, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/**
 * Old farm-drive tarmac (#1471), 1024 square over `TARMAC_TILE`, about 6 mm a texel: a grey-black binder, blotched where it is fresher or more
 * weathered, packed with chippings a centimetre to three across in greys with the odd warm granite one, each with a dark lee where the binder holds
 * it. In the two wheel lines (0.8 m either side of the middle, as the paint polishes them) the binder is worn off the stones, so more show and
 * they are paler and bigger; a few hairline cracks run along it, mostly out towards the edges. Everything wraps, so it tiles without a seam.
 */
function drive(random: () => number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const P = w / TARMAC_TILE.across; // texels a metre
  const mid = w / 2;
  const worn = (x: number): number => Math.max(0, 1 - Math.abs(Math.abs((x - mid) / P) - 0.8) / 0.38); // 1 in the middle of a wheel line
  return canvasTexture(w, h, (ctx: CanvasRenderingContext2D) => {
    /** Draws `draw` at (x, y) and again across each edge it reaches within `r`, so the tile wraps. */
    const wrap = (x: number, y: number, r: number, draw: (x: number, y: number) => void): void => {
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx > -r && x + dx < w + r && y + dy > -r && y + dy < h + r) draw(x + dx, y + dy);
    };
    ctx.fillStyle = rgba(56, 56, 54);
    ctx.fillRect(0, 0, w, h);
    // The binder's unevenness: broad soft blotches, blacker where it is fresher or oil has dripped, greyer where it has weathered.
    for (let i = 0; i < 420; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 12 + random() * 80;
      const dark = random() < 0.5;
      const a = 0.04 + random() * 0.07;
      const sq = 0.5 + random() * 0.5;
      wrap(x, y, r, (px, py) => {
        ctx.fillStyle = dark ? rgba(18, 18, 18, a) : rgba(112, 110, 104, a);
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * sq, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // The chippings: every one drawn from the stream whether it shows or not, so the tile is the same however many the binder hides.
    for (let i = 0; i < 26000; i++) {
      const x = random() * w;
      const y = random() * h;
      const show = random();
      const size = 1.4 + random() * random() * 7;
      const v = 70 + random() * 72;
      const warm = random() < 0.16;
      const yaw = random() * Math.PI;
      const sides = 4 + Math.floor(random() * 3);
      const jag = [0, 1, 2, 3, 4, 5].map(() => 0.6 + random() * 0.5);
      const wear = worn(x);
      if (show > 0.42 + wear * 0.45) continue; // under the binder
      const r = size * (1 + wear * 0.45);
      const tone = v + wear * 28;
      const pts = Array.from({ length: sides }, (_, k) => {
        const a = yaw + (k / sides) * Math.PI * 2;
        return [Math.cos(a) * r * jag[k], Math.sin(a) * r * jag[k] * 0.8];
      });
      wrap(x, y, r + 2, (px, py) => {
        const poly = (dx: number, dy: number): void => {
          ctx.beginPath();
          pts.forEach(([u, q], k) => (k ? ctx.lineTo(px + u + dx, py + q + dy) : ctx.moveTo(px + u + dx, py + q + dy)));
          ctx.closePath();
          ctx.fill();
        };
        ctx.fillStyle = rgba(16, 16, 15, 0.6); // the binder dark in its lee
        poly(0.9, 1.1);
        ctx.fillStyle = warm ? rgba(tone + 18, tone + 4, tone - 8) : rgba(tone, tone, tone - 4);
        poly(0, 0);
      });
    }
    // Hairline cracks along it, wandering, mostly out towards the edges where the drive has spread.
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const out = random() < 0.7;
      let x = out ? (random() < 0.5 ? 0.12 + random() * 0.14 : 0.74 + random() * 0.14) * w : random() * w;
      let y = random() * h;
      const len = 30 + random() * 70;
      const lean = (random() - 0.5) * 0.5;
      ctx.strokeStyle = rgba(14, 14, 13, 0.55 + random() * 0.3);
      ctx.lineWidth = 0.8 + random() * 1.1;
      for (let k = 0; k < len; k++) {
        const nx = x + (random() - 0.5 + lean) * 4;
        const ny = y + 3 + random() * 3;
        wrap(x, y, 8, (px, py) => {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + nx - x, py + ny - y);
          ctx.stroke();
        });
        x = nx;
        y = ny;
      }
    }
  });
}

/** The lane's tarmac, as it always was: the look's pixels on a canvas, as a texture. */
function lane(look: TarmacLook): THREE.CanvasTexture {
  return new THREE.CanvasTexture(roadTexture(look));
}

/**
 * A tarmac texture of `kind` (one of `TARMAC_KINDS`): the lane's from `look` (its seed, repairs and bands, as roadMesh.ts's `TarmacLook`), the drive's
 * drawn from `random`.
 */
export function tarmacTexture(random: (() => number) | null, kind = 'lane', look: TarmacLook = {}): THREE.CanvasTexture {
  if (kind === 'lane') return lane(look);
  if (kind === 'drive') {
    if (!random) throw new TypeError('the drive\'s tarmac is drawn from a random stream');
    return drive(random);
  }
  throw new Error(`no tarmac of kind "${kind}": ${TARMAC_KINDS.join(', ')}`);
}

/** What the roads kit holds (#1471, catalogue.ts). */
export const KIT: Kit = {
  name: 'Roads',
  about: 'The farm\'s tarmac by kind, for the roads laid as meshes and the ones painted into the ground',
  pieces: [
    {
      name: 'tarmacTexture', about: 'A tarmac texture of a kind: the lane\'s seeded carriageway, or the drive\'s chippings in a worn binder', takes: 'random, kind, look', kinds: TARMAC_KINDS,
      sample: (kind = 'lane') => texturePanel(tarmacTexture(sampleRandom(), kind), 2, 2),
    },
  ],
};
