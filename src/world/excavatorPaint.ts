// The Old Pit's excavator's paint (#1592). Its big faces each have a part of a page of their own, drawn to that face's shape: a faded, chalky coat worn
// through to grey primer and then rust along the face's own edges, runs that start at its seams and bolts, wander, taper and fade, and dirt dark in its
// corners. So no two faces carry the same marks, and no wear falls where there is no edge. `sheet` lays a part of the page over a geometry's faces.
// After the yellow loader left at Bast House (Geograph 381189) and a digger left in a yard (Wikimedia Commons, "Still life with abandoned excavator").

import * as THREE from 'three';
import { canvasTexture } from './outbuildingProps.ts';
import { paintedSteelTexture } from './kits/metal.ts';
import { skipDraws } from './propStreams.ts';

type Random = () => number;
type Ctx = CanvasRenderingContext2D;

/** A part of a page in pixels: its left, its top, its width and its height. */
export type Rect = readonly [number, number, number, number];

/** A page: its size, its parts by name, and `trim`, the strip a narrow face takes, `trimM` metres of it along its length. */
export interface Page { w: number; h: number; trim: Rect; trimM: number; parts: Record<string, Rect> }

/** The yellow's page, about 480 px to the metre. */
export const YELLOW: Page = {
  w: 2048, h: 1024, trim: [0, 912, 2048, 112], trimM: 4,
  parts: {
    boomL: [0, 0, 1180, 256], boomR: [0, 256, 1180, 256], footL: [1180, 0, 868, 256], footR: [1180, 256, 868, 256], hoodL: [0, 512, 520, 400], hoodR: [520, 512, 520, 400],
    skirt: [1040, 512, 680, 250], top: [1040, 762, 680, 150], small: [1720, 512, 328, 250], door: [1720, 762, 328, 150],
  },
};

/** The page of the parts that kept less of their paint, the counterweight, the stick and the tanks, about 410 px to the metre. */
export const WORN: Page = {
  w: 1024, h: 1024, trim: [760, 940, 264, 84], trimM: 1,
  parts: { back: [0, 0, 1024, 440], stickL: [0, 440, 1024, 180], stickR: [0, 620, 1024, 180], tank: [0, 800, 480, 224], side: [480, 800, 280, 224], small: [760, 800, 264, 140] },
};

/** Which way is down a part, as an angle from the canvas's own down: a boom's sides are laid along it, and its rust still runs to the ground. */
const LEAN: Record<string, number> = { boomL: 0.3, boomR: 0.3, footL: 0.95, footR: 0.95, stickL: -1.15, stickR: -1.15 };

/** One run of rust: from (x, y), `len` px down the way `lean` says, wandering a little, narrowing and fading to nothing. */
function run(ctx: Ctx, r: Random, x: number, y: number, len: number, wide: number, lean: number): void {
  const steps = Math.max(6, Math.round(len / 7));
  const colour = ['102,50,26', '118,62,32', '82,42,26', '126,72,38'][Math.floor(r() * 4)];
  const strong = 0.42 + r() * 0.4;
  let way = (r() - 0.5) * 0.3;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    way = way * 0.82 + (r() - 0.5) * 0.3;
    const a = way - lean;
    const step = len / steps;
    const [nx, ny] = [x + Math.sin(a) * step, y + Math.cos(a) * step];
    const w = Math.max(0.7, wide * (1 - t) ** 0.7 * (0.75 + r() * 0.5));
    for (const [k, alpha] of [[2.6, 0.22], [1, 0.8]]) {
      ctx.strokeStyle = `rgba(${colour},${strong * alpha * (1 - t) ** 0.8})`;
      ctx.lineWidth = w * k;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
    }
    [x, y] = [nx, ny];
  }
}

/** A flake off the coat, `size` px about, with a ragged outline: grey primer, and rust in its middle where that has gone too. */
function flake(ctx: Ctx, r: Random, x: number, y: number, size: number, flat = 1): void {
  for (const [k, colour] of [[1.25, 'rgba(146,139,122,0.75)'], [0.85, r() < 0.5 ? 'rgba(112,58,30,0.9)' : 'rgba(86,46,30,0.9)']] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const d = size * k * (0.65 + r() * 0.45);
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * flat);
    }
    ctx.closePath();
    ctx.fill();
  }
}

