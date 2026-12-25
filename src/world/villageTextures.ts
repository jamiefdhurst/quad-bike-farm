// The village's canvas textures (world/villageProps.ts): brick and clay tiles for the houses, paving and the car park's painted bays, signwriting for
// the fascias and hanging signs, the road signs, the pumps' faces and price board, the shop's shelves and awning, the garage's roller door. All drawn
// in code; nothing is a real maker's or shop's name.

import { canvasTexture } from './outbuildingProps.ts';
import { segText } from '../vehicle/dashParts.ts';
import type { CanvasTexture } from 'three';
import { sampleRandom, texturePanel, type Kit } from './kits/catalogue.ts';

type Texture = CanvasTexture<HTMLCanvasElement>;
type Ctx = CanvasRenderingContext2D;

import { carParkBays, type Bay } from './villagePlaces.ts';
export type { Bay };

const grain = (ctx: Ctx, w: number, h: number, random: () => number, n: number, alpha = 0.08): void => {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${alpha * (0.4 + random())})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
  }
};

/** Red-brown brick in stretcher bond, one tile being 1 m square (13 courses): each brick a little different, pale mortar, the odd dark header. */
export function brickTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#b8b0a0';
    ctx.fillRect(0, 0, w, h);
    const rows = 13;
    const rh = h / rows;
    const bw = w / 5; // a whole number of bricks across, so the tile joins its neighbour with no seam
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * bw * 0.5;
      for (let c = -1; c < 6; c++) {
        const t = random();
        const base = t < 0.12 ? [92, 52, 42] : t < 0.4 ? [150, 78, 56] : [168, 88, 62];
        const j = (random() - 0.5) * 22;
        ctx.fillStyle = `rgb(${base[0] + j},${base[1] + j * 0.6},${base[2] + j * 0.5})`;
        ctx.fillRect(c * bw + off + 1, r * rh + 1, bw - 2, rh - 2);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(c * bw + off + 1, r * rh + rh - 2, bw - 2, 1.5);
      }
    }
    grain(ctx, w, h, random, 500, 0.1);
  });
}

/** Clay roof tiles, one tile being 1 m: rows of overlapping tiles, orange to brown, with moss in the lower courses and a few darker. */
export function clayTileTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#4a2a1c';
    ctx.fillRect(0, 0, w, h);
    const rows = 14;
    const rh = h / rows;
    const tw = w / 10;
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c < 11; c++) {
        const t = random();
        const base = t < 0.15 ? [118, 66, 46] : t < 0.35 ? [170, 92, 58] : [190, 104, 64];
        const j = (random() - 0.5) * 26;
        ctx.fillStyle = `rgb(${base[0] + j},${base[1] + j * 0.6},${base[2] + j * 0.4})`;
        ctx.fillRect(c * tw + (r % 2) * tw * 0.5 + 1, r * rh + 1, tw - 2, rh - 1);
        if (random() < 0.12) {
          ctx.fillStyle = 'rgba(86,110,50,0.4)'; // moss
          ctx.fillRect(c * tw + (r % 2) * tw * 0.5 + 1, r * rh + 1, tw - 2, rh * 0.6);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, r * rh + rh - 2, w, 2);
    }
  });
}

/** Water reed thatch, one tile being 1 m: long straw laid in bands, golden fresh and silvered and mossy lower down, with the ragged courses of a spar coat. */
export function thatchTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#6e5a34';
    ctx.fillRect(0, 0, w, h);
    const rows = 16;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const tone = 0.7 + 0.3 * Math.abs(Math.sin(r * 0.9));
      for (let i = 0; i < 260; i++) {
        const x = random() * w;
        const len = rh * (1.2 + random() * 1.6);
        const j = (random() - 0.5) * 40;
        ctx.strokeStyle = `rgba(${150 * tone + j},${120 * tone + j * 0.8},${70 * tone + j * 0.4},0.8)`;
        ctx.lineWidth = 1 + random() * 1.4;
        ctx.beginPath();
        ctx.moveTo(x, r * rh);
        ctx.lineTo(x + (random() - 0.5) * 4, r * rh + len);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30,20,8,0.28)'; // the shadow under each course's butts
      ctx.fillRect(0, r * rh + rh - 2, w, 2);
      if (random() < 0.3) {
        ctx.fillStyle = 'rgba(86,110,50,0.3)'; // moss
        ctx.fillRect(random() * w, r * rh, 30 + random() * 50, rh * 0.8);
      }
    }
    grain(ctx, w, h, random, 400, 0.08);
  });
}

