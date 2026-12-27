// Nether Thornby's telephone kiosk drawn (#1545), where phoneKiosk.ts has it: a slab on the pavement, the cast iron shell in one skin from the dome's middle down to the plinth's foot, so
// there is no joint for a gap to show in, the glazing bars, the lettered glass and the crown on each side, and inside the board with its telephone, coin box, shelves and cards. All of it is
// one material (villageMaterials.ts `kiosk`) but the panes, the street's clear glass.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CROWN, CROWN_ARCH, CROWN_CAP, CROWN_CIRCLET, CROWN_ROLL, FITTINGS, GLAZING, KIOSK, PANEL, SIGN_GLASS, SIGN_SLOT, panes, roofAt, type Pane,
} from './phoneKiosk.ts';
import { KIOSK_SHEET, KIOSK_SIZE, SIDE_PATCH, type KioskPatch } from './phoneKioskTextures.ts';
import { onSheet } from './shopFrontTextures.ts';
import { PAVEMENT_LIFT } from './village.ts';
import { VILLAGE_SOLID } from './villagePlaces.ts';
import { hoseGeometry } from './kits/cables.ts';
import type { FixedBox } from './buildContext.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { VillageMaterials } from './villageMaterials.ts';

/** What this reads of the village's context (villageBuildings.ts `VillageContext`). */
export interface KioskContext {
  M: Pick<VillageMaterials, 'kiosk' | 'clear'>;
  heights: Pick<TerrainHeight, 'heightAt'>;
  root: THREE.Object3D;
  groups: THREE.Object3D[];
  fixedBox: FixedBox;
}

type Vec = readonly [number, number, number];
type Uv = readonly [number, number];
/** A place on a face: along it, up it and out from the kiosk's middle, as a place in the kiosk. */
type Place = (x: number, y: number, out: number) => Vec;

/** The four sides, from the door's (+z) round by its right: a place on each. */
const SIDES: readonly Place[] = [(x, y, o) => [x, y, o], (x, y, o) => [o, y, -x], (x, y, o) => [-x, y, -o], (x, y, o) => [-o, y, x]];

/** Where on the sheet a place `u`, `v` of the way over a patch is, a pixel in from its edge. */
function patchUv(patch: KioskPatch, u: number, v: number): Uv {
  const p = KIOSK_SHEET[patch];
  const [mu, mv] = [1 / p.w, 1 / p.h];
  return onSheet(p, KIOSK_SIZE, Math.min(1 - mu, Math.max(mu, u)), Math.min(1 - mv, Math.max(mv, v)));
}
/** A side's red paint at a place on it. */
const sideUv = (x: number, y: number): Uv => patchUv('side', x / SIDE_PATCH.w + 0.5, y / SIDE_PATCH.h);

/** Triangles as they are laid, each corner with its place on the sheet, made one geometry with its soft edges smoothed and its hard ones left. */
class Skin {
  readonly pos: number[] = [];
  readonly uv: number[] = [];

  tri(a: Vec, b: Vec, c: Vec, ua: Uv, ub: Uv, uc: Uv): void {
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
    if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-9) return; // drawn in to a point
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
  }

  /** Four corners, anticlockwise as you face it. */
  quad(a: Vec, b: Vec, c: Vec, d: Vec, ua: Uv, ub: Uv, uc: Uv, ud: Uv): void {
    this.tri(a, b, c, ua, ub, uc);
    this.tri(a, c, d, ua, uc, ud);
  }

  geometry(crease = 0.7): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return toCreasedNormals(g, crease);
  }
}

/** A rectangle on a face, `half` each way of its middle and from `foot` to `head`, `out` from the middle of the kiosk. */
interface Rect { half: number; foot: number; head: number; out: number }
const inset = (r: Rect, by: number, out: number): Rect => ({ half: r.half - by, foot: r.foot + by, head: r.head - by, out });
const corners = (r: Rect): Uv[] => [[-r.half, r.foot], [r.half, r.foot], [r.half, r.head], [-r.half, r.head]];

