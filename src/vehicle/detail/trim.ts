import * as THREE from 'three';
import { materialBall, texturePanel, type Kit } from '../../world/kits/catalogue.ts';

// Interior trim drawn in code (TODO 340): vinyl with its grain, seat cloth, carpet, ribbed rubber mats, perforated headlining,
// door cards and grained plastic. Each is a small tiling canvas used as both the colour map (tinted by the material's colour) and
// the bump map, so it catches the light. What each looks like is pure (`TRIM_KINDS`, `trimPattern`, tested); the canvas is drawn
// once per kind and shared. A textured mesh isn't merged with others, so give a trim to big surfaces (a seat, a floor), not to
// every bracket.

/** A trim's tile: its size in pixels, how often it repeats, and what is drawn on it. */
export interface TrimKind { size: number; repeat: number; bump: number; grain?: number; weave?: number; stripe?: number; ribs?: number; holes?: number; stitches?: number; creases?: number; check?: number; pleats?: number }

export const TRIM_KINDS: Record<string, TrimKind> = {
  vinyl: { size: 128, repeat: 4, grain: 0.08, bump: 0.002 }, // seat and door vinyl: a fine pebbled grain
  cloth: { size: 128, repeat: 6, weave: 4, stripe: 0, bump: 0.0015 }, // seat cloth: a woven check
  houndstooth: { size: 128, repeat: 1, check: 4, grain: 0.05, bump: 0.001 }, // a '70s car's seat: a two-tone broken check, stitched down in pleats
  stripeCloth: { size: 128, repeat: 3, weave: 4, stripe: 6, bump: 0.0015 }, // an '80s or '90s seat insert: woven with pinstripes
  carpet: { size: 128, repeat: 8, grain: 0.22, bump: 0.003 },
  rubberMat: { size: 128, repeat: 3, ribs: 10, bump: 0.004 }, // a floor mat: raised ribs
  headlining: { size: 128, repeat: 10, holes: 8, bump: 0.001 }, // perforated
  doorCard: { size: 128, repeat: 2, ribs: 6, grain: 0.06, bump: 0.002 }, // pressed horizontal ribs in vinyl
  pleats: { size: 128, repeat: 1, pleats: 4, grain: 0.035, bump: 0.012 }, // a truck seat's middle: vinyl stitched across into fat rolls
  plastic: { size: 128, repeat: 6, grain: 0.05, bump: 0.001 }, // dash and console plastic: a leathery grain
  knit: { size: 128, repeat: 2, stitches: 8, grain: 0.05, bump: 0.008 }, // a chunky jumper's stocking stitch: columns of V's (#1411)
  wax: { size: 128, repeat: 1, creases: 14, grain: 0.03, bump: 0.006 }, // waxed cotton: mottled, creased down where it hangs (#1411)
};

/** A small seeded random, so a texture comes out the same every time. */
function seeded(seed: number) {
  let v = seed;
  return () => ((v = (v * 16807) % 2147483647) / 2147483647);
}

/**
 * A stocking stitch's lightness at pixel (x, y), for stitches `w` pixels wide (and 0.8 of that tall): each stitch a V of two plump legs leaning
 * in to meet at its foot, dark in the grooves between the columns and where one row tucks under the next.
 */
function knitAt(x: number, y: number, w: number): number {
  const h = w * 0.8;
  const u = ((x % w) / w) * 2 - 1;
  const t = (y % h) / h;
  let leg = 0;
  for (const s of [-1, 1]) {
    const d = (u - s * (0.5 - 0.34 * t)) / 0.27;
    leg = Math.max(leg, 1 - d * d);
  }
  return 0.3 + 0.66 * Math.max(0, leg) * (0.5 + 0.5 * Math.sin(Math.PI * t) ** 0.5);
}

/**
 * A houndstooth's lightness at pixel (x, y), for checks `w` pixels wide: four dark threads then four light, both ways, woven over two and under two,
 * which is what gives each check its points. A line of stitching runs down it every second check.
 */
export function checkAt(x: number, y: number, w: number): number {
  const [i, j] = [Math.floor((x / w) * 8), Math.floor((y / w) * 8)];
  const dark = (i + j) % 4 < 2 ? i % 8 < 4 : j % 8 < 4;
  return (dark ? 0.13 : 0.92) * (x % (w * 2) < 2 ? 0.45 : 1);
}

/** A stitched pleat's lightness at row `y`, for rolls `w` rows deep: a full round roll, falling away quickly into the dark line of the stitching. */
export function pleatAt(y: number, w: number): number {
  const t = ((y % w) + 0.5) / w;
  return 0.3 + 0.55 * Math.sin(Math.PI * t) ** 0.42;
}

/**
 * Creases in a waxed cotton, as lightness to add over an n-pixel square: `count` ridges running mostly downwards, each catching the light along
 * its crest with a shadow down one side, fading at its ends, and wrapping round the square's edges so the tile repeats.
 */
function creaseField(n: number, count: number, rand: () => number): Float32Array {
  const out = new Float32Array(n * n);
  for (let c = 0; c < count; c++) {
    const x0 = rand() * n;
    const y0 = rand() * n;
    const a = Math.PI / 2 + (rand() - 0.5) * 0.9;
    const len = n * (0.2 + rand() * 0.28);
    const w = 2.5 + rand() * 3.5;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let px = x - x0;
        let py = y - y0;
        px -= n * Math.round(px / n);
        py -= n * Math.round(py / n);
        const along = px * dx + py * dy + len / 2;
        if (along < 0 || along > len) continue;
        const side = py * dx - px * dy;
        const d = Math.abs(side) / w;
        const fade = Math.sin((Math.PI * along) / len);
        if (d < 1) out[y * n + x] += 0.12 * fade * (1 - d * d);
        else if (side > 0 && d < 2.6) out[y * n + x] -= 0.1 * fade * (1 - (d - 1) / 1.6);
      }
    }
  }
  // A broad mottle under them, as the wax has worn and been rubbed back in unevenly: whole waves across the tile, so it still repeats.
  const p1 = rand() * 6.28;
  const p2 = rand() * 6.28;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] += 0.05 * Math.sin((2 * Math.PI * 2 * x) / n + p1) * Math.sin((2 * Math.PI * 3 * y) / n + p2);
  return out;
}

