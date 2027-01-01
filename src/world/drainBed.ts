// What a road drain is set in, painted (#1759): one sheet with the ring of newer tarmac round it seen from above, with its cracks, silt, moss and washed grit; the
// bottom of its well, with water standing in it; and the leaves, twig and wall the kit's pieces take (kits/ground.ts `buildDrainGrate`). The ring's picture is laid
// with the verge at its foot and the road falling to its right, so the silt is on its left.

import * as THREE from 'three';
import { tinted } from './parts.ts';
import type { Random } from '../core/saveData.ts';

/** px: the sheet, and m: what of the road about the drain the ring's picture covers. */
export const BED_SHEET = { w: 1024, h: 1024 };
export const BED_PICTURE = { minX: -0.85, maxX: 0.95, minZ: -0.44, maxZ: 0.299 };
const M = BED_SHEET.w / (BED_PICTURE.maxX - BED_PICTURE.minX); // px a metre
const RING_HIGH = Math.round((BED_PICTURE.maxZ - BED_PICTURE.minZ) * M);

/** Each picture's corner and size on the sheet, px; the leaves are four side by side. */
const PLACES = { ring: [0, 0, 1024, RING_HIGH], well: [0, 440, 550, 370], leaf: [570, 440, 110, 74], twig: [570, 560, 200, 60], wall: [570, 640, 130, 130], plain: [720, 640, 100, 100] } as const;

/** Lays a geometry's picture (0..1 each way) on one of the sheet's, `i` along for the leaves, and shades it. */
export function bedPiece(geo: THREE.BufferGeometry, name: keyof typeof PLACES, i = 0, shade = 1): THREE.BufferGeometry {
  const [x, y, w, h] = PLACES[name];
  const uv = geo.getAttribute('uv');
  const inset = name === 'ring' || name === 'well' ? 0 : 0.04;
  const into = (v: number): number => inset + Math.min(1, Math.max(0, v)) * (1 - 2 * inset);
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + (i + into(uv.getX(k))) * w) / BED_SHEET.w, 1 - (y + (1 - into(uv.getY(k))) * h) / BED_SHEET.h);
  return tinted(geo, shade);
}