/** The faces between each rectangle and the next one in, mitred at the corners, as a frame's steps are; seen from inside if `within`. */
function steps(skin: Skin, at: Place, rects: readonly Rect[], uv: (x: number, y: number) => Uv, within = false): void {
  for (let k = 1; k < rects.length; k++) {
    const [r, s] = [rects[k - 1], rects[k]];
    const [p, q] = [corners(r), corners(s)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const [a, b, c, d] = [at(...p[i], r.out), at(...p[j], r.out), at(...q[j], s.out), at(...q[i], s.out)];
      const [ua, ub, uc, ud] = [uv(...p[i]), uv(...p[j]), uv(...q[j]), uv(...q[i])];
      if (within) skin.quad(b, a, d, c, ub, ua, ud, uc);
      else skin.quad(a, b, c, d, ua, ub, uc, ud);
    }
  }
}

/** A flat rectangle, seen from outside or `within`, the whole of `patch` on it the right way round. */
function flat(skin: Skin, at: Place, { x = 0, half, foot, head, out }: Rect & { x?: number }, uv: (u: number, v: number) => Uv, within = false): void {
  const [a, b, c, d] = [at(x - half, foot, out), at(x + half, foot, out), at(x + half, head, out), at(x - half, head, out)];
  if (within) skin.quad(b, a, d, c, uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1));
  else skin.quad(a, b, c, d, uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1));
}
const on = (patch: KioskPatch) => (u: number, v: number): Uv => patchUv(patch, u, v);

// The shell -----------------------------------------------------------------------------------------------------------------------------------------------------------------

/** One level of the skin: how far out its sides are, how round its corners, and how high it is (under the roof by `under`, if it follows it), drawn in by `k` on the roof itself. */
interface Level { half: number; round: number; y?: number; under?: number; k?: number }

/** From the dome's middle down over its rim to the arched faces, the band with the glass, the moulding over the door, the posts and the plinth. */
const LEVELS: readonly Level[] = [
  ...[0, 0.3, 0.6, 0.85].map((k) => ({ half: KIOSK.rim, round: 0.03, under: 0, k })),
  { half: 0.424, round: 0.03, under: 0 }, { half: 0.43, round: 0.033, under: 0.004 }, { half: KIOSK.rim, round: 0.034, under: 0.013 }, { half: 0.427, round: 0.033, under: 0.024 },
  { half: KIOSK.face, round: 0.03, under: 0.026 }, { half: KIOSK.face, round: 0.03, y: 2.302 },
  { half: KIOSK.band, round: 0.03, y: 2.299 }, { half: KIOSK.band, round: 0.03, y: SIGN_SLOT.head }, { half: KIOSK.band, round: 0.03, y: SIGN_SLOT.foot }, { half: KIOSK.band, round: 0.03, y: 2.161 },
  { half: 0.422, round: 0.03, y: 2.15 }, { half: 0.4325, round: 0.033, y: 2.142 }, { half: 0.4345, round: 0.034, y: 2.131 }, { half: KIOSK.post, round: 0.03, y: 2.12 },
  { half: KIOSK.post, round: 0.03, y: PANEL.head }, { half: KIOSK.post, round: 0.03, y: PANEL.foot },
  { half: KIOSK.post, round: 0.03, y: 0.119 }, { half: 0.443, round: 0.04, y: 0.114 }, { half: 0.4475, round: 0.044, y: 0.106 }, { half: KIOSK.plinth, round: 0.05, y: -0.01 },
];
const ALONG = [0.07, 0.14, 0.21, 0.28, SIGN_SLOT.half, PANEL.half];
const STOPS = [...ALONG.map((x) => -x).reverse(), 0, ...ALONG];
const TURN = 3; // pieces round a corner

/** A level's outline along one side and round the corner at its end: along it and out from the middle. */
function levelRow({ half, round, k = 1 }: Level): Uv[] {
  const c = half - round;
  const row: Uv[] = [[-c, half], ...STOPS.map((x): Uv => [x, half]), [c, half]];
  for (let i = 1; i <= TURN; i++) row.push([c + round * Math.sin((i * Math.PI) / (2 * TURN)), c + round * Math.cos((i * Math.PI) / (2 * TURN))]);
  return row.map(([x, o]): Uv => [x * k, o * k]);
}