/** Paving slabs 0.6 m square, one tile 1.2 m: pale grey, joints, grit, the odd stain. */
export function pavingTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#8f8d86';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const s = 150 + random() * 26;
        ctx.fillStyle = `rgb(${s},${s - 2},${s - 8})`;
        ctx.fillRect(i * 128 + 3, j * 128 + 3, 122, 122);
      }
    }
    grain(ctx, w, h, random, 900, 0.12);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = `rgba(40,36,30,${0.06 + random() * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 6 + random() * 14, 4 + random() * 8, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// The car park's bays are numbers the placement list reads too, so they live in villagePlaces.ts (#1228).
export { BAY, carParkBays } from './villagePlaces.ts';

/** The international wheelchair symbol in white, facing right, about `s` tall at (cx, cy): head, leaning body with an arm, seat and lower leg, and the wheel's open arc. */
function wheelchairSymbol(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.fillStyle = '#f4f4f0';
  ctx.strokeStyle = '#f4f4f0';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(cx - 0.08 * s, cy - 0.4 * s, 0.085 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.1 * s;
  ctx.beginPath();
  ctx.moveTo(cx - 0.08 * s, cy - 0.26 * s); // the back
  ctx.lineTo(cx - 0.08 * s, cy + 0.06 * s);
  ctx.lineTo(cx + 0.2 * s, cy + 0.06 * s); // the seat
  ctx.lineTo(cx + 0.3 * s, cy + 0.38 * s); // the lower leg
  ctx.stroke();
  ctx.lineWidth = 0.07 * s;
  ctx.beginPath();
  ctx.moveTo(cx - 0.08 * s, cy - 0.14 * s); // the arm
  ctx.lineTo(cx + 0.22 * s, cy - 0.14 * s);
  ctx.stroke();
  ctx.lineWidth = 0.09 * s;
  ctx.beginPath();
  ctx.arc(cx - 0.1 * s, cy + 0.2 * s, 0.3 * s, -0.35 * Math.PI, 0.9 * Math.PI); // the wheel, open at the front
  ctx.stroke();
}

/** An arrow pointing up the canvas from its tail at (cx, cy) by `len`, `wid` wide at its head: a shaft and a triangular head, white road paint. */
function paintArrow(ctx: Ctx, cx: number, cy: number, len: number, wid: number, up: boolean): void {
  const dir = up ? -1 : 1;
  ctx.fillStyle = 'rgba(238,238,228,0.82)';
  const shaft = len * 0.62;
  ctx.fillRect(cx - wid * 0.14, up ? cy - shaft : cy, wid * 0.28, shaft);
  ctx.beginPath();
  ctx.moveTo(cx - wid / 2, cy + dir * shaft);
  ctx.lineTo(cx + wid / 2, cy + dir * shaft);
  ctx.lineTo(cx, cy + dir * len);
  ctx.closePath();
  ctx.fill();
}

/**
 * The pub's car park from above, one texture over the whole rectangle (`wm` by `hm` metres, north at the top): worn tarmac, the bays of `carParkBays` marked in white
 * (2.4 by 4.8 m, the disabled bay 3.6 m wide, painted blue with the wheelchair symbol upright for the aisle), a give-way bar across the way in with an arrow in on the
 * left and an arrow out on the right, as traffic keeping left meets them.
 */
export function carParkTexture(random: () => number, wm: number, hm: number, entry?: readonly number[]): Texture {
  const ppm = 24;
  return canvasTexture(Math.round(wm * ppm), Math.round(hm * ppm), (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#3f4042';
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, random, 5000, 0.14);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(20,18,14,${0.06 + random() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 6 + random() * 26, 5 + random() * 18, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const bays = carParkBays(wm, hm, entry);
    for (const b of bays.filter((p) => p.disabled)) {
      ctx.fillStyle = 'rgba(28,78,170,0.85)';
      ctx.fillRect(b.x * ppm, b.z * ppm, b.w * ppm, b.d * ppm);
      wheelchairSymbol(ctx, (b.x + b.w / 2) * ppm, (b.z + b.d * 0.5) * ppm, 2.2 * ppm);
    }
    ctx.strokeStyle = 'rgba(235,235,225,0.85)';
    ctx.lineWidth = 3;
    for (const row of ['north', 'south']) {
      const rb = bays.filter((p) => p.row === row);
      ctx.beginPath();
      for (const b of rb) {
        ctx.moveTo(b.x * ppm, b.z * ppm);
        ctx.lineTo(b.x * ppm, (b.z + b.d) * ppm);
        ctx.moveTo((b.x + b.w) * ppm, b.z * ppm);
        ctx.lineTo((b.x + b.w) * ppm, (b.z + b.d) * ppm);
      }
      // The bays' back line (at the hedge for the north row, the road's side for the south row is open) and their mouths.
      const first = rb[0];
      const last = rb[rb.length - 1];
      if (row === 'north' && first) {
        ctx.moveTo(first.x * ppm, (first.z + first.d) * ppm);
        ctx.lineTo((last.x + last.w) * ppm, (first.z + first.d) * ppm);
      }
      ctx.stroke();
    }
    // The way in: a give-way bar across the mouth, an arrow in (up) on its left and one out (down) on its right, as keeping left puts them.
    const [e0, e1] = entry ?? [wm / 2 - 4.5, wm / 2 + 4.5];
    const mid = ((e0 + e1) / 2) * ppm;
    const gy = h - 6.5 * ppm;
    ctx.fillStyle = 'rgba(238,238,228,0.82)';
    for (let k = 0; k < 7; k++) ctx.fillRect(mid + (0.1 + k * 0.62) * ppm - 0.04 * ppm, gy, 0.32 * ppm, 0.22 * ppm); // the broken give-way bar, right-hand half out
    paintArrow(ctx, mid - 2.0 * ppm, gy + 3.2 * ppm, 3.0 * ppm, 1.0 * ppm, true);
    paintArrow(ctx, mid + 2.0 * ppm, gy - 3.0 * ppm, 3.0 * ppm, 1.0 * ppm, false);
    ctx.strokeStyle = 'rgba(235,235,225,0.7)';
    ctx.lineWidth = 3;
    ctx.setLineDash([0.6 * ppm, 0.9 * ppm]);
    ctx.beginPath();
    ctx.moveTo(mid, gy - 4 * ppm);
    ctx.lineTo(mid, h - 0.3 * ppm);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

/** A hedge or clipped box: dense leaves in greens, one tile 1 m. */
export function hedgeTexture(random: () => number): Texture {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#2f4a22';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const g = 70 + random() * 70;
      ctx.fillStyle = `rgba(${30 + random() * 40},${g},${24 + random() * 24},0.8)`;
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 1.5 + random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

const rounded = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/**
 * A painted fascia board, one texture over the whole board: `text` in signwriter's gold or cream on `bg`, a thin border, `sub` smaller beneath
 * (or beside it) and a rule. Shadowed letters, a little weathering.
 */
export function fasciaTexture(
  random: () => number,
  { text, sub = null, bg = '#1f3d2b', fg = '#e8d9a0', accent = '#b8923a', width = 1024, height = 160, font = 'bold 92px Georgia, serif' }: {
    text: string, sub?: string | null, bg?: string, fg?: string, accent?: string, width?: number, height?: number, font?: string,
  },
): Texture {
  return canvasTexture(width, height, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${0.02 + random() * 0.04})`;
      ctx.fillRect(random() * w, 0, 1 + random() * 3, h);
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font;
    const y = sub ? h * 0.42 : h / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(text, w / 2 + 4, y + 4);
    ctx.fillStyle = fg;
    ctx.fillText(text, w / 2, y);
    if (sub) {
      ctx.font = 'bold 38px Georgia, serif';
      ctx.fillStyle = accent;
      ctx.fillText(sub, w / 2, h * 0.8);
    }
    grain(ctx, w, h, random, 400, 0.1);
  });
}

/** The pub's hanging sign, one painted board (2:3 portrait, the same both sides): a plough and harrow on a field under a evening sky, the name on a scroll. */
export function pubSignTexture(random: () => number, name = 'The Plough & Harrow'): Texture {
  return canvasTexture(384, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#2f4f78');
    sky.addColorStop(0.7, '#e9a65c');
    sky.addColorStop(1, '#f2cf8a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8c47a'; // the low sun
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.5, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c5f3a'; // far hills
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    ctx.bezierCurveTo(w * 0.2, h * 0.46, w * 0.4, h * 0.6, w * 0.6, h * 0.52);
    ctx.bezierCurveTo(w * 0.8, h * 0.46, w * 0.9, h * 0.56, w, h * 0.54);
    ctx.lineTo(w, h * 0.7);
    ctx.lineTo(0, h * 0.7);
    ctx.fill();
    const field = ctx.createLinearGradient(0, h * 0.58, 0, h);
    field.addColorStop(0, '#6b4a2c');
    field.addColorStop(1, '#3a2616');
    ctx.fillStyle = field;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.strokeStyle = 'rgba(20,12,6,0.5)'; // furrows running to the horizon
    ctx.lineWidth = 3;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 8, h * 0.62);
      ctx.lineTo(w / 2 + i * 62, h);
      ctx.stroke();
    }
    // The plough: a beam, a handle, a coulter and a share, dark against the sky.
    ctx.strokeStyle = '#1b1612';
    ctx.fillStyle = '#1b1612';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.62);
    ctx.lineTo(w * 0.5, h * 0.55);
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.55);
    ctx.lineTo(w * 0.62, h * 0.43);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.4, h * 0.565);
    ctx.lineTo(w * 0.44, h * 0.66);
    ctx.lineTo(w * 0.56, h * 0.66);
    ctx.lineTo(w * 0.5, h * 0.57);
    ctx.fill();
    ctx.beginPath(); // the wheel
    ctx.lineWidth = 5;
    ctx.arc(w * 0.26, h * 0.65, 17, 0, Math.PI * 2);
    ctx.stroke();
    // The harrow beside it: a frame of crossed bars with tines.
    ctx.lineWidth = 5;
    ctx.strokeRect(w * 0.64, h * 0.64, w * 0.26, h * 0.1);
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.64 + i * w * 0.052, h * 0.64);
      ctx.lineTo(w * 0.64 + i * w * 0.052, h * 0.745);
      ctx.stroke();
    }
    // The name on a scroll.
    ctx.fillStyle = '#efe0b0';
    rounded(ctx, 22, 28, w - 44, 92, 14);
    ctx.fill();
    ctx.strokeStyle = '#6b4a22';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#2a1a0c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = name.toUpperCase().split(' & ');
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(`${words[0]} &`, w / 2, 62);
    ctx.fillText(words[1] ?? '', w / 2, 100);
    ctx.fillStyle = '#efe0b0';
    ctx.font = 'italic 28px Georgia, serif';
    ctx.fillText('Ales & Good Food', w / 2, h - 52);
    ctx.font = '20px Georgia, serif';
    ctx.fillText('Est. 1743', w / 2, h - 24);
    ctx.strokeStyle = '#c8a24a';
    ctx.lineWidth = 8;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    grain(ctx, w, h, random, 700, 0.1);
  });
}

