// The Vauclair's outside, cut from its skin (#2319): every panel, window, rubber and lamp, from the lines in vauclairBody.ts. Worked out once, the first
// time a Vauclair is built, as every Vauclair is the same shape. The pieces of one side are the left's: the right's are the same ones mirrored.

import { carSkin } from './carSkin.ts';
import type { Skin } from './carSkin.ts';
import { across, backed, cutPanel, joined, onSkin, parted, spaced, sweep } from './skinPanels.ts';
import { back, both, doorEdge, flatLoop, last, linesOn, loopOf, whole } from './skinLines.ts';
import { cornersOn } from './skinCorners.ts';
import type { Edge, Panel, Point } from './skinPanels.ts';
import { VAUCLAIR_LINES, VAUCLAIR_SKIN, VAUCLAIR_TRIM } from './vauclairBody.ts';

const SHUT = 0.0022; // each panel's half of a shut line: 4.4 mm across
const FIT = 0.0015; // and round the lamps and the grille
const PROUD = 0.006; // how far the bumpers stand off the paint's skin
const LENS = 0.004; // and the lamps
const STRIP = [[-0.024, -0.001], [-0.022, 0.006], [-0.013, 0.013], [0.013, 0.013], [0.022, 0.006], [0.024, -0.001]] as const; // the rubbing strip's section
const RAIL = [[-0.009, -0.002], [-0.008, 0.007], [-0.003, 0.0105], [0.004, 0.0105], [0.008, 0.006], [0.009, -0.002]] as const; // the drip rail's, down each side of the roof
const RIDGE = [[-0.007, PROUD - 0.002], [-0.002, PROUD + 0.0065], [0.002, PROUD + 0.0065], [0.007, PROUD - 0.002]] as const; // the lines moulded along the bumpers
const FOLD = [[-0.021, -0.001], [-0.018, 0.0045], [0.012, 0.0055], [0.02, -0.001]] as const; // the lower half of the panels over the bumpers, which stands out from the upper

export const VAUCLAIR_SURFACE: Skin = carSkin(VAUCLAIR_SKIN);

/** The Vauclair's pieces: one side's (the left's), and the ones that go right across. */
export interface VauclairPanels {
  wing: Panel; door: Panel; quarter: Panel; cPillar: Panel; roof: Panel; lining: Panel; scuttle: Panel; bonnet: Panel; hatch: Panel; hatchBand: Panel; hatchInner: Panel; hatchJoin: Panel; lip: Panel; jamb: Panel; doorEdge: Panel; seal: Panel;
  apron: Panel; valance: Panel; lampShut: Panel; frontFold: Panel; rearFold: Panel; tailPanel: Panel; tailRibs: Panel; bumperShut: Panel;
  screenGlass: Panel; doorGlass: Panel; quarterGlass: Panel; hatchGlass: Panel; screenRubber: Panel; doorRubber: Panel; quarterRubber: Panel; hatchRubber: Panel;
  sail: Panel; doorPost: Panel; bodyPost: Panel; rail: Panel; wingStrip: Panel; doorStrip: Panel; quarterStrip: Panel; cowl: Panel; shutLines: Panel; pillarJoin: Panel; bonnetShut: Panel; hatchBack: Panel; hatchShut: Panel;
  grille: Panel; grilleBack: Panel; slats: Panel; headlamp: Panel; indicator: Panel; lampRim: Panel; tailRed: Panel; tailClear: Panel; tailAmber: Panel; tailRim: Panel; filler: Panel; fillerRing: Panel;
  frontBumper: Panel; rearBumper: Panel; recess: Panel; ridges: Panel; frontCheek: Panel; rearCheek: Panel;
}

let made: VauclairPanels | null = null;

export function vauclairPanels(): VauclairPanels {
  made ??= cut();
  return made;
}

type Flat = readonly (readonly [number, number])[];