/** The cast shell in one skin, open only where a side's panel and its glass are let in. */
function shell(skin: Skin): void {
  const rows = LEVELS.map(levelRow);
  const high = (l: Level, [x, o]: Uv): number => l.y ?? roofAt(x, o) - (l.under ?? 0);
  for (const [s, at] of SIDES.entries()) {
    for (let i = 1; i < LEVELS.length; i++) {
      const [hi, lo] = [LEVELS[i - 1], LEVELS[i]];
      const hole = (lo.y === PANEL.foot && hi.y === PANEL.head) ? PANEL.half : lo.y === SIGN_SLOT.foot && hi.y === SIGN_SLOT.head ? SIGN_SLOT.half : 0;
      const over = hi.under !== undefined && lo.under !== undefined && i <= 5; // the roof, painted as one from above
      const uv = (p: Vec, x: number): Uv => (over ? patchUv('roof', p[0] / (KIOSK.rim * 2) + 0.5, p[2] / (KIOSK.rim * 2) + 0.5) : sideUv(s % 2 ? -x : x, p[1]));
      for (let j = 1; j < rows[i].length; j++) {
        const [a, b, c, d] = [rows[i][j - 1], rows[i][j], rows[i - 1][j], rows[i - 1][j - 1]];
        if (hole && j <= STOPS.length + 1 && Math.max(Math.abs(a[0]), Math.abs(b[0])) < hole + 1e-6) continue;
        const [A, B, C, D] = [at(a[0], high(lo, a), a[1]), at(b[0], high(lo, b), b[1]), at(c[0], high(hi, c), c[1]), at(d[0], high(hi, d), d[1])];
        skin.quad(A, B, C, D, uv(A, a[0]), uv(B, b[0]), uv(C, c[0]), uv(D, d[0]));
      }
    }
  }
}

/** The bars of a side's glazing: one plate with the panes cut out of it, their edges splayed to the front, and its inside. */
function bars(skin: Skin, at: Place, flip: boolean): void {
  const front = KIOSK.post - 0.003;
  const back = KIOSK.inside;
  const holes = panes();
  const grown = (p: Pane, by: number): Rect & { x: number } => ({ x: (p.x0 + p.x1) / 2, half: (p.x1 - p.x0) / 2 + by, foot: p.y0 - by, head: p.y1 + by, out: 0 });
  const uvFront = (x: number, y: number): Uv => sideUv(flip ? -x : x, y);
  const uvBack = (x: number, y: number): Uv => patchUv('inside', x + 0.5, y / SIDE_PATCH.h);
  const plate = (by: number, out: number, uv: (x: number, y: number) => Uv, within: boolean): void => {
    const [xs, ys] = [
      [-GLAZING.half, ...holes.slice(0, 3).flatMap((p) => [p.x0 - by, p.x1 + by]), GLAZING.half],
      [GLAZING.foot, ...holes.filter((_, i) => i % 3 === 0).flatMap((p) => [p.y0 - by, p.y1 + by]), GLAZING.head],
    ];
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
      if (i % 2 === 0 && j % 2 === 0) continue;
      const [x0, x1, y0, y1] = [xs[i - 1], xs[i], ys[j - 1], ys[j]];
      const q: Uv[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      if (within) q.reverse();
      const [a, b, c, d] = q.map(([x, y]) => at(x, y, out));
      const [ua, ub, uc, ud] = q.map(([x, y]) => uv(x, y));
      skin.quad(a, b, c, d, ua, ub, uc, ud);
    }
  };
  plate(0.0045, front, uvFront, false);
  plate(0, back, uvBack, true);
  for (const p of holes) {
    const { x } = grown(p, 0);
    const own: Place = (px, y, out) => at(px + x, y, out);
    steps(skin, own, [{ ...grown(p, 0.0045), out: front }, { ...grown(p, 0), out: front - 0.007 }], (px, y) => uvFront(px + x, y));
    steps(skin, own, [{ ...grown(p, 0), out: front - 0.007 }, { ...grown(p, 0), out: back }], (px, y) => uvBack(px + x, y));
  }
}