/** Paints the whole sheet. */
export function paintDrainBed(ctx: CanvasRenderingContext2D, w: number, h: number, random: Random): void {
  ctx.clearRect(0, 0, w, h);
  const px = (x: number): number => (x - BED_PICTURE.minX) * M;
  const py = (z: number): number => (z - BED_PICTURE.minZ) * M;
  const pick = (colours: readonly string[]): string => colours[Math.floor(random() * colours.length)];
  /** `n` specks of `colours` about (x, z) m, `rx` by `rz` m, most in the middle. */
  const specks = (n: number, x: number, z: number, rx: number, rz: number, colours: readonly string[], size: number): void => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = pick(colours);
      const s = size * (0.5 + random());
      ctx.fillRect(px(x + (random() + random() - 1) * rx), py(z + (random() + random() - 1) * rz), s, s);
    }
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, RING_HIGH);
  ctx.clip();
  // The patch of newer tarmac, cut by hand so its edge wanders, its fines rolled out past it.
  const edge: Array<[number, number]> = [];
  for (let i = 0; i < 90; i++) {
    const t = i / 90;
    const [x, z] = t < 0.34 ? [-0.52 + (t / 0.34) * 1.04, -0.405] : t < 0.5 ? [0.52, -0.405 + ((t - 0.34) / 0.16) * 0.72] : t < 0.84 ? [0.52 - ((t - 0.5) / 0.34) * 1.04, 0.315] : [-0.52, 0.315 - ((t - 0.84) / 0.16) * 0.72];
    edge.push([x + (random() - 0.5) * 0.026, z + (random() - 0.5) * 0.022]);
  }
  const outline = (): void => {
    ctx.beginPath();
    edge.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](px(x), py(z)));
    ctx.closePath();
  };
  ctx.fillStyle = '#47474a';
  outline();
  ctx.fill();
  ctx.save();
  outline();
  ctx.clip();
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = pick(['#38383b', '#55555a', '#616166', '#2e2e31', '#6f6d68']);
    const s = 1 + random() * 2.6;
    ctx.fillRect(random() * w, random() * RING_HIGH, s, s);
  }
  // Sealed with bitumen along its joint, cracked since, and across from the iron's corners.
  ctx.strokeStyle = '#1c1c1e';
  ctx.lineWidth = 3.4;
  outline();
  ctx.stroke();
  const crack = (points: ReadonlyArray<readonly [number, number]>, thick: number): void => {
    for (const [colour, more] of [['#58564f', 2.4], ['#0f0f10', 0]] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = thick + more;
      ctx.beginPath();
      points.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](px(x), py(z)));
      ctx.stroke();
    }
  };
  const jag = (a: readonly [number, number], b: readonly [number, number], n = 6): Array<[number, number]> =>
    Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n + (i % n ? (random() - 0.5) * 0.03 : 0), a[1] + ((b[1] - a[1]) * i) / n + (i % n ? (random() - 0.5) * 0.03 : 0)]);
  crack(jag([-0.35, -0.25], [-0.5, -0.4]), 3);
  crack(jag([0.35, -0.25], [0.52, -0.36]), 3);
  crack(jag([0.1, -0.25], [0.04, -0.41]), 2.4);
  crack(jag([-0.4, -0.32], [0.3, -0.325], 12), 2);
  crack(jag([0.43, -0.34], [0.44, 0.2], 9), 2.2);
  ctx.restore();
  // Silt washed up against it from uphill, and along its foot by the verge.
  const mud = ['#6a5942', '#5c4c37', '#7b6a50', '#4e4030'];
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = pick(mud);
    ctx.beginPath();
    ctx.ellipse(px(-0.44 + (random() + random() - 1) * 0.14), py(0.06 + (random() + random() - 1) * 0.26), 8 + random() * 26, 6 + random() * 15, random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  specks(7500, -0.47, 0.06, 0.32, 0.34, [...mud, ...mud, '#7d705a', '#8b8069'], 2.4);
  specks(2200, 0, 0.275, 0.5, 0.03, mud, 3);
  // And the grit that went past it, fanned out down the road.
  for (let i = 0; i < 6500; i++) {
    const t = random() ** 1.3;
    ctx.fillStyle = pick(['#7f7a70', '#67635b', '#918b7e', '#726a5b', '#5b5446']);
    const s = 0.9 + random() * 2;
    ctx.fillRect(px(0.36 + t * 0.55), py(0.07 + (random() + random() - 1) * (0.12 + t * 0.2)), s, s);
  }
  // Moss in the iron's corners.
  for (const [x, z] of [[-0.365, -0.265], [0.365, -0.265], [-0.36, 0.262], [0.365, 0.262]]) specks(700, x, z, 0.06, 0.04, ['#3f4d20', '#4d5d28', '#34401b', '#5f6f35'], 2.6);
  ctx.restore();

  // The bottom of the well: black silt with water lying in the middle of it, the sky in that.
  const [fx, fy, fw, fh] = PLACES.well;
  ctx.fillStyle = '#17140f';
  ctx.fillRect(fx, fy, fw, fh);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = pick(['#241f17', '#100e0b', '#2f281d', '#3a3226']);
    ctx.fillRect(fx + random() * (fw - 6), fy + random() * (fh - 6), 2 + random() * 4, 2 + random() * 4);
  }
  const pool = (grow: number, colour: string): void => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const k = grow * (1 + Math.sin(a * 3 + 1) * 0.1 + Math.sin(a * 5) * 0.06);
      ctx[i ? 'lineTo' : 'moveTo'](fx + fw * (0.55 + Math.cos(a) * 0.32 * k), fy + fh * (0.5 + Math.sin(a) * 0.34 * k));
    }
    ctx.fill();
  };
  pool(1.06, '#0a0b0b');
  pool(1, '#171b1d');
  pool(0.72, '#2a3134');
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = pick(['#57534a', '#45413a', '#6b665b']);
    ctx.fillRect(fx + random() * (fw - 8), fy + random() * (fh - 8), 3 + random() * 4, 3 + random() * 4);
  }

  // Four dead leaves, side by side, each from its stalk at the left.
  const [lx, ly, lw, lh] = PLACES.leaf;
  ['#8a5a2b', '#a2752f', '#6e4526', '#94653a'].forEach((colour, k) => {
    const [x0, mid] = [lx + k * lw, ly + lh / 2];
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x0 + 16, mid);
    for (let i = 0; i <= 12; i++) ctx.lineTo(x0 + 16 + i * 7, mid - Math.sin((i / 12) * Math.PI) * lh * (0.4 - (i % 2) * 0.05));
    for (let i = 12; i >= 0; i--) ctx.lineTo(x0 + 16 + i * 7, mid + Math.sin((i / 12) * Math.PI) * lh * (0.38 - (i % 2) * 0.05));
    ctx.fill();
    ctx.strokeStyle = 'rgba(48,28,12,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 6, mid);
    ctx.lineTo(x0 + 96, mid);
    for (let i = 1; i < 5; i++) {
      ctx.moveTo(x0 + 18 + i * 14, mid);
      ctx.lineTo(x0 + 28 + i * 14, mid - lh * 0.24);
      ctx.moveTo(x0 + 18 + i * 14, mid);
      ctx.lineTo(x0 + 28 + i * 14, mid + lh * 0.24);
    }
    ctx.stroke();
  });
  for (const [name, base, over] of [['twig', '#4f4030', ['#3a2e22', '#6b5a45', '#5c4b39']], ['wall', '#1d1a16', ['#120f0c', '#2b261f', '#35301f']]] as const) {
    const [x, y, bw, bh] = PLACES[name];
    ctx.fillStyle = base;
    ctx.fillRect(x, y, bw, bh);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = pick(over);
      ctx.fillRect(x + random() * (bw - 12), y + random() * (bh - 4), 4 + random() * 8, 1 + random() * 2);
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(...PLACES.plain);
}
