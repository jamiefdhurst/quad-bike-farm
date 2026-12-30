import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bothFaces, bothSides, fairNet, netSkin, otherSide, splitSkin, thinPanel, turnedEdge, type Net } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { decalSheet, MAKER_FOR, MAKERS } from './detail/decals.ts';
import { rod } from './quadGeometry.ts';
import { laid, merged, put } from './quadPieces.ts';
import { turned } from './barPieces.ts';
import { AIRBOX, BOARD_BOLTS, BOARD_LEFT, BOARD_RIGHT, COVER, FENDER, FLAP, LOBE_BOLT, LOWER_LEFT, LOWER_RIGHT, SEAT, TAIL, TANK, TZ_CAP, WING, WING_FORK } from './tz65Body.ts';

// The mini moto's plastics (#2338), off the nets measured in tz65Body.ts: thin single skins you see from both sides, each with the same thickness turned
// in at its edges, a black tank between the shrouds and a seat with a gripping side. What each is on the real one is in the net's own comment.

const tubeEnd = (row: readonly Vec3[], flip: boolean): THREE.BufferGeometry => {
  const mid: Vec3 = [0, (row[0][1] + row[row.length - 1][1]) / 2, row[0][2]];
  return netSkin([row, row.map(() => mid)], { flip });
};

/** The left shroud, or the right one drawn on the left: the wing and the panel under it, sharing their fold from the tip back to where they part. */
function shroud(lower: Net): THREE.BufferGeometry {
  const wing = fairNet(WING, { along: 2, across: 2, sharpRows: [WING_FORK] });
  const under = fairNet(lower, { along: 2, across: 2, sharpRows: [3, 5] });
  return merged([
    netSkin(wing), turnedEdge(wing, 'start', { thick: 0.0028, back: 0.006, to: wing.length - 2 }), turnedEdge(wing, 'end', { thick: 0.0028, back: 0.005, to: WING_FORK * 2 }),
    netSkin(under), turnedEdge(under, 'end', { thick: 0.0028, back: 0.006, to: under.length - 2 }), turnedEdge(under, 'start', { thick: 0.0028, back: 0.005, to: 10 }), turnedEdge(under, 'first', { thick: 0.0028, back: 0.005 }),
  ]);
}

/** The bolt head in a panel, its face square to the bike's side. */
const bolt = ([x, y, z]: Vec3, out: number): THREE.BufferGeometry => turned([x, y, z], [x + out, y, z], [[0.0072, -0.002], [0.0072, 0.0012], [0.0050, 0.0030], [0.0001, 0.0026]], 8);

/** The seat, the tank and its cap, the shrouds, the number boards, the rear mudguard and the black pieces between them. */
export function addTzPlastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, white: THREE.Material, seatMat: THREE.Material): void {
  const black = bothFaces(MAT.plastic);
  // The seat: its blue top, and the black side your knees grip, one cover lit as one; it lifts off as one, so the sides hang on the top.
  const cover = fairNet(SEAT, { along: 2, across: 2, sharpCols: [2] });
  const [top, grip] = splitSkin(cover, 4);
  const foot = turnedEdge(cover, 'end', { thick: 0.003, back: 0.012 });
  const nose = cover[cover.length - 1];
  const seat = put(bothSides(merged([top])), seatMat, root, 'seat');
  put(bothSides(merged([grip, foot, turnedEdge(cover, 'first', { thick: 0.006, back: 0.02 }), tubeEnd(nose, false)])), black, seat, 'seatGrip');

  const tank = fairNet(TANK, { along: 2, across: 2, sharpCols: [3] });
  put(bothSides(merged([netSkin(tank), tubeEnd(tank[tank.length - 1], false)])), MAT.plastic, root, 'tank');
  const { at: [, cy, cz], r, h } = TZ_CAP;
  const lean = new THREE.Matrix4().makeRotationX(0.06).setPosition(0, cy, cz);
  const ribs = Array.from({ length: 10 }, (_, i) => rod([Math.cos((i / 10) * 2 * Math.PI) * (r - 0.0015), 0.001, Math.sin((i / 10) * 2 * Math.PI) * (r - 0.0015)], [Math.cos((i / 10) * 2 * Math.PI) * (r - 0.0020), h - 0.004, Math.sin((i / 10) * 2 * Math.PI) * (r - 0.0020)], 0.0036, 4));
  const cap = put(merged([turned([0, 0, 0], [0, 1, 0], [[r + 0.005, -0.006], [r + 0.005, 0.0006], [r, 0.0008], [r, h - 0.003], [r - 0.004, h], [0.013, h], [0.011, h - 0.002], [0.0001, h - 0.002]], 24), ...ribs]), MAT.plastic, root, 'tankCap');
  cap.applyMatrix4(lean);

  const [left, right] = [shroud(LOWER_LEFT), otherSide(shroud(LOWER_RIGHT))];
  put(merged([left, right]), paint, root, 'shroud');
  // (its top turns in as far as the seat's side, so nothing shows down between them)
  const board = (points: Net) => {
    const net = fairNet(points, { along: 2, across: 2, sharpRows: [6] });
    return merged([thinPanel(net, { edges: ['first'], back: 0.006 }), turnedEdge(net, 'end', { thick: 0.0028, back: 0.002, to: 13 }), turnedEdge(net, 'end', { thick: 0.0028, back: 0.0003, from: 13 }), turnedEdge(net, 'start', { thick: 0.0028, back: 0.006, to: 3 }), turnedEdge(net, 'start', { thick: 0.0160, back: 0.002, from: 3 })]);
  };
  put(merged([board(BOARD_LEFT), otherSide(board(BOARD_RIGHT))]), white, root, 'sideBoard');
  put(merged([bolt(LOBE_BOLT, 1), bolt([-LOBE_BOLT[0], LOBE_BOLT[1], LOBE_BOLT[2]], -1), bolt(BOARD_BOLTS[0], 1), bolt(BOARD_BOLTS[1], -1)]), MAT.chrome, root);

  const tail = fairNet(TAIL, { along: 2, across: 2, sharpCols: [3] });
  put(bothSides(merged([netSkin(tail), turnedEdge(tail, 'end', { thick: 0.0028, back: 0.007 }), turnedEdge(tail, 'first', { thick: 0.0028, back: 0.007 })])), paint, root, 'tail');

  // The black: a cover each side between the tank and the board, the inner mudguard over the back wheel, and the air box, which shows on the left.
  const flap = fairNet(FLAP, { along: 2, across: 1 });
  const covers = thinPanel(fairNet(COVER, { along: 2, across: 1 }), { edges: ['start', 'end', 'first'] });
  put(bothSides(merged([covers, netSkin(flap, { flip: true }), turnedEdge(flap, 'end', { thick: 0.003, back: 0.006 }), turnedEdge(flap, 'last', { thick: 0.003, back: 0.006 })])), black, root, 'innerPlastics');
  put(airbox(), MAT.plastic, root, 'airbox');
}