/** What fills a side between its posts: the door in its frame, a glazed side or the plain back, and each one's inside. */
function panel(skin: Skin, s: number): void {
  const at = SIDES[s];
  const uv = (x: number, y: number): Uv => sideUv(s % 2 ? -x : x, y);
  const F = KIOSK.post;
  const open: Rect = { ...PANEL, out: F };
  const glass: Rect = { half: GLAZING.half + 0.006, foot: GLAZING.foot - 0.006, head: GLAZING.head + 0.006, out: F - 0.012 };
  const field = s === 0 ? F - 0.007 : F - 0.012;
  const rects: Rect[] = [open, inset(open, 0.004, F - 0.002), inset(open, 0.009, F - 0.009)];
  if (s === 0) rects.push(inset(open, 0.01, F - 0.024), inset(open, 0.018, F - 0.024), inset(open, 0.019, F - 0.01), inset(open, 0.022, field)); // the gap round the door
  else rects.push(inset(open, 0.015, field));
  steps(skin, at, [...rects, { ...glass, out: field }], uv);
  const within: Rect = { half: KIOSK.inside, foot: KIOSK.floor, head: 2.12, out: KIOSK.inside };
  if (s === 2) {
    const sunk = inset(glass, 0.006, F - 0.017);
    steps(skin, at, [{ ...glass, out: field }, sunk], uv);
    skin.quad(at(-sunk.half, sunk.foot, sunk.out), at(sunk.half, sunk.foot, sunk.out), at(sunk.half, sunk.head, sunk.out), at(-sunk.half, sunk.head, sunk.out),
      uv(-sunk.half, sunk.foot), uv(sunk.half, sunk.foot), uv(sunk.half, sunk.head), uv(-sunk.half, sunk.head));
    flat(skin, at, within, on('inside'), true);
    return;
  }
  steps(skin, at, [{ ...glass, out: field }, { ...glass, half: glass.half - 0.002, foot: glass.foot + 0.002, head: glass.head - 0.002, out: F - 0.004 }, { ...GLAZING, out: F - 0.003 }], uv);
  steps(skin, at, [within, { ...GLAZING, out: KIOSK.inside }], (x, y) => patchUv('inside', x + 0.5, y / SIDE_PATCH.h), true);
  bars(skin, at, s % 2 === 1);
}

/** The lettered glass of a side in its frame, which stands a few millimetres proud of the band. */
function lettering(skin: Skin, at: Place, flip: boolean): void {
  const slot: Rect = { ...SIGN_SLOT, out: KIOSK.band };
  const uv = (x: number, y: number): Uv => sideUv(flip ? -x : x, y);
  steps(skin, at, [slot, inset(slot, 0.001, KIOSK.band + 0.005), inset(slot, 0.01, KIOSK.band + 0.005), { ...SIGN_GLASS, out: KIOSK.band - 0.004 }], uv);
  flat(skin, at, { ...SIGN_GLASS, out: KIOSK.band - 0.004 }, on('sign'));
}

/** Over the panels inside: the band's back and the dome's, painted pale, and the floor. */
function lining(skin: Skin): void {
  const [h, foot, head] = [KIOSK.inside, 2.12, 2.3];
  const cream = on('cream');
  for (const at of SIDES) {
    skin.quad(at(h, foot, h), at(-h, foot, h), at(-h, head, h), at(h, head, h), cream(0, 0), cream(1, 0), cream(1, 1), cream(0, 1));
    skin.tri(at(h, head, h), at(-h, head, h), [0, 2.48, 0], cream(0, 0), cream(1, 0), cream(0.5, 1));
  }
  const f = KIOSK.floor;
  const uv = on('floor');
  skin.quad([-h, f, h], [h, f, h], [h, f, -h], [-h, f, -h], uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1));
}

// Its smaller parts ------------------------------------------------------------------------------------------------------------------------------------------------------------

