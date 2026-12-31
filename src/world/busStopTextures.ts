// The one sheet for what is lettered at the bus stops (#1548): the flag's face and the name under it, the timetable, the shelter's name board, the bus company's notice, a dropped ticket and
// the grey of the post. A thing's place is a rectangle in px (`BUS_PATCHES`), its uv from `onSheet` (shopFrontTextures.ts).

import type { MeshStandardMaterial } from 'three';
import { stream } from '../core/random.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { cutSheetMaterial } from './villageTextures.ts';
import { FLAG_LINES, type PanelLine } from './busStops.ts';
import type { Patch } from './shopFrontTextures.ts';

type Ctx = CanvasRenderingContext2D;

export const BUS_SHEET = { w: 1024, h: 640 };
/** Where each thing is on the sheet. */
export const BUS_PATCHES = {
  stop: { x: 4, y: 4, w: 384, h: 320 }, village: { x: 4, y: 332, w: 384, h: 96 }, road: { x: 4, y: 436, w: 384, h: 96 }, board: { x: 4, y: 544, w: 720, h: 80 },
  times: { x: 396, y: 4, w: 300, h: 430 }, notice: { x: 704, y: 4, w: 150, h: 212 }, ticket: { x: 704, y: 224, w: 54, h: 96 }, steel: { x: 870, y: 8, w: 140, h: 200 }, moss: { x: 768, y: 230, w: 250, h: 200 },
} satisfies Record<string, Patch>;

const SANS = 'Arial, Helvetica, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const BLACK = '#17181a';
const WHITE = '#f3f2ec';

