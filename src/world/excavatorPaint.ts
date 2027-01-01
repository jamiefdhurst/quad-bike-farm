// The Old Pit's excavator's paint (#1592): its two pages of worn steel, made by the worn steel kit (kits/wornSteel.ts), and what only it has, its rams'
// dulled rods, its lamps' lenses and its crazed windscreen.
// After the yellow loader left at Bast House (Geograph 381189) and a digger left in a yard (Wikimedia Commons, "Still life with abandoned excavator").

import * as THREE from 'three';
import { canvasTexture } from './outbuildingProps.ts';
import type { Page } from './kits/wornSteel.ts';

type Random = () => number;

/** The yellow's page, about 480 px to the metre. */
export const YELLOW: Page = {
  w: 2048, h: 1024, trim: [0, 912, 2048, 112], trimM: 4,
  parts: {
    boomL: [0, 0, 1180, 256], boomR: [0, 256, 1180, 256], footL: [1180, 0, 868, 256], footR: [1180, 256, 868, 256], hoodL: [0, 512, 520, 400], hoodR: [520, 512, 520, 400],
    skirt: [1040, 512, 680, 250], top: [1040, 762, 680, 150], small: [1720, 512, 328, 250], door: [1720, 762, 328, 150],
  },
  lean: { boomL: 0.3, boomR: 0.3, footL: 0.95, footR: 0.95 },
};

/** The page of the parts that kept less of their paint, the counterweight, the stick and the tanks, about 410 px to the metre. */
export const WORN: Page = {
  w: 1024, h: 1024, trim: [760, 940, 264, 84], trimM: 1,
  parts: { back: [0, 0, 1024, 440], stickL: [0, 440, 1024, 180], stickR: [0, 620, 1024, 180], tank: [0, 800, 480, 224], side: [480, 800, 280, 224], small: [760, 800, 264, 140] },
  lean: { stickL: -1.15, stickR: -1.15 },
};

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
