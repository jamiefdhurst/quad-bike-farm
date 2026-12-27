// The two sheets the shop's front is drawn from (#1544): the post office's two signs side by side (postOfficeFace.ts), and everything for sale outside, with the newspaper's bill, the
// tickets and the bin's lettering, so all of it is two materials. A thing's place on a sheet is a rectangle in px (`GOODS`, `SIGNS`), its uv from `onSheet`.

import type { CanvasTexture } from 'three';
import { canvasTexture } from './outbuildingProps.ts';
import { BOARD_FACE, HANGING_FACE, LETTER, hornPieces, officeOutline, wordLines, type OfficeFace, type Point } from './postOfficeFace.ts';
import { NEWS, PRODUCE, TICKETS } from './shopFront.ts';

/** A place on a sheet, px from its top left. */
export interface Patch { x: number; y: number; w: number; h: number }

/** The uv of a place `u`, `v` (0 to 1, v up) of the way over `patch` on a sheet of `size` px. */
export const onSheet = (patch: Patch, size: { w: number, h: number }, u: number, v: number): [number, number] => [(patch.x + patch.w * u) / size.w, 1 - (patch.y + patch.h * (1 - v)) / size.h];

type Ctx = CanvasRenderingContext2D;

const RED = '#a9161d';
const GOLD = '#e8bb45';
const WHITE = '#fbf6e9';

/** Where each face is on the signs' sheet, and px a metre. */
export const SIGN_SHEET = { w: 1024, h: 512 };
const SIGN_PX = { hanging: 560, board: 370 };
export const SIGNS = {
  hanging: { x: 12, y: 10, w: HANGING_FACE.w * SIGN_PX.hanging, h: HANGING_FACE.h * SIGN_PX.hanging },
  board: { x: 414, y: 10, w: BOARD_FACE.w * SIGN_PX.board, h: BOARD_FACE.h * SIGN_PX.board },
};

function trace(ctx: Ctx, points: readonly Point[], close: boolean): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