/** The air box off its outline: its side swells out to a raised panel with a chevron of ribs moulded in it. */
function airbox(): THREE.BufferGeometry {
  const [cz, cy] = [0, 1].map((k) => AIRBOX.reduce((a, p) => a + p[k], 0) / AIRBOX.length);
  const ring = (x: number, k: number): Vec3[] => [...AIRBOX, AIRBOX[0]].map(([z, y]): Vec3 => [x, cy + (y - cy) * k, cz + (z - cz) * k]);
  const skin = netSkin([ring(-0.030, 0.96), ring(0.055, 1), ring(0.078, 0.97), ring(0.088, 0.86), ring(0.0885, 0.80), ring(0.0915, 0.77), ring(0.092, 0.0002)], { crease: 0.5, flip: true });
  const back = netSkin([ring(-0.030, 0.0002), ring(-0.030, 0.96)], { crease: 0.5, flip: true });
  const ribs = [-0.020, 0, 0.020].flatMap((d) => [
    rod([0.0912, cy - 0.028 + d, cz + 0.038], [0.0912, cy - 0.004 + d, cz - 0.004], 0.0020, 4), rod([0.0912, cy - 0.004 + d, cz - 0.004], [0.0912, cy + 0.004 + d, cz - 0.042], 0.0020, 4),
  ]);
  return merged([skin, back, ...ribs]);
}

/** The front mudguard, bolted up under the lower clamp and turning with the bars: over between the fork's legs with its spine raised, and down behind the tyre. */
export function tzFrontFender(): THREE.BufferGeometry {
  const net = fairNet(FENDER, { along: 2, across: 2, sharpCols: [1, 2] });
  return bothSides(thinPanel(net, { edges: ['first', 'last', 'end'], back: 0.006 }));
}

/** What is stuck on the shrouds: the stripes and the model's name along the wing and the maker's band on the panel under it, one sheet for the lot. */
export function addTzDecals(root: THREE.Object3D): void {
  const maker = MAKERS[MAKER_FOR.tz65 ?? '']?.name ?? '';
  const sheet = decalSheet([{ kind: 'lettering', opts: { text: 'TZ 65', ink: '#f2f2ee', ground: '#1b2f63' } }, { kind: 'label', opts: { text: maker.toUpperCase(), ink: '#1d3f8f', ground: '#f0f0ec' } }]);
  const parts: Record<'badge' | 'stripe', THREE.BufferGeometry[]> = { badge: [], stripe: [] };
  root.updateMatrixWorld(true);
  const shroud = root.getObjectByName('shroud');
  if (!shroud) throw new TypeError('the stickers go on the shrouds');
  for (const s of [1, -1]) {
    const [name, band] = sheet.places;
    const lay = (at: Vec3, wide: number, tilt: number, place: typeof name) =>
      laid([wide, wide / place.shape], shroud, [s * 0.4, at[1], at[2]], [-s, 0, 0], [0, s * tilt, -s], [8, 3], { across: place.u, crop: place.v });
    const [a, b] = [lay([0, 0.684, 0.140], 0.150, -0.14, name), lay([0, 0.615, 0.205], 0.088, -0.16, band)];
    if (a) parts.stripe.push(a);
    if (b) parts.badge.push(b);
  }
  for (const [name, geos] of Object.entries(parts)) {
    if (!geos.length) continue;
    const all = geos.length > 1 ? mergeGeometries(geos) : geos[0];
    put(all, sheet.material, root, name);
  }
}