/** The village's entrance sign: a painted board with the name, a sheaf of wheat and "Please drive carefully", one texture over the board (3:2). */
export function villageSignTexture(random: () => number, name = 'Nether Thornby'): Texture {
  return canvasTexture(768, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#f0ead6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f3d2b';
    rounded(ctx, 18, 18, w - 36, h - 36, 24);
    ctx.fill();
    ctx.strokeStyle = '#d6b24c';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#efe3b4';
    let size = 70;
    do ctx.font = `bold ${size--}px Georgia, serif`; while (ctx.measureText(name.toUpperCase()).width > w - 150 && size > 30); // fitted inside the border with room each side
    ctx.fillText(name.toUpperCase(), w / 2, 130);
    ctx.strokeStyle = '#d6b24c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(90, 190);
    ctx.lineTo(w - 90, 190);
    ctx.stroke();
    // A sheaf of wheat: a bound bundle of ears fanned out.
    ctx.strokeStyle = '#d6b24c';
    ctx.fillStyle = '#d6b24c';
    ctx.lineWidth = 4;
    for (let k = -4; k <= 4; k++) {
      ctx.beginPath();
      ctx.moveTo(w / 2, 400);
      ctx.quadraticCurveTo(w / 2 + k * 14, 330, w / 2 + k * 30, 250);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w / 2 + k * 30, 242, 6, 15, k * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 36, 352);
    ctx.lineTo(w / 2 + 36, 352);
    ctx.stroke();
    ctx.fillStyle = '#efe3b4';
    ctx.font = 'italic 34px Georgia, serif';
    ctx.fillText('Please drive carefully', w / 2, 448);
    ctx.font = '22px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Parish of', 66, 232);
    ctx.fillText('Thornby', 66, 258);
    ctx.textAlign = 'right';
    ctx.fillText('Best Kept', w - 66, 232);
    ctx.fillText('Village', w - 66, 258);
    grain(ctx, w, h, random, 800, 0.08);
  });
}

/** A round speed limit sign, red ring, white face, black number. */
export function limitSignTexture(mph: number | string = 20): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#9a9ea0'; // the back, showing round the edge if the face is a little small
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c4171d';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 106, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 110px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(mph), w / 2, h / 2 + 6);
  });
}

/** A "road closed" board: red and white diagonal bars either side of the words. */
export function roadClosedTexture(): Texture {
  return canvasTexture(512, 192, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#f2f2ee';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c4171d';
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    for (let x = -h; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 32, h);
      ctx.lineTo(x + 32 + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#f2f2ee';
    ctx.fillRect(40, 40, w - 80, h - 80);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 54px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ROAD CLOSED', w / 2, h / 2 - 12);
    ctx.font = '26px Arial, Helvetica, sans-serif';
    ctx.fillText('Flooding ahead', w / 2, h / 2 + 34);
  });
}

const LED_RED = { on: '#ff3b2a', ghost: '#3a0f0c' };
const LED_GREEN = { on: '#6dff7d', ghost: '#0e3a16' };

/** A dark display window at (x, y) `w` by `h` with seven-segment `text` in it, right-aligned, the unlit segments faintly showing (as the quads' dashes do). */
function ledWindow(ctx: Ctx, text: string, x: number, y: number, w: number, h: number, { on, ghost }: { on: string, ghost: string }): void {
  ctx.fillStyle = '#080a0c';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#7d7f7c';
  ctx.lineWidth = 5;
  ctx.strokeRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  const dh = h - 24;
  segText(ctx, text, x + w - 14, y + 12, dh, on, ghost);
}

/**
 * A petrol pump's face (2:3): the grade in a coloured band, then three dark windows of seven-segment digits (the money and the litres in red, the
 * price in pence a litre in green) with a short caption to the left of each, and the pay-inside plate under them.
 */
export function pumpFaceTexture(grade: string, band: string, price: string): Texture {
  return canvasTexture(384, 576, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e8e8e2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, 110);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(grade, w / 2, 56);
    const row = (y: number, label: string, text: string, colour: { on: string, ghost: string }): void => {
      ledWindow(ctx, text, 112, y, 252, 92, colour);
      ctx.fillStyle = '#2a2a2a';
      ctx.textAlign = 'left';
      ctx.font = 'bold 21px Arial, Helvetica, sans-serif';
      ctx.fillText(label, 14, y + 46);
    };
    row(132, '£', '  0.00', LED_RED);
    row(240, 'LITRES', '  0.00', LED_RED);
    row(348, 'PENCE/L', `${Math.round(parseFloat(price) * 100)}.9`, LED_GREEN);
    ctx.fillStyle = '#9a9a92';
    ctx.fillRect(24, 468, w - 48, 52);
    ctx.fillStyle = '#222';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
    ctx.fillText('LIFT NOZZLE · PAY INSIDE', w / 2, 494);
  });
}

/** A pump's side panel (about 1:3.2): white enamel with a stripe in the grade's colour, a vent grille, a hazard plate and a small name. */
export function pumpSideTexture(random: () => number, band: string): Texture {
  return canvasTexture(128, 416, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e4e4de';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = band;
    ctx.fillRect(0, 30, w, 22);
    ctx.fillStyle = '#c8c8c0';
    ctx.fillRect(10, 74, w - 20, 120);
    ctx.fillStyle = '#6a6a64';
    for (let y = 82; y < 190; y += 9) ctx.fillRect(16, y, w - 32, 4); // the louvres
    ctx.fillStyle = '#e8c23a';
    ctx.fillRect(14, 230, w - 28, 54);
    ctx.fillStyle = '#16161a';
    ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NO SMOKING', w / 2, 247);
    ctx.fillText('ENGINE OFF', w / 2, 266);
    ctx.fillStyle = '#3a3d40';
    ctx.font = 'bold 17px Arial, Helvetica, sans-serif';
    ctx.fillText('HOLLIS', w / 2, 330);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, h - 70, w, 70); // the dirt that splashes up
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(60,50,40,${0.04 + random() * 0.06})`;
      ctx.fillRect(random() * w, h - 90 + random() * 90, 2 + random() * 6, 2 + random() * 12);
    }
  });
}

/** The strip across the pump's head (about 4:1): the name on the grade's colour. */
export function pumpHeaderTexture(band: string): Texture {
  return canvasTexture(256, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#f2f2ec';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, 22, h);
    ctx.fillRect(w - 22, 0, 22, h);
    ctx.fillStyle = '#1b2a44';
    ctx.font = 'bold 40px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOLLIS', w / 2, h / 2 + 2);
  });
}

/** A yellow post, painted and scuffed, with a black band and a white reflector strip near the top. One tile wraps round once. */
export function bollardTexture(random: () => number): Texture {
  return canvasTexture(64, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e0b92c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#17171a';
    ctx.fillRect(0, h * 0.18, w, h * 0.1);
    ctx.fillStyle = '#e9e9e2';
    ctx.fillRect(0, h * 0.3, w, h * 0.08);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '40,30,10' : '255,240,180'},${0.05 + random() * 0.15})`;
      ctx.fillRect(random() * w, h * 0.4 + random() * h * 0.6, 1 + random() * 4, 1 + random() * 9);
    }
    const g = ctx.createLinearGradient(0, h * 0.7, 0, h);
    g.addColorStop(0, 'rgba(50,40,30,0)');
    g.addColorStop(1, 'rgba(50,40,30,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
  });
}

