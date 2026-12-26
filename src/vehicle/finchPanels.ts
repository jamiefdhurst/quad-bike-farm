// The Finch's outside, cut from its skin (#2311): every panel, window, rubber and moulding, from the lines in finchBody.ts. Worked out once, the first
// time a Finch is built, as every Finch is the same shape. The pieces of one side are the left's: the right's are the same ones mirrored.

import { carSkin } from './carSkin.ts';
import type { Skin } from './carSkin.ts';
import { across, around, cutPanel, joined, onSkin, ribbon, roundLoop, spaced, sweep } from './skinPanels.ts';
import type { Edge, Panel, Point } from './skinPanels.ts';
import { FINCH_ARCH, FINCH_LINES, FINCH_SKIN, FINCH_TRIM } from './finchBody.ts';

const SHUT = 0.0022; // each panel's half of a shut line: 4.4 mm across
const FIT = 0.0015; // and round the lamps and the grille
const RUBBER = [[-0.012, -0.011], [-0.009, 0.004], [0.009, 0.004], [0.012, -0.011], [-0.012, -0.011]] as const; // a window rubber's section: across, out, and shut on the inside
const CHROME = [[-0.006, 0], [-0.0045, 0.007], [0.0045, 0.007], [0.006, 0]] as const;
const STRIPE = [[-0.004, 0], [-0.004, 0.003], [0.004, 0.003], [0.004, 0]] as const;
const GUTTER = [[-0.006, 0], [-0.005, 0.009], [0.004, 0.009], [0.006, 0]] as const;
const DARK = [[-0.0045, -0.005], [0.0045, -0.005], [-0.0045, -0.006]] as const; // what you see down a shut line, from outside and in: the seal behind it

export const FINCH_SURFACE: Skin = carSkin(FINCH_SKIN);

/** The Finch's pieces: one side's (the left's), and the ones that go right across. */
export interface FinchPanels {
  wing: Panel; door: Panel; quarter: Panel; cPillar: Panel; pillar: Panel; roof: Panel; lining: Panel; scuttle: Panel; bonnet: Panel; nose: Panel; hatch: Panel; valance: Panel;
  face: Panel; faceWall: Panel; slats: Panel; slatEdges: Panel; sill: Panel; frontLip: Panel; rearSkirt: Panel; jamb: Panel;
  screenGlass: Panel; doorGlass: Panel; quarterGlass: Panel; hatchGlass: Panel;
  screenRubber: Panel; doorRubber: Panel; quarterRubber: Panel; hatchRubber: Panel;
  shutLines: Panel; bonnetShut: Panel; gutter: Panel; doorStripe: Panel; wingStripe: Panel; quarterStripe: Panel; doorBelt: Panel; quarterBelt: Panel;
  headlamp: Panel; indicator: Panel; tailRed: Panel; tailAmber: Panel; tailRim: Panel; filler: Panel;
  frontBumper: Panel; frontInsert: Panel; rearBumper: Panel; rearInsert: Panel;
}

let made: FinchPanels | null = null;

export function finchPanels(): FinchPanels {
  made ??= cut();
  return made;
}