/** The wear along one edge, from (x, y) along (dx, dy) for `len` px and in towards (nx, ny): the coat gone to primer in a ragged band, the primer to rust. */
function wornEdge(ctx: Ctx, r: Random, x: number, y: number, dx: number, dy: number, nx: number, ny: number, len: number, deep: number): void {
  for (const [colour, k] of [['rgba(150,142,124,0.8)', 1], ['rgba(108,58,32,0.92)', 0.62]] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let d = deep * 0.5;
    let to = d;
    for (let s = 0; s <= len; s += 3) {
      if (r() < 0.16) to = deep * (0.15 + r() ** 3 * 1.9); // mostly a thin line, biting in here and there
      d = Math.max(0.8, d + (to - d) * 0.3 + (r() - 0.5) * 1.8);
      ctx.lineTo(x + dx * s + nx * d * k, y + dy * s + ny * d * k);
    }
    ctx.lineTo(x + dx * len, y + dy * len);
    ctx.closePath();
    ctx.fill();
  }
}

/** One face's part of a page: `wear` 0..1 how much of its coat has gone. */
function plate(ctx: Ctx, r: Random, [x0, y0, w, h]: Rect, wear: number, lean: number, runs = true): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  const soft = (x: number, y: number, size: number, colour: string, alpha: number): void => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, `rgba(${colour},${alpha})`);
    g.addColorStop(1, `rgba(${colour},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  };
  const area = (w * h) / 60000;
  for (let i = 0; i < 14 * area + 5; i++) soft(x0 + r() * w, y0 + r() ** 1.5 * h, 25 + r() * 90, '232,218,178', 0.06 + r() * 0.14); // chalked pale, most where the sun falls
  for (let i = 0; i < 8 * area + 3; i++) soft(x0 + r() * w, y0 + r() * h, 20 + r() * 70, r() < 0.5 ? '120,92,48' : '104,106,72', 0.07 + r() * 0.12); // thin and dingy
  for (let i = 0; i < 150 * area; i++) { // the powder and the pinholes of it
    ctx.fillStyle = r() < 0.6 ? `rgba(244,236,212,${0.1 + r() * 0.2})` : `rgba(96,62,34,${0.15 + r() * 0.3})`;
    ctx.fillRect(x0 + r() * w, y0 + r() * h, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  // Dirt: dark up from the foot and in the corners.
  const foot = ctx.createLinearGradient(0, y0 + h * 0.62, 0, y0 + h);
  foot.addColorStop(0, 'rgba(74,62,42,0)');
  foot.addColorStop(1, 'rgba(66,56,38,0.42)');
  ctx.fillStyle = foot;
  ctx.fillRect(x0, y0, w, h);
  for (const cx of [x0, x0 + w]) for (const cy of [y0, y0 + h]) soft(cx, cy, Math.min(w, h) * (cy > y0 ? 0.55 : 0.3), '52,44,32', cy > y0 ? 0.6 : 0.35);
  // Rust: soft where it is coming up under the coat, then flakes off it, most of them near an edge.
  for (let i = 0; i < 5 * area * wear + 2; i++) soft(x0 + r() * w, y0 + r() * h, 10 + r() * 38, '140,78,36', 0.2 + r() * 0.25);
  for (let i = 0; i < 17 * area * wear; i++) {
    const near = r() < 0.85;
    const side = r() < 0.5;
    const inward = r() ** 2.5 * Math.min(w, h) * 0.3;
    flake(ctx, r, near && !side ? x0 + (r() < 0.5 ? inward : w - inward) : x0 + r() * w, near && side ? y0 + (r() < 0.5 ? inward : h - inward) : y0 + r() * h, 1 + r() ** 4 * 15 * (0.5 + wear), 0.45 + r() * 0.9);
  }
  const deep = Math.min(13, h * 0.1) * (0.6 + wear);
  wornEdge(ctx, r, x0, y0, 1, 0, 0, 1, w, deep);
  wornEdge(ctx, r, x0, y0 + h, 1, 0, 0, -1, w, deep * 1.2);
  wornEdge(ctx, r, x0, y0, 0, 1, 1, 0, h, deep);
  wornEdge(ctx, r, x0 + w, y0, 0, 1, -1, 0, h, deep);
  // The runs: off the top edge's bites, and off a few flakes lower down.
  for (let i = 0; runs && i < (w / 46) * (0.6 + wear); i++) { // none on the trim, where they would lie across a bar like the joints of a cane
    const top = r() < 0.62;
    run(ctx, r, x0 + r() * w, top ? y0 + r() * 6 : y0 + r() * h * 0.6, h * (0.12 + r() ** 1.7 * 0.8), 1.6 + r() ** 2 * 7, lean);
  }
  for (let i = 0; i < 6 * area; i++) { // knocks and scratches
    const a = r() * Math.PI;
    const [x, y, l] = [x0 + r() * w, y0 + r() * h, 6 + r() * 34];
    ctx.strokeStyle = r() < 0.5 ? 'rgba(104,62,36,0.5)' : 'rgba(168,160,140,0.5)';
    ctx.lineWidth = 0.8 + r();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.restore();
}

/** A page painted in `colour`, each of its parts a face of its own (`plate`), over the kit's painted steel. `wear` 0..1 is how much of the coat has gone. */
export function paintPage(r: Random, page: Page, colour: string, wear: number): THREE.CanvasTexture {
  const base = paintedSteelTexture(r, colour, 0, { rusting: false });
  const tex = canvasTexture(page.w, page.h, (ctx, w, h) => {
    for (let x = 0; x < w; x += 256) for (let y = 0; y < h; y += 256) ctx.drawImage(base.image, x, y);
    for (const [name, rect] of Object.entries(page.parts)) plate(ctx, r, rect, wear, LEAN[name] ?? 0);
    plate(ctx, r, page.trim, wear * 0.45, 0, false);
  });
  base.dispose();
  tex.anisotropy = 8;
  return tex;
}

/** Bare steel long gone to rust, one tile 1.2 m square: close mottled browns, scale lifting in flakes, pits, and paler dust. */
export function scaledRust(r: Random): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#573a2b';
    ctx.fillRect(0, 0, w, h);
    const round = (x: number, y: number, draw: (x: number, y: number) => void): void => { // drawn over the tile's edges as well, so it carries on across them
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx > -60 && x + dx < w + 60 && y + dy > -60 && y + dy < h + 60) draw(x + dx, y + dy);
    };
    for (let i = 0; i < 260; i++) {
      const size = 8 + r() * 50;
      const colour = ['126,72,40', '66,42,32', '104,60,38', '142,92,58', '82,58,48'][Math.floor(r() * 5)];
      const alpha = 0.12 + r() * 0.25;
      round(r() * w, r() * h, (x, y) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, size);
        g.addColorStop(0, `rgba(${colour},${alpha})`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
      });
    }
    for (let i = 0; i < 300; i++) { // scale, in uneven patches
      const [x, y, s, long] = [r() * w, r() * h, 1 + r() ** 4 * 13, 0.5 + r() * 1.3];
      ctx.fillStyle = r() < 0.5 ? `rgba(46,30,24,${0.2 + r() * 0.35})` : `rgba(158,100,62,${0.12 + r() * 0.3})`;
      ctx.beginPath();
      for (let k = 0; k < 7; k++) ctx.lineTo(x + Math.cos(k * 0.9) * s * long * (0.35 + r() * 0.9), y + Math.sin(k * 0.9) * s * (0.3 + r() * 0.8));
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = r() < 0.6 ? `rgba(38,26,22,${0.15 + r() * 0.3})` : `rgba(176,126,84,${0.1 + r() * 0.25})`;
      ctx.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
    }
  });
}

/** Black paint and perished rubber, one tile 1 m square: greyed, dusty, with rust flecked through it. */
export function greyedBlack(r: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2b2a27';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const [x, y, s] = [r() * w, r() * h, 8 + r() * 36];
      const g = ctx.createRadialGradient(x, y, 0, x, y, s);
      const colour = r() < 0.6 ? '92,88,78' : '92,56,34';
      g.addColorStop(0, `rgba(${colour},${0.1 + r() * 0.2})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
    }
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(122,70,40,0.4)' : 'rgba(126,122,110,0.25)';
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 1.5);
    }
  });
}