/** A packet off the parts rack (4:3 or so): the colour of the part, a white label with its name, and a simple picture of it. */
export function partPacketTexture(label: string, colour: string, kind: string): Texture {
  return canvasTexture(256, 192, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = '#f4f1e6';
    ctx.fillRect(14, 26, w - 28, 46);
    ctx.fillStyle = '#16161a';
    ctx.font = 'bold 30px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, 50);
    ctx.fillStyle = '#f4f1e6';
    ctx.strokeStyle = '#f4f1e6';
    ctx.lineWidth = 8;
    const cx = w / 2;
    const cy = 128;
    if (kind === 'plug') {
      ctx.fillRect(cx - 9, cy - 38, 18, 30);
      ctx.fillRect(cx - 20, cy - 8, 40, 14);
      ctx.fillRect(cx - 7, cy + 6, 14, 28);
      ctx.fillRect(cx - 1.5, cy + 34, 3, 12);
    } else if (kind === 'tube') {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 48, 32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(cx - 5, cy - 46, 10, 16);
    } else {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      for (let x = cx - 62; x <= cx + 62; x += 10) {
        ctx.beginPath();
        ctx.moveTo(x, cy - 27 * Math.sqrt(Math.max(0, 1 - ((x - cx) / 70) ** 2)) - 4);
        ctx.lineTo(x, cy - 27 * Math.sqrt(Math.max(0, 1 - ((x - cx) / 70) ** 2)) + 4);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
}

/** The garage's price board on its post: the name, the grades and today's prices in £ a litre. */
export function priceBoardTexture(random: () => number, name: string, rows: ReadonlyArray<{ label: string, price: string, band: string }>): Texture {
  return canvasTexture(256, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#1b2a44';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8c23a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e8c23a';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText(name.split(' ')[0].toUpperCase(), w / 2, 56);
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(name.split(' ').slice(1).join(' ').toUpperCase(), w / 2, 100);
    rows.forEach((r, i) => {
      const y = 170 + i * 110;
      ctx.fillStyle = r.band;
      ctx.fillRect(22, y - 38, w - 44, 28);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px Arial, Helvetica, sans-serif';
      ctx.fillText(r.label, w / 2, y - 24);
      ledWindow(ctx, `${Math.round(parseFloat(r.price) * 100)}.9`, 22, y - 8, w - 44, 70, LED_GREEN);
    });
    ctx.fillStyle = '#cfd6e2';
    ctx.font = '22px Arial, Helvetica, sans-serif';
    ctx.fillText('PENCE PER LITRE', w / 2, h - 36);
    grain(ctx, w, h, random, 300, 0.08);
  });
}

/** A striped shop awning: cream and green bands running down the slope, with the scalloped valance in the bottom fifth. */
export function awningTexture(): Texture {
  return canvasTexture(256, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const bands = 8;
    const bw = w / bands;
    const slope = h * 0.8;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 ? '#f1ead2' : '#2c6b45';
      ctx.fillRect(i * bw, 0, bw, h);
    }
    ctx.clearRect(0, slope, w, h - slope);
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 ? '#f1ead2' : '#2c6b45';
      ctx.beginPath();
      ctx.moveTo(i * bw, slope - 1);
      ctx.lineTo((i + 1) * bw, slope - 1);
      ctx.lineTo((i + 1) * bw, slope + 10);
      ctx.arc(i * bw + bw / 2, slope + 10, bw / 2, 0, Math.PI);
      ctx.fill();
    }
  });
}

/** The shop's stock seen through its window and open door: shelves of tins, boxes and bottles in a few colours. Drawn once, lit or not. */
export function shopInteriorTexture(random: () => number, lit = false): Texture {
  return canvasTexture(512, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = lit ? '#f4e6b8' : '#2a2a28';
    ctx.fillRect(0, 0, w, h);
    const cols = ['#b4282b', '#2f6a9a', '#e0b13a', '#3f8a52', '#d8d4c4', '#7a4a9a', '#e0762c'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const y = 20 + shelf * 58;
      for (let x = 6; x < w - 14; ) {
        const bw = 12 + random() * 20;
        const bh = 22 + random() * 24;
        ctx.fillStyle = cols[Math.floor(random() * cols.length)];
        ctx.globalAlpha = lit ? 0.95 : 0.45;
        ctx.fillRect(x, y + 40 - bh, bw, bh);
        ctx.globalAlpha = 1;
        x += bw + 2;
      }
      ctx.fillStyle = lit ? '#8a6a3a' : '#171512';
      ctx.fillRect(0, y + 40, w, 6);
    }
  });
}

/** An A-board's chalk: the lines on a dark board, in a hand. */
export function chalkBoardTexture(random: () => number, lines: readonly string[]): Texture {
  return canvasTexture(256, 384, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#26302c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 20; i++) ctx.fillRect(random() * w, random() * h, 40 + random() * 80, 8 + random() * 14);
    ctx.fillStyle = '#efeadb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => {
      ctx.font = `${i === 0 ? 'bold 46px' : '34px'} "Comic Sans MS", "Chalkboard SE", cursive`;
      ctx.fillText(l, w / 2, 70 + i * (h - 110) / Math.max(1, lines.length));
    });
  });
}

/** The garage's workshop door, one tile being the whole door: grey horizontal slats, a window strip, dents, grime at the foot. */
export function rollerDoorTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#9ba0a2';
    ctx.fillRect(0, 0, w, h);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n;
      const s = 150 + random() * 20;
      ctx.fillStyle = `rgb(${s},${s + 3},${s + 6})`;
      ctx.fillRect(0, y + 1, w, h / n - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, y + h / n - 2, w, 2);
    }
    ctx.fillStyle = '#20282e';
    for (let i = 0; i < 4; i++) ctx.fillRect(30 + i * 52, h / n * 2 + 1, 44, h / n - 2); // the windows
    const g = ctx.createLinearGradient(0, h * 0.7, 0, h);
    g.addColorStop(0, 'rgba(30,24,18,0)');
    g.addColorStop(1, 'rgba(30,24,18,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
    grain(ctx, w, h, random, 500, 0.1);
  });
}

