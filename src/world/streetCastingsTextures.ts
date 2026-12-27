// The one sheet the pillar box, the lamp posts and the street bench are painted from (#1546), so all of them are one material: red paint and black over cast iron, the pillar box's front with
// its crown and POST OFFICE in relief, its collection plate, the bench's weathered slats, and a number plate for each lamp. Two small sheets go with it, the same places on them: what the
// lamp lights after dark, and how rough each thing is. A thing's place is a rectangle in px (`CASTINGS`), its uv from `onSheet` (shopFrontTextures.ts).

import type { CanvasTexture } from 'three';
import { stream } from '../core/random.ts';
import { crownJewels, crownShape, relief } from './castRelief.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { LETTER, wordLines } from './postOfficeFace.ts';
import { CAST_CROWN, CAST_WORDS, DOOR, HINGES, LOCK, PLATE, PLATE_FACE, PLATE_LINES, PULL, SLOT, alongDoor } from './streetCastings.ts';
import type { Patch } from './shopFrontTextures.ts';

type Ctx = CanvasRenderingContext2D;
type Random = () => number;

export const CASTINGS_SIZE = { w: 1024, h: 1024 };
/** m: what the front's patch covers of the door: along its curve and up from its foot. */
export const FRONT_PATCH = { w: 2 * DOOR.half * DOOR.out, h: DOOR.head - DOOR.foot };
/** m: what the post's patch covers, up from its foot. */
export const POST_PATCH = { foot: -0.12, h: 4.46 };
/** How many slats there are to tell apart on the timber's patch, one above another. */
export const GRAINS = 6;
/** Where each thing is on the sheet. */
export const CASTINGS = {
  front: { x: 0, y: 0, w: 380, h: 764 }, plate: { x: 0, y: 772, w: 190, h: 246 }, red: { x: 390, y: 0, w: 256, h: 256 }, cap: { x: 656, y: 0, w: 160, h: 160 }, flutes: { x: 826, y: 0, w: 76, h: 58 },
  post: { x: 912, y: 0, w: 108, h: 764 }, iron: { x: 390, y: 266, w: 256, h: 230 }, timber: { x: 390, y: 506, w: 512, h: 258 }, numbers: { x: 200, y: 776, w: 512, h: 144 },
  bolt: { x: 656, y: 170, w: 40, h: 40 }, dark: { x: 706, y: 170, w: 40, h: 40 }, opal: { x: 756, y: 170, w: 40, h: 40 }, enamel: { x: 806, y: 170, w: 60, h: 40 }, lock: { x: 656, y: 220, w: 60, h: 60 },
  endGrain: { x: 726, y: 220, w: 60, h: 40 }, vent: { x: 796, y: 220, w: 60, h: 40 },
} satisfies Record<string, Patch>;
export type Casting = keyof typeof CASTINGS;
const isCasting = (name: string): name is Casting => name in CASTINGS;
const NAMES = Object.keys(CASTINGS).filter(isCasting);

/** A lamp's number plate on the sheet, eight to a row, from 1. */
export const NUMBERS = 24;
export const numberPatch = (n: number): Patch => {
  const i = (n - 1) % NUMBERS;
  return { x: CASTINGS.numbers.x + (i % 8) * 64 + 2, y: CASTINGS.numbers.y + Math.floor(i / 8) * 48 + 2, w: 60, h: 44 };
};

/** What the lamp lights after dark, 0 to 1: itself, and the white enamel over and under it. The rest is outside and stays dark. */
const LIT: Partial<Record<Casting, number>> = { opal: 1, enamel: 0.62 };
/** How rough each thing is, 0 to 1; what isn't named is paint with a sheen. */
const ROUGH: Partial<Record<Casting, number>> = { iron: 0.62, post: 0.55, timber: 0.93, endGrain: 0.95, plate: 0.28, front: 0.36, red: 0.36, cap: 0.45, flutes: 0.36, dark: 0.9, bolt: 0.5 };
const SHEEN = 0.46;