/** `geo` painted from `patch`: its own uv over the patch. */
function painted(geo: THREE.BufferGeometry, patch: KioskPatch): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...patchUv(patch, uv.getX(i) % 1.0001, uv.getY(i) % 1.0001));
  return geo;
}
const box = (patch: KioskPatch, w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => painted(new THREE.BoxGeometry(w, h, d), patch).translate(x, y, z);
/** A cord, a pipe or a bar from the kit, curved through `points` in `pieces`. */
const tube = (patch: KioskPatch, points: readonly Vec[], r: number, pieces: number, round: number): THREE.BufferGeometry => {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getSpacedPoints(pieces).map((p) => [p.x, p.y, p.z]);
  return painted(hoseGeometry(curve, r, { sag: 0, steps: 1, radial: round, clamps: false, uvs: 'tube' }).hose, patch);
};

/** The crown in relief on a face, its foot's middle at the origin: the cap in its arches, the circlet, the roll under it, three crosses, and the orb and its cross. */
function crown(): THREE.BufferGeometry {
  const S = CROWN.size;
  const plate = (points: ReadonlyArray<Uv>, deep: number, patch: KioskPatch = 'gold'): THREE.BufferGeometry =>
    painted(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * S, y * S))), { depth: deep + 0.003, bevelEnabled: false }).translate(0, 0, -0.003), patch);
  const lump = (w: number, h: number, x: number, y: number, deep: number): THREE.BufferGeometry => box('gold', w * S, h * S, deep, x * S, y * S, deep / 2 - 0.001);
  const arches = [-1, 1].map((k) => tube('gold', CROWN_ARCH.map(([x, y]): Vec => [k * x * S, y * S, 0.004]), 0.0036, 7, 5));
  const crosses = [[0, 0.37, 0.0115], [-0.33, 0.35, 0.0095], [0.33, 0.35, 0.0095]].flatMap(([x, y, deep]) => [lump(0.055, 0.2, x, y, deep), lump(0.17, 0.06, x, y + 0.015, deep - 0.0035)]);
  const parts = [
    plate(CROWN_CAP, 0.003, 'umber'), plate(CROWN_CIRCLET, 0.0075), plate(CROWN_ROLL, 0.0045), ...arches, ...crosses, lump(0.05, 0.4, 0, 0.58, 0.0075),
    painted(new THREE.SphereGeometry(0.065 * S, 8, 5), 'gold').translate(0, 0.82 * S, 0.004), lump(0.05, 0.17, 0, 0.93, 0.007), lump(0.14, 0.045, 0, 0.945, 0.0035),
  ];
  return merged(parts);
}

/** Several geometries as one. */
function merged(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  for (const p of parts) p.dispose();
  return g;
}

/** The body of the telephone: rounded corners drawn in and back as it rises. */
function telephoneBody(): THREE.BufferGeometry {
  const skin = new Skin();
  const levels = [[0.1, 0.085, 0, 0], [0.103, 0.088, 0.012, 0], [0.095, 0.078, 0.03, 0], [0.064, 0.058, 0.085, -0.015], [0.056, 0.048, 0.098, -0.017]];
  const n = 20;
  const rings = levels.map(([w, d, y, z]) => Array.from({ length: n }, (_, i): Vec => {
    const a = (i / n) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const k = 1 / (Math.abs(s) ** 5 + Math.abs(c) ** 5) ** 0.2; // squared off
    return [s * w * k, y, c * d * k + z];
  }));
  const uv = on('black');
  rings.slice(1).forEach((top, r) => top.forEach((_, i) => {
    const [j, low] = [(i + 1) % n, rings[r]];
    skin.quad(low[i], low[j], top[j], top[i], uv(i / n, r / 4), uv((i + 1) / n, r / 4), uv((i + 1) / n, (r + 1) / 4), uv(i / n, (r + 1) / 4));
  }));
  const top = rings[rings.length - 1];
  top.forEach((p, i) => skin.tri(p, top[(i + 1) % n], [0, 0.099, -0.017], uv(0, 0), uv(1, 0), uv(0.5, 1)));
  return skin.geometry(0.9);
}