function cut(): FinchPanels {
  const skin = FINCH_SURFACE;
  const L = FINCH_LINES;
  const T = FINCH_TRIM;
  const side = (pts: readonly (readonly [number, number])[], curve = false) => onSkin(skin, 'side', flat(pts, curve));
  const front = (pts: readonly (readonly [number, number])[], curve = false) => onSkin(skin, 'front', flat(pts, curve));
  const rear = (pts: readonly (readonly [number, number])[], curve = false) => onSkin(skin, 'rear', flat(pts, curve));
  const above = (pts: readonly (readonly [number, number])[], curve = false) => onSkin(skin, 'top', flat(pts, curve));
  const full = (pts: readonly (readonly [number, number, number])[], curve = true) => spaced(pts, { curve, middle: true }).map((p) => skin.onto(p));
  const seam = (a: Point, b: Point) => spaced([a, b]).map((p) => skin.onto(p));
  const last = (l: readonly Point[]) => l[l.length - 1];
  const back = (l: readonly Point[]) => [...l].reverse();
  /** Round a corner of the car at one height, between two points on the skin. */
  const corner = (a: Point, b: Point, zc: number, n = 12) => {
    const turn = (p: Point) => Math.atan2(Math.abs(p[2] - zc), p[0]) / (Math.PI / 2);
    const [t0, t1] = [turn(a), turn(b)];
    const ys = (t: number) => a[1] + (b[1] - a[1]) * t;
    return Array.from({ length: n + 1 }, (_, i) => around(skin, ys(i / n), zc, [t0 + ((t1 - t0) * i) / n])[0]).map((p, i): Point => (i === 0 ? a : i === n ? b : p));
  };
  /** Over a wheel arch, from the height `y0` behind (or in front of) the wheel to `y1` on the other side of it, going forwards; `out` from its edge. */
  const arch = (zc: number, y0: number, y1: number, out = 0) => {
    const [a0, a1] = [Math.PI - Math.asin((y0 - FINCH_ARCH.y) / FINCH_ARCH.r), Math.asin((y1 - FINCH_ARCH.y) / FINCH_ARCH.r)];
    return onSkin(skin, 'side', Array.from({ length: 29 }, (_, i): [number, number] => {
      const a = a0 + ((a1 - a0) * i) / 28;
      return [zc + Math.cos(a) * (FINCH_ARCH.r + out), FINCH_ARCH.y + Math.sin(a) * (FINCH_ARCH.r + out)];
    }));
  };
  /** The left half's edges and then the same down the right, for a piece that goes right across: the left's runs from the middle to the middle. */
  const both = (left: Edge[]): Edge[] => [...left, ...[...left].reverse().map((e) => ({ line: across(e.line), gap: e.gap }))];
  const loopOf = (left: readonly Point[]) => [...left, ...across(left).slice(1, -1)];

  // The lines --------------------------------------------------------------------------
  const doorFront = side(L.doorFront, true);
  const doorPillar = side(L.doorPillar);
  const gutter = side(L.gutter, true);
  const doorTop = gutter.filter((p) => p[2] >= -0.5311);
  const quarterTop = [last(doorTop), ...gutter.filter((p) => p[2] < -0.5311)];
  const doorRear = side(L.doorRear, true);
  const doorRearTop = doorRear.filter((p) => p[1] >= 0.8879);
  const doorRearLow = [last(doorRearTop), ...doorRear.filter((p) => p[1] < 0.8879)];
  const doorFoot = side([[-0.486, T.sill.top], [0.599, T.sill.top]]);
  const screenHalf = full(L.screen);
  const cornerAt = screenHalf.reduce((m, p, i) => (far(p, L.screen[3]) < far(screenHalf[m], L.screen[3]) ? i : m), 0);
  const footAt = screenHalf.reduce((m, p, i) => (far(p, L.screen[9]) < far(screenHalf[m], L.screen[9]) ? i : m), 0);
  const screenTop = screenHalf.slice(0, cornerAt + 1);
  const screenSide = screenHalf.slice(cornerAt, footAt + 1);
  const screenFoot = screenHalf.slice(footAt);
  const bonnetRear = above(L.bonnetRear, true);
  const bonnetSide = [...above(L.bonnetSide, true)];
  const wingTop = above(L.wingTop, true);
  const pillarFoot = [...seam(last(wingTop), above([[0.66, 0.63]])[0]), ...seam(above([[0.66, 0.63]])[0], doorFront[doorFront.length - 1]).slice(1)];
  const face = front(L.face, true);
  const lampTop = face.findIndex((p) => Math.abs(p[0] - 0.641) < 1e-6);
  const lampFoot = face.findIndex((p) => Math.abs(p[0] - 0.655) < 1e-6 && p[1] < 0.6);
  const valanceSide = front(L.valanceSide, true);
  const noseFoot = front([[0.626, 0.302], [0, 0.302]]);
  const archF = arch(FINCH_ARCH.front, T.sill.top, 0.302);
  const archR = back(arch(FINCH_ARCH.rear, 0.384, T.sill.top)); // from the sill back over the wheel to the tail
  const frontCorner = corner(last(archF), valanceSide[valanceSide.length - 1], 0.9);
  const hatchTop = full(L.hatchTop);
  const hatchSide = full(L.hatchSide);
  const split = hatchSide.findIndex((p) => p[1] < 0.937);
  const lampInner = rear([[T.tailLamp.x, T.tailLamp.top], [T.tailLamp.x, T.tailLamp.foot]]);
  const lampRound = (y: number) => [...rear([[T.tailLamp.x, y], [0.69, y]]), ...corner(rear([[0.69, y]])[0], side([[T.tailLamp.z, y]])[0], -1.1).slice(1)];
  const lampEnd = side([[T.tailLamp.z, T.tailLamp.top], [T.tailLamp.z, T.tailLamp.foot]]);
  const lampToHatch = seam(last(hatchSide), lampInner[0]);
  const underLamp = rear([[T.tailLamp.x, T.tailLamp.foot], [T.tailLamp.x, 0.566]]);
  const tailSide = rear(L.tailValanceSide, true);
  const tailCorner = corner(last(archR), last(tailSide), -1.1);

  // The windows' edges, with their corners rounded, and the quarter glass's split into its foot and the rest.
  const doorHole = onSkin(skin, 'side', loop2(L.doorGlass, 0.04));
  const glassRound = roundLoop(L.quarterGlass.map(([z, y]) => [z, y, 0]), 0.045);
  const quarterHole = onSkin(skin, 'side', glassRound.map((p): [number, number] => [p[0], p[1]]));
  const per = quarterHole.length / L.quarterGlass.length;
  const glassFoot = [...quarterHole.slice(-3), ...quarterHole.slice(0, 3)]; // from the rear lower corner forward to the front one
  const glassOver = quarterHole.slice(2, per * L.quarterGlass.length - 2);
  const spacedOn = (l: readonly Point[], closed = false) => spaced(l, { closed }).map((p) => skin.onto(p));
  const doorHoleAt = spacedOn(doorHole, true);
  const quarterHoleAt = spacedOn(quarterHole, true);
  const hatchHole = loopOf(full(L.hatchGlass));

  // What is pressed into the panels: the crease along the waist, a row of points along each edge of it, and the lip round each wheel.
  const crease = (z0: number, z1: number) => [-1, 1].map((k) => spaced([[z0, FINCH_SKIN.crease.y + k * FINCH_SKIN.crease.over * 0.5, 0], [z1, FINCH_SKIN.crease.y + k * FINCH_SKIN.crease.over * 0.5, 0]], { step: 0.08 }).map((p) => onSkin(skin, 'side', [[p[0], p[1]]])[0]));
  const lip = (zc: number, y0: number, y1: number) => [0.015, 0.03, 0.045, 0.06].map((out) => arch(zc, y0, y1, out));

  // The panels -------------------------------------------------------------------------
  const wing = cutPanel(skin, [
    { line: doorFront, gap: SHUT }, { line: back(pillarFoot) }, { line: back(wingTop), gap: SHUT }, { line: back(bonnetSide), gap: SHUT },
    { line: [bonnetSide[0], ...face.slice(lampTop, lampFoot + 1)], gap: FIT }, { line: valanceSide, gap: 0.0008 }, { line: back(frontCorner) }, { line: back(archF), gap: 0.0004 },
    { line: seam(archF[0], doorFront[0]) },
  ], { facing: [1, 0.3, 0.5], through: [...crease(0.63, 1.62), ...lip(FINCH_ARCH.front, T.sill.top, 0.302)] });
  const door = cutPanel(skin, [
    { line: doorFront, gap: SHUT }, { line: doorPillar, gap: SHUT }, { line: doorTop, gap: 0.006 }, { line: doorRearTop, gap: SHUT }, { line: doorRearLow, gap: SHUT }, { line: doorFoot, gap: 0.001 },
  ], { facing: [1, 0.15, 0], holes: [doorHoleAt], through: crease(-0.52, 0.61) });
  const quarter = cutPanel(skin, [
    { line: doorRearLow, gap: SHUT }, { line: seam(last(doorRearLow), archR[0]) }, { line: archR, gap: 0.0004 }, { line: tailCorner }, { line: back(tailSide), gap: 0.0008 },
    { line: back(underLamp), gap: SHUT }, { line: lampRound(T.tailLamp.foot), gap: FIT }, { line: back(lampEnd), gap: FIT }, { line: back(lampRound(T.tailLamp.top)), gap: FIT },
    { line: back(lampToHatch), gap: SHUT }, { line: back(hatchSide.slice(split)), gap: SHUT },
    { line: seam(hatchSide[split], glassFoot[0]) }, { line: spacedOn(glassFoot) }, { line: seam(last(glassFoot), doorRearLow[0]) },
  ], { facing: [1, 0.1, -0.45], through: [...crease(-1.69, -0.54), ...lip(FINCH_ARCH.rear, 0.384, T.sill.top)] });
  const cPillar = cutPanel(skin, [
    { line: doorRearTop, gap: SHUT }, { line: seam(last(doorRearTop), glassOver[0]) }, { line: spacedOn(glassOver) }, { line: seam(last(glassOver), hatchSide[split]) },
    { line: back(hatchSide.slice(0, split + 1)), gap: SHUT }, { line: seam(hatchSide[0], last(quarterTop)) }, { line: back(quarterTop) },
  ], { facing: [0.8, 0.4, -0.45] });
  const pillar = cutPanel(skin, [
    { line: doorPillar, gap: SHUT }, { line: seam(last(doorPillar), screenSide[0]) }, { line: screenSide }, { line: seam(last(screenSide), last(wingTop)) }, { line: pillarFoot },
  ], { facing: [0.75, 0.45, 0.45] });
  const overRoof = (gap: number): Edge[] => both([
    { line: screenTop, gap }, { line: seam(last(screenTop), gutter[0]), gap }, { line: gutter, gap }, { line: seam(last(gutter), last(hatchTop)), gap }, { line: back(hatchTop), gap: gap || SHUT },
  ]);
  const roof = cutPanel(skin, overRoof(0), { facing: [0, 1, 0], step: 0.12, rows: [0.014, 0.034] });
  const lining = cutPanel(skin, overRoof(0.03), { facing: [0, 1, 0], step: 0.2, depth: -0.03, lip: 0, turn: 1 });
  const scuttle = cutPanel(skin, both([
    { line: back(bonnetRear), gap: SHUT }, { line: wingTop, gap: SHUT }, { line: seam(last(wingTop), screenFoot[0]) }, { line: screenFoot },
  ]), { facing: [0, 1, 0.3] });
  const bonnet = cutPanel(skin, both([{ line: face.slice(0, lampTop + 1), gap: FIT }, { line: [face[lampTop], ...bonnetSide], gap: SHUT }, { line: bonnetRear, gap: SHUT }]), { facing: [0, 0.85, 0.53], step: 0.1 });
  const nose = cutPanel(skin, both([{ line: back(face.slice(lampFoot)), gap: FIT }, { line: valanceSide, gap: 0.0008 }, { line: noseFoot }]), { facing: [0, 0, 1], step: 0.08 });
  const hatch = cutPanel(skin, both([
    { line: hatchTop, gap: SHUT }, { line: hatchSide, gap: SHUT }, { line: lampToHatch, gap: SHUT }, { line: lampInner, gap: SHUT }, { line: underLamp, gap: SHUT },
    { line: rear([[T.tailLamp.x, 0.566], [0, 0.566]]), gap: SHUT },
  ]), { facing: [0, 0.45, -0.9], holes: [spacedOn(hatchHole, true)] });
  const valance = cutPanel(skin, both([
    { line: rear([[0, 0.566], [T.tailLamp.x, 0.566]]), gap: SHUT }, { line: tailSide, gap: 0.0008 }, { line: rear([[0.645, 0.385], [0, 0.376]]) },
  ]), { facing: [0, 0, -1], step: 0.09 });

  // Glass, a little behind the skin, each in its rubber ----------------------------------
  const screenLoop = loopOf(screenHalf);
  const pane = (loop: readonly Point[], facing: Point, step = 0.11) => cutPanel(skin, [{ line: [...loop, loop[0]] }], { facing, step, depth: -0.006, lip: 0, turn: 0.5 });
  const rubber = (loop: readonly Point[], wide = 1) => sweep(skin, loop, RUBBER.map(([a, h]): [number, number] => [a * wide, h]), { closed: true });

  // Mouldings and shut lines ---------------------------------------------------------------
  const dark = (l: readonly Point[], wide = 1, up = 0) => sweep(skin, l, DARK.map(([a, h]): [number, number] => [a * wide, h + up]), { caps: false, turn: 0.06 });
  const wall = (l: readonly Point[], off: number) => sweep(skin, l, [[off, -0.012], [off, -0.055], [off, -0.012]], { caps: false }); // the opening's own edge, which shows with the door open
  const at = (y: number, z0: number, z1: number) => side([[z0, y], [z1, y]]);
  const belt = (z0: number, z1: number) => sweep(skin, side([[z1, beltAt(z1)], [z0, beltAt(z0)]]), CHROME);

  // The bumpers: a chrome blade with a black strip let into it, following the car's corners a hand's width off the nose and the tail.
  const B = T.bumper;
  const blade = (end: 1 | -1) => {
    const [zEnd, zc] = end > 0 ? [B.frontEnd, 0.9] : [B.rearEnd, -0.9];
    const stand = (end > 0 ? B.front : -B.rear) - Math.abs(skin.end(0, 0.62, end));
    const start = side([[zEnd, 0.62]])[0];
    const line = corner(start, skin.onto([0.55, 0.62, skin.end(0.55, 0.62, end)], [0, 0, end]), zc, 40);
    const half = [...line, ...onSkin(skin, end > 0 ? 'front' : 'rear', [[0.4, 0.62], [0.2, 0.62], [0, 0.62]])];
    const path = [...half, ...across(half).slice(1)].map((p): Point => {
      const n = skin.normal(p);
      const l = Math.hypot(n[0], n[2]) || 1;
      const ahead = Math.abs(n[2] / l); // 0 on the side, 1 square on to the end
      const off = 0.022 + (stand - 0.022) * ahead;
      return [p[0] + (n[0] / l) * off, B.y, p[2] + (n[2] / l) * off];
    });
    const level = (p: Point): Point => {
      const i = path.indexOf(p);
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const l = Math.hypot(dx, dz) || 1;
      return dz * p[0] - dx * (p[2] - zc) > 0 ? [dz / l, 0, -dx / l] : [-dz / l, 0, dx / l];
    };
    const metal: [number, number][] = [[-0.036, -0.03], [-0.036, -0.012], [-0.028, -0.002], [-0.011, 0], [0.011, 0], [0.028, -0.002], [0.036, -0.012], [0.036, -0.03], [-0.036, -0.03]];
    return { metal: sweep(skin, path, metal, { out: level, turn: 0.07 }), strip: sweep(skin, path, [[-0.0105, -0.002], [-0.0095, 0.004], [0.0095, 0.004], [0.0105, -0.002]], { out: level, turn: 0.07 }) };
  };
  const [frontBlade, rearBlade] = [blade(1), blade(-1)];

  // The grille's slats, straight across between the lamps.
  const slatAt = [0.585, 0.612, 0.639, 0.666, 0.693];
  const slat = (y: number) => [0.468, 0.3, 0.1, -0.1, -0.3, -0.468].map((x) => skin.onto([x, y, skin.end(x, y, 1)], [0, 0, 1]));

  // The sill, and the black lips under the nose and the tail.
  const sillEnds: [number, number] = [archR[0][2], archF[0][2]];
  const sillAt = (y: number) => onSkin(skin, 'side', Array.from({ length: 13 }, (_, i): [number, number] => [sillEnds[0] + ((sillEnds[1] - sillEnds[0]) * i) / 12, y]));
  const lowered = (l: readonly Point[], y: number) => l.map((p): Point => [p[0], y, p[2]]);
  const noseRim = [...frontCorner, ...noseFoot.slice(1)];
  const tailRim = [...tailCorner, ...rear([[0.645, 0.385], [0, 0.376]]).slice(1)];
  const whole = (half: readonly Point[]) => [...half, ...across(half).slice(1)];

  const lampRing = [...lampRound(T.tailLamp.top), ...lampEnd.slice(1), ...back(lampRound(T.tailLamp.foot)).slice(1), ...back(lampInner).slice(1)];
  const lens = (y0: number, y1: number) => cutPanel(skin, [
    { line: lampRound(y1), gap: 0.004 }, { line: side([[T.tailLamp.z, y1], [T.tailLamp.z, y0]]), gap: 0.004 }, { line: back(lampRound(y0)), gap: 0.001 }, { line: rear([[T.tailLamp.x, y0], [T.tailLamp.x, y1]]), gap: 0.004 },
  ], { facing: [0.5, 0.05, -0.85], depth: 0.003, lip: 0.007 });
  const lamp = (pts: readonly (readonly [number, number])[], depth: number) => {
    const l = spacedOn(onSkin(skin, 'front', loop2(pts, 0.012)), true);
    return cutPanel(skin, [{ line: [...l, l[0]], gap: 0.001 }], { facing: [0, 0, 1], depth, lip: 0.012 });
  };
  const fillerAt = onSkin(skin, 'side', Array.from({ length: 21 }, (_, i): [number, number] => [T.filler.z + Math.cos((i * Math.PI) / 10) * T.filler.r, T.filler.y + Math.sin((i * Math.PI) / 10) * T.filler.r]));

  return {
    wing, door, quarter, cPillar, pillar, roof, lining, scuttle, bonnet, nose, hatch, valance,
    face: cutPanel(skin, both([{ line: face }]), { facing: [0, 0, 1], step: 0.3, depth: -0.035, lip: 0, turn: 2 }),
    faceWall: sweep(skin, loopOf(face), [[0, -0.036], [0, -0.004], [0, -0.036]], { closed: true }),
    slats: joined(...slatAt.map((y) => sweep(skin, slat(y), [[-0.009, -0.036], [-0.004, -0.004], [0.004, -0.004], [0.007, -0.036]]))),
    slatEdges: joined(...slatAt.map((y) => sweep(skin, slat(y), [[-0.0012, -0.004], [-0.0012, -0.0025], [0.0012, -0.0025], [0.0012, -0.004]]))),
    sill: ribbon(skin, sillAt(T.sill.top), sillAt(T.sill.foot), { depth: -0.002 }),
    frontLip: ribbon(skin, whole(noseRim), lowered(whole(noseRim), 0.274), { rows: 1, depth: -0.002 }),
    rearSkirt: ribbon(skin, whole(tailRim), lowered(whole(tailRim), 0.332), { rows: 1, depth: -0.002 }),
    jamb: joined(wall(doorFront, 0.003), wall(doorRear, 0.003), wall(doorFoot, 0.003)),
    screenGlass: pane(screenLoop, [0, 0.6, 0.8]), doorGlass: pane(doorHoleAt, [1, 0.2, 0]), quarterGlass: pane(quarterHoleAt, [1, 0.3, 0]), hatchGlass: pane(spacedOn(hatchHole, true), [0, 0.7, -0.7]),
    screenRubber: rubber(screenLoop), doorRubber: joined(rubber(doorHoleAt, 0.8), sweep(skin, side(L.quarterLight), [[-0.01, -0.009], [-0.009, 0.002], [0.009, 0.002], [0.01, -0.009], [-0.01, -0.009]])),
    quarterRubber: rubber(quarterHoleAt), hatchRubber: rubber(spacedOn(hatchHole, true), 1.15),
    shutLines: joined(...[hatchSide, lampToHatch, valanceSide, tailSide, back(bonnetSide)].map((l) => dark(l)), ...[doorFront, doorPillar, doorRear, wingTop].map((l) => dark(l, 1, 0.0035)), dark(doorTop, 2)),
    bonnetShut: joined(dark(whole(back(bonnetRear)), 1, 0.0035), dark(whole(hatchTop.slice().reverse())), dark(whole(rear([[T.tailLamp.x, 0.566], [0, 0.566]])))),
    gutter: sweep(skin, gutter, GUTTER, { runOut: 0.06 }),
    doorStripe: sweep(skin, at(T.stripe, -0.521, 0.616), STRIPE), wingStripe: sweep(skin, at(T.stripe, 0.632, 1.66), STRIPE), quarterStripe: sweep(skin, at(T.stripe, -1.716, -0.537), STRIPE),
    doorBelt: belt(T.belt.door[1], T.belt.door[0]), quarterBelt: belt(T.belt.quarter[1], T.belt.quarter[0]),
    headlamp: lamp(L.headlamp, 0.001), indicator: lamp(L.indicator, 0.002),
    tailRed: lens(T.tailLamp.meet, T.tailLamp.top), tailAmber: lens(T.tailLamp.foot, T.tailLamp.meet), tailRim: cutPanel(skin, [{ line: [...lampRing, lampRing[0]] }], { facing: [0.5, 0.05, -0.85], depth: -0.006, lip: 0, turn: 0.5 }),
    filler: cutPanel(skin, [{ line: fillerAt, gap: 0.0005 }], { facing: [1, 0, 0], depth: 0.002, lip: 0.004 }),
    frontBumper: frontBlade.metal, frontInsert: frontBlade.strip, rearBumper: rearBlade.metal, rearInsert: rearBlade.strip,
  };
}

const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The chrome strip under the windows, just below their rubbers: level along the door, rising a little towards the tail. */
const beltAt = (z: number) => (z > -0.5 ? 0.886 + 0.008 * Math.max(0, z + 0.48) : 0.886 + (-0.5 - z) * 0.034);

/** A flat line's points no more than 3 cm apart, straight or curved through them. */
function flat(pts: readonly (readonly [number, number])[], curve: boolean): [number, number][] {
  return spaced(pts.map(([a, b]) => [a, b, 0]), { curve, middle: true }).map((p): [number, number] => [p[0], p[1]]);
}

/** A flat loop with its corners rounded by `r`. */
function loop2(pts: readonly (readonly [number, number])[], r: number): [number, number][] {
  return roundLoop(pts.map(([a, b]) => [a, b, 0]), r).map((p): [number, number] => [p[0], p[1]]);
}
