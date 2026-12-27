// The one sheet the telephone kiosk is painted from (#1545): its red paint, its lettered glass and all there is inside it, so the whole of it is one material; and the same sheet as it is
// lit after dark, black where the light doesn't reach. A thing's place on it is a rectangle in px (`KIOSK_SHEET`), its uv from `onSheet` (shopFrontTextures.ts).

import type { CanvasTexture } from 'three';
import { stream } from '../core/random.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { FITTINGS, GLAZING, KIOSK_NUMBER, PANEL, SIGN_GLASS, telephoneLetters } from './phoneKiosk.ts';
import type { Patch } from './shopFrontTextures.ts';

type Ctx = CanvasRenderingContext2D;
type Random = () => number;

export const KIOSK_SIZE = { w: 1024, h: 1024 };
/** m: what the side's patch covers, along and up. */
export const SIDE_PATCH = { w: 0.92, h: 2.5 };
/** Where each thing is on the sheet. */
export const KIOSK_SHEET = {
  side: { x: 0, y: 0, w: 352, h: 980 }, roof: { x: 364, y: 0, w: 230, h: 230 }, gold: { x: 794, y: 70, w: 60, h: 60 }, steel: { x: 934, y: 0, w: 60, h: 60 }, dark: { x: 934, y: 140, w: 40, h: 40 }, umber: { x: 984, y: 140, w: 30, h: 40 },
  brass: { x: 894, y: 140, w: 30, h: 40 }, slab: { x: 524, y: 714, w: 150, h: 150 },
  sign: { x: 364, y: 880, w: 640, h: 97 },
  inside: { x: 604, y: 0, w: 180, h: 180 }, cream: { x: 794, y: 0, w: 60, h: 60 }, black: { x: 864, y: 0, w: 60, h: 60 }, paper: { x: 864, y: 70, w: 60, h: 60 }, crackle: { x: 934, y: 70, w: 60, h: 60 },
  bulb: { x: 794, y: 140, w: 40, h: 40 }, leather: { x: 844, y: 140, w: 40, h: 40 }, floor: { x: 364, y: 714, w: 150, h: 150 },
  dial: { x: 604, y: 190, w: 150, h: 150 }, pull: { x: 764, y: 190, w: 64, h: 184 }, mirror: { x: 838, y: 190, w: 130, h: 108 }, help: { x: 838, y: 308, w: 130, h: 80 }, place: { x: 838, y: 400, w: 130, h: 139 },
  left: { x: 364, y: 240, w: 150, h: 354 }, right: { x: 524, y: 350, w: 150, h: 354 }, coins: { x: 684, y: 550, w: 150, h: 301 }, spines: { x: 844, y: 550, w: 170, h: 220 },
} satisfies Record<string, Patch>;
export type KioskPatch = keyof typeof KIOSK_SHEET;

/** What the lamp inside shows of each thing after dark, 0 to 1; what isn't named is outside and stays dark. */
const LIT: Partial<Record<KioskPatch, number>> = {
  sign: 1, bulb: 1, cream: 0.8, inside: 0.6, black: 0.7, crackle: 0.7, paper: 0.65, leather: 0.5, floor: 0.55, dial: 0.6, pull: 0.55, mirror: 0.55, help: 0.6, place: 0.6, left: 0.6, right: 0.6, coins: 0.6, spines: 0.5,
};

const RED = '#b8161c';
const EDGE = 5; // px a thing's own colour runs on past its patch, so the red round it doesn't show along its edges from further off
const FONT = 'Arial, Helvetica, sans-serif';

