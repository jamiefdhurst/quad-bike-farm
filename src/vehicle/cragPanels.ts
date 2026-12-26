// The Crag's outside, cut from its two skins (#2329): the body's and the bonnet's, from the lines in cragBody.ts. Worked out once, the first time a Crag is
// built, as every Crag is the same shape. The pieces of one side are the left's: the right's are the same ones mirrored.

import { carSkin } from './carSkin.ts';
import type { Skin } from './carSkin.ts';
import { backed, cutPanel, joined, mirrored, onSkin, ribbon, strip, sweep } from './skinPanels.ts';
import type { Edge, Panel, Point } from './skinPanels.ts';
import { back, both, doorEdge, flatLoop, last, linesOn, loopOf, whole } from './skinLines.ts';
import { CRAG_BONNET, CRAG_LINES, CRAG_SKIN, DEF_ARCH, DEF_DOOR, DEF_WHEELBASE, DEF_WING, cragArch, defScreenZ } from './cragBody.ts';

const SHUT = 0.003; // each panel's half of a shut line: 6 mm across, as a truck's are
const SEAM = 0.0012; // and where two are bolted up together
const GUTTER = [[-0.007, -0.002], [-0.008, 0.012], [-0.004, 0.017], [0.003, 0.016], [0.008, 0.004], [0.008, -0.002]] as const;
const BEAD = [[-0.012, 0], [-0.0105, 0.004], [0.0105, 0.004], [0.012, 0]] as const; // the capping along the foot of the windows

export const CRAG_SURFACE: Skin = carSkin(CRAG_SKIN);
export const BONNET_SURFACE: Skin = carSkin(CRAG_BONNET);

/** The Crag's pieces: one side's (the left's), and the ones that go right across. */
export interface CragPanels {
  wing: Panel; pillar: Panel; door: Panel; quarter: Panel; fillerQuarter: Panel; fillerWell: Panel; corner: Panel; sill: Panel; roof: Panel; lining: Panel; screenFrame: Panel; apron: Panel; rearRail: Panel;
  bonnet: Panel; bonnetInner: Panel; backDoor: Panel; backDoorInner: Panel; doorInner: Panel; vents: Panel; flares: Panel; liners: Panel;
  screenGlass: Panel; doorGlass: Panel; sideGlass: Panel; alpineGlass: Panel; narrowGlass: Panel; backGlass: Panel;
  screenRubber: Panel; doorRubber: Panel; sideRubber: Panel; alpineRubber: Panel; narrowRubber: Panel; backRubber: Panel;
  gutter: Panel; backGutter: Panel; capping: Panel; doorCapping: Panel; shutLines: Panel; bonnetShut: Panel; backShut: Panel; jamb: Panel; backJamb: Panel; backDoorEdge: Panel; lampPanel: Panel; wingVent: Panel;
}

let made: CragPanels | null = null;

export function cragPanels(): CragPanels {
  made ??= cut();
  return made;
}

/** Where the screen's plane meets the body's corner at a height: half way round the turn from the front to the side. */
const cornerPost = (y: number): Point => {
  const z = defScreenZ(y) - 0.06;
  return CRAG_SURFACE.onto([CRAG_SURFACE.side(y, z) - 0.06, y, z], [Math.SQRT1_2, 0, Math.SQRT1_2]);
};
/** And the body's back corner. */
const cornerBack = (y: number): Point => CRAG_SURFACE.onto([CRAG_SURFACE.side(y, -1.75) - 0.05, y, -1.75], [Math.SQRT1_2, 0, -Math.SQRT1_2]);