const RED = '#b3151b'; // the lane's lamp box's (villageTextures.ts)
/** What goes all the way round a thing: its colour, its marks laid three times over a patch apart so that what runs off one side comes on at the other and there is no seam behind. */
const ROUND: Partial<Record<Casting, string>> = { red: RED, post: '#1d2124', iron: '#1e2225' };
const EDGE = 4; // px a thing's own colour runs on past its patch, so its neighbour's doesn't show along its edges from further off
const FONT = 'Arial, Helvetica, sans-serif';

/** A soft round mark. */
function blot(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Draws only inside `p` (and the edge it runs on past it). */
function within(ctx: Ctx, p: Patch, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x - EDGE, p.y - EDGE, p.w + EDGE * 2, p.h + EDGE * 2);
  ctx.clip();
  draw();
  ctx.restore();
}

/** The colour under everything on a patch, and a little past it. */
function ground(ctx: Ctx, p: Patch, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(p.x - EDGE, p.y - EDGE, p.w + EDGE * 2, p.h + EDGE * 2);
}

/** Paint over cast iron: a colour (none where it is down already), its soft tones, the casting's fine grain under it and pinholes in it. */
function paint(ctx: Ctx, random: Random, p: Patch, colour: string | null, [dark, pale]: readonly [string, string], { blots = 40, grain = 500, strength = 1 } = {}): void {
  if (colour) ground(ctx, p, colour);
  for (let i = 0; i < blots; i++) {
    const light = random() < 0.45;
    blot(ctx, p.x + random() * p.w, p.y + random() * p.h, 12 + random() * Math.min(70, p.w * 0.4), light ? pale : dark, strength * (light ? 0.07 : 0.15) * (0.4 + random()));
  }
  for (let i = 0; i < grain; i++) {
    ctx.fillStyle = `rgba(${random() < 0.55 ? dark : pale},${strength * (0.05 + random() * 0.13)})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 1 + random() * 2.2, 1 + random() * 1.8);
  }
}

/** Where paint has chipped off an edge: a ragged spot of undercoat or of rusted iron, dark at its lower edge and rust creeping out from it. */
function chip(ctx: Ctx, random: Random, x: number, y: number): void {
  const r = 0.9 + random() * 1.7;
  const [turn, long] = [random() * 3, 0.7 + random() * 0.9];
  const spot = (by: number, over: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const [a, out] = [turn + (i / 6) * Math.PI * 2, r * over * (i % 2 ? 0.72 : 1.1)];
      const [px, py] = [x + Math.cos(a) * out + by, y + Math.sin(a) * out * long + by];
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = 'rgba(96,46,24,0.45)';
  spot(0.2, 1.7);
  ctx.fillStyle = 'rgba(18,6,4,0.5)';
  spot(0.6, 1);
  ctx.fillStyle = random() < 0.25 ? '#77706a' : random() < 0.5 ? '#6d3820' : '#3f2820';
  spot(0, 1);
}

/** A run down from (x, y): rain's dirt, or rust. */
function run(ctx: Ctx, x: number, y: number, long: number, wide: number, rgb: string, a: number): void {
  const g = ctx.createLinearGradient(0, y, 0, y + long);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - wide / 2, y);
  ctx.lineTo(x + wide / 2, y);
  ctx.lineTo(x + wide * 0.2, y + long);
  ctx.lineTo(x - wide * 0.2, y + long);
  ctx.fill();
}

const SOOT = ['30,2,4', '255,150,136'] as const;
const COAL = ['0,0,0', '150,158,164'] as const;

/** The pillar box's door: its paint, the shade under what stands off it, the crown and POST OFFICE cast in it, and where weather, keys and hands have worn it. */
function front(ctx: Ctx, random: Random, p: Patch): void {
  paint(ctx, random, p, RED, SOOT, { blots: 70, grain: 1500 });
  const px = p.w / FRONT_PATCH.w;
  const X = (along: number): number => p.x + p.w / 2 + along * px;
  const Y = (y: number): number => p.y + (DOOR.head - y) * px;
  const shade = (half: number, foot: number, head: number, by: number, a: number): void => { // the dirt that gathers round what is raised, softer further out
    for (let i = by; i > 0; i -= 2) {
      ctx.strokeStyle = `rgba(28,2,4,${a * (1 - i / (by + 2))})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(X(-alongDoor(half)) - i, Y(head) - i, alongDoor(half) * 2 * px + i * 2, (head - foot) * px + i * 2);
    }
  };
  shade(SLOT[0].half, SLOT[0].foot, SLOT[0].head, 12, 0.32);
  shade(PLATE[0].half, PLATE[0].foot, PLATE[0].head, 9, 0.3);
  for (let i = 0; i < 16; i++) run(ctx, X((random() * 2 - 1) * alongDoor(SLOT[0].half)), Y(SLOT[0].foot), 30 + random() * 120, 2 + random() * 8, '34,6,6', 0.1 + random() * 0.14);
  for (const s of [-1, 1]) run(ctx, X(s * alongDoor(PLATE[0].half) * 0.94), Y(PLATE[0].foot), 60 + random() * 40, 6, '118,58,26', 0.42); // rust from the frame's corners
  const k = (CAST_CROWN.wide * px) / 116;
  relief(ctx, crownShape(ctx, X(0), Y(CAST_CROWN.y), k), '#c8232a', 1.25);
  crownJewels(ctx, X(0), Y(CAST_CROWN.y), k);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  for (const word of CAST_WORDS) {
    ctx.lineWidth = LETTER.stroke * word.cap * px * 0.92;
    const lines = wordLines(word);
    relief(ctx, (dx, dy) => {
      ctx.beginPath();
      for (const line of lines) line.forEach(([x, y], i) => (i ? ctx.lineTo(X(x) + dx, Y(y) + dy) : ctx.moveTo(X(x) + dx, Y(y) + dy)));
      ctx.stroke();
    }, '#ca252c', 1.1);
  }
  const hand = (angle: number, y: number, r: number): void => blot(ctx, X(alongDoor(angle)), Y(y), r, '24,6,6', 0.4);
  hand(LOCK.angle, LOCK.y, 26);
  hand(PULL.angle, PULL.y, 34);
  for (const y of HINGES.y) run(ctx, X(alongDoor(HINGES.angle)) + 9, Y(y), 60, 7, '118,58,26', 0.5);
  const foot = ctx.createLinearGradient(0, Y(DOOR.foot + 0.3), 0, Y(DOOR.foot));
  foot.addColorStop(0, 'rgba(48,32,24,0)');
  foot.addColorStop(1, 'rgba(48,32,24,0.42)');
  ctx.fillStyle = foot;
  ctx.fillRect(p.x, Y(DOOR.foot + 0.3), p.w, 0.3 * px);
  for (let i = 0; i < 130; i++) { // splashes
    ctx.fillStyle = `rgba(66,50,38,${0.2 + random() * 0.4})`;
    ctx.fillRect(p.x + random() * p.w, Y(DOOR.foot + 0.26 * random() ** 2), 1 + random() * 2, 1 + random() * 2);
  }
  for (let i = 0; i < 46; i++) { // chips, down the door's two edges, along its foot and about the lock
    const at = random();
    if (at < 0.6) chip(ctx, random, X((random() < 0.5 ? -1 : 1) * (alongDoor(DOOR.half) - 0.002 - random() * 0.006)), Y(DOOR.foot + random() * FRONT_PATCH.h));
    else if (at < 0.85) chip(ctx, random, p.x + random() * p.w, Y(DOOR.foot + 0.002 + random() * 0.01));
    else chip(ctx, random, X(alongDoor(LOCK.angle)) + (random() - 0.5) * 34, Y(LOCK.y) + (random() - 0.5) * 34);
  }
}

