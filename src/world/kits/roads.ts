// The farm's tarmac, by kind (#1471): one maker, `tarmacTexture(random, kind)`, for every tarmac a road is laid or painted in, so no place draws its
// own copy (the rule of two, .claude/rules/looks.md).
//
//   lane   the village street's carriageway, and the plan's old tarmac: speckle, darker wheel tracks, a pale gritty edge, and a look's repairs,
//          tar bands and crumbling edges (`tarmacPixels`, roadMesh.ts), seeded by the look rather than drawn from `random`, as it always was
//   drive  old farm-drive tarmac, a strip across the drive that repeats along it: grey-black chippings in a worn binder, the stones showing where
//          the wheels have worn it, laid over the drive's and her track's paint as a detail layer (tarmacTracks.ts)
//   pit    old road tarmac broken up, for a loose lump of it: near black with grey aggregate showing and a few cracks (the Old Pit's bellmouth, quarryProps.ts, #2249)
//
// Back Lane, the lane and the A-road are laid in `plainTarmacTexture` (#1758): 2 m square of stone and binder, with nothing in it to know it by when it comes
// round again. What each stretch is known by is on the road's own mesh (roadWear.ts).

import * as THREE from 'three';
import { canvasTexture, paintPixels } from '../outbuildingProps.ts';
import { roadTexture, tarmacPixels, type TarmacLook } from '../roadMesh.ts';
import { texturePanel, sampleRandom, type Kit } from './catalogue.ts';

/** The drive's tarmac's tile in metres along the road before it repeats; across, it is as wide as the road and its broken edges (`TARMAC_EDGE`). */
export const TARMAC_TILE = { along: 6.5 };
/** How far the drive tarmac's tile reaches past the road's edge each side (m): the edge broken into gravel, crisp stones on the verge's paint. */
export const TARMAC_EDGE = 0.9;

export const TARMAC_KINDS = ['lane', 'drive', 'pit'];