/** Soft blotches and fine specks over `p`, so no paint is one colour. */
function worn(ctx: Ctx, random: Random, p: Patch, blots: number, specks: number, strength: number): void {
  for (let i = 0; i < blots; i++) {
    const [x, y, r] = [p.x + random() * p.w, p.y + random() * p.h, p.w * (0.08 + random() * 0.3)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const pale = random() < 0.4;
    const c = pale ? '236,120,104' : '40,4,8';
    g.addColorStop(0, `rgba(${c},${strength * (pale ? 0.45 : 1) * (0.4 + random() * 0.6)})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < specks; i++) {
    ctx.fillStyle = `rgba(${random() < 0.6 ? '30,6,8' : '255,190,170'},${strength * (0.4 + random())})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 1 + random() * 1.6, 1 + random() * 1.6);
  }
}

/** One side's paint over all of its height: streaks down from the mouldings, dirt splashed up the foot, and the shade that gathers in the frames. */
function side(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = RED;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  worn(ctx, random, p, 46, 200, 0.15);
  for (let i = 0; i < 7; i++) { // where the sun has had it: broad, pale and pinker, most of it high up
    const [x, y, r] = [p.x + random() * p.w, p.y + random() ** 1.6 * p.h, p.w * (0.35 + random() * 0.4)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(226,104,92,${0.1 + random() * 0.12})`);
    g.addColorStop(1, 'rgba(226,104,92,0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x, Math.max(p.y, y - r), p.w, r * 2);
  }
  const X = (x: number): number => p.x + (x / SIDE_PATCH.w + 0.5) * p.w;
  const Y = (y: number): number => p.y + (1 - y / SIDE_PATCH.h) * p.h;
  for (let i = 0; i < 26; i++) { // the rain's streaks, from under the band and the glazing, thickest by their corners
    const [u, high] = [random(), random() < 0.45];
    const [x, y] = [X((random() < 0.5 ? -1 : 1) * (0.36 - 0.34 * u * u)), high ? Y(PANEL.head) : Y(GLAZING.foot)];
    const long = 12 + random() ** 2 * 120;
    const g = ctx.createLinearGradient(0, y, 0, y + long);
    g.addColorStop(0, `rgba(36,8,10,${0.1 + random() * 0.14})`);
    g.addColorStop(1, 'rgba(36,8,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + random() ** 2 * 7, long);
  }
  const foot = ctx.createLinearGradient(0, Y(0.5), 0, Y(0));
  foot.addColorStop(0, 'rgba(46,34,26,0)');
  foot.addColorStop(0.7, 'rgba(46,34,26,0.24)');
  foot.addColorStop(1, 'rgba(46,34,26,0.62)');
  ctx.fillStyle = foot;
  ctx.fillRect(p.x, Y(0.5), p.w, Y(0) - Y(0.5));
  for (let i = 0; i < 150; i++) { // splashes
    ctx.fillStyle = `rgba(62,48,36,${0.15 + random() * 0.35})`;
    ctx.fillRect(p.x + random() * p.w, Y(0.36 * random() ** 2), 1 + random() * 2, 1 + random() * 2);
  }
  for (const [x, r] of [[-0.41, 26], [0.4, 18], [0.12, 11]]) { // rust coming through at the foot
    const g = ctx.createRadialGradient(X(x), Y(0.1), 0, X(x), Y(0.1), r);
    g.addColorStop(0, 'rgba(112,58,28,0.7)');
    g.addColorStop(0.5, 'rgba(112,58,28,0.35)');
    g.addColorStop(1, 'rgba(112,58,28,0)');
    ctx.fillStyle = g;
    ctx.fillRect(X(x) - r, Y(0.1) - r, r * 2, r * 2);
  }
  ctx.strokeStyle = 'rgba(30,4,8,0.42)';
  ctx.lineWidth = 2.4;
  for (const [half, y0, y1] of [[PANEL.half - 0.01, PANEL.foot + 0.01, PANEL.head - 0.01], [GLAZING.half + 0.006, GLAZING.foot - 0.006, GLAZING.head + 0.006]]) {
    ctx.strokeRect(X(-half), Y(y1), X(half) - X(-half), Y(y0) - Y(y1));
  }
  ctx.fillStyle = 'rgba(30,4,8,0.35)';
  ctx.fillRect(p.x, Y(2.119), p.w, 3); // under the moulding over the door
  for (let i = 0; i < 26; i++) { // chips to the undercoat, on the posts' edges and the plinth
    ctx.fillStyle = random() < 0.5 ? '#5d2a24' : '#8a7c74';
    const low = random() < 0.5;
    ctx.fillRect(low ? p.x + random() * p.w : X((random() < 0.5 ? -1 : 1) * (0.4 + random() * 0.03)), low ? Y(0.13 * random()) : Y(0.2 + random() * 1.8), 1 + random() * 2.4, 1 + random() * 3);
  }
}

/** The roof from above: sunned paler on the crown, with moss and dirt at its rim and what the rooks left. */
function roof(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#b0191e';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  worn(ctx, random, p, 30, 160, 0.2);
  const [cx, cy] = [p.x + p.w / 2, p.y + p.h / 2];
  const sun = ctx.createRadialGradient(cx, cy, 0, cx, cy, p.w * 0.5);
  sun.addColorStop(0, 'rgba(240,150,130,0.3)');
  sun.addColorStop(1, 'rgba(255,170,150,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  for (let i = 0; i < 260; i++) {
    const [a, r] = [random() * Math.PI * 2, p.w * (0.5 - random() ** 2 * 0.22)];
    ctx.fillStyle = `rgba(${random() < 0.5 ? '74,72,44' : '40,30,26'},${0.12 + random() * 0.3})`;
    ctx.fillRect(Math.min(p.x + p.w - 4, Math.max(p.x, cx + Math.cos(a) * r)), Math.min(p.y + p.h - 4, Math.max(p.y, cy + Math.sin(a) * r)), 1 + random() * 3, 1 + random() * 3);
  }
  ctx.fillStyle = 'rgba(228,226,214,0.8)';
  for (const [x, y, r] of [[0.32, 0.4, 4], [0.34, 0.45, 2.4], [0.68, 0.7, 3]]) {
    ctx.beginPath();
    ctx.arc(p.x + p.w * x, p.y + p.h * y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Opal glass lettered in black, a little yellowed at its edge. */
function sign(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#f3efe2';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(120,96,50,${0.015 + random() * 0.03})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 10 + random() * 50, 2 + random() * 8);
  }
  ctx.strokeStyle = 'rgba(70,56,40,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = '#17171a';
  const scale = p.w / (SIGN_GLASS.half * 2);
  for (const { outlines } of telephoneLetters()) {
    ctx.beginPath();
    for (const o of outlines) {
      o.forEach(([x, y], i) => {
        const at: [number, number] = [p.x + p.w / 2 + x * scale, p.y + p.h / 2 - y * scale];
        if (i) ctx.lineTo(...at);
        else ctx.moveTo(...at);
      });
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
}

/** Words on a card about its middle, `size` px. */
function say(ctx: Ctx, text: string, x: number, y: number, size: number, { colour = '#1b1b1d', weight = 'bold', align = 'center', wide = 1000 }: { colour?: string, weight?: string, align?: CanvasTextAlign, wide?: number } = {}): void {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, wide);
}

/** A card's paper with a margin, aged. */
function card(ctx: Ctx, random: Random, p: Patch, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(110,84,40,${0.02 + random() * 0.04})`;
    ctx.fillRect(p.x + random() * p.w * 0.9, p.y + random() * p.h * 0.95, 4 + random() * p.w * 0.1, 2 + random() * p.h * 0.05);
  }
}

/** What to do, in steps: a card with a heading and lines under each number. */
function steps(ctx: Ctx, random: Random, p: Patch, heading: readonly string[], lines: ReadonlyArray<readonly [string, string]>): void {
  card(ctx, random, p, '#efe9d4');
  ctx.fillStyle = '#8f1218';
  ctx.fillRect(p.x + 6, p.y + 6, p.w - 12, 46);
  heading.forEach((t, i) => say(ctx, t, p.x + p.w / 2, p.y + 20 + i * 19, 15, { colour: '#fbf6e6', wide: p.w - 20 }));
  const pitch = (p.h - 64) / lines.length;
  lines.forEach(([a, b], i) => {
    const y = p.y + 64 + i * pitch;
    say(ctx, `${i + 1}`, p.x + 14, y + pitch * 0.42, 20, { colour: '#8f1218' });
    say(ctx, a, p.x + 28, y + pitch * 0.28, 13, { align: 'left', wide: p.w - 34 });
    say(ctx, b, p.x + 28, y + pitch * 0.58, 11, { align: 'left', weight: 'normal', wide: p.w - 34 });
    ctx.fillStyle = 'rgba(40,30,20,0.3)';
    ctx.fillRect(p.x + 8, y + pitch - 4, p.w - 16, 1);
  });
}

/** The coin box's front: its two buttons' plates, the slots over them, the cup the pennies come back in and the cash box's door with its lock. */
function coins(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#25272a';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  worn(ctx, random, p, 10, 500, 0.12);
  ctx.strokeStyle = '#4c5054';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x + 6, p.y + 6, p.w - 12, p.h * 0.66);
  ctx.strokeRect(p.x + 6, p.y + p.h * 0.72, p.w - 12, p.h * 0.25);
  ctx.fillStyle = '#b9bcbd';
  ctx.fillRect(p.x + 18, p.y + 16, p.w - 36, 34); // the slots' plate
  ctx.fillStyle = '#101113';
  for (const [x, w] of [[0.24, 5], [0.46, 6], [0.7, 7]]) ctx.fillRect(p.x + p.w * x, p.y + 20, w, 18);
  ['1d', '6d', '1/-'].forEach((t, i) => say(ctx, t, p.x + p.w * [0.26, 0.48, 0.72][i], p.y + 44, 9));
  for (const { says: t, x, y } of FITTINGS.coins.buttons) {
    ctx.fillStyle = '#d9d6c9';
    ctx.beginPath();
    ctx.arc(p.x + p.w * x, p.y + p.h * y, 23, 0, Math.PI * 2);
    ctx.fill();
    say(ctx, t, p.x + p.w * x, p.y + p.h * y - 14, 13);
  }
  say(ctx, 'TO SPEAK', p.x + p.w * 0.29, p.y + p.h * 0.4, 9, { colour: '#d9d6c9', wide: 60 });
  say(ctx, 'COINS BACK', p.x + p.w * 0.71, p.y + p.h * 0.54, 9, { colour: '#d9d6c9', wide: 60 });
  ctx.fillStyle = '#8d9193';
  ctx.fillRect(p.x + 20, p.y + p.h * 0.53, 46, 34);
  ctx.fillStyle = '#0c0d0e';
  ctx.fillRect(p.x + 25, p.y + p.h * 0.53 + 5, 36, 24);
  ctx.fillStyle = '#c0a75a';
  ctx.beginPath();
  ctx.arc(p.x + p.w / 2, p.y + p.h * 0.84, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1408';
  ctx.fillRect(p.x + p.w / 2 - 1, p.y + p.h * 0.84 - 5, 2, 10);
}

/** The slab it stands on: poured concrete, its grit showing, darker where the wet gathers at its edges. */
function concrete(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#9b9a93';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${random() < 0.55 ? '52,50,44' : '226,224,214'},${0.08 + random() * 0.2})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 1 + random() * 1.5, 1 + random() * 1.5);
  }
  for (let i = 0; i < 160; i++) {
    const edge = random() < 0.5 ? random() ** 3 * 0.12 : 1 - random() ** 3 * 0.12;
    const [u, v] = random() < 0.5 ? [edge, random()] : [random(), edge];
    ctx.fillStyle = `rgba(${random() < 0.4 ? '70,78,44' : '46,42,36'},${0.1 + random() * 0.2})`;
    ctx.fillRect(p.x + u * (p.w - 4), p.y + v * (p.h - 4), 1 + random() * 3, 1 + random() * 3);
  }
}

/** The telephone's dial: ten holes over their figures round a card with the number. */
function dial(ctx: Ctx, p: Patch): void {
  const [cx, cy, r] = [p.x + p.w / 2, p.y + p.h / 2, p.w / 2];
  ctx.fillStyle = '#0f1012';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = '#b7babb';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  '1234567890'.split('').forEach((n, i) => {
    const a = ((-60 - i * 28) * Math.PI) / 180;
    const [x, y] = [cx - Math.cos(a) * r * -0.68, cy + Math.sin(a) * r * 0.68];
    ctx.fillStyle = '#f1ecdc';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.155, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a3c3e';
    ctx.lineWidth = 2;
    ctx.stroke();
    say(ctx, n, x, y + 0.5, 15);
  });
  ctx.fillStyle = '#f1ecdc';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  say(ctx, '960', cx, cy - 7, 12);
  say(ctx, '274', cx, cy + 8, 12);
}

/** Two directories' spines and a pile of leaflets', standing in the shelf. */
function spines(ctx: Ctx, p: Patch): void {
  const book = (x: number, w: number, colour: string, ink: string, title: string, band: string): void => {
    ctx.fillStyle = colour;
    ctx.fillRect(p.x + x, p.y, w, p.h);
    ctx.fillStyle = band;
    ctx.fillRect(p.x + x, p.y + 16, w, 7);
    ctx.fillRect(p.x + x, p.y + p.h - 26, w, 7);
    ctx.save();
    ctx.translate(p.x + x + w / 2, p.y + p.h / 2);
    ctx.rotate(-Math.PI / 2);
    say(ctx, title, 0, 0, Math.min(17, w * 0.42), { colour: ink, wide: p.h - 60 });
    ctx.restore();
  };
  const third = p.w / 3;
  book(0, third, '#d9cba4', '#1f2a4c', 'THORNBY & DALES A-K', '#1f2a4c');
  book(third, third, '#d4c598', '#1f2a4c', 'THORNBY & DALES L-Z', '#1f2a4c');
  book(third * 2, third, '#c98d3c', '#2a1a0c', 'CLASSIFIED TRADES', '#2a1a0c');
}

/** Everything, in its place. */
function paintKiosk(ctx: Ctx, random: Random): void {
  const P = KIOSK_SHEET;
  const flat = (p: Patch, colour: string, blots = 6, strength = 0.1): void => {
    ctx.fillStyle = colour;
    ctx.fillRect(p.x - EDGE, p.y - EDGE, p.w + EDGE * 2, p.h + EDGE * 2);
    worn(ctx, random, p, blots, 120, strength);
  };
  flat({ x: 0, y: 0, ...KIOSK_SIZE }, RED, 0, 0); // red between the patches, so none bleeds dark into the paint from far off
  for (const [p, colour] of [[P.coins, '#232629'], [P.spines, '#2a2a2a'], [P.dial, '#1a1b1d'], [P.mirror, '#a9bac0'], [P.left, '#e8e0c8'], [P.right, '#e8e0c8'], [P.place, '#e8e0c8']] as const) flat(p, colour, 0, 0);
  side(ctx, random, P.side);
  roof(ctx, random, P.roof);
  flat(P.gold, '#d2a53c', 6, 0.12);
  flat(P.umber, '#6d4a1c', 3, 0.1); // the hollows of the crown
  flat(P.steel, '#b4b8ba', 6, 0.06);
  const d = P.dark; // the pull's hollow, lighter towards its lower lip
  const cup = ctx.createLinearGradient(0, d.y, 0, d.y + d.h);
  cup.addColorStop(0, '#0d0e0f');
  cup.addColorStop(0.55, '#3a3d3f');
  cup.addColorStop(1, '#8b9092');
  ctx.fillStyle = cup;
  ctx.fillRect(d.x, d.y, d.w, d.h);
  flat(P.brass, '#a98a42', 3, 0.1);
  sign(ctx, random, P.sign);
  flat(P.inside, '#a0151b', 20, 0.14);
  flat(P.cream, '#e6dfca', 8, 0.07);
  flat(P.black, '#1a1b1d', 5, 0.05);
  flat(P.paper, '#ddd4ba', 6, 0.08);
  flat(P.crackle, '#2c2f32', 8, 0.12);
  const k = P.crackle; // a cover's edge and its screws
  ctx.strokeStyle = 'rgba(8,9,10,0.75)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(k.x + 4, k.y + 3, k.w - 8, k.h - 6);
  ctx.fillStyle = '#8d9294';
  for (const [x, y] of [[8, 7], [52, 7], [8, 53], [52, 53]]) ctx.fillRect(k.x + x - 1, k.y + y - 1, 2.5, 2.5);
  flat(P.bulb, '#fff4d2', 0, 0);
  flat(P.leather, '#5a3a22', 6, 0.12);
  flat(P.floor, '#8d8a82', 30, 0.14);
  concrete(ctx, random, P.slab);
  const f = P.floor; // the floor trodden dark before the shelf, leaves and dirt at its edges
  const trod = ctx.createRadialGradient(f.x + 75, f.y + 70, 6, f.x + 75, f.y + 70, 62);
  trod.addColorStop(0, 'rgba(48,44,38,0.42)');
  trod.addColorStop(1, 'rgba(48,44,38,0)');
  ctx.fillStyle = trod;
  ctx.fillRect(f.x, f.y, f.w, f.h);
  for (const [x, y, turn] of [[24, 128, 0.5], [120, 24, 2], [134, 118, 1.2]]) {
    ctx.fillStyle = '#7a4d1e';
    ctx.beginPath();
    ctx.ellipse(f.x + x, f.y + y, 7, 3.4, turn, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 90; i++) {
    const edge = random() < 0.5;
    const [u, v] = [random(), random() < 0.5 ? random() ** 3 * 0.3 : 1 - random() ** 3 * 0.3];
    ctx.fillStyle = `rgba(48,38,26,${0.2 + random() * 0.4})`;
    ctx.fillRect(f.x + (edge ? u : v) * (f.w - 4), f.y + (edge ? v : u) * (f.h - 4), 1 + random() * 3, 1 + random() * 3);
  }
  dial(ctx, P.dial);
  ctx.fillStyle = '#9c1419';
  ctx.fillRect(P.pull.x, P.pull.y, P.pull.w, P.pull.h);
  [...'PULL'].forEach((c, i) => say(ctx, c, P.pull.x + P.pull.w / 2, P.pull.y + 32 + i * 40, 38, { colour: '#f6f1e2' }));
  const m = P.mirror;
  const glass = ctx.createLinearGradient(m.x, m.y, m.x + m.w, m.y + m.h);
  for (const [t, c] of [[0, '#8fa3ab'], [0.45, '#d5e0e2'], [0.55, '#a9bac0'], [1, '#6d7f86']] as const) glass.addColorStop(t, c);
  ctx.fillStyle = glass;
  ctx.fillRect(m.x, m.y, m.w, m.h);
  card(ctx, random, P.help, '#a31219');
  say(ctx, 'EMERGENCY', P.help.x + 65, P.help.y + 17, 16, { colour: '#fbf6e6' });
  say(ctx, '999', P.help.x + 65, P.help.y + 42, 28, { colour: '#fbf6e6' });
  say(ctx, 'Fire · Police · Ambulance', P.help.x + 65, P.help.y + 66, 10, { colour: '#fbf6e6', weight: 'normal' });
  card(ctx, random, P.place, '#f1ecdc');
  say(ctx, 'YOU ARE SPEAKING', P.place.x + 65, P.place.y + 18, 12);
  say(ctx, 'FROM', P.place.x + 65, P.place.y + 33, 12);
  say(ctx, 'NETHER THORNBY', P.place.x + 65, P.place.y + 62, 15, { colour: '#8f1218', wide: 122 });
  say(ctx, KIOSK_NUMBER, P.place.x + 65, P.place.y + 88, 17, { wide: 122 });
  say(ctx, 'by the shop', P.place.x + 65, P.place.y + 114, 12, { weight: 'normal' });
  steps(ctx, random, P.left, ['HOW TO', 'MAKE A CALL'], [
    ['Lift the handset', 'listen for the tone'], ['Put in your coins', 'four pennies or more'], ['Dial the number', 'let the dial run back'], ['When they answer', 'press button A'], ['No reply?', 'press B for your coins'],
  ]);
  steps(ctx, random, P.right, ['CALLS AND', 'CHARGES'], [
    ['Local calls', '3 minutes for 4d'], ['Trunk calls', 'dial 0, ask for trunks'], ['Directory', 'dial 192'], ['The time', 'dial 952'], ['Out of order?', 'tell the post office'],
  ]);
  coins(ctx, random, P.coins);
  spines(ctx, P.spines);
}

/** The kiosk's sheet, or as its lamp lights it after dark (`lit`). */
export function phoneKioskTexture(lit = false): CanvasTexture<HTMLCanvasElement> {
  return canvasTexture(KIOSK_SIZE.w, KIOSK_SIZE.h, (ctx, w, h) => {
    paintKiosk(ctx, stream(1545, 'phoneKiosk'));
    if (!lit) return;
    const at = new Map<Patch, number>();
    for (const [name, k] of Object.entries(LIT)) for (const [n, p] of Object.entries(KIOSK_SHEET)) if (n === name) at.set(p, k);
    ctx.globalCompositeOperation = 'multiply';
    for (const [p, k] of at) {
      ctx.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(232 * k)},${Math.round(186 * k)})`; // a warm bulb's light on it
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
    const s = KIOSK_SHEET.sign; // the bulb hangs behind the middle of each glass
    const glow = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0);
    for (const [t, c] of [[0, '#8f887c'], [0.3, '#dcd6ca'], [0.5, '#ffffff'], [0.7, '#dcd6ca'], [1, '#8f887c']] as const) glow.addColorStop(t, c);
    ctx.fillStyle = glow;
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; // all the rest, and between the patches
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    for (const p of at.keys()) ctx.rect(p.x, p.y, p.w, p.h);
    ctx.fill('evenodd');
  });
}