/** The collection plate: white enamel with a black line round it and its lines of lettering, each held to its width, a chip at a corner and a screw at each end. */
function plate(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#f2f0e6';
  ctx.fillRect(p.x - EDGE, p.y - EDGE, p.w + EDGE * 2, p.h + EDGE * 2);
  for (let i = 0; i < 50; i++) blot(ctx, p.x + random() * p.w, p.y + random() * p.h, 6 + random() * 26, '120,100,60', 0.05);
  const px = p.w / PLATE_FACE.w;
  const Y = (y: number): number => p.y + p.h / 2 - y * px;
  ctx.strokeStyle = '#17171a';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x + 6, p.y + 6, p.w - 12, p.h - 12);
  ctx.fillStyle = '#17171a';
  ctx.fillRect(p.x + 14, Y(0.0635), p.w - 28, 1.4);
  ctx.fillRect(p.x + 14, Y(-0.0615), p.w - 28, 1.4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const l of PLATE_LINES) {
    ctx.fillStyle = '#17171a';
    ctx.font = `${l.bold ? 'bold ' : ''}${(l.size * px * 1.32).toFixed(1)}px ${FONT}`; // (a capital is about three quarters of its font's size)
    ctx.fillText(l.text, p.x + p.w / 2, Y(l.y), l.wide * px);
  }
  for (const y of [p.y + 11, p.y + p.h - 11]) blot(ctx, p.x + p.w / 2, y, 5, '60,56,50', 0.95);
  for (const [x, y, r] of [[8, p.h - 8, 8], [p.w - 5, 30, 5]]) { // chipped to the iron
    blot(ctx, p.x + x, p.y + y, r * 2, '122,64,30', 0.6);
    blot(ctx, p.x + x, p.y + y, r, '34,24,20', 1);
  }
}