const rgba = (r: number, g: number, b: number, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/**
 * Old farm-drive tarmac (#1471), a strip across a road `halfWidth` m each side of its middle and `TARMAC_EDGE` past each edge, `TARMAC_TILE.along`
 * long, about 7.5 mm a texel: a grey-black binder, blotched where it is fresher or more weathered, its chippings a centimetre to five across in
 * mid greys with the odd warm granite one, each with a dark lee where the binder holds it, mostly under the binder. In the two wheel lines (0.8 m
 * either side of the middle, as the paint polishes them) the binder is worn off the stones in patches, so more show, larger and a little paler.
 * A few hairline cracks run along it, mostly out towards the edges. Past its ragged edge it is a flat tone of the tile's mean, with no stones,
 * so the verge's paint is left as it is: the layer only lightens or darkens the paint, so a grey stone there would come out as a bright fleck of the verge's green, and the
 * gravel the edge has broken into is the paint's. Everything wraps along, so it tiles without a seam.
 */
function drive(random: () => number, halfWidth: number): THREE.CanvasTexture {
  const across = 2 * (halfWidth + TARMAC_EDGE);
  const P = 1024 / 7.8; // texels a metre: 1024 across the drive's 7.8 m
  const w = Math.round(across * P);
  const h = Math.round(TARMAC_TILE.along * P);
  const mid = w / 2;
  // Worn in patches down each wheel line, not a continuous band: whole waves down the tile, so it wraps.
  const waves = [0, 1].map(() => ({ k: 2 + Math.floor(random() * 4), f: random() * Math.PI * 2 }));
  const worn = (x: number, y: number): number => Math.max(0, 1 - Math.abs(Math.abs((x - mid) / P) - 0.8) / 0.38)
    * Math.max(0, waves.reduce((t, v) => t + 0.5 * Math.sin((v.k * Math.PI * 2 * y) / h + v.f + Math.sign(x - mid)), 0));
  // The tarmac's ragged edge, metres from the middle: bitten back and pushed out, the same at the top and the bottom of the tile.
  const edges = [0, 1, 2].map(() => ({ k: 3 + Math.floor(random() * 12), a: 0.03 + random() * 0.07, f: random() * Math.PI * 2 }));
  const edgeAt = (y: number, side: number): number => halfWidth - 0.08 + edges.reduce((t, v) => t + v.a * Math.sin((v.k * Math.PI * 2 * y) / h + v.f + side * 2), 0);
  const onTarmac = (x: number, y: number): boolean => Math.abs(x - mid) / P < edgeAt(y, Math.sign(x - mid));
  return canvasTexture(w, h, (ctx: CanvasRenderingContext2D) => {
    /** Draws `draw` at (x, y) and again across each edge it reaches within `r`, so the tile wraps. */
    const wrap = (x: number, y: number, r: number, draw: (x: number, y: number) => void): void => {
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx > -r && x + dx < w + r && y + dy > -r && y + dy < h + r) draw(x + dx, y + dy);
    };
    ctx.fillStyle = rgba(56, 56, 54);
    ctx.fillRect(0, 0, w, h);
    // Past the edge, the binder's mean, so the layer leaves the verge's paint as it is but for the stones on it.
    for (let y = 0; y < h; y += 2) {
      for (const side of [-1, 1]) {
        const e = mid + side * edgeAt(y, side) * P;
        ctx.fillStyle = rgba(57, 57, 55);
        ctx.fillRect(side < 0 ? 0 : e, y, side < 0 ? e : w - e, 2);
      }
    }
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
    for (let i = 0; i < 52000; i++) {
      const x = random() * w;
      const y = random() * h;
      const show = random();
      const size = 0.8 + random() * random() * 3.4;
      const v = 54 + random() * 34;
      const warm = random() < 0.12;
      const yaw = random() * Math.PI;
      const sides = 4 + Math.floor(random() * 3);
      const jag = [0, 1, 2, 3, 4, 5].map(() => 0.6 + random() * 0.5);
      const wear = worn(x, y);
      const off = Math.abs(x - mid) / P - edgeAt(y, Math.sign(x - mid)); // m past the edge: the gravel thins out over the verge
      if (off > -0.02 || show > 0.3 + wear * 0.45) continue; // under the binder, or off the tarmac
      const r = size * (1 + wear * 0.5);
      const tone = v + wear * 16;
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
        ctx.fillStyle = rgba(16, 16, 15, 0.45); // the binder dark in its lee
        poly(0.6, 0.7);
        ctx.fillStyle = warm ? rgba(tone + 10, tone + 3, tone - 4) : rgba(tone, tone, tone - 3);
        poly(0, 0);
      });
    }
    // Hairline cracks along it, wandering, mostly out towards the edges where the drive has spread.
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const out = random() < 0.7;
      let x = mid + (out ? (random() < 0.5 ? -1 : 1) * (halfWidth - 0.3 - random() * 0.8) * P : (random() - 0.5) * halfWidth * P);
      let y = random() * h;
      const len = 30 + random() * 70;
      const lean = (random() - 0.5) * 0.5;
      ctx.strokeStyle = rgba(14, 14, 13, 0.55 + random() * 0.3);
      ctx.lineWidth = 0.8 + random() * 1.1;
      for (let k = 0; k < len; k++) {
        const nx = x + (random() - 0.5 + lean) * 4;
        const ny = y + 3 + random() * 3;
        if (!onTarmac(x, y)) break;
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

/** The plain tarmac's tile (m): square, and stood on a road of any width by `onRoad`. */
const ROAD_TILE = 2;
const ROAD_SIZE = 512; // px a side: 4 mm each, so a chipping is three or four

/**
 * A road's plain tarmac as pixels, `size` square RGBA (#1758): chippings of 8 to 20 mm in mid greys, the odd one warm or white, sat in a dark binder that shows round
 * them and in a lee at one side of each. They are as thick everywhere, so a tile has no patch, seam or blotch to be known by, and it wraps both ways. Its mean is the
 * village street's (`tarmacPixels` plain), so the two meet in one tone.
 */
export function roadPixels(random: () => number, size = ROAD_SIZE): Uint8ClampedArray {
  const tone = new Float32Array(size * size).map(() => 47 + (random() - 0.5) * 12);
  const warm = new Float32Array(size * size);
  for (let i = 0; i < (size * size) / 16; i++) {
    const [x, y, r] = [random() * size, random() * size, 1.1 + random() * 1.5];
    const white = random() < 0.03;
    const v = white ? 100 + random() * 20 : 56 + random() * 32;
    const w = random() < 0.15 ? 5 : 0;
    const [long, turn] = [1 + random() * 0.5, random() * Math.PI];
    for (let py = Math.floor(y - r * 1.5); py <= y + r * 1.5 + 1; py++) {
      for (let px = Math.floor(x - r * 1.5); px <= x + r * 1.5 + 1; px++) {
        const [dx, dy] = [px - x, py - y];
        const [u, q] = [(dx * Math.cos(turn) + dy * Math.sin(turn)) / long, -dx * Math.sin(turn) + dy * Math.cos(turn)];
        const d = Math.hypot(u, q) / r;
        const k = (((py % size) + size) % size) * size + (((px % size) + size) % size);
        if (d < 1) [tone[k], warm[k]] = [v - 10 * d * d, w];
        else if (d < 1.5 && dx + dy > 0) tone[k] = Math.min(tone[k], 39);
      }
    }
  }
  // To the street's own mean, in light as it is drawn rather than in the picture's numbers.
  const light = (c: number): number => (c / 255) ** 2.2;
  const plain = tarmacPixels({ size: 128 });
  let [want, have] = [0, 0];
  for (let i = 0; i < plain.length; i += 4) want += light(plain[i]) / (plain.length / 4);
  for (const t of tone) have += light(t) / tone.length;
  const k = (want / have) ** (1 / 2.2);
  const data = new Uint8ClampedArray(size * size * 4);
  tone.forEach((t, i) => data.set([t * k + warm[i], t * k + 1 + warm[i] * 0.5, t * k + 3 - warm[i], 255], i * 4));
  return data;
}

/** `texture` (`plainTarmacTexture`) for a road `halfWidth` m each side of its middle, whose mesh counts it once across: its stones as wide as they are long. The picture is shared. */
export function onRoad(texture: THREE.Texture, halfWidth: number): THREE.Texture {
  const own = texture.clone();
  own.repeat.set((2 * halfWidth) / ROAD_TILE, 4 / ROAD_TILE); // a road's mesh counts one along it every 4 m
  return own;
}

/** The plain tarmac (`roadPixels`) as a texture, tiling: one picture for every road laid in it, each through `onRoad`. */
export function plainTarmacTexture(random: () => number): THREE.CanvasTexture {
  const texture = canvasTexture(ROAD_SIZE, ROAD_SIZE, (ctx) => paintPixels(ctx, ROAD_SIZE, ROAD_SIZE, (data) => data.set(roadPixels(random))));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Old road tarmac for a loose lump of it, one tile 0.5 m square (#1002): near black with grey aggregate showing, a pale crazed top. */
function pit(random: () => number): THREE.CanvasTexture {
  const texture = canvasTexture(64, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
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
  texture.name = 'pit tarmac';
  return texture;
}

/** The lane's tarmac, as it always was: the look's pixels on a canvas, as a texture. */
function lane(look: TarmacLook): THREE.CanvasTexture {
  return new THREE.CanvasTexture(roadTexture(look));
}

/**
 * A tarmac texture of `kind` (one of `TARMAC_KINDS`): the lane's from `look` (its seed, repairs and bands, as roadMesh.ts's `TarmacLook`), the drive's
 * drawn from `random` for a road `halfWidth` m each side of its middle, the pit's drawn from `random` for a broken lump.
 */
export function tarmacTexture(random: (() => number) | null, kind = 'lane', look: TarmacLook = {}, { halfWidth = 3 }: { halfWidth?: number } = {}): THREE.CanvasTexture {
  if (kind === 'lane') return lane(look);
  if (kind === 'drive') {
    if (!random) throw new TypeError('the drive\'s tarmac is drawn from a random stream');
    return drive(random, halfWidth);
  }
  if (kind === 'pit') {
    if (!random) throw new TypeError('the pit\'s tarmac is drawn from a random stream');
    return pit(random);
  }
  throw new Error(`no tarmac of kind "${kind}": ${TARMAC_KINDS.join(', ')}`);
}

/** What the roads kit holds (#1471, catalogue.ts). */
export const KIT: Kit = {
  name: 'Roads',
  about: 'The farm\'s tarmac by kind, for the roads laid as meshes and the ones painted into the ground',
  pieces: [
    {
      name: 'tarmacTexture', about: 'A tarmac texture of a kind: the village street\'s seeded carriageway, the drive\'s chippings in a worn binder, or the Old Pit\'s broken lumps', takes: 'random, kind, look, { halfWidth }', kinds: TARMAC_KINDS,
      sample: (kind = 'lane') => texturePanel(tarmacTexture(sampleRandom(), kind), 2, 2),
    },
    {
      name: 'plainTarmacTexture', about: 'The roads\' tarmac: plain stone and binder that tiles with nothing in it to show where, for a road whose own mesh carries its wear and repairs', takes: 'random',
      sample: () => texturePanel(plainTarmacTexture(sampleRandom()), 2, 2),
    },
  ],
  helpers: {
    roadPixels: 'the plain tarmac as pixels, which plainTarmacTexture puts on a canvas and the tests read',
    onRoad: 'the plain tarmac at its real size on a road of a width, sharing the one picture',
  },
};
