// The ground inside the hens' run and the pig's sty, painted into the ground (#1396), and where the run's and the sty's things stand in them.
// Where hens are kept on the same ground the grass goes and the earth is scratched bare, worst at the pop-hole, spotted with droppings and the odd
// feather, a dust bath scraped out in a dry corner and grain spilt round the feeder; a sty is trodden mud, wettest in a wallow by the trough, with
// straw dragged out of the ark (the run's Lived in list, on the issue). Everything is a function of the item, never of the order painted in, so a
// window painted twice is the same. `c` is the paint context of `groundTexture.ts`, `item` its `itemRandom`.

import { troughSpot } from './farmAnimals.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
type Random = () => number;

/** What these painters read of groundTexture.ts's paint context (declared here, as it imports this file). */
export interface RunPaintContext {
  toPx(x: number, z: number): [number, number];
  inWin(x: number, z: number, m?: number): boolean;
  over(r: Rect, m?: number): boolean;
  fine: boolean;
}

/** What of the layout the runs' ground reads: the hens' run and the pig's sty (`layout.farmAnimals`). */
export interface RunLayout { farmAnimals?: { pen: Rect, sty: Rect } | null }

/** Where the run's and the sty's things stand: the hen house, the pig's ark and the trough, each from its run's corner (farmAnimalsView.ts stands them there). */
export function orchardSpots(pen: Rect, sty: Rect): { henHouse: { x: number, z: number }, ark: { x: number, z: number }, trough: { x: number, z: number } } {
  return {
    henHouse: { x: pen.minX + 1.5, z: pen.minZ + 1.5 },
    ark: { x: sty.minX + 1.6, z: sty.maxZ - 1.2 },
    trough: troughSpot(sty), // along the sty's south fence, where you pour into it (#1399)
  };
}

/**
 * The hen house's own places from its middle (orchardKit.ts `HEN_HOUSE`: the foot of its ramp, under its pop-hole, and its feeder), and the ark's
 * doorway (`PIG_ARK`). Written here, as the ground is painted without building either; tests/orchardRuns.test.js holds them to the kit's.
 */
export const HOUSE = { half: { x: 0.5, z: 0.7 }, rampFoot: { x: 1.3, z: -0.31 }, feeder: { x: 1.4, z: 0.55 }, drinker: { x: 1.05, z: -1.0 } };

/**
 * What the hens keep out of in their run (#1397), each rectangle wide enough for half a hen (12 cm) round the thing: the house with its nest box
 * (1 m out on its +z end), the ramp from the pop-hole to its foot, and the feeder's and the drinker's pans. A hen walked through all of them before.
 */
export function henKeepOut(pen: Rect, sty: Rect): Rect[] {
  const { henHouse: c } = orchardSpots(pen, sty);
  const half = 0.12;
  const box = (x0: number, x1: number, z0: number, z1: number): Rect => ({ minX: c.x + x0 - half, maxX: c.x + x1 + half, minZ: c.z + z0 - half, maxZ: c.z + z1 + half });
  const pan = (p: { x: number, z: number }): Rect => box(p.x - 0.17, p.x + 0.17, p.z - 0.17, p.z + 0.17);
  return [
    box(-HOUSE.half.x, HOUSE.half.x, -HOUSE.half.z, 1.0), // the nest box reaches 1 m out on the +z end
    box(HOUSE.half.x, HOUSE.rampFoot.x, HOUSE.rampFoot.z - 0.11, HOUSE.rampFoot.z + 0.11),
    pan(HOUSE.feeder),
    pan(HOUSE.drinker),
  ];
}
export const ARK_DOOR = { x: 1.2, z: 0 };

const SALT = { run: 300, scratch: 301, dropping: 302, feather: 303, grain: 304, tuft: 305, sty: 306, hoof: 307, straw: 308, wet: 309 };