/** Grime run down from a plate's top edge and gathered along its foot. */
function weather(ctx: Ctx, random: () => number, p: Patch, much = 1): void {
  for (let i = 0; i < 16; i++) {
    const [x, w, h] = [p.x + random() * p.w, 1 + random() * 3, p.h * (0.15 + random() * 0.6)];
    const g = ctx.createLinearGradient(0, p.y, 0, p.y + h);
    g.addColorStop(0, `rgba(70,74,60,${0.22 * much * random()})`);
    g.addColorStop(1, 'rgba(70,74,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, p.y, Math.min(w, p.x + p.w - x), h);
  }
  const g = ctx.createLinearGradient(0, p.y + p.h * 0.75, 0, p.y + p.h);
  g.addColorStop(0, 'rgba(82,92,62,0)');
  g.addColorStop(1, `rgba(82,92,62,${0.28 * much})`);
  ctx.fillStyle = g;
  ctx.fillRect(p.x, p.y + p.h * 0.75, p.w, p.h * 0.25);
}

/** A rounded rectangle, filled. */
function plate(ctx: Ctx, colour: string, x: number, y: number, w: number, h: number, r: number): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

function says(ctx: Ctx, p: Patch, l: PanelLine, colour: string, face = SANS): void {
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(l.size * p.h)}px ${face}`;
  ctx.fillText(l.text, p.x + p.w / 2, p.y + l.y * p.h, l.wide * p.w);
}

/** Diagram 970's face, from its drawing: a stroke width is `sw` px, the symbol 50 of them by 16 in the upper tile, and Bus Stop in the lower. */
function stopFace(ctx: Ctx, p: Patch): void {
  const sw = p.w / 60;
  ctx.fillStyle = BLACK;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  plate(ctx, WHITE, p.x + sw, p.y + sw, p.w - 2 * sw, 35 * sw, sw);
  plate(ctx, WHITE, p.x + sw, p.y + 37 * sw, p.w - 2 * sw, 12 * sw, sw);
  const at = (x: number, y: number): readonly [number, number] => [p.x + (5 + x) * sw, p.y + (10.4 + y) * sw];
  ctx.fillStyle = BLACK;
  ctx.beginPath(); // its side, the front to the right with the windscreen's curve and the rise under its nose
  ctx.moveTo(...at(1.6, 0));
  ctx.lineTo(...at(45, 0));
  ctx.quadraticCurveTo(...at(50, 0.4), ...at(50, 5));
  ctx.lineTo(...at(50, 12.6));
  ctx.lineTo(...at(39, 14.5));
  ctx.lineTo(...at(0.8, 14.5));
  ctx.quadraticCurveTo(...at(0, 14.4), ...at(0, 13.4));
  ctx.lineTo(...at(0, 7.8));
  ctx.lineTo(...at(0.7, 7.2));
  ctx.closePath();
  ctx.fill();
  const [door] = [at(3, 2.6)];
  plate(ctx, WHITE, door[0], door[1], 3.2 * sw, 10.4 * sw, 0.7 * sw);
  for (const x of [8.4, 18.7, 29, 39.3]) {
    const [wx, wy] = at(x, 2.6);
    plate(ctx, WHITE, wx, wy, 8.8 * sw, 4.3 * sw, 0.8 * sw);
  }
  for (const x of [11.2, 36.2]) for (const [r, colour] of [[3.1, WHITE], [2.6, BLACK], [1.2, WHITE]] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(...at(x, 13.7), r * sw, 0, Math.PI * 2);
    ctx.fill();
  }
  says(ctx, p, FLAG_LINES.stop, BLACK);
}

/** The timetable's columns: the stops down its side and when each bus calls, nothing on it real. */
export const CALLS = [['Kelby, Market Place', '0712', '0912', '1112', '1412', '1712'], ['Thornby Turn', '0724', '0924', '1124', '1424', '1724'], ['Nether Thornby', '0727', '0927', '1127', '1427', '1727'], ['Haddon', '0739', '0939', '1139', '1439', '1739'], ['Ashwell, Church', '0751', '0951', '1151', '1451', '1751']] as const;

/** The same stops the other way about, an hour or so later. */
export const BACK = CALLS.map(([name], i) => [name, ...[8, 10, 12, 15, 18].map((h) => `${String(h).padStart(2, '0')}${[45, 33, 30, 18, 6].map((m) => String(m).padStart(2, '0'))[i]}`)]).reverse();

/** The timetable's sheet: the route on a green band, a table each way with the stop's own row marked, and the small print. */
function times(ctx: Ctx, p: Patch): void {
  ctx.fillStyle = '#f6f4ea';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = '#1d5b3c';
  ctx.fillRect(p.x, p.y, p.w, 62);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd84a';
  ctx.fillRect(p.x + 10, p.y + 10, 52, 42);
  ctx.fillStyle = '#12301f';
  ctx.textAlign = 'center';
  ctx.font = `bold 32px ${SANS}`;
  ctx.fillText('12', p.x + 36, p.y + 32, 46);
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'left';
  ctx.font = `bold 20px ${SANS}`;
  ctx.fillText('Kelby to Ashwell', p.x + 74, p.y + 22, 214);
  ctx.font = `15px ${SANS}`;
  ctx.fillText('Mondays to Saturdays', p.x + 74, p.y + 45, 214);
  const table = (y: number, title: string, rows: ReadonlyArray<readonly string[]>): void => {
    ctx.fillStyle = '#1d2a24';
    ctx.font = `bold 15px ${SANS}`;
    ctx.fillText(title, p.x + 10, y + 9, 280);
    rows.forEach((row, i) => {
      const ty = y + 22 + i * 22;
      ctx.fillStyle = row[0] === 'Nether Thornby' ? '#ffe58a' : i % 2 ? '#e4eade' : '#f6f4ea';
      ctx.fillRect(p.x + 8, ty, p.w - 16, 22);
      ctx.fillStyle = '#1d2a24';
      row.forEach((t, k) => {
        ctx.font = `${k && row[0] !== 'Nether Thornby' ? '' : 'bold '}12px ${SANS}`;
        ctx.fillText(t, p.x + 11 + (k ? 120 + (k - 1) * 33 : 0), ty + 12, k ? 30 : 108);
      });
    });
  };
  table(p.y + 70, 'To Ashwell', CALLS);
  table(p.y + 214, 'To Kelby', BACK);
  ctx.fillStyle = '#39443d';
  ctx.font = `13px ${SANS}`;
  ['Please put out your hand to stop the bus.', 'No service on Sundays or bank holidays.', 'Dogs ride at the driver\'s discretion.'].forEach((t, i) => ctx.fillText(t, p.x + 12, p.y + 370 + i * 19, p.w - 24));
}

/** The bus company's notice pinned up in the shelter. */
function notice(ctx: Ctx, p: Patch): void {
  ctx.fillStyle = '#f7d64e';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = '#1b1b1b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [text, y, size, bold] of [['SHEEP', 30, 30, 1], ['ON THE ROAD', 58, 19, 1], ['The 12 may run', 96, 16, 0], ['late on market', 116, 16, 0], ['days. Sorry.', 136, 16, 0], ['Kelby Buses', 184, 17, 1]] as const) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${SANS}`;
    ctx.fillText(text, p.x + p.w / 2, p.y + y, p.w - 16);
  }
}