/**
 * The telephone itself, about the middle of its foot and facing +z: a black moulded body with a dial on its slope, the handset across its cradle and its plaited cord. It is painted from
 * the kiosk's sheet, so `material` is the village's `kiosk` or one like it.
 */
export function buildKioskTelephone(material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kiosk-telephone';
  const add = (geo: THREE.BufferGeometry): void => { g.add(new THREE.Mesh(geo, material)); };
  add(telephoneBody());
  const lean = 0.535; // rad the slope the dial is on leans back
  const face = (geo: THREE.BufferGeometry): THREE.BufferGeometry => geo.rotateX(-lean).translate(0, 0.0585, 0.0605);
  add(face(painted(new THREE.CylinderGeometry(0.037, 0.04, 0.012, 20, 1, true).rotateX(Math.PI / 2), 'steel')));
  add(face(painted(new THREE.CircleGeometry(0.037, 20), 'dial').translate(0, 0, 0.0058)));
  add(face(painted(new THREE.CylinderGeometry(0.003, 0.003, 0.008, 5).rotateX(Math.PI / 2), 'steel').translate(0.026, -0.021, 0.0085))); // its finger stop
  for (const s of [-1, 1]) {
    add(box('black', 0.014, 0.04, 0.05, s * 0.044, 0.112, -0.017)); // the cradle
    add(painted(new THREE.CylinderGeometry(0.018, 0.027, 0.034, 12), 'black').translate(s * 0.092, 0.121, -0.017)); // a cup of the handset
  }
  add(tube('black', [[-0.092, 0.132, -0.017], [-0.05, 0.142, -0.017], [0, 0.146, -0.017], [0.05, 0.142, -0.017], [0.092, 0.132, -0.017]], 0.0125, 8, 8));
  add(tube('black', [[-0.095, 0.108, -0.014], [-0.108, 0.085, -0.004], [-0.122, 0.045, 0.006], [-0.126, 0.012, -0.004], [-0.121, 0.005, -0.03], [-0.108, 0.006, -0.052], [-0.085, 0.009, -0.06]], 0.0034, 18, 5));
  return g;
}