/** The red all the way round the pillar box from its front, all its height. */
function red(ctx: Ctx, random: Random, p: Patch): void {
  paint(ctx, random, p, null, SOOT, { blots: 46, grain: 700 });
  for (let i = 0; i < 6; i++) blot(ctx, p.x + (0.4 + random() * 0.6) * p.w, p.y + random() ** 1.5 * p.h, 40 + random() * 50, '232,110,98', 0.16); // where the sun has had it
  for (let i = 0; i < 22; i++) run(ctx, p.x + random() * p.w, p.y + p.h * 0.22, 20 + random() * 110, 1 + random() * 5, '34,6,6', 0.1 + random() * 0.14);
  for (const f of [0.215, 0.205]) { // the dirt that lies in the beads under the cap
    ctx.fillStyle = 'rgba(24,2,4,0.45)';
    ctx.fillRect(p.x, p.y + p.h * f, p.w, 1.6);
  }
  const foot = ctx.createLinearGradient(0, p.y + p.h * 0.72, 0, p.y + p.h);
  foot.addColorStop(0, 'rgba(48,32,24,0)');
  foot.addColorStop(1, 'rgba(48,32,24,0.45)');
  ctx.fillStyle = foot;
  ctx.fillRect(p.x, p.y + p.h * 0.72, p.w, p.h * 0.28);
  for (let i = 0; i < 26; i++) chip(ctx, random, p.x + random() * p.w, p.y + p.h * (random() < 0.5 ? 0.98 - random() * 0.03 : 0.13 + random() * 0.1));
}

/** The dome from above: paler in its middle, its rim grimed and green, and what the birds have left. */
function cap(ctx: Ctx, random: Random, p: Patch): void {
  paint(ctx, random, p, '#ad181d', SOOT, { blots: 30, grain: 420, strength: 1.2 });
  const [x, y] = [p.x + p.w / 2, p.y + p.h / 2];
  blot(ctx, x, y, p.w * 0.42, '238,140,122', 0.32);
  for (let i = 0; i < 150; i++) {
    const [a, r] = [random() * Math.PI * 2, p.w * (0.5 - random() ** 2 * 0.17)];
    ctx.fillStyle = `rgba(${random() < 0.5 ? '88,60,44' : '60,16,18'},${0.12 + random() * 0.24})`;
    ctx.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 1 + random() * 2.4, 1 + random() * 2.4);
  }
  blot(ctx, x - p.w * 0.2, y + p.h * 0.12, 7, '232,230,218', 0.95);
  blot(ctx, x - p.w * 0.16, y + p.h * 0.2, 4, '232,230,218', 0.9);
}