/** A telephone box's glazing: eight panes a side behind red bars (one texture is one face). */
export function phoneGlassTexture(lit = false): Texture {
  return canvasTexture(128, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = lit ? '#f4e2a8' : '#25323a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b4141b';
    const bar = 6;
    for (let i = 0; i <= 3; i++) ctx.fillRect((i * (w - bar)) / 3, 0, bar, h);
    for (let j = 0; j <= 8; j++) ctx.fillRect(0, (j * (h - bar)) / 8, w, bar);
  });
}

/** A timetable or notice behind glass: a white sheet with lines of small print. */
export function noticeTexture(random: () => number, heading: string, lines = 9): Texture {
  return canvasTexture(192, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#f2efe2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f3a6b';
    ctx.fillRect(0, 0, w, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(heading, w / 2, 24);
    ctx.fillStyle = '#333';
    for (let i = 0; i < lines; i++) ctx.fillRect(14, 62 + i * 20, 90 + random() * (w - 120), 5);
  });
}

/**
 * The warning sign for a cattle grid (#1472): the standard British triangle alone, point up, a red border round a white ground with a black cow on it,
 * and no plate. The canvas is the triangle's own shape (its sharp apex at the top middle, its base along the foot), so the board maps it corner to
 * corner; the red runs out past the board's rounded corners.
 */