let material: MeshStandardMaterial | null = null;
/** The bus stops' one sheet as a material, made once for the farm. */
export function busStopSheet(): MeshStandardMaterial {
  if (material) return material;
  const random = stream(1548, 'busStopSheet');
  const P = BUS_PATCHES;
  material = cutSheetMaterial(canvasTexture(BUS_SHEET.w, BUS_SHEET.h, (ctx: Ctx) => {
    stopFace(ctx, P.stop);
    for (const [patch, line] of [[P.village, FLAG_LINES.names.village], [P.road, FLAG_LINES.names.road]] as const) {
      ctx.fillStyle = BLACK;
      ctx.fillRect(patch.x, patch.y, patch.w, patch.h);
      plate(ctx, '#ffd84a', patch.x + 6, patch.y + 3, patch.w - 12, patch.h - 9, 6);
      says(ctx, patch, line, BLACK);
      weather(ctx, random, patch, 0.8);
    }
    weather(ctx, random, P.stop, 0.8);
    ctx.fillStyle = '#23402f';
    ctx.fillRect(P.board.x, P.board.y, P.board.w, P.board.h);
    ctx.strokeStyle = '#d9c98e';
    ctx.lineWidth = 3;
    ctx.strokeRect(P.board.x + 9, P.board.y + 9, P.board.w - 18, P.board.h - 18);
    says(ctx, P.board, { text: 'NETHER THORNBY', y: 0.53, size: 0.58, wide: 0.86 }, '#f0e6c4', SERIF);
    weather(ctx, random, P.board);
    times(ctx, P.times);
    notice(ctx, P.notice);
    ctx.fillStyle = '#f1efe6';
    ctx.fillRect(P.ticket.x, P.ticket.y, P.ticket.w, P.ticket.h);
    ctx.fillStyle = '#5a5f66';
    for (let i = 0; i < 9; i++) ctx.fillRect(P.ticket.x + 6, P.ticket.y + 10 + i * 9, 22 + random() * 20, 3);
    const s = P.steel; // galvanised, its spangle in soft greys
    ctx.fillStyle = '#9aa0a3';
    ctx.fillRect(s.x - 6, s.y - 6, s.w + 12, s.h + 12);
    for (let i = 0; i < 500; i++) {
      const v = 138 + Math.round(random() * 42);
      ctx.fillStyle = `rgba(${v},${v + 4},${v + 6},0.35)`;
      ctx.fillRect(s.x + random() * (s.w - 14), s.y + random() * (s.h - 10), 4 + random() * 10, 3 + random() * 7);
    }
    weather(ctx, random, s, 0.7);
    ctx.fillStyle = '#3a4029';
    ctx.fillRect(P.moss.x - 3, P.moss.y - 3, P.moss.w + 6, P.moss.h + 6);
    for (let k = 0; k < 90; k++) { // moss, in low cushions, its patches cut to a ragged edge on the roof
      const [a, r] = [random(), random()];
      const [cx, cy, size] = [22 + a * (P.moss.w - 44), 18 + r * (P.moss.h - 36), 6 + random() * 9];
      const tone = random() * 16;
      for (let i = 0; i < 34; i++) {
        const [b, d] = [random() * Math.PI * 2, Math.sqrt(random())];
        const lit = tone + random() * 22 * (1 - d);
        ctx.fillStyle = `rgb(${Math.round(56 + lit)},${Math.round(64 + lit)},${Math.round(38 + lit * 0.5)})`;
        ctx.beginPath();
        ctx.arc(P.moss.x + cx + Math.cos(b) * d * size * 1.3, P.moss.y + cy + Math.sin(b) * d * size * 0.75, 2 + random() * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }), 0);
  material.name = 'bus stop sheet';
  return material;
}