/** Two of the flutes round the lip: arched at their heads, sunk, lit along the lower edge and dark under the upper. */
function flutes(ctx: Ctx, random: Random, p: Patch): void {
  paint(ctx, random, p, RED, SOOT, { blots: 4, grain: 60 });
  const arch = (cx: number, dx: number, dy: number, w: number): void => {
    ctx.beginPath();
    ctx.moveTo(cx - w + dx, p.y + p.h * 0.86 + dy);
    ctx.lineTo(cx - w + dx, p.y + p.h * 0.4 + dy);
    ctx.arc(cx + dx, p.y + p.h * 0.4 + dy, w, Math.PI, 0);
    ctx.lineTo(cx + w + dx, p.y + p.h * 0.86 + dy);
    ctx.closePath();
    ctx.fill();
  };
  for (const cx of [p.x + p.w * 0.25, p.x + p.w * 0.75]) {
    ctx.fillStyle = 'rgba(255,176,164,0.6)';
    arch(cx, 1.6, 2, 11);
    ctx.fillStyle = '#5e080c';
    arch(cx, 0, 0, 11);
    ctx.fillStyle = '#a0141a';
    arch(cx, 1.6, 3.4, 9);
  }
}

/** The lamp post's black over all its height and all the way round: brushed on thick, sunned grey, streaked from its collars and splashed and rusted at its foot. */
function post(ctx: Ctx, random: Random, p: Patch): void {
  const Y = (y: number): number => p.y + (1 - (y - POST_PATCH.foot) / POST_PATCH.h) * p.h;
  paint(ctx, random, p, null, COAL, { blots: 90, grain: 1500, strength: 1.5 });
  for (let i = 0; i < 26; i++) blot(ctx, p.x + random() * p.w, p.y + random() * p.h, 14 + random() * 34, '128,138,144', 0.2); // chalked by the sun
  for (let i = 0; i < 24; i++) { // and rusted through in patches, each with its run
    const [x, y, r] = [p.x + random() * p.w, Y(0.7 + random() * 3.5), 3 + random() * 7];
    blot(ctx, x, y, r, '118,62,34', 0.6);
    run(ctx, x, y, 14 + random() * 50, r * 0.7, '118,62,34', 0.34);
  }
  for (let i = 0; i < 60; i++) { // the brush, down it
    ctx.fillStyle = `rgba(${random() < 0.5 ? COAL[0] : COAL[1]},${0.05 + random() * 0.08})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 1 + random() * 2, 30 + random() * 120);
  }
  for (const y of [0.66, 2.0, 3.06, 4.15]) for (let i = 0; i < 9; i++) run(ctx, p.x + random() * p.w, Y(y - 0.012), 10 + random() * 60, 1 + random() * 4, random() < 0.45 ? '124,66,34' : '150,152,150', 0.16 + random() * 0.26);
  const foot = ctx.createLinearGradient(0, Y(0.75), 0, Y(0.05));
  foot.addColorStop(0, 'rgba(92,80,66,0)');
  foot.addColorStop(1, 'rgba(92,80,66,0.5)');
  ctx.fillStyle = foot;
  ctx.fillRect(p.x, Y(0.75), p.w, Y(0) - Y(0.75));
  for (let i = 0; i < 12; i++) blot(ctx, p.x + random() * p.w, Y(0.1 + random() ** 2 * 0.55), 4 + random() * 9, '126,66,32', 0.55);
  for (let i = 0; i < 40; i++) chip(ctx, random, p.x + random() * p.w, Y(random() < 0.6 ? 0.1 + random() * 0.6 : random() * 4.3));
}

/** Black over iron anywhere else: the plinth, the bracket, the lantern's frame and the bench's ends. */
function iron(ctx: Ctx, random: Random, p: Patch): void {
  paint(ctx, random, p, null, COAL, { blots: 60, grain: 1300, strength: 1.3 });
  for (let i = 0; i < 9; i++) blot(ctx, p.x + random() * p.w, p.y + random() * p.h, 4 + random() * 12, '118,62,32', 0.34);
  for (let i = 0; i < 26; i++) chip(ctx, random, p.x + random() * p.w, p.y + random() * p.h);
}

/** Hardwood out in all weathers: silvered, its grain in long lines that wander, darker where it has split, greened along an edge. One slat to a row. */
function timber(ctx: Ctx, random: Random, p: Patch): void {
  const high = p.h / GRAINS;
  for (let k = 0; k < GRAINS; k++) {
    const y0 = p.y + k * high;
    const tone = 0.88 + random() * 0.24;
    ctx.fillStyle = `rgb(${[136, 122, 102].map((c) => Math.round(c * tone)).join(',')})`;
    ctx.fillRect(p.x - EDGE, y0, p.w + EDGE * 2, high);
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - EDGE, y0, p.w + EDGE * 2, high);
    ctx.clip();
    for (let i = 0; i < 12; i++) blot(ctx, p.x + random() * p.w, y0 + random() * high, 20 + random() * 60, random() < 0.5 ? '62,50,38' : '196,190,176', 0.22);
    for (let i = 0; i < 34; i++) {
      const y = y0 + (i + random()) * (high / 34);
      const [sway, from] = [random() * 2.4, random() * 6];
      ctx.strokeStyle = `rgba(${random() < 0.68 ? '52,40,28' : '206,198,182'},${0.12 + random() * 0.3})`;
      ctx.lineWidth = 0.5 + random() * 1.1;
      ctx.beginPath();
      for (let x = 0; x <= p.w; x += 32) (x ? ctx.lineTo(p.x + x, y + Math.sin(from + x * 0.013) * sway) : ctx.moveTo(p.x - EDGE, y + Math.sin(from) * sway));
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) { // splits, from an end or along it
      const [x, y, long] = [i ? p.x + random() * p.w * 0.8 : p.x, y0 + high * (0.2 + random() * 0.6), 30 + random() * 80];
      ctx.fillStyle = 'rgba(24,18,12,0.7)';
      ctx.fillRect(x, y, long, 1 + random());
    }
    for (const x of [0.057, 0.943]) { // rust from the bolts, run along the grain
      blot(ctx, p.x + p.w * x, y0 + high / 2, 9, '40,26,18', 0.75);
      for (const s of [-1, 1]) blot(ctx, p.x + p.w * x + s * 9, y0 + high / 2, 11, '122,62,30', 0.4);
    }
    for (let i = 0; i < 26; i++) blot(ctx, p.x + random() * p.w, y0 + (random() < 0.5 ? 1 : high - 1), 2 + random() * 5, '92,104,62', 0.3);
    ctx.restore();
  }
}

/** The lamps' numbers, white on black enamel, each with a white line round it. */
function numbers(ctx: Ctx): void {
  for (let n = 1; n <= NUMBERS; n++) {
    const p = numberPatch(n);
    ctx.fillStyle = '#121416';
    ctx.fillRect(p.x - 2, p.y - 2, p.w + 4, p.h + 4);
    ctx.strokeStyle = '#efece0';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 3, p.y + 3, p.w - 6, p.h - 6);
    ctx.fillStyle = '#efece0';
    ctx.font = `bold 32px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), p.x + p.w / 2, p.y + p.h / 2 + 2, p.w - 16);
  }
}