/** A soft blob of `colour` at (x, z), `rx` by `rz` metres, fading to nothing at its edge; `hold` of the way out it is still at full strength. */
function blob(c: RunPaintContext, ctx: Ctx, s: number, x: number, z: number, rx: number, rz: number, colour: string, hold = 0): void {
  if (!c.inWin(x, z, Math.max(rx, rz))) return;
  const [px, pz] = c.toPx(x, z);
  const r = Math.max(rx, rz) * s;
  const g = ctx.createRadialGradient(px, pz, 0, px, pz, r);
  g.addColorStop(0, colour);
  if (hold > 0) g.addColorStop(hold, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(px, pz);
  ctx.scale(rx >= rz ? 1 : rx / rz, rx >= rz ? rz / rx : 1);
  ctx.translate(-px, -pz);
  ctx.fillStyle = g;
  ctx.fillRect(px - r, pz - r, r * 2, r * 2);
  ctx.restore();
}

/** The rectangle `r` and `out` metres round it filled in `colour`, its edge softened over `soft` metres inward so it doesn't stop on a hard line. */
function softFloor(c: RunPaintContext, ctx: Ctx, r: Rect, colour: (alpha: number) => string, soft: number, out = 0.04): void {
  if (!c.over(r, out)) return;
  for (let k = 0; k < 3; k++) {
    const inset = (soft * (2 - k)) / 2 - out;
    const [x0, z0] = c.toPx(r.minX + inset, r.minZ + inset);
    const [x1, z1] = c.toPx(r.maxX - inset, r.maxZ - inset);
    ctx.fillStyle = colour([0.92, 0.5, 0.35][k] ?? 0.35); // the innermost strongest, so the edge fades out over `soft`
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  }
}

/** A point inside `r` at least `m` metres from its edge. */
const inside = (r: Rect, random: Random, m = 0.1): [number, number] => [r.minX + m + random() * (r.maxX - r.minX - 2 * m), r.minZ + m + random() * (r.maxZ - r.minZ - 2 * m)];

/**
 * How much of a pixel a mark `w` metres across covers, so a mark finer than a pixel is drawn a pixel wide but only as strong as the part it covers:
 * at ten pixels a metre a 3 cm dropping is a faint stain, not a 10 cm white square, and many together darken the ground as they would.
 */
const cover = (w: number, s: number): number => Math.min(1, w * s);

/** A short stroke of `colour` (r, g, b) at `alpha` from (x, z), `len` m long at `turn`, `width` m wide, as strong as it covers a pixel. */
function stroke(c: RunPaintContext, ctx: Ctx, s: number, x: number, z: number, len: number, turn: number, width: number, colour: readonly number[], alpha: number, bend = 0): void {
  if (!c.inWin(x, z, len)) return;
  const [px, pz] = c.toPx(x, z);
  const ex = px + Math.cos(turn) * len * s;
  const ez = pz + Math.sin(turn) * len * s;
  ctx.strokeStyle = `rgba(${colour.join(',')},${alpha * cover(width, s)})`;
  ctx.lineWidth = Math.max(1, width * s);
  ctx.beginPath();
  ctx.moveTo(px, pz);
  ctx.quadraticCurveTo((px + ex) / 2 - Math.sin(turn) * bend * s, (pz + ez) / 2 + Math.cos(turn) * bend * s, ex, ez);
  ctx.stroke();
}

/** A speck of `colour` (r, g, b) at `alpha`, `size` m across, at (x, z), as strong as it covers a pixel. */
function speck(c: RunPaintContext, ctx: Ctx, s: number, x: number, z: number, size: number, colour: readonly number[], alpha: number): void {
  if (!c.inWin(x, z, size)) return;
  const [px, pz] = c.toPx(x, z);
  const w = Math.max(1, size * s);
  ctx.fillStyle = `rgba(${colour.join(',')},${alpha * cover(size, s) ** 2})`;
  ctx.fillRect(px - w / 2, pz - w / 2, w, w);
}

/** The hens' run: bare scratched earth, grass left only along the netting, droppings, feathers, a dust bath, the worn patch at the ramp and grain at the feeder. */
function paintRun(c: RunPaintContext, ctx: Ctx, s: number, pen: Rect, house: { x: number, z: number }, item: (salt: number, i: number) => Random): void {
  if (!c.over(pen, 0.5)) return;
  const w = pen.maxX - pen.minX;
  const d = pen.maxZ - pen.minZ;
  // Outside the netting the grass grows long and rank where the mower can't get in, a darker band a third of a metre wide.
  softFloor(c, ctx, { minX: pen.minX - 0.35, maxX: pen.maxX + 0.35, minZ: pen.minZ - 0.35, maxZ: pen.maxZ + 0.35 }, (a) => `rgba(62,88,36,${a * 0.6})`, 0.3, 0);
  softFloor(c, ctx, pen, (a) => `rgba(112,94,66,${a})`, 0.3);
  // Mottling in cells half a metre across, lighter where it has dried and darker where it is trodden.
  for (let i = 0; i < Math.round(w * d * 4); i++) {
    const random = item(SALT.run, i);
    const [x, z] = inside(pen, random, 0.2);
    blob(c, ctx, s, x, z, 0.2 + random() * 0.35, 0.15 + random() * 0.3, random() < 0.5 ? 'rgba(84,68,46,0.45)' : 'rgba(138,118,86,0.35)');
  }
  blob(c, ctx, s, house.x, house.z, HOUSE.half.x + 0.4, HOUSE.half.z + 0.4, 'rgba(78,62,42,0.6)'); // the dry, dusty shade under the house
  const fx = house.x + HOUSE.feeder.x;
  const fz = house.z + HOUSE.feeder.z;
  // What wears deepest, drawn over the scratches and droppings so they don't hide it: the patch at the ramp's foot, the dust bath, the grain.
  const worn = (): void => {
    const foot = { x: house.x + HOUSE.rampFoot.x, z: house.z + HOUSE.rampFoot.z };
    blob(c, ctx, s, foot.x + 0.3, foot.z, 0.8, 0.65, 'rgba(60,46,32,0.7)'); // worn bare and damp at the foot of the ramp, where every hen comes out
    blob(c, ctx, s, foot.x + 0.2, foot.z, 0.5, 0.4, 'rgba(44,34,24,0.75)'); // and darkest where they land
    const bath = { x: pen.maxX - 1.0, z: pen.maxZ - 0.9 };
    blob(c, ctx, s, bath.x, bath.z, 0.6, 0.5, 'rgba(62,48,32,0.8)'); // the dust bath: scraped out, its rim thrown up darker
    blob(c, ctx, s, bath.x, bath.z, 0.45, 0.36, 'rgba(184,166,130,0.95)'); // and its floor dry, pale dust
    blob(c, ctx, s, fx, fz, 0.5, 0.46, 'rgba(196,158,80,0.75)', 0.6); // grain kicked out of the feeder's pan, a golden ring round it
  };
  if (!c.fine) return worn();
  // Grass hanging on along the netting, where they can't scratch it out.
  const edge = 2 * (w + d);
  for (let i = 0; i < Math.round(edge / 0.12); i++) {
    const random = item(SALT.tuft, i);
    const along = random() * edge;
    const inward = random() * random() * 0.35;
    const [x, z] = along < w ? [pen.minX + along, pen.minZ + inward] : along < w + d ? [pen.maxX - inward, pen.minZ + along - w]
      : along < 2 * w + d ? [pen.maxX - (along - w - d), pen.maxZ - inward] : [pen.minX + inward, pen.maxZ - (along - 2 * w - d)];
    blob(c, ctx, s, x, z, 0.06 + random() * 0.1, 0.05 + random() * 0.08, `rgba(${78 + random() * 30},${102 + random() * 30},${46 + random() * 14},0.75)`);
  }
  // Scratches: short curved scrapes every way, a few centimetres wide, the earth turned darker in them or the dry crust scuffed pale.
  for (let i = 0; i < Math.round(w * d * 12); i++) {
    const random = item(SALT.scratch, i);
    const [x, z] = inside(pen, random);
    const dark = random() < 0.7;
    stroke(c, ctx, s, x, z, 0.15 + random() * 0.2, random() * Math.PI * 2, 0.08, dark ? [48, 36, 24] : [156, 136, 100], dark ? 0.75 : 0.6, (random() - 0.5) * 0.1);
  }
  // Droppings, thickest under the house and round the ramp, white-capped: each finer than a pixel, so together a grey-white stain where they lie thick.
  for (let i = 0; i < Math.round(w * d * 30); i++) {
    const random = item(SALT.dropping, i);
    const near = random() < 0.4;
    const [x, z] = near ? [house.x + (random() - 0.35) * 2.6, house.z + (random() - 0.5) * 1.8] : inside(pen, random);
    if (x < pen.minX + 0.05 || x > pen.maxX - 0.05 || z < pen.minZ + 0.05 || z > pen.maxZ - 0.05) continue;
    speck(c, ctx, s, x, z, 0.06, [70, 62, 44], 0.9);
    speck(c, ctx, s, x + 0.01, z - 0.01, 0.05, [226, 222, 208], 0.6);
  }
  blob(c, ctx, s, house.x, house.z, HOUSE.half.x + 0.25, HOUSE.half.z + 0.25, 'rgba(58,46,32,0.55)'); // and the shade itself over them, dark and dry
  // Feathers: white, russet and black, as the hens are, lying where the wind leaves them along the netting.
  const plumes = [[236, 232, 222], [150, 72, 34], [36, 34, 32]];
  for (let i = 0; i < Math.round(w * d * 1.5); i++) {
    const random = item(SALT.feather, i);
    const [x, z] = inside(pen, random, 0.15);
    stroke(c, ctx, s, x, z, 0.08 + random() * 0.06, random() * Math.PI * 2, 0.05, plumes[Math.floor(random() * plumes.length)] ?? [236, 232, 222], 0.9, 0.015);
  }
  worn();
  // Grain spilt round the feeder, the odd grain further off than the ring.
  for (let i = 0; i < 120; i++) {
    const random = item(SALT.grain, i);
    const a = random() * Math.PI * 2;
    const r = 0.17 + random() * random() * 0.45;
    speck(c, ctx, s, fx + Math.cos(a) * r, fz + Math.sin(a) * r, 0.02, random() < 0.6 ? [206, 164, 74] : [132, 96, 54], 0.9);
  }
}

/** The pig's sty: trodden mud, wetter in patches and a wallow by the trough, hoof marks, and straw dragged out of the ark. */
function paintSty(c: RunPaintContext, ctx: Ctx, s: number, sty: Rect, ark: { x: number, z: number }, trough: { x: number, z: number }, item: (salt: number, i: number) => Random): void {
  if (!c.over(sty, 0.5)) return;
  const w = sty.maxX - sty.minX;
  const d = sty.maxZ - sty.minZ;
  // The pig roots right up to the boards, and the ground outside them is trodden to mud by whoever feeds her over the fence.
  softFloor(c, ctx, sty, (a) => `rgba(82,64,44,${a})`, 0.5, 0.45);
  for (const [x0, z0, x1, z1] of [[sty.minX, sty.minZ, sty.maxX, sty.minZ], [sty.maxX, sty.minZ, sty.maxX, sty.maxZ], [sty.maxX, sty.maxZ, sty.minX, sty.maxZ], [sty.minX, sty.maxZ, sty.minX, sty.minZ]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    for (let t = 0; t <= len; t += 0.3) blob(c, ctx, s, x0 + ((x1 - x0) * t) / len, z0 + ((z1 - z0) * t) / len, 0.3, 0.3, 'rgba(46,36,26,0.55)'); // muck along the boards' foot
  }
  for (let i = 0; i < Math.round(w * d * 3); i++) {
    const random = item(SALT.sty, i);
    const [x, z] = inside(sty, random, 0.25);
    blob(c, ctx, s, x, z, 0.25 + random() * 0.5, 0.2 + random() * 0.4, random() < 0.6 ? 'rgba(52,40,28,0.55)' : 'rgba(110,90,62,0.4)');
  }
  for (let i = 0; i < 5; i++) { // wetter patches, dark and shining
    const random = item(SALT.wet, i);
    const [x, z] = inside(sty, random, 0.6);
    blob(c, ctx, s, x, z, 0.35 + random() * 0.4, 0.25 + random() * 0.3, 'rgba(40,32,24,0.8)');
  }
  const wallow = { x: trough.x - 0.4, z: trough.z + 0.95 };
  blob(c, ctx, s, wallow.x, wallow.z, 0.95, 0.7, 'rgba(46,36,26,0.9)');
  blob(c, ctx, s, wallow.x, wallow.z, 0.7, 0.5, 'rgba(32,28,24,0.95)'); // standing water in the wallow's bottom
  blob(c, ctx, s, wallow.x - 0.15, wallow.z - 0.1, 0.35, 0.18, 'rgba(120,122,118,0.3)'); // the sky in it
  blob(c, ctx, s, ark.x + ARK_DOOR.x + 0.3, ark.z + ARK_DOOR.z, 0.7, 0.6, 'rgba(58,44,30,0.8)'); // trodden in and out of the doorway
  if (!c.fine) return;
  for (let i = 0; i < Math.round(w * d * 14); i++) { // hoof marks, in pairs
    const random = item(SALT.hoof, i);
    const [x, z] = inside(sty, random);
    const turn = random() * Math.PI * 2;
    for (const side of [-1, 1]) speck(c, ctx, s, x + Math.cos(turn + Math.PI / 2) * 0.025 * side, z + Math.sin(turn + Math.PI / 2) * 0.025 * side, 0.04, [30, 24, 18], 0.8);
  }
  for (let i = 0; i < 90; i++) { // straw dragged out of the ark, thick at the door and thinning out over the sty
    const random = item(SALT.straw, i);
    const near = random() < 0.65;
    const x = near ? ark.x + ARK_DOOR.x + random() * 1.1 : sty.minX + 0.1 + random() * (w - 0.2);
    const z = near ? ark.z + ARK_DOOR.z + (random() - 0.5) * 1.4 : sty.minZ + 0.1 + random() * (d - 0.2);
    if (x > sty.maxX - 0.08 || z < sty.minZ + 0.08 || z > sty.maxZ - 0.08) continue;
    const tone = random() * 30;
    stroke(c, ctx, s, x, z, 0.12 + random() * 0.2, random() * Math.PI, 0.03, [196 + tone, 164 + tone, 92 + tone], 0.6 + random() * 0.35, (random() - 0.5) * 0.04);
  }
}

/** The hens' run's and the pig's sty's ground, if the layout has them. */
export function paintAnimalRuns(c: RunPaintContext, ctx: Ctx, s: number, layout: RunLayout, item: (salt: number, i: number) => Random): void {
  const runs = layout.farmAnimals;
  if (!runs) return;
  const spots = orchardSpots(runs.pen, runs.sty);
  paintRun(c, ctx, s, runs.pen, spots.henHouse, item);
  paintSty(c, ctx, s, runs.sty, spots.ark, spots.trough, item);
}