function cut(): CragPanels {
  const skin = CRAG_SURFACE;
  const L = CRAG_LINES;
  const on = linesOn(skin);
  const { side, rear, front, above, seam, spacedOn, pane, rubber, dark, wall } = on;
  /** A point on the bulkhead or the screen, seen from ahead. */
  const facing = (x: number, y: number): Point => skin.onto([x, y, 0], [0, 0, 1]);
  const line = (pts: readonly Point[]) => spacedOn(pts);
  const heights = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const D = DEF_DOOR;
  const [zF, zR] = [DEF_WHEELBASE / 2, -DEF_WHEELBASE / 2];

  // The lines --------------------------------------------------------------------------
  const gutter = side(L.gutter); // from the screen's corner back to the tail
  /** A line up or down the side with extra points over the crease at the waist, where it bends. */
  const overWaist = (pts: readonly (readonly [number, number])[]) => side(pts.flatMap(([z, y], i) => {
    const [z0, y0] = pts[Math.max(0, i - 1)];
    const between = [1.06, 1.078, 1.09, 1.102, 1.118, 1.14].filter((h) => (h - y0) * (h - y) < 0).map((h): [number, number] => [z0 + ((z - z0) * (h - y0)) / (y - y0), h]);
    return [...(y < y0 ? between.reverse() : between), [z, y] as [number, number]];
  }));
  const [doorFront, doorTop, doorRear] = [overWaist(L.door.slice(0, 4)), side(L.door.slice(3, 5)), overWaist(L.door.slice(4, 6))]; // up its front, back over its top, down its back
  const doorFoot = side([[D.rear, D.y0], [0.4975, D.y0]]);
  const wingRear = side([[0.535, D.y0], [0.535, 1.02], [0.535, 1.06]]);
  const posts = heights(1.12, 1.73, 11).map(cornerPost);
  const tails = [...heights(0.6, 1.05, 6), 1.066, 1.08, 1.09, 1.1, 1.115, 1.14, ...heights(1.2, 1.761, 8)].map(cornerBack);
  const gutterFront = gutter[0];
  // The wheel holes: a finger's width inside where each flare meets the body, so the flare covers the cut edge.
  const hole = (outer: readonly (readonly [number, number])[], inner: readonly (readonly [number, number])[], zc: number) => {
    const [o, i] = [side(cragArch(outer, zc), true), side(cragArch(inner, zc), true)];
    return o.map((p, k) => {
      const q = i[Math.round((k * (i.length - 1)) / (o.length - 1))];
      const l = Math.hypot(p[1] - q[1], p[2] - q[2]);
      return skin.onto([p[0], p[1] + ((q[1] - p[1]) * 0.012) / l, p[2] + ((q[2] - p[2]) * 0.012) / l], [1, 0, 0]);
    });
  };
  const holeF = hole(L.archFront, L.archFrontIn, zF); // from behind the wheel over it to the front
  const holeR = hole(L.archRear, L.archRearIn, zR);

  // Rows of points along each rounded edge, so the light runs along it in one clean streak.
  const turned = (from: Point, aim: (a: number) => Point): Point[] => [0.08, 0.25, 0.42, 0.58, 0.75, 0.92].map((t) => skin.onto(from, aim((t * Math.PI) / 2)));
  const rowsOf = (stations: Point[][]) => stations[0].map((_, k) => stations.map((s) => s[k]));
  const topEdge = (z0: number, z1: number, r: number, n: number) => rowsOf(heights(z0, z1, n).map((z) => {
    const y = skin.top(0.6, z) - r;
    return turned([skin.side(y, z) - r, y, z], (a) => [Math.cos(a), Math.sin(a), 0]);
  }));
  const crease = (z0: number, z1: number) => [1.062, 1.08, 1.092, 1.104, 1.118].map((y) => side(heights(z0, z1, Math.ceil(Math.abs(z1 - z0) / 0.1)).map((z): [number, number] => [z, y])));

  // The panels -------------------------------------------------------------------------
  const wingInner = [facing(DEF_WING.inner, 1.13), ...above([[DEF_WING.inner, 0.6], [DEF_WING.inner, 1.62]])];
  const wingFront = front([[DEF_WING.inner, 1.05], [DEF_WING.inner, 0.64]]);
  const wingCorner = heights(0, 1, 10).map((t) => {
    const a = (Math.PI / 2) * (1 - t);
    return skin.onto([0.72, 0.64, 1.64], [Math.cos(a), 0, Math.sin(a)]);
  });
  const wingFoot = [...seam(last(wingFront), wingCorner[0]), ...wingCorner.slice(1), ...seam(last(wingCorner), last(holeF)).slice(1)];
  const wingHeel = side([[holeF[0][2], DEF_WING.bottom], [0.535, DEF_WING.bottom]]);
  const wingBack = heights(0, 1, 9).map((t) => {
    const [a, b] = [last(wingRear), facing(0.74, 1.13)];
    return skin.onto([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as unknown as Point);
  });
  const fold = [0.548, 0.556, 0.564, 0.572, 0.582, 0.596, 0.62].map((z) => turned([skin.side(1.04, z) - 0.045, 1.045, z], (a) => [Math.cos(a), Math.sin(a), 0]));
  const wing = cutPanel(skin, [
    { line: seam(last(wingHeel), wingRear[0]), gap: SEAM }, { line: wingRear, gap: SEAM }, { line: wingBack }, { line: seam(last(wingBack), wingInner[0]) }, { line: wingInner }, { line: seam(last(wingInner), wingFront[0]) },
    { line: wingFront, gap: SEAM }, { line: wingFoot }, { line: back(holeF) }, { line: seam(holeF[0], wingHeel[0]) }, { line: wingHeel },
  ], { facing: [0.62, 0.52, 0.58], step: 0.14, through: [...fold, ...topEdge(0.66, 1.6, 0.045, 8), ...[0.75, 0.85, 0.95].map((y) => turned([0.733, y, 1.657], (a) => [Math.cos(a), 0, Math.sin(a)]))], turn: 0.45 });
  // The gutter ahead of the door's back edge and behind it, meeting at one point over that edge.
  const overDoor = side([[D.rear, 1.7437]])[0];
  const gutterFore = [...gutter.filter((p) => p[2] > D.rear + 0.02), overDoor];
  const gutterRear = [overDoor, ...gutter.filter((p) => p[2] < D.rear - 0.02 && p[2] > -1.78)];
  const pillar = cutPanel(skin, [
    { line: wingRear, gap: SEAM }, { line: seam(last(wingRear), posts[0]) }, { line: posts }, { line: seam(last(posts), gutterFront) }, { line: gutterFore },
    { line: seam(overDoor, last(doorTop)) }, { line: back(doorTop), gap: SHUT }, { line: back(doorFront), gap: SHUT }, { line: seam(doorFront[0], wingRear[0]) },
  ], { facing: [0.9, 0.1, 0.42], step: 0.09, through: fold, turn: 0.45 });
  const doorHole = spacedOn(onSkin(skin, 'side', flatLoop(L.doorGlass, 0.032)), true);
  const door = cutPanel(skin, [
    { line: doorFront, gap: SHUT }, { line: doorTop, gap: SHUT }, { line: doorRear, gap: SHUT }, { line: doorFoot, gap: SHUT },
  ], { facing: [1, 0.12, 0.05], holes: [doorHole], through: crease(-0.35, 0.47), turn: 0.45 });
  const sideHole = spacedOn(onSkin(skin, 'side', flatLoop(L.sideWindow, 0.055)), true);
  const fillerHole = spacedOn(onSkin(skin, 'side', flatLoop(L.filler, 0.045)), true);
  const cutQuarter = (holes: readonly Point[][]) => cutPanel(skin, [
    { line: doorRear, gap: SHUT }, { line: seam(last(doorRear), last(holeR)) }, { line: back(holeR) }, { line: seam(holeR[0], tails[0]) }, { line: tails },
    { line: seam(last(tails), last(gutterRear)) }, { line: back(gutterRear) }, { line: seam(gutterRear[0], doorRear[0]) },
  ], { facing: [0.95, 0.12, -0.2], holes, through: crease(-1.74, -0.42), turn: 0.45 });

  // The back: a corner each side of its door, the rail under it, and the door.
  const backTop = rear(L.backDoorTop); // up the door's free side and over to the middle
  const gutterAt = backTop.findIndex((p) => p[1] >= 1.761);
  const backGutterLine = [...rear([[0.74, 1.761], [0.56, 1.761]]).map((p, i) => (i === 0 ? last(tails) : p)), backTop[gutterAt]];
  const narrowHole = spacedOn(onSkin(skin, 'rear', flatLoop(L.narrowGlass, 0.06)), true);
  const railFoot = rear([[0.468, 0.65], [0, 0.65]]);
  const corner = cutPanel(skin, [
    { line: tails }, { line: line(backGutterLine) }, { line: back(backTop.slice(0, gutterAt + 1)), gap: SHUT }, { line: seam(backTop[0], railFoot[0]) }, { line: seam(railFoot[0], tails[0]) },
  ], { facing: [0.2, 0.05, -1], holes: [narrowHole] });
  const rearRail = cutPanel(skin, both([{ line: rear([[0, 0.705], [0.468, 0.705]]), gap: SHUT }, { line: seam(backTop[0], railFoot[0]) }, { line: railFoot }]), { facing: [0, 0, -1] });
  const backLoop = flatLoop(L.backGlass, 0.05).map(([x, y]): Point => [x, y, skin.end(x, y, -1)]);
  const backHole = spacedOn(backLoop, true);
  const backEdges = (gap: number) => both([{ line: back(backTop), gap }, { line: rear([[0.468, 0.705], [0, 0.705]]), gap }]);
  const backDoor = cutPanel(skin, backEdges(SHUT), { facing: [0, 0.05, -1], holes: [backHole], step: 0.16 });

  // The roof, in two halves that meet along its middle, down to the gutter, with a long light let in to each side; and its lip over the screen.
  const alpineHole = spacedOn(onSkin(skin, 'side', flatLoop(L.alpine, 0.032)), true);
  const brow = [...above([[0, 0.262], [0.45, 0.262], [0.58, 0.262]]), ...heights(0, 1, 6).map((t) => {
    const a = (Math.PI / 2) * (0.62 - 0.62 * t);
    return skin.onto([0.62, 1.735, 0.262 + 0.03 * t], [Math.cos(a), Math.sin(a), 0]);
  })];
  brow[brow.length - 1] = gutterFront;
  const turnAt = brow.length - 5; // from here the lip's foot runs over the post's top to the gutter
  const lipFoot = brow.map((p, i): Point => {
    if (i <= turnAt) return facing(Math.min(p[0], 0.655), 1.772 - 0.006 * (p[0] / 0.6) ** 2);
    const [a, b, t] = i <= turnAt + 2 ? [facing(0.655, 1.765), last(posts), (i - turnAt) / 2] : [last(posts), gutterFront, (i - turnAt - 2) / 2];
    return i === turnAt + 2 ? last(posts) : i === brow.length - 1 ? gutterFront : skin.onto([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as unknown as Point);
  });
  const ridge = line(heights(0.262, -1.7, 18).map((z): Point => [0, skin.top(0, z), z]));
  const tailMid = [1.93, 1.9, 1.853].map((y) => skin.onto([0, y - 0.03, -1.74], y > 1.9 ? [0, 0.7, -0.7] : [0, 0, -1]));
  const eaves = [...gutter.slice(0, -1), ...backGutterLine]; // the gutter's line, from the screen back and round the corner to the back door
  const roofLoop = (gap: number): Edge[] => [
    { line: brow, gap: 0 }, { line: line(eaves) }, { line: backTop.slice(gutterAt), gap },
    { line: line([last(backTop), tailMid[1], tailMid[0], last(ridge)]) }, { line: back(ridge) },
  ];
  const backEdge = [0.04, 0.2, 0.34, 0.46].flatMap((x) => [0.15, 0.4, 0.65, 0.9].map((t) => { // over the roof's back edge
    const a = (t * Math.PI) / 2;
    return skin.onto([x, skin.top(x, -1.7) - 0.06, -1.74], [0, Math.cos(a), -Math.sin(a)]);
  }));
  const ball = [0.02, 0.26, 0.5, 0.74, 0.98].map((u) => [0, 0.25, 0.5, 0.75].map((v) => { // and round its corner, as fine as it turns
    const [a, b] = [(u * Math.PI) / 2, (v * Math.PI) / 2];
    return skin.onto([0.575, 1.815, -1.69], [Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)]);
  }));
  const roofRows = [backEdge, ...ball, ...topEdge(-1.7, -0.7, 0.15, 7), ...topEdge(-0.6, 0.22, 0.09, 8), ...[-0.62, -0.54, -0.46, -0.38].map((z) => above([[0.05, z], [0.5, z]]))];
  const roofSide = cutPanel(skin, roofLoop(0), { facing: [0.52, 0.74, -0.42], holes: [alpineHole], step: 0.2, lip: 0, through: roofRows, turn: 0.4 });
  const lip = ribbon(skin, whole(back(brow)), whole(back(lipFoot)), { rows: 4 });
  // The headlining, under it from just behind the screen to just ahead of the back, and down each side to the gutter.
  const [LF, LB] = [0.225, -1.725];
  const overEdge = (z: number) => [...above([[0, z], [0.5, z]]), ...turned([0.52, skin.top(0.5, z) - 0.1, z], (a) => [Math.sin(a), Math.cos(a), 0]), side([[z, 1.752]])[0]];
  const liningFoot = side([[LF, 1.752], [LB, 1.766]]);
  const liningSide = cutPanel(skin, [{ line: overEdge(LF) }, { line: liningFoot }, { line: back([...overEdge(LB).slice(0, -1), last(liningFoot)]) }, { line: line([[0, skin.top(0, LB), LB], [0, skin.top(0, LF), LF]]) }],
    { facing: [0.55, 0.83, 0], holes: [alpineHole], step: 0.16, depth: -0.018, lip: 0, turn: 0.5 });

  // The screen's surround, one sheet from the wings' tops up to the roof with the glass and the two vents in it.
  const glassLine: Point[] = glassHalf([[0, 1.756], [0.644, 1.752], [0.7, 1.393], [0, 1.39]], 0.035, facing);
  const screenHole = spacedOn(loopOf(glassLine), true);
  const lipMeet = lipFoot.slice(0, turnAt + 3);
  const screenFrame = cutPanel(skin, both([
    { line: lipMeet }, { line: back(posts) }, { line: seam(posts[0], facing(0.74, 1.13)) }, { line: line([facing(0.74, 1.13), facing(0, 1.13)]) },
  ]), { facing: [0, 0.35, 0.94], holes: [screenHole], step: 0.12 });
  const ventLoop = spacedOn(flatLoop(L.vent, 0.03).map(([x, y]) => facing(x, y)), true);

  // The nose: the apron under the grille, and the black panels round the lamps.
  const apron = cutPanel(skin, both([{ line: front([[0, 0.698], [0.408, 0.698]]) }, { line: front([[0.408, 0.698], [0.408, 0.64]]), gap: SEAM }, { line: front([[0.408, 0.64], [0, 0.64]]) }]), { facing: [0, 0, 1], lip: 0.006 });

  const raised = (loop: readonly Point[], facingWay: Point, h: number): Panel => joined(cutPanel(skin, [{ line: [...loop, loop[0]] }], { facing: facingWay, depth: h, lip: 0, step: 0.2 }),
    sweep(skin, loop, [[-0.0005, -0.002], [-0.0005, h], [0.0005, h]], { closed: true }));
  const lampPanel = raised(spacedOn(onSkin(skin, 'front', flatLoop(L.lampPanel, 0.028)), true), [0, 0, 1], 0.006);
  const wingVent = raised(spacedOn(onSkin(skin, 'side', flatLoop(L.wingVent, 0.022)), true), [1, 0.1, 0], 0.005);

  // The sill under the door, tucked in a little.
  const sillAt = (y: number) => side(heights(holeR.at(-1)?.[2] ?? -0.7, 0.533, 12).map((z): [number, number] => [z, y]));
  const sill = joined(ribbon(skin, sillAt(D.y0 - 0.003), sillAt(0.502), { depth: -0.004 }), sweep(skin, sillAt(0.502), [[0, -0.05], [0, -0.004]], { caps: false }));

  // The bonnet: its top and then its rolled edge right round down to its foot, in rows from the one to the other.
  const bon = BONNET_SURFACE;
  const rim = (t: number): Point[] => bonnetRing(bon, t);
  const lid = cutPanel(bon, [{ line: [...rim(0), rim(0)[0]] }], { facing: [0, 1, 0], step: 0.13, turn: 0.4 });
  const skirt = [0, 0.25, 0.5, 0.75].map((t) => ribbon(bon, closed(rim(t)), closed(rim(t + 0.25)), { rows: 1 }));
  const hem = sweep(bon, rim(1), [[0, 0], [0, -0.014]], { closed: true });

  // Glass and its rubbers --------------------------------------------------------------
  const slider = (at: number, y0: number, y1: number, wide = 1) => on.moulding(side([[at, y0], [at, y1]]), [[-0.011 * wide, -0.009], [-0.01 * wide, 0.001], [0.01 * wide, 0.001], [0.011 * wide, -0.009], [-0.011 * wide, -0.009]]);

  const leaning = ([x, y]: Point) => Math.min(0.752, x - 0.04 - 0.012 * Math.max(0, Math.min(1, (1.2 - y) / 0.1))); // how far in the door goes: its window frame leans in with the side
  const within = ([x, y, z]: Point): Point => [x, Math.min(1.682, Math.max(y, D.y0 + 0.03)), Math.min(z, 0.465, 0.465 - (y - 1.235) * 0.409, 0.465 - (Math.min(y, 1.682) - 1.235) * 0.409)];
  const flare = joined(...([[L.archFront, L.archFrontIn, zF], [L.archRear, L.archRearIn, zR]] as const).map(([o, i, zc]) => buildFlare(skin, side(cragArch(o, zc), true), side(cragArch(i, zc), true))));
  const liner = (edge: readonly Point[], deep: number) => sweep(skin, edge, [[0, -0.003], [0, -deep], [0, -0.003]], { out: () => [1, 0, 0], caps: false });
  // Over a rear wheel the box inside has a round hole for the tyre, and this lines it, out to the arch.
  const around = (x: number) => Array.from({ length: 21 }, (_, i): Point => {
    const a = -0.12 + ((Math.PI + 0.24) * i) / 20;
    return [x, DEF_ARCH.y + Math.sin(a) * (DEF_ARCH.r - 0.008), zR + Math.cos(a) * (DEF_ARCH.r - 0.008)];
  });
  const tunnel = strip([around(0.558), around(0.8)]);
  const waist = (z0: number, z1: number) => on.moulding(side([[z0, D.y1], [z1, D.y1]]), BEAD, { turn: 0 });

  const roof = joined(roofSide, mirrored(roofSide), lip);
  return {
    wing, pillar, door, quarter: cutQuarter([sideHole]), fillerQuarter: cutQuarter([sideHole, fillerHole]), corner, sill,
    fillerWell: joined(wall(closed(fillerHole), 0, 0.043), cutPanel(skin, [{ line: closed(fillerHole) }], { facing: [1, 0.1, 0], depth: -0.04, lip: 0, step: 0.2 })), lampPanel, wingVent,
    roof, lining: joined(liningSide, mirrored(liningSide)), screenFrame, apron, rearRail,
    bonnet: joined(lid, ...skirt, hem), bonnetInner: cutPanel(bon, [{ line: [...rim(0.3), rim(0.3)[0]] }], { facing: [0, 1, 0], step: 0.3, depth: -0.012, lip: 0, turn: 1 }),
    backDoor, backDoorInner: backed(cutPanel(skin, backEdges(0.012), { facing: [0, 0.05, -1], holes: [backHole], step: 0.4, depth: -0.045, lip: 0, turn: 1 })),
    doorInner: doorEdge([...doorFront, ...doorTop.slice(1), ...doorRear.slice(1), ...doorFoot.slice(1)], leaning, (p) => { const [x, y, z] = within(p); return [x, y, Math.max(z, D.rear + 0.03)]; }),
    vents: raised(ventLoop, [0, 0.4, 0.92], 0.009), flares: flare, liners: joined(liner(holeF, 0.38), tunnel),
    screenGlass: pane(screenHole, [0, 0.4, 0.92], 0.3), doorGlass: pane(doorHole, [1, 0.12, 0], 0.3), sideGlass: pane(sideHole, [1, 0.12, 0], 0.3),
    alpineGlass: pane(alpineHole, [0.9, 0.42, 0]), narrowGlass: pane(narrowHole, [0, 0, -1], 0.3), backGlass: pane(backHole, [0, 0, -1], 0.4),
    screenRubber: rubber(screenHole, 1.1), doorRubber: joined(rubber(doorHole, 0.8), slider(0.205, 1.255, 1.66)), sideRubber: joined(rubber(sideHole, 1.1), slider(-1.09, 1.268, 1.698)),
    alpineRubber: rubber(alpineHole, 1), narrowRubber: rubber(narrowHole, 1.1), backRubber: rubber(backHole, 1.1),
    gutter: sweep(skin, line(back(eaves)), GUTTER), backGutter: sweep(skin, back(whole(backTop.slice(gutterAt))), GUTTER),
    capping: waist(-1.775, -0.392), doorCapping: waist(-0.38, 0.47),
    shutLines: joined(...[doorFront, side([[0.287, 1.712], [-0.394, 1.712]]), side([[-0.386, 1.722], [-0.386, 1.6]]), doorRear, doorFoot].map((l) => dark(l, 1.1, 0.0016)), dark(wingRear, 0.6, 0.0035), dark([...wingBack, ...seam(last(wingBack), wingInner[0]).slice(1)], 0.6, 0.005), dark(closed(ventLoop), 1.2, 0.0058)),
    bonnetShut: joined(...[rim(1).filter((p) => p[0] >= 0 && p[2] < 1.66)].map((l) => sweep(bon, [...back(l.map(([x, y, z]): Point => [-x, y, z])), ...l.slice(1)], [[-0.03, -0.004], [0.007, -0.004], [-0.03, -0.005]], { out: () => [0, 1, 0] }))),
    backShut: joined(dark(whole(backTop), 1.1, 0.0016), dark(rear([[0.455, 0.705], [-0.455, 0.705]]), 1.1, 0.0016), ...[0.468, -0.468].map((x) => dark(rear([[Math.abs(x), 0.7], [Math.abs(x), 0.65]]).map(([, y, z]): Point => [x, y, z]), 1))), jamb: joined(wall(doorFront, 0.004), wall(doorRear, 0.004, 0.04), wall(doorTop, 0.004, 0.04)),
    backDoorEdge: strip([[0.993, -1.789], [0.988, -1.755]].map(([k, z]) => closed(loopOf([...back(backTop), ...rear([[0.468, 0.705], [0, 0.705]]).slice(1)])).map(([x, y]): Point => [x * k, 1.28 + (y - 1.28) * k, z]))),
    backJamb: wall(back(whole(backTop)), 0.004, 0.06),
  };
}

const closed = (l: readonly Point[]): Point[] => [...l, l[0]];

/** The screen's glass from the middle of its top round its two outer corners to the middle of its foot, the corners rounded by `r`. */
function glassHalf([top, a, b, foot]: readonly (readonly [number, number])[], r: number, at: (x: number, y: number) => Point): Point[] {
  const turn = (p: readonly number[], q: readonly number[], s: readonly number[]) => Array.from({ length: 6 }, (_, i): [number, number] => {
    const t = i / 5;
    const to = (u: readonly number[], j: number) => p[j] + ((u[j] - p[j]) * r) / (Math.hypot(u[0] - p[0], u[1] - p[1]) || 1);
    const bend = (j: number) => (1 - t) ** 2 * to(q, j) + 2 * t * (1 - t) * p[j] + t * t * to(s, j);
    return [bend(0), bend(1)];
  });
  return [top, ...turn(a, top, b), ...turn(b, a, foot), foot].map(([x, y]) => at(x, y));
}

/** The bonnet's rolled edge: the ring round it `t` of the way from where its top starts to turn (0) to its foot (1). */
function bonnetRing(bon: Skin, t: number): Point[] {
  const out: Point[] = [];
  const a = ((15 + 75 * t) * Math.PI) / 180; // the way it faces: nearly up, to straight out
  const [ca, sa] = [Math.sin(a), Math.cos(a)];
  const at = (x: number, z: number, dx: number, dz: number, r: number): Point => {
    const y = bon.top(x, z) - r;
    if (t < 1) return bon.onto([x, y, z], [dx * ca, sa, dz * ca]);
    return bon.onto([x, z > 1.6 ? 1.071 : z < 0.62 ? 1.105 : 1.098, z], [dx, 0, dz]);
  };
  const N = CRAG_BONNET.plan;
  const wide = (z: number) => { // half its width at z, by straight lines between the numbers
    const i = Math.max(1, N.findIndex(([v]) => v >= z));
    const [[z0, x0], [z1, x1]] = [N[i - 1], N[i]];
    return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
  };
  const [zr, zf, r] = [0.63, 1.65, 0.036];
  for (let i = 0; i <= 14; i++) { // up the left side, nose first round the corner, and the right's the same
    const z = zr + ((zf - zr) * i) / 14;
    out.push(at(wide(z) - 0.07, z, 1, 0.2, r));
  }
  for (let i = 1; i <= 6; i++) out.push(at(wide(zf) - 0.07, zf, Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12), r));
  for (const x of [0.3, 0.2, 0.1, 0]) out.push(at(x, zf, 0, 1, r));
  const rear: Point[] = [];
  for (let i = 1; i <= 6; i++) rear.push(at(wide(zr) - 0.06, zr, Math.cos((i * Math.PI) / 12), -Math.sin((i * Math.PI) / 12), r));
  for (const x of [0.5, 0.35, 0.18, 0]) rear.push(at(x, zr, 0, -1, r));
  const half = [...back(rear), ...out]; // from the middle of its back edge round the left to the middle of its nose
  return [...half, ...half.slice(1, -1).map(([x, y, z]): Point => [-x, y, z]).reverse()];
}

