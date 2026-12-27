// The Griffin's outside, cut from its skin (#2318): every panel, window, rubber and lamp, from the lines in griffinBody.ts. Worked out once, the first
// time a Griffin is built, as every Griffin is the same shape. The pieces of one side are the left's: the right's are the same ones mirrored.

import { carSkin } from './carSkin.ts';
import type { Skin } from './carSkin.ts';
import { across, backed, cutPanel, joined, onSkin, parted, ribbon, spaced, strip, sweep } from './skinPanels.ts';
import { back, between, both, doorEdge, flatLine, flatLoop, last, linesOn, loopOf, whole } from './skinLines.ts';
import { cornersOn } from './skinCorners.ts';
import type { Edge, Panel, Point } from './skinPanels.ts';
import { GRIFFIN_LINES, GRIFFIN_SKIN, GRIFFIN_TRIM } from './griffinBody.ts';

const SHUT = 0.0022; // each panel's half of a shut line: 4.4 mm across
const FIT = 0.0015; // and round the lamps and the grille
const STRIP = [[-0.013, -0.001], [-0.012, 0.007], [-0.008, 0.01], [0.008, 0.01], [0.012, 0.007], [0.013, -0.001]] as const; // the moulding along the doors
const GUTTER = [[-0.021, -0.002], [-0.019, 0.003], [0.019, 0.003], [0.021, -0.002]] as const; // the strip down each side of the roof
const LENS = 0.003; // how far the tail lamps stand off the paint: more, and their edges catch the sky as a pale strip
const PROUD = 0.006; // how far the bumpers and the headlamps stand off the paint's skin

export const GRIFFIN_SURFACE: Skin = carSkin(GRIFFIN_SKIN);

/** The Griffin's pieces: one side's (the left's), and the ones that go right across. */
export interface GriffinPanels {
  wing: Panel; door: Panel; quarter: Panel; cPillar: Panel; roof: Panel; lining: Panel; scuttle: Panel; corner: Panel; bonnet: Panel; hatch: Panel; recess: Panel; hatchInner: Panel; jamb: Panel; doorEdge: Panel; seal: Panel; bumperShut: Panel; joinBacking: Panel;
  screenGlass: Panel; doorGlass: Panel; quarterGlass: Panel; hatchGlass: Panel; screenRubber: Panel; doorRubber: Panel; quarterRubber: Panel; hatchRubber: Panel; hatchFrit: Panel; quarterFrit: Panel;
  sail: Panel; gutter: Panel; doorStrip: Panel; quarterStrip: Panel; cowl: Panel; shutLines: Panel; bonnetShut: Panel; hatchShut: Panel;
  grille: Panel; grilleWall: Panel; slat: Panel; headlamp: Panel; indicator: Panel; lampRim: Panel; tailRed: Panel; tailSmoke: Panel; tailAmber: Panel; tailReverse: Panel; tailRim: Panel; tailBack: Panel; filler: Panel; fillerRing: Panel;
  frontBumper: Panel; rearBumper: Panel; rearCorner: Panel; grooves: Panel; frontCheek: Panel; rearCheek: Panel; archFront: Panel; archRear: Panel;
}

let made: GriffinPanels | null = null;

export function griffinPanels(): GriffinPanels {
  made ??= cut();
  return made;
}

type Flat = readonly (readonly [number, number])[];