/** A ram's rod left out for years: the chrome gone dull grey, browned in bands and pitted. */
export function dulledRod(r: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#77716a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) {
      const [y, deep] = [r() * h, 2 + r() * 12];
      ctx.fillStyle = `rgba(104,66,42,${0.08 + r() * 0.2})`;
      ctx.fillRect(0, y, w, deep);
    }
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = r() < 0.7 ? `rgba(92,52,32,${0.25 + r() * 0.5})` : `rgba(150,146,138,${0.2 + r() * 0.3})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
    const end = ctx.createLinearGradient(0, 0, 0, h); // worst where it goes into the gland and the eye
    for (const [at, a] of [[0, 0.75], [0.16, 0], [0.84, 0], [1, 0.75]]) end.addColorStop(at, `rgba(88,50,32,${a})`);
    ctx.fillStyle = end;
    ctx.fillRect(0, 0, w, h);
  });
}

/** A lamp's amber lens: moulded in ribs, faded, with years of dirt in them. */
export function ribbedLens(r: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#a36a26';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle = 'rgba(70,40,18,0.16)';
      ctx.fillRect(x, 0, 2, h);
    }
    const rim = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.68); // dirt, thickest round the rim
    rim.addColorStop(0, 'rgba(58,46,32,0.05)');
    rim.addColorStop(1, 'rgba(58,46,32,0.8)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(74,58,38,${0.1 + r() * 0.3})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
  });
}

/** How many different runs `runsPage` has, side by side. */
export const RUNS = 6;

/** Rust run down from a pin, see-through between: `RUNS` of them side by side, no two alike, each a stain round the pin and a few runs that wander off it. */
export function runsPage(r: Random): THREE.CanvasTexture {
  return canvasTexture(RUNS * 96, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < RUNS; i++) {
      const x = (i + 0.5) * 96;
      const g = ctx.createRadialGradient(x, 16, 0, x, 16, 34);
      g.addColorStop(0, 'rgba(104,52,26,0.8)');
      g.addColorStop(1, 'rgba(104,52,26,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 40, 0, 80, 52);
      const n = 3 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) for (const wide of [9, 4]) run(ctx, r, x + (r() - 0.5) * 44, 8 + r() * 12, h * (k ? 0.25 + r() * 0.5 : 0.72 + r() * 0.16), wide * (0.5 + r()), 0);
    }
  });
}

/** How many texels across the crazed glass is: a millimetre each on the windscreen. */
export const CRAZED_PX = 1024;

/**
 * Glass put through and left, on a canvas whose alpha is the glass's: a pale dirty pane, fine cracks out from `hit` ([u, v] 0..1) that bend and fork and
 * thin as they go, the rings that join them, close crazing round the hole, and dirt washed into the foot.
 */
export function crazedGlass(r: Random, hit: readonly [number, number] = [0.42, 0.56]): THREE.CanvasTexture {
  const tex = canvasTexture(CRAZED_PX, CRAZED_PX, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(92,106,104,0.42)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const [x, y, s] = [r() * w, r() * h, 60 + r() * 220];
      const g = ctx.createRadialGradient(x, y, 0, x, y, s);
      g.addColorStop(0, `rgba(146,138,112,${0.04 + r() * 0.1})`);
      g.addColorStop(1, 'rgba(146,138,112,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
    }
    const foot = ctx.createLinearGradient(0, h * 0.6, 0, h);
    foot.addColorStop(0, 'rgba(112,100,74,0)');
    foot.addColorStop(1, 'rgba(112,100,74,0.55)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    const [cx, cy] = [hit[0] * w, (1 - hit[1]) * h];
    const line = (x0: number, y0: number, x1: number, y1: number, wide: number, alpha: number): void => {
      ctx.strokeStyle = `rgba(228,235,232,${alpha})`;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    const crack = (x: number, y: number, a: number, len: number, wide: number, forks: number): void => {
      const n = Math.ceil(len / 16);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        a += (r() - 0.5) * 0.22;
        const [nx, ny] = [x + Math.cos(a) * 16, y + Math.sin(a) * 16];
        line(x, y, nx, ny, Math.max(0.9, wide * (1 - t * 0.7)), 0.95 - 0.4 * t);
        if (forks && r() < 0.09) crack(nx, ny, a + (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.5), len * (1 - t) * 0.6, wide * 0.6, forks - 1);
        [x, y] = [nx, ny];
      }
    };
    const rays = 26;
    const at = Array.from({ length: rays }, (_, i) => ((i + 0.3 + r() * 0.5) / rays) * Math.PI * 2);
    for (const a of at) crack(cx, cy, a, 620 + r() * 560, 2 + r() * 1.5, 2);
    // The rings, each a chord from one ray to the next, some of them missing, closer together near the hole.
    for (let d = 46; d < 620; d *= 1.17 + r() * 0.1) {
      at.forEach((a, i) => {
        if (r() < 0.12 + d / 2400) return;
        const b = at[(i + 1) % rays];
        const [d0, d1] = [d * (0.93 + r() * 0.14), d * (0.93 + r() * 0.14)];
        line(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0, cx + Math.cos(b) * d1, cy + Math.sin(b) * d1, 0.8 + r() * 0.9, 0.8 - d / 1500);
      });
    }
  });
  tex.anisotropy = 8;
  return tex;
}

/**
 * Lays `rect` of `page` over each face of `geo`, seen square on, its edges on the face's edges, so the wear painted along them falls where the steel has
 * one. `turn` is the angle the piece lies at in its side view, as a boom does; a face under a hand's width takes the page's trim strip along its length.
 * `other` is for the faces that look back along -z. Returns a geometry with no index.
 */
export function sheet(geo: THREE.BufferGeometry, page: Page, rect: Rect, { turn = 0, other = rect, ends = rect }: { turn?: number, other?: Rect, ends?: Rect } = {}): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const faces = new Map<string, Array<[number, number, number]>>();
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(b, a).cross(c.clone().sub(a));
    const local = [n.x * cos + n.y * sin, -n.x * sin + n.y * cos, n.z];
    const axis = local.map(Math.abs).reduce((best, v, k, all) => (v > all[best] + 1e-9 ? k : best), 0);
    const key = `${axis}${local[axis] < 0 ? '-' : '+'}`;
    const list = faces.get(key) ?? [];
    faces.set(key, list);
    for (const [k, v] of [[i, a], [i + 1, b], [i + 2, c]] as const) {
      const [x, y] = [v.x * cos + v.y * sin, -v.x * sin + v.y * cos];
      list.push(axis === 2 ? [k, x, y] : axis === 1 ? [k, x, v.z] : [k, v.z, y]);
    }
  }
  const uv = new Float32Array(pos.count * 2);
  for (const [key, list] of faces) {
    const [us, vs] = [list.map((p) => p[1]), list.map((p) => p[2])];
    const [u0, v0] = [Math.min(...us), Math.min(...vs)];
    const [du, dv] = [Math.max(1e-6, Math.max(...us) - u0), Math.max(1e-6, Math.max(...vs) - v0)];
    const thin = Math.min(du, dv) < 0.14;
    const [rx, ry, rw, rh] = thin ? page.trim : key === '2-' ? other : key[0] === '2' ? rect : ends;
    const from = Math.abs(Math.sin((u0 * 3.7 + v0 * 5.3 + list[0][0] + pos.getX(0) * 7.9 + pos.getY(0) * 9.1 + pos.getZ(0) * 4.3) * 43.7)); // where along the trim this one starts, so no two bars are the same picture
    for (const [k, pu, pv] of list) {
      let [s, t] = [(pu - u0) / du, (pv - v0) / dv];
      if (!thin && key[0] === '1' && dv > du !== rh > rw) [s, t] = [t, s]; // a top is laid along its length, as it has no down
      if (thin) {
        if (dv > du) [s, t] = [t, s];
        const share = Math.min(1, Math.max(du, dv) / page.trimM);
        s = s * share + from * (1 - share);
      }
      uv[k * 2] = (rx + 1.5 + s * (rw - 3)) / page.w;
      uv[k * 2 + 1] = 1 - (ry + 1.5 + (1 - t) * (rh - 3)) / page.h;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * The numbers the excavator's old textures took (#556, #1003), taken and dropped, as many as they were for the same streams: `random` is the pit's own,
 * which deals the drums and the dead trees after it, and `wear` the relics' weathering, which the drums' rust is drawn from next.
 */
export function oldPaintDraws(random: Random, wear: Random): void {
  const blots = (n: number, before: number, after: number): void => {
    for (let i = 0; i < n; i++) {
      skipDraws(random, before);
      if (random() >= 0.5) random();
      skipDraws(random, after);
    }
  };
  for (const rust of [0.6, 0.8]) {
    blots(26, 3, 1);
    skipDraws(random, 40 * 4);
    skipDraws(wear, 40 * 4 + 700 * 3 + Math.ceil(28 * rust) * 7 + Math.ceil(34 * rust) * 4);
  }
  blots(90, 3, 0);
  skipDraws(random, 40 * 4 + 6 * 4);
  skipDraws(wear, (9 + Math.floor(wear() * 5)) * 15 + 3 * 17);
}