/** A wheel arch's flare: from where it meets the body, rolled over on to a flat face that stands off it, and turned back in at the wheel. */
function buildFlare(skin: Skin, outer: readonly Point[], inner: readonly Point[]): Panel {
  const n = 26;
  const at = (l: readonly Point[], t: number): Point => {
    const k = t * (l.length - 1);
    const i = Math.min(l.length - 2, Math.floor(k));
    return [0, 1, 2].map((j) => l[i][j] + (l[i + 1][j] - l[i][j]) * (k - i)) as unknown as Point;
  };
  const shape: [number, number][] = [[-0.03, -0.004], [0.01, 0.022], [0.07, 0.044], [0.17, 0.057], [0.32, 0.063], [0.97, 0.068], [1, 0.03]];
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const [o, w] = [at(outer, i / n), at(inner, i / n)];
    return shape.map(([s, h]): Point => {
      const [y, z] = [o[1] + (w[1] - o[1]) * s, o[2] + (w[2] - o[2]) * s];
      const tuck = s === 1 ? 0.026 * Math.abs((2 * i) / n - 1) ** 3 : 0; // its inner lip turned right in at the feet, less over the top where the tyre comes up to it
      return [skin.side(Math.min(y, 1.05), z) + h - tuck, y, z];
    });
  });
  const out: Panel = { position: [], normal: [], index: [] };
  const m = shape.length;
  for (const [i, row] of rows.entries()) {
    for (let k = 0; k < m; k++) {
      const [a, b, c, d] = [rows[Math.max(0, i - 1)][k], rows[Math.min(n, i + 1)][k], row[Math.max(0, k - 1)], row[Math.min(m - 1, k + 1)]];
      const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]];
      const q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(q[0], q[1], q[2]) || 1;
      out.position.push(...row[k]);
      out.normal.push(q[0] / l, q[1] / l, q[2] / l);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < m; k++) {
    const [a, b, c, d] = [i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k];
    out.index.push(a, c, b, a, d, c);
  }
  return out;
}