/** What hangs on the board inside: the cards and the mirror in their frames, the two shelves with their books, the coin box between them and the meter under it. */
function fittings(add: (geo: THREE.BufferGeometry) => void): void {
  const { board, frames, shelf, coins } = FITTINGS;
  const wall = -KIOSK.inside;
  const face = wall + board.thick;
  add(box('black', board.half * 2, board.head - board.foot, board.thick + 0.004, 0, (board.head + board.foot) / 2, wall + board.thick / 2 - 0.002));
  const skin = new Skin();
  for (const { name, x, w, foot, h } of frames) {
    const at: Place = (px, y, out) => [px + x, y, out];
    const r: Rect = { half: w / 2, foot, head: foot + h, out: face - 0.002 };
    const steel = on('steel');
    steps(skin, at, [r, { ...r, out: face + 0.01 }, inset(r, 0.008, face + 0.01), inset(r, 0.01, face + 0.004)], (px, y) => steel(px * 2 + 0.5, (y - foot) / h));
    flat(skin, at, inset(r, 0.01, face + 0.004), on(name));
  }
  const deep = shelf.deep;
  for (const [i, { x, w }] of shelf.sides.entries()) {
    const [mid, y0] = [face + deep / 2 - 0.002, shelf.top - shelf.h];
    add(box('crackle', w, 0.014, deep, x, shelf.top - 0.007, mid));
    add(box('crackle', w, 0.012, deep, x, y0 + 0.006, mid));
    for (const s of [-1, 1]) add(box('crackle', 0.01, shelf.h - 0.02, deep - 0.008, x + s * (w / 2 - 0.0075), shelf.top - shelf.h / 2, mid - 0.002));
    // The books, stood on the shelf with their spines out: two directories in one side, the trades' in the other with room beside it.
    const books = i ? [{ at: -0.035, w: 0.052, from: 2 / 3, to: 1 }] : [{ at: -0.045, w: 0.052, from: 0, to: 1 / 3 }, { at: 0.012, w: 0.052, from: 1 / 3, to: 2 / 3 }];
    for (const b of books) {
      const [foot, high, back] = [y0 + 0.011, 0.29, face + 0.004];
      add(box('paper', b.w, high, 0.165, x + b.at, foot + high / 2, back + 0.0825));
      const spine = on('spines');
      flat(skin, (px, y, out) => [px + x + b.at, y, out], { half: b.w / 2 + 0.0015, foot, head: foot + high + 0.002, out: back + 0.1685 }, (u, v) => spine(b.from + 0.01 + (b.to - b.from - 0.02) * u, v)); // a px or two inside its own third
    }
  }
  const front = face + coins.deep;
  add(box('crackle', coins.w, coins.h, coins.deep + 0.004, coins.x, coins.foot + coins.h / 2, face + coins.deep / 2 - 0.002));
  flat(skin, (x, y, out) => [x, y, out], { half: coins.w / 2 - 0.004, foot: coins.foot + 0.004, head: coins.foot + coins.h - 0.004, out: front + 0.0035 }, on('coins'));
  for (const { x: u, y: v } of coins.buttons) {
    add(painted(new THREE.CylinderGeometry(0.011, 0.013, 0.02, 10).rotateX(Math.PI / 2), 'steel').translate((u - 0.5) * (coins.w - 0.008), coins.foot + coins.h * (1 - v) - 0.004, front + 0.0115));
  }
  add(skin.geometry());
  // The meter and the pipes its wires come up in, to the floor and to the coin box.
  add(box('crackle', 0.15, 0.28, 0.085, -0.235, 0.6, wall + 0.0405));
  add(tube('crackle', [[-0.235, 0.47, wall + 0.03], [-0.235, 0.3, wall + 0.03], [-0.235, 0.11, wall + 0.03]], 0.011, 2, 6));
  add(tube('crackle', [[-0.17, 0.69, wall + 0.03], [-0.1, 0.7, wall + 0.03], [-0.06, 0.74, wall + 0.035], [-0.05, 0.82, wall + 0.04]], 0.009, 6, 6));
  add(box('crackle', 0.1, 0.16, 0.07, 0.24, 0.52, wall + 0.033));
  add(tube('steel', [[0.24, 0.45, wall + 0.03], [0.24, 0.3, wall + 0.03], [0.24, 0.11, wall + 0.03]], 0.011, 2, 6));
}