export function cattleGridSignTexture(): Texture {
  // Drawn at twice the size it is laid out in, so the border's edge and the cow stay crisp on a 750 mm board.
  return canvasTexture(512, 444, (ctx: CanvasRenderingContext2D, fullW: number, fullH: number) => {
    ctx.scale(fullW / 256, fullH / 222);
    const [w, h] = [256, 222];
    ctx.fillStyle = '#c4171d';
    ctx.fillRect(0, 0, w, h);
    // The white ground: the triangle drawn in by the border's width on every side, about its middle (the border about a twelfth of the side).
    const inset = 1 - (w * 0.085) / (h / 3);
    const [mx, my] = [w / 2, (2 * h) / 3];
    const corners = [[w / 2, 0], [w, h], [0, h]].map(([x = 0, y = 0]) => [mx + (x - mx) * inset, my + (y - my) * inset]);
    ctx.fillStyle = '#fbfbf6';
    ctx.beginPath();
    for (const [x = 0, y = 0] of corners) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    // The cow side on, facing left as the sign's does: body and rump, head low with horns and an ear, four legs, an udder and a tufted tail.
    ctx.fillStyle = '#121212';
    ctx.beginPath();
    ctx.ellipse(134, 148, 42, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(164, 146, 15, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    for (const [x, y] of [[104, 134], [84, 131], [74, 138], [68, 152], [72, 163], [86, 163], [102, 158]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    for (const [x, y] of [[84, 134], [81, 123], [86, 122], [90, 133]]) ctx.lineTo(x, y);
    for (const [x, y] of [[93, 134], [100, 127], [101, 137]]) ctx.lineTo(x, y);
    ctx.fill();
    for (const lx of [99, 113, 150, 164]) ctx.fillRect(lx, 156, 11, 36);
    ctx.beginPath();
    ctx.ellipse(146, 166, 7, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(182, 182, 4, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(177, 140);
    ctx.quadraticCurveTo(186, 160, 182, 178);
    ctx.stroke();
    // A few years by a farm gateway: road dust thrown up on the lower part, and faint streaks run down from the top.
    const dust = ctx.createLinearGradient(0, h * 0.55, 0, h);
    dust.addColorStop(0, 'rgba(96,82,58,0)');
    dust.addColorStop(1, 'rgba(96,82,58,0.22)');
    ctx.fillStyle = dust;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(70,64,52,0.07)';
    for (const [x, y, len] of [[96, 60, 70], [118, 30, 110], [139, 48, 60], [160, 90, 80], [181, 120, 50]]) ctx.fillRect(x, y, 2, len);
  });
}

/** A white plastic road-edge post: white, a black band under the top and a red reflector, dulled with road dirt up from the foot. One tile wraps round once. */
export function reflectorPostTexture(random: () => number): Texture {
  return canvasTexture(64, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e6e6e0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#18181a';
    ctx.fillRect(0, h * 0.16, w, h * 0.2);
    ctx.fillStyle = '#b3171c';
    ctx.fillRect(w * 0.3, h * 0.2, w * 0.4, h * 0.12);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(70,60,40,${0.05 + random() * 0.12})`;
      ctx.fillRect(random() * w, h * 0.5 + random() * h * 0.5, 1 + random() * 4, 1 + random() * 8);
    }
    const dirt = ctx.createLinearGradient(0, h * 0.62, 0, h);
    dirt.addColorStop(0, 'rgba(80,66,44,0)');
    dirt.addColorStop(1, 'rgba(80,66,44,0.6)');
    ctx.fillStyle = dirt;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
  });
}

/** A projecting blade sign's board: each of `lines` the same size and fitted to the board's width, white on `bg`, so no line is tiny beside another (#537). */
export function bladeSignTexture(
  random: () => number, lines: readonly string[], { bg = '#b4141b', fg = '#f6efe0', width = 384, height = 480 }: { bg?: string, fg?: string, width?: number, height?: number } = {},
): Texture {
  return canvasTexture(width, height, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 140;
    do ctx.font = `bold ${size--}px Arial, Helvetica, sans-serif`; while (lines.some((l) => ctx.measureText(l).width > w - 80) && size > 20);
    const step = (h - 100) / lines.length;
    lines.forEach((l, i) => {
      ctx.fillStyle = fg;
      ctx.fillText(l, w / 2, 50 + step * (i + 0.5));
    });
    grain(ctx, w, h, random, 300, 0.06);
  });
}

/**
 * Reflective tape (#1002), one tile 0.4 m along: red and white diagonal bars (`hazard`) for a barrier's beam and posts, or plain white with its
 * prismatic weave (`white`) for a sign's edge. Drawn bright and clean, as tape is; it is the material's gloss that throws a headlamp back.
 */
export function reflectiveTapeTexture(kind = 'hazard'): Texture {
  return canvasTexture(128, 32, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (kind === 'hazard') {
      ctx.fillStyle = '#c8161c';
      for (let x = -h; x < w + h; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 16, h);
        ctx.lineTo(x + 16 + h, 0);
        ctx.lineTo(x + h, 0);
        ctx.closePath();
        ctx.fill();
      }
    }
    // The prismatic weave of the tape's face: a fine diamond grid, just there.
    ctx.strokeStyle = 'rgba(0,0,0,0.07)';
    ctx.lineWidth = 1;
    for (let x = -h; x < w + h; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.moveTo(x + h, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
}

/**
 * An old works-entrance board gone faded (#1002): the operator's name white on a washed-out blue band, `lines` under it in black and the last in red
 * on a cream face gone chalky, rust weeping from the four fixings, lichen at the foot and the paint flaking at the edges. 512 by 341, the board's 3:2.
 */
export function worksSignTexture(random: () => number, operator: string, lines: readonly string[]): Texture {
  return canvasTexture(512, 341, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e4ddc8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5d7a92'; // once a strong blue, now chalky
    ctx.fillRect(0, 0, w, 96);
    ctx.fillStyle = '#f1ede1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 52;
    do ctx.font = `bold ${size--}px Arial, Helvetica, sans-serif`; while (ctx.measureText(operator).width > w - 50 && size > 18);
    ctx.fillText(operator, w / 2, 50);
    lines.forEach((l, i) => {
      ctx.fillStyle = i === lines.length - 1 ? '#a8423a' : '#2a2a28';
      ctx.font = `bold ${i === 0 ? 50 : 56}px Arial, Helvetica, sans-serif`;
      ctx.fillText(l, w / 2, 150 + i * 82);
    });
    ctx.strokeStyle = '#3c5468';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    // Faded: a pale wash over it, heavier at the top where the sun has had it.
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(240,236,226,0.28)');
    fade.addColorStop(1, 'rgba(240,236,226,0.08)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    // Rust weeping from the fixings, and flaking at the edges.
    for (const [x, y] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) {
      ctx.fillStyle = 'rgba(70,64,58,0.9)';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      const run = ctx.createLinearGradient(0, y, 0, y + 70);
      run.addColorStop(0, 'rgba(140,70,30,0.55)');
      run.addColorStop(1, 'rgba(140,70,30,0)');
      ctx.fillStyle = run;
      ctx.fillRect(x - 3, y, 6 + random() * 4, 70);
    }
    for (let i = 0; i < 70; i++) {
      const edge = random() < 0.5;
      const x = edge ? (random() < 0.5 ? random() * 22 : w - random() * 22) : random() * w;
      const y = edge ? random() * h : (random() < 0.5 ? random() * 16 : h - random() * 16);
      ctx.fillStyle = `rgba(${random() < 0.6 ? '150,150,146' : '120,72,40'},${0.35 + random() * 0.4})`;
      ctx.fillRect(x, y, 2 + random() * 9, 2 + random() * 6);
    }
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(120,140,70,${0.15 + random() * 0.25})`; // lichen at the foot
      ctx.beginPath();
      ctx.arc(random() * w, h - random() * 40, 2 + random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    grain(ctx, w, h, random, 900, 0.07);
  });
}

/** A newer correx plate (#1002): `lines`, the first red and the rest black, on clean white with a red border; only a little road dirt. 256 by 171. */
export function privatePlateTexture(random: () => number, lines: readonly string[]): Texture {
  return canvasTexture(256, 171, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#f7f6f1';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c4171d';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => {
      ctx.fillStyle = i === 0 ? '#c4171d' : '#141414';
      // Each line made smaller until it fits inside the border with a margin, as a sign writer would: at its full size "PRIVATE LAND" ran into
      // the border (Jamie, walking the Old Pit, #1202).
      let size = i === 0 ? 34 : 40;
      ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
      while (size > 12 && ctx.measureText(l).width > w - 48) ctx.font = `bold ${--size}px Arial, Helvetica, sans-serif`;
      ctx.fillText(l, w / 2, 60 + i * 52);
    });
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(110,96,70,${0.04 + random() * 0.08})`;
      ctx.fillRect(random() * w, h * 0.6 + random() * h * 0.4, 2 + random() * 12, 1 + random() * 4);
    }
  });
}

/** A height limit plate (#1002): a red ring on white with the clearance in black between two arrowheads, as on a barrier's beam. 128 square. */
export function heightPlateTexture(text = '2.1m'): Texture {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#9a9ea0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4f3ee';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c4171d';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#111';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2 + s * 40);
      ctx.lineTo(w / 2 - 12, h / 2 + s * 26);
      ctx.lineTo(w / 2 + 12, h / 2 + s * 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.font = 'bold 30px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

/** A texture on an upright panel `w` m wide, as high as its picture's shape makes it. */
const panelOf = (tex: Texture, w: number): ReturnType<typeof texturePanel> => texturePanel(tex, w, (w * tex.image.height) / tex.image.width);

/** What the village textures kit holds (#1895, world/kits/catalogue.ts). */
/**
 * A postbox's face, the whole face one tile. `wall` (the neighbour's box in her gatepost, 0.3 by 0.42 m): red cast iron with a raised border, a white plate of times and the slot's brass-edged recess.
 * `lamp` (a lamp box on a post at a drive's end, 0.28 by 0.39 m, #1473): laid out by `POSTBOX_LAMP`.
 */
export function postboxTexture(random: () => number, kind: 'wall' | 'lamp' = 'wall'): Texture {
  if (kind === 'lamp') return lampBoxFace(random);
  return canvasTexture(192, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#b4141b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '0,0,0' : '255,120,110'},${0.03 + random() * 0.06})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 8, 1 + random() * 3);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#1a0608'; // the slot
    ctx.fillRect(34, 46, w - 68, 14);
    ctx.fillStyle = '#c9a54a';
    ctx.fillRect(30, 42, w - 60, 3);
    ctx.fillRect(30, 61, w - 60, 3);
    ctx.fillStyle = '#ecebe3'; // the collection plate
    ctx.fillRect(40, 150, w - 80, 70);
    ctx.fillStyle = '#222';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('LETTERS', 58, 172);
    ctx.font = '12px sans-serif';
    ctx.fillText('MON-SAT 4.15', 54, 192);
    ctx.fillText('SUN  NONE', 62, 210);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.font = 'bold 22px serif';
    ctx.fillText('GR', 78, 118); // a cipher: a king, not a maker
  });
}

/**
 * Where the lamp box's face (`postboxTexture(random, 'lamp')`) puts things, as fractions of the face across (x, from the left) and down (y, from the
 * top), so the model can stand its hood over the slot and keep everything else off the plate: the door's seam runs round the plate, never through it.
 */
export const POSTBOX_LAMP = {
  slot: { x0: 0.17, x1: 0.83, y0: 0.355, y1: 0.39 },
  door: { x0: 0.08, x1: 0.92, y0: 0.44, y1: 0.95 },
  plate: { x0: 0.17, x1: 0.83, y0: 0.5, y1: 0.75 },
  keyhole: { x: 0.5, y: 0.85 },
} as const;

/**
 * A lamp box's face (0.28 by 0.39 m), the whole face one tile: pillar-box red cast iron chipped to grey primer at its corners and edges, with rust run
 * down from under its hood, "POST OFFICE" and a crown cast in relief above the slot, the slot's dark mouth, and the door below it, its seam round a
 * white enamel plate of collection times and a keyhole under the plate. A cipher of no one in particular: a crown, not a monarch's initials.
 */
function lampBoxFace(random: () => number): Texture {
  return canvasTexture(448, 624, (ctx: Ctx, w: number, h: number) => {
    const L = POSTBOX_LAMP;
    const red = '#b3151b';
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { // the paint's mottle over the casting's grain
      ctx.fillStyle = `rgba(${random() < 0.55 ? '60,0,0' : '255,140,130'},${0.03 + random() * 0.06})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 10, 1 + random() * 3);
    }
    const grime = ctx.createLinearGradient(0, h * 0.7, 0, h);
    grime.addColorStop(0, 'rgba(40,24,16,0)');
    grime.addColorStop(1, 'rgba(40,24,16,0.3)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 0, w, h);
    /** Draws `shape` as cast in relief: a shadow below and right, a catch of light above and left, then the paint over it. */
    const relief = (shape: (dx: number, dy: number) => void, fill = '#c41c22'): void => {
      ctx.fillStyle = 'rgba(30,0,0,0.55)';
      shape(2.5, 2.5);
      ctx.fillStyle = 'rgba(255,190,180,0.45)';
      shape(-1.5, -1.5);
      ctx.fillStyle = fill;
      shape(0, 0);
    };
    /** A sunk line (the door's seam, the frame's edge): dark in the groove, a light lip below and right of it. */
    const groove = (x0: number, y0: number, x1: number, y1: number, width: number): void => {
      ctx.lineWidth = width;
      ctx.strokeStyle = 'rgba(255,170,160,0.35)';
      ctx.strokeRect(x0 + 1.5, y0 + 1.5, x1 - x0, y1 - y0);
      ctx.strokeStyle = 'rgba(25,0,0,0.85)';
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    };
    groove(9, 9, w - 9, h - 9, 3); // the cast frame round the face
    ctx.font = 'bold 50px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = 'POST OFFICE';
    const fit = Math.min(1, (w * 0.84) / ctx.measureText(title).width);
    ctx.font = `bold ${Math.floor(50 * fit)}px Georgia, "Times New Roman", serif`;
    relief((dx, dy) => ctx.fillText(title, w / 2 + dx, h * 0.095 + dy));
    // The crown: a band, five points with a ball on each, arches meeting under a ball and cross.
    const cx = w / 2;
    const cy = h * 0.225;
    relief((dx, dy) => {
      const x = cx + dx;
      const y = cy + dy;
      ctx.fillRect(x - 58, y + 22, 116, 16);
      ctx.beginPath();
      ctx.moveTo(x - 58, y + 24);
      for (let i = 0; i <= 4; i++) {
        const px = x - 52 + i * 26;
        const py = y - 10 - (i === 2 ? 22 : i % 2 ? 8 : 0);
        ctx.lineTo(px - 9, y + 12);
        ctx.lineTo(px, py);
        ctx.lineTo(px + 9, y + 12);
      }
      ctx.lineTo(x + 58, y + 24);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(x - 52 + i * 26, y - 14 - (i === 2 ? 22 : i % 2 ? 8 : 0), 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillRect(x - 3, y - 62, 6, 22); // the cross on top
      ctx.fillRect(x - 10, y - 55, 20, 6);
    });
    for (let i = 0; i < 5; i++) { // the band's jewels, sunk
      ctx.fillStyle = 'rgba(40,0,0,0.6)';
      ctx.fillRect(cx - 50 + i * 24, cy + 27, 8, 6);
    }
    // The slot's dark mouth, its lower lip catching the light.
    const sx0 = L.slot.x0 * w;
    const sx1 = L.slot.x1 * w;
    const sy0 = L.slot.y0 * h;
    const sy1 = L.slot.y1 * h;
    ctx.fillStyle = '#120304';
    ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
    ctx.fillStyle = 'rgba(255,180,170,0.4)';
    ctx.fillRect(sx0, sy1, sx1 - sx0, 2);
    // The door's seam, all the way round the plate and the keyhole, and the plate inside it.
    groove(L.door.x0 * w, L.door.y0 * h, L.door.x1 * w, L.door.y1 * h, 3);
    const px0 = L.plate.x0 * w;
    const py0 = L.plate.y0 * h;
    const pw = (L.plate.x1 - L.plate.x0) * w;
    const ph = (L.plate.y1 - L.plate.y0) * h;
    ctx.fillStyle = 'rgba(20,0,0,0.5)';
    ctx.fillRect(px0 + 3, py0 + 3, pw, ph);
    ctx.fillStyle = '#f2f0e7';
    ctx.fillRect(px0, py0, pw, ph);
    for (let i = 0; i < 60; i++) { // enamel worn at its edges
      ctx.fillStyle = `rgba(90,80,60,${0.05 + random() * 0.1})`;
      ctx.fillRect(px0 + random() * pw, py0 + (random() < 0.5 ? random() * 6 : ph - random() * 6), 2 + random() * 4, 1 + random() * 2);
    }
    ctx.strokeStyle = '#151515';
    ctx.lineWidth = 3;
    ctx.strokeRect(px0 + 7, py0 + 7, pw - 14, ph - 14);
    ctx.fillStyle = '#7d7f80';
    for (const sx of [px0 + 14, px0 + pw - 14]) { // its two screws
      ctx.beginPath();
      ctx.arc(sx, py0 + ph / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const lines: Array<[string, number]> = [['COLLECTION', 30], ['MON - FRI  5.15 pm', 24], ['SATURDAY  12 noon', 24], ['SUNDAY  NONE', 22]];
    ctx.fillStyle = '#141414';
    lines.forEach(([line, size], i) => {
      ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
      const s = Math.min(1, (pw - 44) / ctx.measureText(line).width);
      ctx.font = `bold ${Math.floor(size * s)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(line, px0 + pw / 2, py0 + ph * (0.22 + i * 0.19));
    });
    // The keyhole under the plate, in its round steel cover.
    const kx = L.keyhole.x * w;
    const ky = L.keyhole.y * h;
    ctx.fillStyle = 'rgba(20,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(kx + 2, ky + 2, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8c8a84';
    ctx.beginPath();
    ctx.arc(kx, ky, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c0c0c';
    ctx.beginPath();
    ctx.arc(kx, ky - 3, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(kx - 3, ky);
    ctx.lineTo(kx + 3, ky);
    ctx.lineTo(kx + 4, ky + 9);
    ctx.lineTo(kx - 4, ky + 9);
    ctx.closePath();
    ctx.fill();
    // Chips to grey primer where it is knocked: the corners most, then the edges.
    const chip = (x: number, y: number, r: number): void => {
      ctx.beginPath();
      for (let a = 0; a < 7; a++) {
        const t = (a / 7) * Math.PI * 2;
        const rr = r * (0.5 + random() * 0.6);
        ctx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr * 0.8);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(70,20,16,0.7)';
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(0.75, 0.75);
      ctx.translate(-x, -y);
      ctx.fillStyle = '#8e8d87';
      ctx.fill();
      ctx.restore();
      if (random() < 0.35) {
        ctx.fillStyle = '#6e3a1e';
        ctx.fillRect(x - 1, y - 1, 2 + random() * 2, 2 + random() * 2);
      }
    };
    for (const [cxr, cyr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      for (let i = 0; i < 9; i++) chip(Math.abs(cxr * w - random() * 34), Math.abs(cyr * h - random() * 34), 4 + random() * 8);
    }
    for (let i = 0; i < 14; i++) {
      const side = Math.floor(random() * 4);
      const along = random();
      const x = side === 0 ? random() * 8 : side === 1 ? w - random() * 8 : along * w;
      const y = side === 2 ? random() * 8 : side === 3 ? h - random() * 8 : along * h;
      chip(x, y, 2 + random() * 5);
    }
    for (let i = 0; i < 4; i++) chip(L.door.x0 * w + random() * (L.door.x1 - L.door.x0) * w, L.door.y0 * h + (random() < 0.5 ? 0 : (L.door.y1 - L.door.y0) * h), 2 + random() * 3);
    // Rust run down from under the hood.
    for (let i = 0; i < 6; i++) {
      const x = 20 + random() * (w - 40);
      const len = 20 + random() * 60;
      const run = ctx.createLinearGradient(0, 0, 0, len);
      run.addColorStop(0, 'rgba(112,52,22,0.55)');
      run.addColorStop(1, 'rgba(112,52,22,0)');
      ctx.fillStyle = run;
      ctx.fillRect(x, 0, 2 + random() * 3, len);
    }
  });
}

export const KIT: Kit = {
  name: 'Village textures',
  about: 'The village\'s drawn textures: brick, tiles and thatch, signwriting and road signs, the pumps, the shop and the garage',
  helpers: {
    carParkBays: 'where the car park\'s bays fall, as numbers',
  },
  pieces: [
    { name: 'brickTexture', about: 'Red brick in stretcher bond for the houses and walls', takes: 'random', sample: () => panelOf(brickTexture(sampleRandom()), 1.2) },
    { name: 'clayTileTexture', about: 'Clay roof tiles in courses', takes: 'random', sample: () => panelOf(clayTileTexture(sampleRandom()), 1.2) },
    { name: 'thatchTexture', about: 'Straw thatch for the cottage roofs', takes: 'random', sample: () => panelOf(thatchTexture(sampleRandom()), 1.2) },
    { name: 'pavingTexture', about: 'Paving slabs for the village footways', takes: 'random', sample: () => panelOf(pavingTexture(sampleRandom()), 1.2) },
    { name: 'carParkTexture', about: 'The pub car park\'s tarmac with its painted bays, one texture over the whole car park', takes: 'random, width m, depth m, entry', sample: () => panelOf(carParkTexture(sampleRandom(), 20, 12), 2) },
    { name: 'hedgeTexture', about: 'A clipped hedge\'s leafy face', takes: 'random', sample: () => panelOf(hedgeTexture(sampleRandom()), 1.2) },
    { name: 'fasciaTexture', about: 'A painted shop or pub fascia board: signwriter\'s lettering on a coloured ground, a rule and a border, one texture over the board', takes: 'random, { text, sub, bg, fg, accent, width, height, font }', sample: () => panelOf(fasciaTexture(sampleRandom(), { text: 'THE PLOUGH', sub: 'FREE HOUSE', width: 1024, height: 160 }), 2.4) },
    { name: 'pubSignTexture', about: 'The pub\'s hanging sign, painted in one picture', takes: 'random, name', sample: () => panelOf(pubSignTexture(sampleRandom()), 1) },
    { name: 'villageSignTexture', about: 'The village\'s name sign on its post', takes: 'random, name', sample: () => panelOf(villageSignTexture(sampleRandom()), 1) },
    { name: 'limitSignTexture', about: 'A round speed limit sign', takes: 'mph', sample: () => panelOf(limitSignTexture(20), 0.6) },
    { name: 'roadClosedTexture', about: 'A road closed sign', takes: 'nothing', sample: () => panelOf(roadClosedTexture(), 1) },
    { name: 'pumpFaceTexture', about: 'A fuel pump\'s face: the grade, its price and the colour band', takes: 'grade, band colour, price', sample: () => panelOf(pumpFaceTexture('UNLEADED', '#2f8a46', '1.52'), 0.5) },
    { name: 'pumpSideTexture', about: 'A fuel pump\'s side panel, grubby', takes: 'random, band colour', sample: () => panelOf(pumpSideTexture(sampleRandom(), '#2f8a46'), 0.5) },
    { name: 'pumpHeaderTexture', about: 'The top of a fuel pump, its coloured band', takes: 'band colour', sample: () => panelOf(pumpHeaderTexture('#2f8a46'), 0.5) },
    { name: 'bollardTexture', about: 'A painted bollard', takes: 'random', sample: () => panelOf(bollardTexture(sampleRandom()), 0.5) },
    { name: 'partPacketTexture', about: 'A packet off the garage\'s parts rack: the part\'s colour, a white label and a picture of it (plug, tube or belt)', takes: 'label, colour, kind', sample: () => panelOf(partPacketTexture('INNER TUBE', '#2a5a96', 'tube'), 0.6) },
    { name: 'priceBoardTexture', about: 'The garage\'s price board: its name, the grades and today\'s prices', takes: 'random, name, rows', sample: () => panelOf(priceBoardTexture(sampleRandom(), 'HOLLIS MOTORS', [{ label: 'UNLEADED', price: '1.52', band: '#2f8a46' }, { label: 'DIESEL', price: '1.58', band: '#222' }]), 0.5) },
    { name: 'awningTexture', about: 'The shop\'s striped awning', takes: 'nothing', sample: () => panelOf(awningTexture(), 1.5) },
    { name: 'shopInteriorTexture', about: 'The shop seen through its window: shelves and goods, bright when lit', takes: 'random, lit', sample: () => panelOf(shopInteriorTexture(sampleRandom()), 1.5) },
    { name: 'chalkBoardTexture', about: 'A chalked pavement board', takes: 'random, lines', sample: () => panelOf(chalkBoardTexture(sampleRandom(), ['TODAY', 'Sunday Roast', 'Real Ales', 'Quiz Thurs']), 0.6) },
    { name: 'rollerDoorTexture', about: 'The garage\'s roller shutter door', takes: 'random', sample: () => panelOf(rollerDoorTexture(sampleRandom()), 2) },
    { name: 'phoneGlassTexture', about: 'The glass of the phone box, bright when lit', takes: 'lit', sample: () => panelOf(phoneGlassTexture(), 0.6) },
    { name: 'noticeTexture', about: 'A notice board\'s pinned papers under a heading', takes: 'random, heading, lines', sample: () => panelOf(noticeTexture(sampleRandom(), 'WHAT\'S ON', 8), 0.8) },
    { name: 'cattleGridSignTexture', about: 'A cattle grid warning sign', takes: 'nothing', sample: () => panelOf(cattleGridSignTexture(), 0.8) },
    { name: 'reflectorPostTexture', about: 'A roadside reflector post', takes: 'random', sample: () => panelOf(reflectorPostTexture(sampleRandom()), 0.2) },
    { name: 'bladeSignTexture', about: 'A projecting blade sign\'s board, each line the same size, fitted to the width', takes: 'random, lines, { bg, fg, width, height }', sample: () => panelOf(bladeSignTexture(sampleRandom(), ['POST', 'OFFICE']), 0.6) },
    { name: 'reflectiveTapeTexture', about: 'Reflective tape, red and white hazard bars or plain white, one tile 0.4 m along', takes: 'kind (hazard or white)', sample: () => panelOf(reflectiveTapeTexture(), 0.4) },
    { name: 'worksSignTexture', about: 'A works sign: the operator\'s name and notices on a board', takes: 'random, operator, lines', sample: () => panelOf(worksSignTexture(sampleRandom(), 'NORTHFIELD STONE', ['ALL VISITORS REPORT TO THE OFFICE', 'HARD HATS BEYOND THIS POINT']), 1.2) },
    { name: 'privatePlateTexture', about: 'A small private plate for a gate', takes: 'random, lines', sample: () => panelOf(privatePlateTexture(sampleRandom(), ['PRIVATE', 'NO ENTRY']), 0.6) },
    { name: 'postboxTexture', about: 'A postbox face, the whole face one tile: the wall box in the neighbour gatepost or a lamp box on a post at a drive end, red cast iron with its slot, plate and cast lettering', takes: 'random, kind (wall or lamp)', sample: () => panelOf(postboxTexture(sampleRandom(), 'lamp'), 0.4) },
    { name: 'heightPlateTexture', about: 'A height barrier\'s plate with its limit', takes: 'text', sample: () => panelOf(heightPlateTexture('2.1m'), 0.5) },
  ],
};