/** A flat line's points at `n` even shares of its length, curved through the ones given. */
function shared(pts: Flat, n: number): [number, number][] {
  const l = flatLine(pts, true);
  const sum = [0];
  for (let i = 1; i < l.length; i++) sum.push(sum[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
  return Array.from({ length: n + 1 }, (_, k) => {
    const at = (sum[sum.length - 1] * k) / n;
    const found = sum.findIndex((v) => v >= at - 1e-9);
    const i = found < 0 ? l.length - 1 : Math.max(1, found);
    const t = (at - sum[i - 1]) / (sum[i] - sum[i - 1]);
    return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t];
  });
}

/** A strip lit as one rolled surface: each corner by the pieces round it that lie nearly the same way, so only its real edges show. */
function rolled(lines: readonly (readonly Point[])[]): Panel {
  const p = strip(lines);
  const per = lines[0].length - 1;
  const of = (l: number, i: number) => { const at = (l * per + i) * 12; return p.normal.slice(at, at + 3); };
  const normal = p.normal.map(() => 0);
  for (let l = 0; l + 1 < lines.length; l++) {
    for (let i = 0; i < per; i++) {
      const own = of(l, i);
      [[0, 0], [0, 1], [1, 1], [1, 0]].forEach(([dl, di], k) => {
        const sum = [0, 0, 0];
        for (const m of [l + dl - 1, l + dl]) {
          for (const j of [i + di - 1, i + di]) {
            if (m < 0 || m + 1 >= lines.length || j < 0 || j >= per) continue;
            const n = of(m, j);
            if (n[0] * own[0] + n[1] * own[1] + n[2] * own[2] > 0.75) n.forEach((v, a) => { sum[a] += v; });
          }
        }
        const size = Math.hypot(...sum);
        sum.forEach((v, a) => { normal[((l * per + i) * 4 + k) * 3 + a] = v / size; });
      });
    }
  }
  return { ...p, normal };
}

function cut(): GriffinPanels {
  const skin = GRIFFIN_SURFACE;
  const L = GRIFFIN_LINES;
  const T = GRIFFIN_TRIM;
  const { side, front, rear, above, seam, spacedOn, pane, rubber, dark, wall, behind } = linesOn(skin);
  const { corner, topEdge, endEdge } = cornersOn(skin);
  const full = (pts: readonly (readonly [number, number, number])[]) => spaced(pts, { curve: true, step: 0.05, middle: true }).map((p) => skin.onto(p));
  const off = (p: Point, d: number): Point => { const n = skin.normal(p); return [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d]; };

  // The lines --------------------------------------------------------------------------
  const doorFront = side(L.doorFront, true);
  const doorTop = side(L.doorTop, true);
  const doorRear = side(L.doorRear, true);
  const doorFoot = side(L.doorFoot);
  const screenTop = full(L.screenTop);
  const screenSide = full(L.screenSide);
  const bonnetRear = full(L.bonnetRear);
  const screenFoot = full(L.screenFoot);
  const bonnetSide = above(L.bonnetSide, true);
  const pillarFoot = seam(last(doorFront), bonnetRear[0]); // where the wing runs up into the pillar, under the mirror
  const gutter = above(L.gutter, true);
  const hatchTop = full(L.hatchTop);
  const hatchSide = full(L.hatchSide);
  const tailInner = full(L.tailInner);
  const tailOuter = full(L.tailOuter);
  const lampPaint = tailOuter.filter((p) => p[1] > 0.668); // where the paint has the lamp's edge: below it the bumper does
  const tailFoot = corner(last(tailOuter), last(tailInner), -1.1); // under the lamp, round the corner
  const hatchFoot = rear([[0.533, 0.637], [0, 0.636]]);
  const lampSide = front(L.lampSide, true);

  // The black trim round the wheels, and the paint's own edge, a little way in under it.
  const RINGS = 24;
  const arch = (outer: Flat, inner: Flat, [most, end]: readonly [number, number]) => {
    const [a, b] = [shared(outer, RINGS), shared(inner, RINGS)];
    const at = (t: number) => a.map(([z, y], i): [number, number] => [z + (b[i][0] - z) * t, y + (b[i][1] - y) * t]);
    // Its end runs on 3 cm behind the bumper's, a little further in, so there is nothing to see between them.
    const on = (l: Flat): Flat => {
      const [p, q] = [l[RINGS - 2], l[RINGS - 1]];
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [...l, [q[0] + ((q[0] - p[0]) / d) * 0.03, q[1] + ((q[1] - p[1]) / d) * 0.03]];
    };
    const line = (t: number, up: number, share = 0) => onSkin(skin, 'side', on(at(t))).map((p, i) => off(p, up + share * (most + (end - most) * Math.min(1, Math.max(0, (i / (RINGS - 1) - 0.7) / 0.3)) - (i === RINGS ? 0.007 : 0))));
    const way = a[0][0] < a[RINGS - 1][0] ? 1 : -1; // they run away from the middle of the car, so the back one's the other way about
    return { trim: rolled([[0, -0.002, 0], [0.015, 0.006, 0], [0.12, 0.001, 0.42], [0.3, 0, 0.74], [0.55, 0, 0.94], [0.85, 0, 1], [0.97, -0.002, 0.97], [1, -0.008, 0.9], [1, -0.021, 0], [0.88, -0.036, 0]].map(([t, up, share]) => (way > 0 ? line(t, up, share) : back(line(t, up, share))))), paint: line(0.25, 0) };
  };
  const archF = arch(L.archFrontOut, L.archFrontIn, T.flare.front.trim);
  const archR = arch(L.archRearOut, L.archRearIn, T.flare.rear.trim);

  // The windows' edges.
  const doorHole = spacedOn(onSkin(skin, 'side', flatLoop(L.doorGlass, 0.02)), true);
  const quarterHole = spacedOn(onSkin(skin, 'side', flatLoop(L.quarterGlass, 0.02)), true);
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
  const glassSide = inset([...screenTop, ...screenSide.slice(1)], -0.011).filter((p) => p[1] > 0.962);
  glassSide[0] = [0, glassSide[0][1], glassSide[0][2]];
  const screenLoop = spacedOn(loopOf([...glassSide, ...screenFoot.filter((p) => p[0] < 0.613)]), true);

  // The panels -------------------------------------------------------------------------
  const wing = cutPanel(skin, [
    { line: doorFront, gap: SHUT }, { line: pillarFoot }, { line: back(bonnetSide), gap: SHUT }, { line: lampSide, gap: FIT }, { line: corner(last(lampSide), side([[1.466, 0.598]])[0], 0.9) },
    { line: seam(side([[1.466, 0.598]])[0], last(archF.paint)) }, { line: back(archF.paint) }, { line: seam(archF.paint[0], side([[0.742, 0.233]])[0]) }, { line: seam(side([[0.742, 0.233]])[0], doorFront[0]) },
  ], { facing: [1, 0.3, 0.5], through: [...topEdge(0.86, 1.6).slice(1), ...endEdge(0.62, 0.68, 1, 0.03)], turn: 0.6 });
  const door = cutPanel(skin, [{ line: doorFront, gap: SHUT }, { line: doorTop, gap: SHUT }, { line: doorRear, gap: SHUT }, { line: doorFoot, gap: SHUT }], { facing: [1, 0.15, 0], holes: [doorHole], turn: 0.5 });
  // The side behind and over the door is one pressing, from the screen's pillar to the tail lamp and down to the sill, as the real one's is.
  const rearPaint = archR.paint.filter((p) => p[2] > -1.44); // it ends up under the trim's end, not showing past it
  const underTrim = side([[-1.47, 0.664]])[0];
  const sideRing: Edge[] = [
    { line: doorTop, gap: SHUT }, { line: doorRear, gap: SHUT }, { line: doorFoot, gap: SHUT }, { line: seam(last(doorFoot), side([[0.742, 0.233]])[0]) }, { line: back(side(L.sillFoot).filter((p) => p[2] <= 0.7421)) },
    { line: seam(side([[-0.803, 0.252]])[0], archR.paint[0]) }, { line: rearPaint }, { line: seam(last(rearPaint), underTrim) }, { line: seam(underTrim, last(lampPaint)) }, { line: back(lampPaint), gap: FIT }, { line: back(hatchSide), gap: SHUT },
    { line: back(gutter) }, { line: screenSide }, { line: seam(last(screenSide), bonnetRear[0]) }, { line: back(pillarFoot) },
  ];
  const [cPillar, quarter] = parted(cutPanel(skin, sideRing, {
    facing: [1, 0.22, 0], holes: [quarterHole], through: [...topEdge(-0.45, -1.05, 0.075).slice(1), ...endEdge(0.7, 0.86, -1, 0.04)], turn: 0.4,
  }), ([, y, z]) => z < -0.45 && y > 0.95);
  const overRoof = (gap: number): Edge[] => both([{ line: screenTop, gap }, { line: gutter, gap }, { line: back(hatchTop), gap: gap || SHUT }]);
  const roof = cutPanel(skin, overRoof(0), { facing: [0, 1, 0], step: 0.17, turn: 0.3 });
  const lining = cutPanel(skin, overRoof(0.012), { facing: [0, 1, 0], step: 0.2, depth: -0.03, lip: 0, turn: 1 });
  const bonnet = cutPanel(skin, both([{ line: front(L.bonnetFront), gap: FIT }, { line: bonnetSide, gap: SHUT }, { line: bonnetRear, gap: SHUT }]), { facing: [0, 0.85, 0.53], step: 0.12, turn: 0.3, lip: 0.013 });
  const scuttle = cutPanel(skin, both([{ line: back(bonnetRear), gap: SHUT }, { line: seam(bonnetRear[0], screenFoot[0]) }, { line: screenFoot }]), { facing: [0, 1, 0.3], depth: -0.004 });
  const plateLoop = spacedOn(loopOf([...back(rear([...T.recess, [0, 0.823]])), ...rear([[0.297, 0.655], [0, 0.655]]).slice(1)]), true);
  const plateTop = [...T.recess.slice(1), [0.166, 0.823], [0.083, 0.823]] as const;
  const plateRim = [...plateTop, [0, 0.823] as const, ...[...plateTop].reverse().map(([x, y]) => [-x, y] as const)]; // the recess's top, right across: its back is in columns under it, as it is bent to the tail (cut like a panel it sagged flat, 3 cm too deep)
  const rearAt = (x: number, y: number): Point => [x, y, skin.end(Math.abs(x), y, -1)];
  const hatchEdges: Edge[] = [{ line: hatchTop, gap: SHUT }, { line: hatchSide, gap: SHUT }, { line: tailInner, gap: SHUT }, { line: hatchFoot, gap: SHUT }];
  const hatch = cutPanel(skin, both(hatchEdges), { facing: [0, 0.45, -0.9], holes: [hatchHole, plateLoop], turn: 0.4, through: [[0.6, 1.0], [0.592, 0.962], [0.566, 0.934], [0.525, 0.922], [0.618, 0.94], [0.59, 0.918]].flatMap(([x, y]) => [1, -1].map((s): Point[] => { const p = skin.onto([x, y, skin.end(x, y, -1)], [0, 0, -1]); return [[p[0] * s, p[1], p[2]]]; })) }); // round the window's bottom corners, where it turns
  const underGlass = tailInner.filter((p) => p[1] < 0.9);
  const hatchInner = cutPanel(skin, both([{ line: seam([0, 0.9, -1.65], underGlass[0]) }, { line: underGlass, gap: SHUT }, { line: hatchFoot, gap: SHUT }]), { facing: [0, 0.2, -1], step: 0.3, depth: -0.0165, lip: 0, turn: 1 });

  // The lamps ----------------------------------------------------------------------------
  /** The part of a lamp's edge between two heights. */
  const part = (l: readonly Point[], y0: number, y1: number) => {
    const cutAt = (y: number) => {
      const i = l.findIndex((p, k) => k > 0 && (p[1] - y) * (l[k - 1][1] - y) <= 0);
      return i < 0 ? null : skin.onto(between(l[i - 1], l[i], (y - l[i - 1][1]) / (l[i][1] - l[i - 1][1] || 1)));
    };
    const [a, b] = [cutAt(y1), cutAt(y0)];
    return [...(a && y1 < l[0][1] ? [a] : []), ...l.filter((p) => p[1] < y1 - 1e-4 && p[1] > y0 + 1e-4), ...(b && y0 > last(l)[1] ? [b] : [])];
  };
  const lens = (y0: number, y1: number, depth: number) => {
    const [i, o] = [part(tailInner, y0, y1), part(tailOuter, y0, y1)];
    const under = y0 > 0.64 ? corner(last(o), last(i), -1.1) : tailFoot;
    const over = i[0] === tailInner[0] ? [] : [{ line: corner(i[0], o[0], -1.1), gap: 0.0008 }];
    return cutPanel(skin, [{ line: o, gap: 0.003 }, { line: under, gap: 0.0008 }, { line: back(i), gap: 0.003 }, ...over], { facing: [0.6, 0.1, -0.8], depth, lip: 0.012, turn: 0.35, step: 0.06, through: [...endEdge(Math.max(y0, 0.65) + 0.005, Math.min(y1, 0.86) - 0.005, -1, 0.03)] });
  };
  const ringOf = (o: readonly Point[], i: readonly Point[], under: readonly Point[]) => [...o, ...under.slice(1), ...back(i).slice(1)];
  const tailRing = ringOf(tailOuter, tailInner, tailFoot);
  const [s0, s1] = T.tailLamp.smoke;
  const lampLoop = [...front(L.bonnetFront).filter((p) => p[0] > 0.3845 || p[1] > 0.59), ...lampSide.slice(1), ...back(front(L.lampFoot)).slice(1, -1)].filter((p) => p[0] > 0.383);
  const lampAt = (keep: (p: Point) => boolean, end: number) => {
    const l = lampLoop.filter(keep);
    const n = l.findIndex((p, k) => Math.abs(p[1] - l[(k + 1) % l.length][1]) > 0.06); // where the cut across it goes
    const kept = new Set(l);
    const cutAt = (p: Point) => { // where the lamp's edge crosses the cut, on from p
      const k = lampLoop.indexOf(p);
      const q = [lampLoop[(k + 1) % lampLoop.length], lampLoop[(k + lampLoop.length - 1) % lampLoop.length]].find((o) => !kept.has(o)) ?? p;
      const y = p[1] + ((q[1] - p[1]) * (end - p[0])) / (q[0] - p[0] || 1);
      return skin.onto([end, y, skin.end(end, y, 1)], [0, 0, 1]);
    };
    const ends = [l[n], l[(n + 1) % l.length]].map(cutAt);
    const ring = [...l.slice(0, n + 1), ends[0], ends[1], ...l.slice(n + 1)];
    return cutPanel(skin, [{ line: [...ring, ring[0]], gap: 0.0025 }], { facing: [0.3, 0.2, 1], depth: PROUD, lip: 0.016, turn: 0.2, step: 0.04 });
  };
  const grilleLoop = loopOf([...front(L.bonnetFront.slice(0, 5)), ...back(front(L.grilleFoot)).slice(1)]);

  // The bumpers: the skin itself in black plastic, standing a little off the paint, with the real one's grooves let in to it. Each is cut as its left half
  // and mirrored. A groove is a long notch in from the middle, with the dark behind it.
  const G = T.grooves;
  const notch = (y: number, zEnd: number, end: 1 | -1, slot?: { x: number; top: number }) => {
    const run = (at: number, on = 0, to = at) => { // from the middle out, round the corner to the notch's end on the side
      const from = (end > 0 ? front : rear)([[0, at], [0.5, at]]);
      return [...from, ...corner(last(from), side([[zEnd - end * on, to]])[0], end * 0.9).slice(1)];
    };
    const [top, foot] = [run(y + G.high / 2, 0, y + G.high * 0.1), run(y - G.high / 2, 0, y - G.high * 0.1)]; // drawn in to its end round the corner
    const high = slot ? [...front([[0, slot.top], [slot.x, slot.top], [slot.x, y + G.high / 2]]), ...top.filter((p) => p[0] > slot.x + 0.005)] : top;
    return { line: [...high, ...back(foot)], high, foot, behind: run(y, slot ? 0.006 : 0.012) };
  };
  const bumper = (top: readonly Point[], edge: Flat, foot: readonly (readonly [number, number, number])[], cuts: ReturnType<typeof notch>[], end: 1 | -1) => {
    const down = side(edge, true);
    const under = [last(down), ...full(foot)];
    const half = cutPanel(skin, [
      { line: top, gap: FIT }, { line: down }, { line: spacedOn(under) },
      ...[...cuts].reverse().flatMap((c, i, all) => [{ line: seam(i ? all[i - 1].line[0] : last(under), last(c.line)) }, { line: c.foot, gap: c === cuts[0] ? 0.0004 : 0 }, { line: back(c.high) }]), { line: seam(cuts[0].line[0], top[0]) }, // (the upper groove's lower edge stands back, so it is turned in: you look down past it. On the low ones it only caught the light)
    ], { facing: [0.7, 0, 0.7 * end], depth: PROUD, lip: 0.018, turn: 0.35, step: 0.09, through: end > 0 ? [...endEdge(0.2, 0.262, 1, 0.06), ...endEdge(0.32, 0.48, 1, 0.06)] : endEdge(0.4, 0.55, -1, 0.05) });
    return half;
  };
  /** Stands a bumper's end out from the skin towards the wheel, to meet the trim round it: `edge` is its end on the side, [forward, up]. */
  const along = (l: Flat, at: number, a: 0 | 1, b: 0 | 1) => { // the value at `at` of a line of points in order of their a
    const i = Math.min(l.length - 1, Math.max(1, l.findIndex((q) => q[a] >= at)));
    const t = Math.min(1, Math.max(0, (at - l[i - 1][a]) / (l[i][a] - l[i - 1][a])));
    return l[i - 1][b] + (l[i][b] - l[i - 1][b]) * (at >= l[l.length - 1][a] ? 1 : t);
  };
  /** What closes a bumper's end, from its edge by the wheel in to the arch's liner. */
  const cheek = (edge: Flat, { out, up }: { out: number; up: Flat }) => {
    const ends = side(edge, true);
    return backed(strip([ends.map((p) => off(p, out * along(up, p[1], 0, 1) + PROUD - 0.002)), ends.map((p) => off(p, -0.035))]));
  };
  const flared = (p: Panel, edge: Flat, { out, over, up }: { out: number; over: number; up: Flat }, end: 1 | -1): Panel => {
    const ends = [...edge].reverse();
    const by = (y: number, z: number) => out * along(up, y, 0, 1) * Math.max(0, Math.min(1, 1 - ((z - along(ends, y, 1, 0)) * end) / over)) ** 2;
    const moved = { position: [...p.position], normal: [...p.normal], index: p.index };
    for (let i = 0; i < p.position.length; i += 3) {
      const [x, y, z] = p.position.slice(i, i + 3);
      const d = by(y, z);
      if (Math.abs(x) < 0.5 || d <= 0) continue;
      const n = p.normal.slice(i, i + 3);
      const g = [0, (by(y + 0.004, z) - by(y - 0.004, z)) / 0.008, (by(y, z + 0.004) - by(y, z - 0.004)) / 0.008];
      const on = n[1] * g[1] + n[2] * g[2];
      const m = n.map((v, k) => v - (g[k] - v * on));
      const l = Math.hypot(...m);
      for (const k of [0, 1, 2]) {
        moved.position[i + k] += n[k] * d;
        moved.normal[i + k] = m[k] / l;
      }
    }
    return moved;
  };
  // The channel behind each groove, its edges turned out to the bumper's back so no daylight comes down through it. The low ones are wider, where the bumper
  // turns under; so wide a one would come through the bumper higher up.
  const highGroove: Flat = [[-0.009, -0.005], [0.007, -0.005], [0.01, 0.0015]];
  const lowGroove: Flat = [[-0.021, 0.002], [-0.016, -0.003], [0.016, -0.003], [0.021, 0.002]];
  const frontCuts = [notch(G.front.y, G.front.z, 1), notch(G.frontLow.y, G.frontLow.z, 1, G.frontLow.slot)];
  const rearCuts = [notch(G.rear.y, G.rear.z, -1), notch(G.rearLow.y, G.rearLow.z, -1)];
  const lampFoot = front(L.lampFoot);
  const frontTop = [...front(L.grilleFoot), ...lampFoot, ...corner(last(lampFoot), side([[1.466, 0.598]])[0], 0.9).slice(1), side([[1.449, 0.548]])[0]];
  const rearTop = [...back(hatchFoot), ...back(tailFoot).slice(1), ...back(tailOuter).filter((p) => p[1] > 0.6395 && p[1] < 0.67), side([[-1.5, 0.668]])[0], // up the lamp's edge to where the trim round the wheel comes in
     ...seam(side([[-1.5, 0.668]])[0], side([[-1.47, 0.549]])[0]).slice(1)];

  const fillerAt = onSkin(skin, 'side', Array.from({ length: 24 }, (_, i): [number, number] => [T.filler.z + Math.cos((i * Math.PI) / 12) * T.filler.r, T.filler.y + Math.sin((i * Math.PI) / 12) * T.filler.r]));
  const amberLoop = onSkin(skin, 'side', flatLoop([[-1.506, 0.682], [-1.486, 0.752], [-1.545, 0.752], [-1.558, 0.682]], 0.006));
  const amberAt = [...amberLoop, amberLoop[0]]; // the indicator, in the outer end of the smoked band
  const cornerAt = Array.from({ length: 17 }, (_, i): Point => skin.onto([0.638 + Math.cos((i * Math.PI) / 8) * 0.03, 0.926, 0.84 + Math.sin((i * Math.PI) / 8) * 0.07], [0, 1, 0])); // under the screen's bottom corner, where four pieces meet
  const sail = onSkin(skin, 'side', flatLoop(L.mirrorSail, 0.012));
  const strut = side(L.moulding, true);
  const slatAt = front([[0.31, 0.578], [0, 0.578]]);

  return {
    wing, door, quarter, cPillar, roof, lining, scuttle, bonnet, hatch, hatchInner,
    recess: joined(ribbon(skin, plateRim.map(([x]) => rearAt(x, T.recess[0][1])), plateRim.map(([x, y]) => rearAt(x, y)), { rows: 1, depth: -0.0125 }),
      sweep(skin, plateLoop, [[-0.005, -0.001], [0.003, -0.018]], { closed: true, turn: 0.06 })), // and its wall, in from the hatch, which has no turned-in edge round a hole
    jamb: joined(wall(doorFront, 0.003, 0.085), wall(doorTop, 0.003, 0.02), wall(doorRear, 0.007, 0.022), wall(doorFoot, 0.003, 0.034)),
    // The black rubber round the top of its opening, over the jamb and the edge of the lining, so no paint shows between them from inside.
    seal: sweep(skin, [...doorTop, ...doorRear.slice(1).filter((p) => p[1] > 0.91)], [[0.015, -0.019], [-0.01, -0.0155], [-0.019, -0.02], [-0.014, -0.032], [0.015, -0.037]], { caps: false }),
    doorEdge: doorEdge([...doorRear.filter((p, i) => p[1] < 0.9 && i % 2 === 0), ...doorFoot.slice(1, -1)], 0.69, (p) => [0.69, Math.max(p[1], 0.35), Math.max(p[2], -0.35)]),
    screenGlass: pane(screenLoop, [0, 0.6, 0.8]), doorGlass: pane(doorHole, [1, 0.2, 0]), quarterGlass: pane(quarterHole, [1, 0.3, 0]), hatchGlass: pane(hatchHole, [0, 0.7, -0.7]),
    screenRubber: rubber(screenLoop, 1.2, 0.06), doorRubber: rubber(doorHole, 0.8), quarterRubber: rubber(quarterHole, 0.9), hatchRubber: rubber(hatchHole, 0.8),
    // The black border baked into the rear windows' glass.
    hatchFrit: sweep(skin, inset([...hatchHole, hatchHole[0], hatchHole[1]], 0.02).slice(0, -1), [[-0.018, -0.0045], [0.018, -0.0045]], { caps: false }),
    quarterFrit: sweep(skin, inset([...quarterHole, quarterHole[0], quarterHole[1]], -0.011).slice(0, -1), [[-0.008, -0.0045], [0.008, -0.0045]], { caps: false }),
    sail: cutPanel(skin, [{ line: [...sail, sail[0]] }], { facing: [1, 0.2, 0], depth: 0.005, lip: 0.008, turn: 0.3 }),
    gutter: sweep(skin, gutter, GUTTER, { turn: 0.08 }),
    doorStrip: sweep(skin, [...strut.filter((p) => p[2] > -0.4), ...side([[-0.4075, 0.646]])], STRIP), quarterStrip: sweep(skin, [...side([[-0.4145, 0.646]]), ...strut.filter((p) => p[2] < -0.42)], STRIP),
    corner: backed(cutPanel(skin, [{ line: cornerAt }], { facing: [0.5, 0.8, 0.35], depth: -0.0055, lip: 0, turn: 0.5 })),
    cowl: sweep(skin, whole(screenFoot), [[0, -0.008], [0, -0.075], [0, -0.008]], { caps: false }),
    shutLines: joined(...[doorFront, doorTop, doorRear, doorFoot].map((l) => dark(l, 1, 0.0035)), dark(back(bonnetSide))),
    bonnetShut: dark(whole(bonnetRear), 1, 0.0035), hatchShut: joined(dark(whole(back(hatchTop))), ...[hatchSide, across(hatchSide), tailInner, across(tailInner)].map((l) => dark(l, 1, 0.002, 0)),
      sweep(skin, whole(hatchFoot), [[-0.035, -0.019], [0.01, -0.019], [-0.035, -0.02]], { caps: false })), // and what the hatch shuts down on, behind its foot
    grille: cutPanel(skin, [{ line: [...grilleLoop, grilleLoop[0]] }], { facing: [0, 0, 1], step: 0.3, depth: -0.035, lip: 0, turn: 2 }),
    grilleWall: joined(sweep(skin, grilleLoop, [[0, -0.036], [0, 0.003], [0, -0.036]], { closed: true }), sweep(skin, grilleLoop, [[-0.001, -0.018], [0.022, -0.018]], { closed: true })), // and out behind the bonnet's edge and the bumper's, which stop short of it
    joinBacking: joined(...[lampLoop, tailRing].map((l) => behind([...l, l[0]], 0.024, 0.017, false, 0.35)), // black behind the joins round the lamps,
      behind(front([[0.316, 0.594], [0.32, 0.588], [0.386, 0.588]]), 0.024, 0.0195, false, 0.35), // between the lamp and the grille, where the bonnet shuts on the bumper,
      behind([underTrim, last(lampPaint)], 0.02, 0.0195, false, 0.35)), // and where the lamp, the bumper and the paint meet
    slat: sweep(skin, whole(slatAt), [[-0.004, -0.036], [-0.003, -0.012], [0.003, -0.012], [0.004, -0.036]]),
    headlamp: lampAt((p) => p[0] < T.indicator - 0.004, T.indicator - 0.001), indicator: lampAt((p) => p[0] > T.indicator + 0.004, T.indicator + 0.001),
    lampRim: cutPanel(skin, [{ line: [...lampLoop, lampLoop[0]] }], { facing: [0.3, 0.2, 1], depth: -0.008, lip: 0, turn: 0.5 }),
    tailRed: joined(lens(s1, 0.95, LENS), lens(0.6, s0, LENS)), tailSmoke: lens(s0, s1, LENS - 0.0005),
    tailAmber: cutPanel(skin, [{ line: amberAt }], { facing: [0.9, 0, -0.45], depth: LENS + 0.003, lip: 0.006, turn: 0.15, step: 0.02 }),
    tailReverse: cutPanel(skin, [{ line: circle(T.tailLamp.reverse).map((p) => skin.onto(p)) }], { facing: [0.4, 0, -0.9], depth: LENS + 0.003, lip: 0.004, turn: 0.5 }),
    tailBack: cutPanel(skin, [{ line: [...tailRing, tailRing[0]], gap: 0.0005 }], { facing: [0.6, 0.1, -0.8], depth: -0.02, lip: 0, turn: 0.5, step: 0.3 }), // its back, which you see from inside
    tailRim: joined(cutPanel(skin, [{ line: [...tailRing, tailRing[0]], gap: 0.0005 }], { facing: [0.6, 0.1, -0.8], depth: -0.006, lip: 0.016, turn: 0.5 }),
      sweep(skin, lampPaint, [[-0.0007, 0.0002], [-0.0007, -0.0175]], { caps: false, turn: 0 })), // and the rubber down the paint's turned-in edge beside it, which else catches the sky
    filler: cutPanel(skin, [{ line: [...fillerAt, fillerAt[0]], gap: 0.0015 }], { facing: [1, 0, 0], depth: 0.0008, lip: 0.003 }), fillerRing: sweep(skin, fillerAt, [[-0.0025, 0.0004], [0.0025, 0.0004]], { closed: true, turn: 0 }),
    frontBumper: flared(bumper(frontTop, L.bumperFrontSide, T.foot.front, frontCuts, 1), [[1.466, 0.598], ...L.bumperFrontSide], T.flare.front, 1),
    rearBumper: flared(bumper(rearTop, L.bumperRearSide, T.foot.rear, rearCuts, -1), [[-1.5, 0.668], ...L.bumperRearSide], T.flare.rear, -1),
    frontCheek: cheek(L.bumperFrontSide, T.flare.front), rearCheek: cheek(L.bumperRearSide, T.flare.rear),
    // and what fills the corner between its end and the foot of the lamp
    rearCorner: ribbon(skin, side([[-1.517, 0.637], [-1.5, 0.668]]), side([[-1.492, 0.637], [-1.486, 0.665]]), { rows: 1, depth: -0.002 }),
    grooves: joined(...[...frontCuts, ...rearCuts].map((c, i) => flared(sweep(skin, whole(c.behind), i % 2 ? lowGroove : highGroove, { caps: false, turn: 0.1 }), i < frontCuts.length ? [[1.466, 0.598], ...L.bumperFrontSide] : [[-1.5, 0.668], ...L.bumperRearSide], i < frontCuts.length ? T.flare.front : T.flare.rear, i < frontCuts.length ? 1 : -1)),
      sweep(skin, whole(front([[0.42, G.frontLow.slot.top - 0.025], [0, G.frontLow.slot.top - 0.025]])), [[-0.034, 0.002], [-0.031, -0.02], [0.031, -0.02], [0.034, 0.002]], { caps: false })), // the slot's back, its edges turned out to meet the bumper
    // Behind the join between each bumper and the paint over it, so no daylight shows through it from low down.
    bumperShut: joined(...[frontTop.filter((p) => p[0] > 0.63), rearTop.filter((p) => p[0] > 0.6 && p[1] < 0.67)].map((l) => sweep(skin, l, [[-0.016, -0.0165], [0.016, -0.0165], [-0.016, -0.0175]], { caps: false }))),
    archFront: archF.trim, archRear: archR.trim,
  };

  function circle([x, y, r]: readonly [number, number, number]): Point[] {
    return Array.from({ length: 17 }, (_, i): Point => { const [px, py] = [x + Math.cos((i * Math.PI) / 8) * r, y + Math.sin((i * Math.PI) / 8) * r]; return [px, py, skin.end(px, py, -1)]; });
  }
}