/** The value of a line of points, in order of one of their numbers, at `at` of it. */
function along(l: Flat, at: number, a: 0 | 1, b: 0 | 1): number {
  const up = l[0][a] < l[l.length - 1][a] ? 1 : -1;
  const i = l.findIndex((q, k) => k > 0 && (q[a] - at) * up >= 0);
  const k = i < 0 ? l.length - 1 : i;
  const t = Math.min(1, Math.max(0, (at - l[k - 1][a]) / (l[k][a] - l[k - 1][a])));
  return l[k - 1][b] + (l[k][b] - l[k - 1][b]) * t;
}

function cut(): VauclairPanels {
  const skin = VAUCLAIR_SURFACE;
  const L = VAUCLAIR_LINES;
  const T = VAUCLAIR_TRIM;
  const { side, front, rear, above, seam, spacedOn, pane, rubber, dark, wall } = linesOn(skin);
  const { corner, topEdge, endEdge } = cornersOn(skin);
  const full = (pts: readonly (readonly [number, number, number])[], curve = true) => spaced(pts, { curve, step: 0.05, middle: true }).map((p) => skin.onto(p));

  // The lines --------------------------------------------------------------------------
  const doorFront = side(L.doorFront, true);
  const doorTop = side(L.doorTop, true);
  const doorRear = side(L.doorRear, true);
  const doorFoot = side(L.doorFoot);
  const screenTop = full(L.screenTop);
  const screenSide = full(L.screenSide);
  const screenEdge = screenSide.filter((p) => p[1] > 0.955); // the paint's edge beside it, stopping where the rubber turns the corner: any further, and the black under the wipers ran out past it in a spike
  const bonnetRear = full(L.bonnetRear);
  const screenFoot = full(L.screenFoot);
  const bonnetSide = above(L.bonnetSide, true);
  const pillarFoot = seam(last(doorFront), bonnetRear[0]); // where the wing runs up into the pillar, under the mirror
  const gutter = above(L.gutter, true);
  const hatchTop = full(L.hatchTop);
  const hatchSide = full(L.hatchSide);
  const deckSide = full(L.deckSide);
  const glassFoot = full(L.glassFoot);
  const hatchFoot = rear(L.hatchFoot);
  const indicatorAt = full(L.indicator, false);
  const archF = side(L.archFront, true);
  const archR = side(L.archRear, true);
  const apronJoin = front(L.apronJoin);
  const tailJoin = rear(L.tailJoin);
  const frontTop = full(L.bumperFront);
  const rearTop = full(L.bumperRear);
  const lampTop = full(L.lampTop);
  const lampOuter = full(L.lampOuter);
  const lampBottom = full(L.lampBottom);
  const lampFoot = front(L.lampFoot);
  /** The part of a line past the point nearest to `p`, `p` its first. */
  const after = (l: readonly Point[], p: Point): Point[] => {
    const d = l.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
    return [p, ...l.slice(d.indexOf(Math.min(...d)) + 1)];
  };
  const before = (l: readonly Point[], p: Point): Point[] => back(after(back(l), p));
  // Where the panel under the lamps stops and the side of the car goes on, at the bumper's top edge and (at the tail) under the lamp.
  const [frontIn, frontOut] = [before(frontTop, last(apronJoin)), after(frontTop, last(apronJoin))];
  const [rearIn, rearOut] = [before(rearTop, last(tailJoin)), after(rearTop, last(tailJoin))];
  const [lampOut, lampIn] = [before(lampBottom, tailJoin[0]), after(lampBottom, tailJoin[0])];

  // The windows' edges.
  const doorHole = spacedOn(onSkin(skin, 'side', flatLoop(L.doorGlass, 0.022)), true);
  const quarterHole = spacedOn(onSkin(skin, 'side', flatLoop(L.quarterGlass, 0.03)), true);
  const hatchHole = spacedOn(loopOf(full(L.hatchGlass)), true);
  /** A line moved `d` in along the skin, to the left of the way it runs seen from outside. */
  const inset = (l: readonly Point[], d: number) => l.map((p, i) => {
    const [a, b] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]];
    const n = skin.normal(p);
    const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const s = [way[1] * n[2] - way[2] * n[1], way[2] * n[0] - way[0] * n[2], way[0] * n[1] - way[1] * n[0]];
    const k = -d / (Math.hypot(...s) || 1);
    return skin.onto([p[0] + s[0] * k, p[1] + s[1] * k, p[2] + s[2] * k]);
  });
  const glassSide = inset([...screenTop, ...screenSide.slice(1)], -0.013).filter((p) => p[1] > 0.955);
  glassSide[0] = [0, glassSide[0][1], glassSide[0][2]];
  const screenLoop = spacedOn(loopOf([...glassSide, ...screenFoot]), true);

  // The panels -------------------------------------------------------------------------
  const sillFront = side([[0.75, 0.266]])[0];
  const wing = cutPanel(skin, [
    { line: doorFront, gap: SHUT }, { line: pillarFoot }, { line: back(bonnetSide), gap: SHUT }, { line: seam(bonnetSide[0], indicatorAt[0]), gap: FIT }, { line: indicatorAt, gap: FIT },
    { line: seam(last(indicatorAt), apronJoin[0]) }, { line: apronJoin },
    { line: frontOut, gap: FIT }, { line: archF, gap: 0.0005 }, { line: seam(last(archF), sillFront) }, { line: seam(sillFront, doorFront[0]) },
  ], { facing: [1, 0.3, 0.5], through: [...topEdge(0.86, 1.7).slice(1), ...endEdge(0.55, 0.6, 1, 0.03)], turn: 0.4 });
  const door = cutPanel(skin, [{ line: doorFront, gap: SHUT }, { line: doorTop, gap: SHUT }, { line: doorRear, gap: SHUT }, { line: doorFoot, gap: SHUT }], { facing: [1, 0.15, 0], holes: [doorHole], turn: 0.4 });
  // The side behind and over the door is one pressing, from the screen's pillar to the tail lamp and down to the sill, as the real one's is.
  const sideRing: Edge[] = [
    { line: doorTop, gap: SHUT }, { line: doorRear, gap: SHUT }, { line: doorFoot, gap: SHUT }, { line: seam(last(doorFoot), sillFront) }, { line: back(side(L.sillFoot).filter((p) => p[2] <= 0.7501)) },
    { line: archR, gap: 0.0005 }, { line: back(rearOut), gap: FIT }, { line: back(tailJoin) },
    { line: back(lampOut), gap: FIT }, { line: back(lampOuter), gap: FIT }, { line: back(lampTop), gap: FIT },
    { line: back(deckSide), gap: SHUT }, { line: back(hatchSide), gap: SHUT }, { line: seam(hatchSide[0], last(gutter)) }, { line: back(gutter) }, { line: screenEdge }, { line: seam(last(screenEdge), bonnetRear[0]) }, { line: back(pillarFoot) },
  ];
  const [cPillar, quarter] = parted(cutPanel(skin, sideRing, {
    facing: [1, 0.22, 0], holes: [quarterHole], through: [...topEdge(-0.5, -1.05, 0.075).slice(1), ...topEdge(-1.62, -1.94, 0.06).slice(1), ...endEdge(0.82, 0.92, -1, 0.04)], turn: 0.35,
  }), ([, y, z]) => z < -0.5 && y > 0.93);
  const overRoof = (gap: number): Edge[] => both([{ line: screenTop, gap }, { line: gutter, gap }, { line: seam(last(gutter), last(hatchTop)) }, { line: back(hatchTop), gap: gap || SHUT }]);
  const roof = cutPanel(skin, overRoof(0), { facing: [0, 1, 0], step: 0.17, turn: 0.3 });
  const lining = cutPanel(skin, overRoof(0.012), { facing: [0, 1, 0], step: 0.2, depth: -0.03, lip: 0, turn: 1 });
  const bonnet = cutPanel(skin, both([{ line: front(L.bonnetFront), gap: FIT }, { line: bonnetSide, gap: SHUT }, { line: bonnetRear, gap: SHUT }]), { facing: [0, 0.85, 0.53], step: 0.12, turn: 0.3, lip: 0.013 });
  const scuttle = cutPanel(skin, both([{ line: back(bonnetRear), gap: SHUT }, { line: seam(bonnetRear[0], last(screenEdge)) }, { line: seam(last(screenEdge), screenFoot[0]) }, { line: screenFoot }]), { facing: [0, 1, 0.3], depth: -0.004 });

  // The hatch: a black band right round its glass, out to the shut line at the sides, and the paint behind it: the short deck and the tail down to the lamps.
  const hatch = cutPanel(skin, both([{ line: glassFoot }, { line: deckSide, gap: SHUT }, { line: hatchFoot, gap: SHUT }]), { facing: [0, 0.6, -0.8], turn: 0.3, step: 0.12, through: [[...rear([[0, 0.952], [0.62, 0.946]])]] });
  const hatchBand = cutPanel(skin, both([{ line: hatchTop, gap: SHUT }, { line: hatchSide, gap: SHUT }, { line: back(glassFoot), gap: 0.0005 }]), { facing: [0, 0.75, -0.6], holes: [hatchHole], depth: 0.0035, lip: 0.012, turn: 0.35, step: 0.12 });
  const tailTop = rear([[0.62, 0.93], [0, 0.93]]);
  const hatchInner = cutPanel(skin, both([{ line: back(tailTop) }, { line: seam(tailTop[0], hatchFoot[0]) }, { line: hatchFoot, gap: SHUT }]), { facing: [0, 0, -1], step: 0.3, depth: -0.0165, lip: 0, turn: 1 });
  const lipAt = rear([[0.62, 0.947], [0.35, 0.949], [0, 0.95]]);

  // The nose ----------------------------------------------------------------------------
  const lampInner = front(L.lampInner);
  const lampLoop = [...front(L.bonnetFront).filter((p) => p[0] > 0.403), ...seam(last(front(L.bonnetFront)), last(lampFoot)).slice(1), ...back(lampFoot.filter((p) => p[0] > 0.375)).slice(1), ...back(lampInner)];
  const grilleSide = front(L.grilleSide);
  const grilleFoot = lampFoot.filter((p) => p[0] < 0.3661);
  const S = T.slots;
  const [slotLow, slotHigh] = [S.y[0] - S.high / 2, S.y[2] + S.high / 2];
  const grilleHole = loopOf(front([[0, slotHigh], [S.x + 0.012, slotHigh], [S.x - 0.012, slotLow], [0, slotLow]]));
  const grille = cutPanel(skin, both([{ line: front(L.bonnetFront).filter((p) => p[0] < 0.3921), gap: FIT }, { line: grilleSide, gap: FIT }, { line: back(grilleFoot), gap: FIT }]), { facing: [0, 0.1, 1], holes: [grilleHole], depth: -0.002, lip: 0.018, step: 0.12 });
  const half = (S.y[1] - S.y[0] - S.high) / 2;
  const slats = joined(...[0, 1].map((i) => {
    const y = (S.y[i] + S.y[i + 1]) / 2;
    const end = S.x - 0.012 + (0.024 * (y - half - slotLow)) / (slotHigh - slotLow); // where the hole's slanted edge is at its foot, so it stops in that
    return sweep(skin, whole(front([[end, y], [0, y]])), [[-half, -0.022], [-half, -0.004], [-half + 0.003, -0.0015], [half - 0.004, -0.006], [half, -0.01], [half, -0.024]], { caps: false });
  }));
  const apron = cutPanel(skin, both([{ line: lampFoot, gap: FIT }, { line: apronJoin }, { line: back(frontIn), gap: FIT }]), { facing: [0, 0.1, 1], step: 0.12 });
  const frontFoldAt = [...front([[0, 0.5665], [0.4, 0.5635], [0.6, 0.561]]), ...corner(front([[0.6, 0.561]])[0], side([[1.6, 0.555]])[0], 0.9).slice(1)];

  // The tail ----------------------------------------------------------------------------
  const inner = L.lampRearInner;
  const lampRing = [...hatchFoot.filter((p) => p[0] > 0.332).reverse(), ...lampTop.slice(1), ...lampOuter.slice(1), ...lampBottom.slice(1), ...rear(inner).slice(1)];
  /** Where the lamp's outer edge is at a height, and a line along the lamp at it from its inner edge, or from `x0`, out round the corner or to `x1`. */
  const outerAt = (y: number): Point => {
    const i = Math.max(1, lampOuter.findIndex((p) => p[1] <= y));
    const [a, b] = [lampOuter[i - 1], lampOuter[i]];
    const t = (y - a[1]) / (b[1] - a[1]);
    return skin.onto([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]);
  };
  const level = (y: number, x0 = along(inner, y, 1, 0), x1?: number): Point[] => {
    const flat = rear([[x0, y], [x1 ?? 0.66, y]]);
    return x1 === undefined ? [...flat, ...corner(last(flat), outerAt(y), -1.75, 6).slice(1)] : flat;
  };
  const B = T.bands;
  const lens = (loop: Point[], depth = LENS) => cutPanel(skin, [{ line: [...loop, loop[0]], gap: 0.0012 }], { facing: [0.45, 0.05, -0.9], depth, lip: 0.012, turn: 0.35, step: 0.07 });
  const up = (a: number, b: number) => lampOuter.filter((p) => p[1] > a + 0.002 && p[1] < b - 0.002);
  const upInner = (a: number, b: number) => rear([...inner]).filter((p) => p[1] > a + 0.002 && p[1] < b - 0.002);
  const amberLoop = [...hatchFoot.filter((p) => p[0] > 0.332).reverse(), ...lampTop.slice(1), ...up(B.amber, 0.789), ...back(level(B.amber)), ...upInner(B.amber, 0.8)];
  const cornerLoop = [...level(B.amber, B.corner), ...up(B.clear, B.amber), ...back(level(B.clear, B.corner))];
  const redLoop = [...level(B.clear), ...up(0.643, B.clear), ...lampBottom, ...upInner(0.642, B.clear)];
  const clearLoop = [...level(B.amber, undefined, B.corner), ...back(level(B.clear, undefined, B.corner))];
  const panelTop = hatchFoot.filter((p) => p[1] < 0.8005);
  const panelFoot = rear([[0, 0.6425], [0.348, 0.641]]);
  const tailPanel = cutPanel(skin, both([{ line: back(panelTop) }, { line: back(rear(inner)) }, { line: back(panelFoot) }]), { facing: [0, 0, -1], step: 0.3, depth: -0.009, lip: 0, turn: 1 });
  const R = T.ribs;
  const pitch = (R.to - R.from) / R.n;
  const tailRibs = joined(...Array.from({ length: R.n }, (_, i) => {
    const y = R.from + pitch * (i + 0.5);
    const h = pitch / 2 - 0.0016;
    return sweep(skin, whole(rear([[along(inner, y, 1, 0) - 0.004, y], [0, y]])), [[-h, -0.01], [-h, -0.001], [-h + 0.003, 0.002], [h - 0.003, 0.002], [h, -0.001], [h, -0.01]], { caps: false, turn: 0.12 });
  }));
  const valanceTop = [...panelFoot.slice(0, -1), ...back(lampIn)];
  const valance = cutPanel(skin, both([{ line: valanceTop, gap: FIT }, { line: tailJoin }, { line: back(rearIn), gap: FIT }]), { facing: [0, 0, -1], step: 0.12 });
  const rearFoldAt = [...rear([[0, 0.607], [0.62, 0.604]]), ...corner(rear([[0.62, 0.604]])[0], side([[-1.62, 0.592]])[0], -1.4).slice(1)];

  // The bumpers: the skin itself in grey plastic, a little off the paint. Each is cut as its left half and mirrored, the back one with a hollow for the plate.
  const bumper = (top: readonly Point[], edge: Flat, foot: readonly (readonly [number, number, number])[], end: 1 | -1, hole?: readonly Point[]) => {
    const down = side(edge, true);
    const under = [last(down), ...full(foot)];
    const [h0, h1] = hole ? [hole[0], last(hole)] : [];
    const half = cutPanel(skin, [
      { line: top, gap: FIT }, { line: down, gap: 0.0005 }, { line: spacedOn(under) },
      ...(h0 && h1 && hole ? [{ line: seam(last(under), h1) }, { line: back(hole), gap: 0.0005 }, { line: seam(h0, top[0]) }] : [{ line: seam(last(under), top[0]) }]),
    ], { facing: [0.7, 0, 0.7 * end], depth: PROUD, lip: 0.018, turn: 0.3, step: 0.09, through: end > 0 ? endEdge(0.32, 0.52, 1, 0.05) : endEdge(0.4, 0.56, -1, 0.05) });
    return { ...half, position: half.position.map((v, i) => (i % 3 === 0 && Math.abs(v) < 0.001 ? 0 : v)) }; // right to the middle, so no line shows where the halves meet
  };
  const [[rx, ry], [fx, fy]] = T.recess;
  const hollow = rear([[0, ry], [rx, ry], [fx, fy], [0, fy]]);
  /** What closes a bumper's end, from its edge by the wheel in to the arch's liner. */
  const cheek = (edge: Flat) => {
    const ends = side(edge, true);
    return backed(sweep(skin, ends, [[0, PROUD - 0.002], [0, -0.035]], { caps: false, turn: 0 }));
  };
  const ridge = (y: number, x: number, z: number, end: 1 | -1) => {
    const from = (end > 0 ? front : rear)([[x, y], [0.58, y]]);
    return sweep(skin, [...from, ...corner(last(from), side([[z, y + 0.01]])[0], end * 0.9).slice(1)], RIDGE, { turn: 0.06, runOut: 0.02 });
  };

  const fillerAt = spacedOn(onSkin(skin, 'side', flatLoop(T.filler, 0.024)), true);
  const sail = onSkin(skin, 'side', flatLoop(L.mirrorSail, 0.012));
  const strip = side(L.strip, true);
  const from = (z0: number, z1: number) => [...side([[z0, stripY(z0)]]), ...strip.filter((p) => p[2] < z0 - 0.02 && p[2] > z1 + 0.02), ...side([[z1, stripY(z1)]])];
  const stripY = (z: number) => along(L.strip, z, 0, 1);
  const post = (l: readonly Point[], shape: Flat) => sweep(skin, l.filter((p) => p[1] > 0.905), shape, { caps: false, turn: 0.05 });
  /** Black behind a join, `wide` each side of it and set back under the panels' turned-in edges, run on 2 cm past each end so two lap where they meet; its back too where that shows. */
  const behind = (l: readonly Point[], wide = 0.02, deep = 0.026, backToo = false) => {
    const on = (a: Point, b: Point): Point => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
      return skin.onto([b[0] + ((b[0] - a[0]) / d) * 0.02, b[1] + ((b[1] - a[1]) / d) * 0.02, b[2] + ((b[2] - a[2]) / d) * 0.02]);
    };
    return sweep(skin, [on(l[1], l[0]), ...l, on(l[l.length - 2], last(l))], [[-wide, -deep], [wide, -deep], ...(backToo ? [[-wide, -deep - 0.001] as const] : [])], { caps: false });
  };
  const lampBack = [...front(L.bonnetFront).filter((p) => p[0] > 0.403), ...indicatorAt.slice(0, -1), ...back(lampFoot.filter((p) => p[0] > 0.375)), ...back(lampInner).slice(0, -1)];

  return {
    wing, door, quarter, cPillar, roof, lining, scuttle, bonnet, hatch, hatchBand, hatchInner, apron, valance, tailPanel, tailRibs, grille, slats,
    hatchJoin: sweep(skin, whole(glassFoot), [[-0.012, -0.015], [0.012, -0.015], [-0.012, -0.016]], { caps: false }),
    lip: sweep(skin, whole(lipAt), [[-0.018, -0.003], [-0.0145, 0.0135], [-0.008, 0.017], [0.002, 0.0135], [0.017, -0.002]], { turn: 0.05, runOut: 0.03 }),
    frontFold: sweep(skin, whole(back(frontFoldAt)), FOLD, { turn: 0.05, runOut: 0.12 }), rearFold: sweep(skin, whole(back(rearFoldAt)), FOLD.map(([a, b]) => [-a, b] as const).reverse(), { turn: 0.05, runOut: 0.12 }),
    jamb: joined(wall(doorFront, 0.003, 0.085), wall(doorTop, 0.003, 0.02), wall(doorRear, 0.007, 0.022), wall(doorFoot, 0.003, 0.034)),
    // The black rubber round the top of its opening, over the jamb and the edge of the lining, so no paint shows between them from inside.
    seal: sweep(skin, [...doorTop, ...doorRear.slice(1).filter((p) => p[1] > 0.91)], [[0.015, -0.019], [-0.01, -0.0155], [-0.019, -0.02], [-0.014, -0.032], [0.015, -0.037]], { caps: false }),
    doorEdge: doorEdge([...doorRear.filter((p, i) => p[1] < 0.9 && i % 2 === 0), ...doorFoot.slice(1, -1)], 0.69, (p) => [0.69, Math.max(p[1], 0.37), Math.max(p[2], -0.41)]),
    screenGlass: pane(screenLoop, [0, 0.6, 0.8]), doorGlass: pane(doorHole, [1, 0.2, 0]), quarterGlass: pane(quarterHole, [1, 0.3, 0]), hatchGlass: pane(hatchHole, [0, 0.75, -0.6]),
    screenRubber: rubber(screenLoop, 1.15, 0.06), doorRubber: rubber(doorHole, 0.9), quarterRubber: rubber(quarterHole, 0.9), hatchRubber: rubber(hatchHole, 0.6),
    // The black over the posts between the door's window and the quarter's, its half on the door and its half on the body.
    doorPost: post(doorRear, [[-0.054, -0.001], [-0.052, 0.0025], [-0.004, 0.0025], [-0.0025, -0.001]]), bodyPost: post(doorRear, [[0.0025, -0.001], [0.004, 0.0025], [0.056, 0.0025], [0.058, -0.001]]),
    sail: cutPanel(skin, [{ line: [...sail, sail[0]] }], { facing: [1, 0.2, 0], depth: 0.005, lip: 0.008, turn: 0.3 }),
    rail: sweep(skin, gutter, RAIL, { turn: 0.08 }),
    wingStrip: sweep(skin, from(0.872, 0.77), STRIP), doorStrip: sweep(skin, from(0.758, -0.463), STRIP), quarterStrip: sweep(skin, from(-0.477, -0.948), STRIP),
    cowl: joined(sweep(skin, whole(screenFoot), [[0, -0.008], [0, -0.075], [0, -0.008]], { caps: false }), ...[screenSide, across(screenSide)].map((l) => behind(l.filter((p) => p[1] < 1.09), 0.018, 0.012))), // and up the corner, between the rubber and the pillar, where its lining showed
    shutLines: joined(...[doorFront, doorTop, doorRear, doorFoot].map((l) => dark(l, 1, 0.0035)), dark(back(bonnetSide))),
    pillarJoin: sweep(skin, spacedOn(pillarFoot).filter((p) => Math.hypot(p[0] - pillarFoot[0][0], p[1] - pillarFoot[0][1], p[2] - pillarFoot[0][2]) > 0.016), [[-0.012, -0.0012], [0.012, -0.0012]], { caps: false, turn: 0 }), // the wing to the pillar: one pressing, so its own paint behind the seam
    bonnetShut: dark(whole(bonnetRear), 1, 0.0035),
    hatchBack: joined(...[hatchSide, across(hatchSide), deckSide, across(deckSide)].map((l) => behind(l, 0.024, 0.023, true))), // black behind its sides, where you could see in along the car
    hatchShut: joined(dark(whole(back(hatchTop))), ...[hatchSide, across(hatchSide), deckSide, across(deckSide)].map((l) => dark(l, 1, 0.002, 0)),
      sweep(skin, whole(hatchFoot), [[-0.035, -0.019], [0.01, -0.019], [-0.035, -0.02]], { caps: false })), // and what the hatch shuts down on, behind its foot
    grilleBack: cutPanel(skin, both([{ line: front([[0, 0.715], [0.37, 0.715]]) }, { line: front([[0.37, 0.715], [0.35, 0.61]]) }, { line: front([[0.35, 0.61], [0, 0.61]]) }]), { facing: [0, 0, 1], step: 0.3, depth: -0.035, lip: 0, turn: 2 }),
    headlamp: cutPanel(skin, [{ line: [...lampLoop, lampLoop[0]], gap: 0.003 }], { facing: [0.1, 0.1, 1], depth: LENS, lip: 0.016, turn: 0.2, step: 0.05 }),
    indicator: cutPanel(skin, [{ line: [...indicatorAt, ...seam(last(indicatorAt), indicatorAt[0]).slice(1)], gap: 0.003 }], { facing: [0.6, 0.1, 0.8], depth: LENS, lip: 0.016, turn: 0.2, step: 0.04 }),
    lampRim: cutPanel(skin, [{ line: [...lampBack, lampBack[0]] }], { facing: [0.3, 0.1, 1], depth: -0.006, lip: 0, turn: 0.4 }),
    tailAmber: lens(amberLoop), tailClear: lens(clearLoop, LENS - 0.0005), tailRed: joined(lens(redLoop), lens(cornerLoop)),
    tailRim: cutPanel(skin, [{ line: [...lampRing, lampRing[0]], gap: 0.0003 }], { facing: [0.45, 0.05, -0.9], depth: -0.003, lip: 0.016, turn: 0.4 }),
    filler: cutPanel(skin, [{ line: [...fillerAt, fillerAt[0]], gap: 0.0015 }], { facing: [1, 0.4, 0], depth: 0.0008, lip: 0.003 }), fillerRing: sweep(skin, fillerAt, [[-0.0025, 0.0016], [0.0025, 0.0016]], { closed: true, turn: 0 }),
    frontBumper: bumper(frontTop, L.bumperFrontSide, T.foot.front, 1), rearBumper: bumper(rearTop, L.bumperRearSide, T.foot.rear, -1, hollow),
    recess: cutPanel(skin, both([{ line: hollow.filter((p) => p[1] > ry - 0.001) }, { line: seam(rear([[rx, ry]])[0], rear([[fx, fy]])[0]) }, { line: back(rear([[0, fy], [fx, fy]])) }]), { facing: [0, 0, -1], depth: -0.0125, lip: 0, step: 0.2, turn: 0.5 }),
    frontCheek: cheek(L.bumperFrontSide), rearCheek: cheek(L.bumperRearSide),
    ridges: joined(...T.ridges.front.y.map((y) => ridge(y, T.ridges.front.x, T.ridges.front.z, 1)), ...T.ridges.rear.y.map((y) => ridge(y, T.ridges.rear.x, T.ridges.rear.z, -1))),
    // Black behind the joins round the lamps and along the bonnet's front, where a slit a millimetre wide would show the engine or the boot.
    lampShut: joined(...[front(L.bonnetFront), indicatorAt, lampFoot, lampInner, grilleSide, hatchFoot.filter((p) => p[0] > 0.32), lampOuter, lampBottom, rear(inner)].map((l) => behind(l)), behind(lampTop, 0.03, 0.022)),
    // Behind the join between each bumper and the paint over it, so no daylight shows through it from low down.
    bumperShut: joined(...[frontTop, rearTop].map((l) => sweep(skin, l, [[-0.016, -0.0165], [0.016, -0.0165], [-0.016, -0.0175]], { caps: false }))),
  };
}