/** The whole kiosk about its slab's top, its door to +z. */
export function kioskModel(M: KioskContext['M']): THREE.Group {
  const g = new THREE.Group();
  g.name = 'phone-kiosk';
  const put = (name: string, geo: THREE.BufferGeometry, material: THREE.Material = M.kiosk): THREE.Mesh => {
    const m = new THREE.Mesh(geo, material);
    m.name = name;
    g.add(m);
    return m;
  };
  const { slab } = KIOSK;
  const foot = new Skin();
  const stone = (x: number, v: number): Uv => patchUv('slab', x + 0.5, v);
  for (const at of SIDES) { // its sides, a strip of the patch as deep as they are, an edge taken off, and its top
    const [h, e] = [slab.half, slab.half - 0.012];
    foot.quad(at(-h, -slab.deep, h), at(h, -slab.deep, h), at(h, -0.012, h), at(-h, -0.012, h), stone(-h, 0.6), stone(h, 0.6), stone(h, 0.9), stone(-h, 0.9));
    foot.quad(at(-h, -0.012, h), at(h, -0.012, h), at(e, 0, e), at(-e, 0, e), stone(-h, 0.9), stone(h, 0.9), stone(e, 0.915), stone(-e, 0.915));
    foot.tri(at(-e, 0, e), at(e, 0, e), [0, 0, 0], stone(-e, 0.03), stone(e, 0.03), stone(0, 0.5));
  }
  put('slab', foot.geometry(0.5));
  const skin = new Skin();
  shell(skin);
  SIDES.forEach((_, s) => panel(skin, s));
  SIDES.forEach((at, s) => lettering(skin, at, s % 2 === 1));
  put('shell', skin.geometry());
  const inner = new Skin();
  lining(inner);
  put('lining', inner.geometry(0.2));
  const glass = new Skin();
  for (const s of [0, 1, 3]) flat(glass, SIDES[s], { ...GLAZING, out: KIOSK.post - 0.02 }, (u, v) => [u, v]);
  put('glass', glass.geometry(), M.clear);
  SIDES.forEach((_, s) => put('crown', crown().translate(0, CROWN.foot, KIOSK.face).rotateY((s * Math.PI) / 2)));

  // The door's ironwork: three hinges in the gap on its left, the oval pull, PULL on the pane beside it, and inside the spring that shuts it and the strap that stops it.
  const door = KIOSK.post - 0.007;
  for (const y of [0.42, 1.12, 1.86]) put('hinge', painted(new THREE.CylinderGeometry(0.0075, 0.0075, 0.076, 8), 'brass').translate(-0.357, y, door - 0.003));
  const pull = { x: 0.32, y: 1.3 };
  put('handle', painted(new THREE.TorusGeometry(0.0155, 0.0052, 6, 16).scale(1, 2.35, 1), 'steel').translate(pull.x, pull.y, door + 0.003));
  put('handle', painted(new THREE.CircleGeometry(0.0155, 14).scale(1, 2.35, 1), 'dark').translate(pull.x, pull.y, door + 0.0032));
  const word = new Skin();
  const pane = panes()[4 * 3 + 2];
  flat(word, SIDES[0], { x: (pane.x0 + pane.x1) / 2, half: (pane.x1 - pane.x0) / 2 + 0.002, foot: pane.y0 - 0.002, head: pane.y1 + 0.002, out: KIOSK.post - 0.016 }, on('pull'));
  put('pull', word.geometry());
  put('closer', box('crackle', 0.15, 0.055, 0.05, -0.26, 2.075, KIOSK.inside - 0.023));
  put('closer', box('steel', 0.2, 0.012, 0.014, -0.1, 2.059, KIOSK.inside - 0.03));
  put('strap', tube('leather', [[-KIOSK.inside + 0.002, 1.02, 0.29], [-0.35, 1.0, 0.31], [-0.32, 1.0, 0.35], [-0.31, 1.02, KIOSK.inside - 0.002]], 0.008, 6, 4));

  fittings((geo) => put('fitting', geo));
  const phone = buildKioskTelephone(M.kiosk);
  phone.position.set(FITTINGS.telephone.x, FITTINGS.shelf.top, FITTINGS.telephone.z);
  g.add(phone);
  // The lamp: a brass holder down from the dome's middle and a bulb in it.
  put('lamp', painted(new THREE.CylinderGeometry(0.02, 0.026, 0.12, 8), 'brass').translate(0, 2.42, 0));
  put('lamp', painted(new THREE.SphereGeometry(0.036, 10, 7).scale(1, 1.2, 1), 'bulb').translate(0, 2.33, 0));
  return g;
}

/** The kiosk on the pavement at `at`, its back along the pavement's back edge and its door to the street, turned `turn` to stand along the kerb. */
export function phoneBox(ctx: KioskContext, at: { x: number, z: number }, turn = 0): void {
  const { x, z } = at;
  const { slab } = KIOSK;
  const yaw = Math.PI + turn;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const feet = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ctx.heights.heightAt(x + (a * c + b * s) * slab.half, z + (b * c - a * s) * slab.half));
  const y = Math.max(...feet) + PAVEMENT_LIFT + slab.proud; // over the pavement's highest corner, and down into it at the others
  const g = kioskModel(ctx.M);
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  ctx.root.add(g);
  ctx.groups.push(g);
  const half = (KIOSK.top + slab.deep) / 2;
  ctx.fixedBox(x, y + KIOSK.top - half, z, VILLAGE_SOLID.phone, half, VILLAGE_SOLID.phone, turn);
}