/** A flat colour with a little wear, for a thing too small to want more. */
function plain(ctx: Ctx, random: Random, p: Patch, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(p.x - EDGE, p.y - EDGE, p.w + EDGE * 2, p.h + EDGE * 2);
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(${random() < 0.6 ? '0,0,0' : '255,255,255'},${0.04 + random() * 0.1})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 1 + random() * 5, 1 + random() * 3);
  }
}

/** The sheet the street's castings are painted from. */
export function castingsTexture(): CanvasTexture {
  const random = stream(1546, 'streetCastings');
  const drawn: Record<Casting, (ctx: Ctx, random: Random, p: Patch) => void> = {
    front, plate, red, cap, flutes, post, iron, timber, numbers,
    bolt: (c, r, p) => plain(c, r, p, '#5b5650'), dark: (c, _r, p) => { c.fillStyle = '#0b0606'; c.fillRect(p.x - EDGE, p.y - EDGE, p.w + EDGE * 2, p.h + EDGE * 2); },
    opal: (c, r, p) => plain(c, r, p, '#f1ecdc'), enamel: (c, r, p) => plain(c, r, p, '#dcd8ca'),
    lock: (c, r, p) => {
      plain(c, r, p, '#8d8878');
      c.fillStyle = '#0c0a08';
      c.beginPath();
      c.arc(p.x + p.w / 2, p.y + p.h * 0.42, 7, 0, Math.PI * 2);
      c.fill();
      c.fillRect(p.x + p.w / 2 - 3.5, p.y + p.h * 0.42, 7, 17);
    },
    endGrain: (c, r, p) => {
      plain(c, r, p, '#7d705c');
      for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(48,36,24,${0.2 + r() * 0.3})`; c.fillRect(p.x, p.y + (i + r()) * (p.h / 9), p.w, 1.4); }
    },
    vent: (c, r, p) => { // the slots the lamp's heat goes out by
      plain(c, r, p, '#1e2225');
      for (let i = 0; i < 6; i++) { c.fillStyle = '#050606'; c.fillRect(p.x + 4 + i * 9.4, p.y + 7, 4.6, p.h - 14); }
    },
  };
  return canvasTexture(CASTINGS_SIZE.w, CASTINGS_SIZE.h, (ctx, w, h) => {
    ctx.fillStyle = '#1e2225';
    ctx.fillRect(0, 0, w, h);
    for (const name of NAMES) {
      const p = CASTINGS[name];
      const colour = ROUND[name];
      within(ctx, p, () => {
        if (!colour) return drawn[name](ctx, random, p);
        ground(ctx, p, colour);
        for (const by of [-p.w, 0, p.w]) drawn[name](ctx, stream(1546, 'castingsAllRound', name), { ...p, x: p.x + by });
      });
    }
  });
}

/** The same places at an eighth of the size, each filled with a grey: what `of` says of it, or `rest`. */
function greys(of: Partial<Record<Casting, number>>, rest: number, tint: readonly [number, number, number] = [1, 1, 1]): CanvasTexture {
  const k = 1 / 8;
  const grey = (v: number): string => `rgb(${tint.map((t) => Math.round(v * t * 255)).join(',')})`;
  return canvasTexture(CASTINGS_SIZE.w * k, CASTINGS_SIZE.h * k, (ctx, w, h) => {
    ctx.fillStyle = grey(rest);
    ctx.fillRect(0, 0, w, h);
    for (const name of NAMES) {
      const p = CASTINGS[name];
      ctx.fillStyle = grey(of[name] ?? rest);
      ctx.fillRect(p.x * k - 0.5, p.y * k - 0.5, p.w * k + 1, p.h * k + 1);
    }
  });
}
/** What the lamp lights after dark, warm. */
export const castingsLit = (): CanvasTexture => greys(LIT, 0, [1, 0.86, 0.58]);
/** How rough each thing on the sheet is. */
export const castingsRough = (): CanvasTexture => greys(ROUGH, SHEEN);