/** One of the post office's faces, painted in its own metres on `patch`. */
function paintOffice(ctx: Ctx, face: OfficeFace, patch: Patch, scale: number): void {
  ctx.save();
  ctx.translate(patch.x + patch.w / 2, patch.y + patch.h / 2);
  ctx.scale(scale, -scale);
  ctx.lineJoin = 'miter';
  trace(ctx, officeOutline(face, face.line), true);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 0.011;
  ctx.stroke();
  for (const { points, over } of hornPieces(face)) {
    if (over) { // the edge that shows where it passes over itself
      trace(ctx, points, true);
      ctx.strokeStyle = RED;
      ctx.lineWidth = 0.014;
      ctx.stroke();
    }
  }
  for (const only of [false, true]) {
    for (const { points, over } of hornPieces(face)) {
      if (over !== only) continue;
      trace(ctx, points, true);
      ctx.fillStyle = GOLD;
      ctx.fill();
    }
  }
  ctx.strokeStyle = WHITE;
  for (const word of face.words) {
    ctx.lineWidth = word.cap * LETTER.stroke;
    for (const line of wordLines(word)) {
      trace(ctx, line, false);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The post office's signs: the one over the street and the one on the name board, red out past where they are cut. */
export function officeSignTexture(): CanvasTexture<HTMLCanvasElement> {
  return canvasTexture(SIGN_SHEET.w, SIGN_SHEET.h, (ctx, w, h) => {
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, w, h);
    paintOffice(ctx, HANGING_FACE, SIGNS.hanging, SIGN_PX.hanging);
    paintOffice(ctx, BOARD_FACE, SIGNS.board, SIGN_PX.board);
  });
}

/** Where everything is on the goods' sheet: a skin and a bark to be tinted, a log's sawn end, the net, a coal bag's face, the paper's bill, the tickets, the bin's word, what lies under a crate's top layer, the crates' own thin boards, and the bin's old black paint. */
export const GOODS_SHEET = { w: 1024, h: 1024 };
export const GOODS = {
  skin: { x: 4, y: 4, w: 248, h: 248 }, end: { x: 260, y: 4, w: 248, h: 248 }, bark: { x: 516, y: 4, w: 248, h: 248 }, coal: { x: 772, y: 4, w: 248, h: 372 },
  net: { x: 4, y: 260, w: 248, h: 248 }, bill: { x: 680, y: 390, w: 340, h: 510 }, bin: { x: 260, y: 260, w: 320, h: 64 }, pile: { x: 260, y: 336, w: 260, h: 172 },
  tickets: { x: 4, y: 520, w: 600, h: 300 }, wood: { x: 4, y: 840, w: 600, h: 180 }, cast: { x: 616, y: 910, w: 400, h: 108 },
} satisfies Record<string, Patch>;

/** The ticket of the `i`th of the crates, in three rows of three. */
export const ticketPatch = (i: number): Patch => ({ x: GOODS.tickets.x + (i % 3) * 200 + 2, y: GOODS.tickets.y + Math.floor(i / 3) * 100 + 2, w: 196, h: 96 });

/** `text` as large as it fits `wide` px, up to `size`. */
function fitted(ctx: Ctx, text: string, x: number, y: number, size: number, wide: number, font: string): void {
  let px = size;
  do ctx.font = `${font.replace('$', String(px))}`; while (ctx.measureText(text).width > wide && --px > 8);
  ctx.fillText(text, x, y);
}

/** Everything the shop sells outside, on one sheet, clear where the net has holes. */
export function shopGoodsTexture(random: () => number): CanvasTexture<HTMLCanvasElement> {
  return canvasTexture(GOODS_SHEET.w, GOODS_SHEET.h, (ctx) => {
    const speckle = (p: Patch, n: number, most: number, dark: number): void => {
      for (let i = 0; i < n; i++) {
        const s = 1 + random() * most;
        ctx.fillStyle = random() < 0.6 ? `rgba(60,44,30,${dark * random()})` : `rgba(255,255,255,${dark * random()})`;
        ctx.fillRect(p.x + random() * (p.w - s), p.y + random() * (p.h - s), s, s * (0.6 + random()));
      }
    };
    const { skin, end, bark, coal, net, bill, bin, pile, wood, cast } = GOODS;
    ctx.fillStyle = '#e9e6e0';
    ctx.fillRect(0, 0, 256, 256);
    speckle(skin, 700, 7, 0.22);
    // A split log's sawn end: pale wood, its rings off the middle and a crack or two.
    ctx.fillStyle = '#d9b98a';
    ctx.fillRect(256, 0, 256, 256);
    for (let r = 10; r < 190; r += 7 + random() * 6) {
      ctx.strokeStyle = `rgba(120,80,40,${0.25 + random() * 0.3})`;
      ctx.lineWidth = 1.5 + random() * 2;
      ctx.beginPath();
      ctx.ellipse(end.x + 120, end.y + 128, r, r * 0.92, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const [dx, dy] of [[84, 30], [-60, 74], [-34, -88]]) {
      ctx.strokeStyle = 'rgba(80,50,26,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(end.x + 120, end.y + 128);
      ctx.lineTo(end.x + 120 + dx, end.y + 128 + dy);
      ctx.stroke();
    }
    speckle(end, 260, 4, 0.2);
    // Its side: bark, ridged along the log, with a face of split wood down one half.
    ctx.fillStyle = '#75604a';
    ctx.fillRect(512, 0, 256, 256);
    ctx.fillStyle = '#c9a878';
    ctx.fillRect(bark.x + 140, 0, 108, 256);
    for (let i = 0; i < 170; i++) {
      const x = bark.x + random() * bark.w;
      ctx.fillStyle = x > bark.x + 136 ? `rgba(120,84,46,${0.12 + random() * 0.25})` : `rgba(${random() < 0.7 ? '38,28,20' : '168,150,124'},${0.25 + random() * 0.4})`;
      ctx.fillRect(x, bark.y + random() * 200, 2 + random() * 4, 24 + random() * 60);
    }
    // The coal bag's face: a black sack, its panel and its words.
    ctx.fillStyle = '#23252a';
    ctx.fillRect(768, 0, 256, 380);
    for (let i = 0; i < 60; i++) { // creases that catch the light
      ctx.fillStyle = `rgba(255,255,255,${0.03 + random() * 0.07})`;
      ctx.fillRect(coal.x + random() * 230, coal.y + random() * 350, 2 + random() * 5, 14 + random() * 50);
    }
    ctx.fillStyle = '#e7c443';
    ctx.fillRect(coal.x + 24, coal.y + 70, coal.w - 48, 170);
    ctx.fillStyle = '#1d1f23';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitted(ctx, 'HOUSE', coal.x + coal.w / 2, coal.y + 116, 60, 170, 'bold $px Arial, Helvetica, sans-serif');
    fitted(ctx, 'COAL', coal.x + coal.w / 2, coal.y + 186, 76, 170, 'bold $px Arial, Helvetica, sans-serif');
    ctx.fillStyle = '#e9e4d6';
    fitted(ctx, '20 kg', coal.x + coal.w / 2, coal.y + 290, 44, 150, 'bold $px Arial, Helvetica, sans-serif');
    // The net: orange cord in diamonds, and nothing between.
    ctx.strokeStyle = '#e07a2a';
    ctx.lineWidth = 5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 256, 256, 256);
    ctx.clip();
    for (let i = -9; i <= 9; i++) {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(net.x + 124 + i * 31 - s * 140, net.y - 16);
        ctx.lineTo(net.x + 124 + i * 31 + s * 140, net.y + 264);
        ctx.stroke();
      }
    }
    ctx.restore();
    // The local paper's bill: its name on red, the kicker, and the headline in a hand as big as the paper.
    ctx.fillStyle = '#f7f3e6';
    ctx.fillRect(bill.x - 4, bill.y - 4, bill.w + 8, bill.h + 8);
    ctx.fillStyle = '#1f3a6b';
    ctx.fillRect(bill.x - 4, bill.y - 4, bill.w + 8, 82);
    ctx.fillStyle = '#fdfaf0';
    fitted(ctx, NEWS.paper, bill.x + bill.w / 2, bill.y + 40, 54, bill.w - 40, 'bold $px Georgia, serif');
    ctx.fillStyle = '#5a564c';
    fitted(ctx, NEWS.kicker.toUpperCase(), bill.x + bill.w / 2, bill.y + 106, 30, bill.w - 60, 'bold $px Arial, Helvetica, sans-serif');
    ctx.fillStyle = '#141414';
    const longest = NEWS.headline.reduce((a, l) => (l.length > a.length ? l : a)); // every line the size the longest fits at
    let px = 92;
    do ctx.font = `bold ${px}px Arial, Helvetica, sans-serif`; while (ctx.measureText(longest).width > bill.w - 28 && --px > 8);
    NEWS.headline.forEach((l, i) => ctx.fillText(l, bill.x + bill.w / 2, bill.y + 176 + i * 93));
    ctx.strokeStyle = 'rgba(90,80,60,0.18)'; // folded once across and once down to go in the van
    ctx.lineWidth = 2;
    ctx.strokeRect(bill.x + bill.w / 2, bill.y - 4, 0.1, bill.h + 8);
    ctx.strokeRect(bill.x - 4, bill.y + bill.h / 2, bill.w + 8, 0.1);
    // The bin's word, gold on black.
    ctx.fillStyle = '#1f2326';
    ctx.fillRect(bin.x - 4, bin.y - 4, bin.w + 8, bin.h + 8);
    ctx.fillStyle = GOLD;
    fitted(ctx, 'LITTER', bin.x + bin.w / 2, bin.y + bin.h / 2 + 2, 56, bin.w - 60, 'bold $px Georgia, serif');
    // The layer below the one you see in a crate, to be tinted: rounds packed close, each lit from above, in shadow between.
    ctx.fillStyle = '#4a4744';
    ctx.fillRect(pile.x - 4, pile.y - 4, pile.w + 8, pile.h + 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pile.x - 4, pile.y - 4, pile.w + 8, pile.h + 8);
    ctx.clip();
    for (let i = 0; i < 63; i++) {
      const [x, y] = [pile.x + ((i % 9) + (Math.floor(i / 9) % 2) / 2) * 31 + random() * 6, pile.y + Math.floor(i / 9) * 28 + random() * 6];
      const shade = ctx.createRadialGradient(x - 3, y - 5, 2, x, y, 18);
      shade.addColorStop(0, '#f4f1ec');
      shade.addColorStop(0.7, '#bdb8b0');
      shade.addColorStop(1, '#6d6862');
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // The crates' boards, their grain along them, a knot here and there.
    ctx.fillStyle = '#c29a66';
    ctx.fillRect(wood.x - 4, wood.y - 4, wood.w + 8, wood.h + 8);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = random() < 0.65 ? `rgba(92,58,28,${0.08 + random() * 0.22})` : `rgba(255,236,200,${0.06 + random() * 0.14})`;
      ctx.fillRect(wood.x + random() * 480, wood.y + random() * 178, 60 + random() * 60, 1 + random() * 2);
    }
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = 'rgba(70,42,20,0.7)';
      ctx.beginPath();
      ctx.ellipse(wood.x + 20 + random() * 560, wood.y + 10 + random() * 160, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Black paint on a casting, years of it: dulled, streaked down from the rain, and chipped to rust at the foot.
    ctx.fillStyle = '#25282a';
    ctx.fillRect(cast.x - 4, cast.y - 4, cast.w + 8, cast.h + 8);
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = random() < 0.55 ? `rgba(150,156,154,${0.04 + random() * 0.1})` : `rgba(0,0,0,${0.1 + random() * 0.2})`;
      ctx.fillRect(cast.x + random() * (cast.w - 6), cast.y + random() * 60, 2 + random() * 4, 16 + random() * 32);
    }
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = `rgba(122,66,34,${0.3 + random() * 0.5})`;
      ctx.fillRect(cast.x + random() * (cast.w - 8), cast.y + cast.h - 4 - random() * random() * 40, 2 + random() * 6, 1 + random() * 3);
    }
    // The tickets, chalk pen on black card.
    PRODUCE.flat().forEach((what, i) => {
      const p = ticketPatch(i);
      ctx.fillStyle = '#1c2622';
      ctx.fillRect(p.x - 2, p.y - 2, p.w + 4, p.h + 4);
      ctx.strokeStyle = '#d9d4c2';
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10);
      ctx.fillStyle = '#f4f0e2';
      fitted(ctx, what[0].toUpperCase() + what.slice(1), p.x + p.w / 2, p.y + 32, 36, p.w - 28, 'bold $px Georgia, serif');
      ctx.fillStyle = '#f0d060';
      fitted(ctx, TICKETS[what], p.x + p.w / 2, p.y + 69, 34, p.w - 28, 'bold $px Arial, Helvetica, sans-serif');
    });
  });
}