/**
 * What to draw for a trim of `kind`, as grey levels (0..255) on a `size` square: a Uint8Array, pure. Lighter is higher in the bump
 * and lighter in the colour (multiplied by the material's colour).
 */
export function trimPattern(kind: string): Uint8Array {
  const k = TRIM_KINDS[kind];
  if (!k) throw new Error(`Unknown trim: ${kind}`);
  const n = k.size;
  const out = new Uint8Array(n * n);
  const rand = seeded(kind.length * 7919 + n);
  const folds = k.creases ? creaseField(n, k.creases, rand) : null;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let v = 0.78;
      if (k.weave) {
        const wx = Math.floor(x / k.weave) % 2;
        const wy = Math.floor(y / k.weave) % 2;
        v += wx === wy ? 0.1 : -0.1;
        if (k.stripe && x % (n / k.stripe) < 2) v += 0.18;
      }
      if (k.ribs) v += Math.cos((y / n) * Math.PI * 2 * k.ribs) > 0.3 ? 0.14 : -0.06;
      if (k.holes) {
        const cell = n / k.holes;
        const dx = (x % cell) - cell / 2;
        const dy = (y % cell) - cell / 2;
        if (dx * dx + dy * dy < 2.2) v -= 0.35;
      }
      if (k.check) v = checkAt(x, y, n / k.check);
      if (k.pleats) v = pleatAt(y, n / k.pleats);
      if (k.stitches) v = knitAt(x, y, n / k.stitches);
      if (folds) v += folds[y * n + x];
      if (k.grain) v += (rand() - 0.5) * k.grain * 2;
      out[y * n + x] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  return out;
}

const textures = new Map<string, THREE.CanvasTexture>();

/** The tiling texture for a trim of `kind`, shared. */
export function trimTexture(kind: string): THREE.CanvasTexture {
  const made = textures.get(kind);
  if (made) return made;
  const k = TRIM_KINDS[kind];
  const px = trimPattern(kind);
  const c = document.createElement('canvas');
  c.width = c.height = k.size;
  const g = c.getContext('2d');
  if (!g) throw new TypeError('trimTexture: no 2D context');
  const img = g.createImageData(k.size, k.size);
  // A stand-in canvas in a test may have no pixels to write: the texture is then blank, as nothing draws it.
  for (let i = 0; img.data && i < px.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = px[i];
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(k.repeat, k.repeat);
  if (k.stitches || k.creases || k.check || k.pleats) tex.anisotropy = 8; // seen at a slant on a garment, kept sharp rather than shimmering
  textures.set(kind, tex);
  return tex;
}

/** How many metres one of a trim's tiles covers, on a car's seats and panels. */
const TILE_M: Record<string, number> = { houndstooth: 0.064, cloth: 0.045, vinyl: 0.11, plastic: 0.07, carpet: 0.12 };

/** Turns a geometry's UVs from metres into a trim's own repeats, so the pattern is one size on whatever it covers. */
export function trimScale(g: THREE.BufferGeometry, kind: string): THREE.BufferGeometry {
  const by = 1 / ((TILE_M[kind] ?? 0.1) * TRIM_KINDS[kind].repeat);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * by, uv.getY(i) * by);
  return g;
}

/**
 * A material for a trim of `kind` in `colour`: the pattern as its map and its bump. Needs UVs on the geometry (a box or plane has
 * them; the kit's lofts don't, so use it on panels, floors and liners).
 */
export function trimMaterial(kind: string, colour: THREE.ColorRepresentation, { roughness = 0.75 }: { roughness?: number } = {}): THREE.MeshStandardMaterial {
  // Built without a page (a test that dresses the barn), it is the plain colour, as the workshop kit's are.
  const tex = typeof document === 'undefined' ? null : trimTexture(kind);
  return new THREE.MeshStandardMaterial({ color: colour, map: tex, bumpMap: tex, bumpScale: TRIM_KINDS[kind].bump * 400, roughness });
}

/** What the trim kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Trim',
  about: 'Interior trim drawn in code: vinyl, cloth, carpet, rubber mats, headlining and door cards',
  helpers: {
    trimPattern: 'a trim\'s grey levels, as numbers',
    checkAt: 'a houndstooth\'s lightness at a point, as a number',
    pleatAt: 'a stitched pleat\'s lightness at a row, as a number',
    trimScale: 'scales the UVs of a geometry handed in',
  },
  pieces: [
    {
      name: 'trimTexture', about: 'A small tiling canvas of a trim, used as both colour map and bump map, drawn once per kind and shared', takes: 'kind',
      kinds: Object.keys(TRIM_KINDS), sample: (kind = 'vinyl') => texturePanel(trimTexture(kind)),
    },
    {
      name: 'trimMaterial', about: 'A material of a trim in a colour, the pattern as its map and its bump (needs UVs on the geometry)', takes: 'kind, colour, { roughness }',
      kinds: Object.keys(TRIM_KINDS), sample: (kind = 'vinyl') => materialBall(trimMaterial(kind, 0x6a5a48)),
    },
  ],
};
