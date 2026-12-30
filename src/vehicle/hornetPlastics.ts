import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MatSet } from './detail/parts.ts';
import { laid, merged, put, strip } from './quadPieces.ts';
import { type Vec3 } from './detail/moulded.ts';
import { bothFaces, bothSides, otherSide } from './detail/plastics.ts';
import { diamondMesh } from './detail/sports.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { bolts } from './hornetChassis.ts';
import { decalSheet, MAKERS, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { guardGeometry, noseGeometry, SEAT, SEAT_PANEL, seatBackGeometry, sideGeometry, tailGeometry, tankGeometry, ventCorners, wingGeometry } from './hornetDeck.ts';

// The Hornet's plastics, tank and seat (#2334): the skins of the measured nets in hornetDeck.ts, with what is dark behind them, the mesh in the
// nose, the seat's silver panel and piping, and the screws that hold the plastics on. What they stand on is in hornetChassis.ts.

const flip = (pts: readonly Vec3[]): Vec3[] => pts.map(([x, y, z]): Vec3 => [-x, y, z]);

/** Everything yellow: the front moulding in three pieces the game finds by name (the two mudguards and the nose), the two rear mudguards with the tail between them, the tank and the side panels. */
export function addHornetPlastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const [guard, wing, side] = [guardGeometry(), wingGeometry(), sideGeometry()];
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(s > 0 ? guard : otherSide(guard), paint, root, `fender_f${tag}`);
    put(s > 0 ? wing : otherSide(wing), paint, root, `fender_r${tag}`);
    put(s > 0 ? side : otherSide(side), paint, root, 'sidePlate');
  }
  // The nose, with its mesh moulded in one with it and the dark behind.
  const v = ventCorners();
  const left: Vec3 = v.topOut;
  put(merged([noseGeometry(), diamondMesh([flip([left])[0], left, v.lowOut, flip([v.lowOut])[0]], 0.0125, 0.0016)]), paint, root, 'nose');
  put(tailGeometry(), paint, root, 'tail');
  put(tankGeometry(), paint, root, 'tank');
  const back = (p: Vec3): Vec3 => [p[0] * 0.98, p[1] - 0.012, p[2] - 0.022];
  const dark = new THREE.BufferGeometry();
  const [a, b, c, d] = [back(flip([left])[0]), back(left), back(v.lowOut), back(flip([v.lowOut])[0])];
  dark.setAttribute('position', new THREE.Float32BufferAttribute([a, d, b, d, c, b, b, d, a, b, c, d].flat(), 3));
  dark.computeVertexNormals();
  put(dark, MAT.hole, root);
  // The screws that hold it on, where the photos have them: the mudguard's foot, the ear, the tank's front corner, the floor and under the mesh.
  const at: Vec3[] = [[0.293, 0.612, 0.192], [0.172, 0.769, 0.191], [0.150, 0.882, 0.300], [0.187, 0.816, 0.474], [0.300, 0.560, -0.286]];
  const face: Vec3[] = [[0, 0.1, -1], [1, 0, 0], [0.9, 0.4, 0], [0, 0.8, 0.6], [0, 0.45, 1]];
  root.add(bolts([...at, ...flip(at), [0, 0.795, 0.556]], [...face, ...flip(face), [0, 0.7, 0.7]], MAT.steel, { size: 0.0085, kind: 'rivet', washer: false }));
}

/** What the seat's panel and the pad on the bars are covered in, and the sheet the Hornet's decals are printed on, with where the pad's name is and the oil light's label. */
export interface HornetTrim { silver: THREE.MeshStandardMaterial; print: THREE.MeshStandardMaterial; pad: SheetPlace; oil: SheetPlace }

/** Just above the seat's lower edge below `p`. */
function seatEdge(p: THREE.Vector3): THREE.Vector3 {
  const edge = SEAT.map((row) => row[row.length - 1]);
  const i = Math.max(1, edge.findIndex((e) => e[2] >= p.z));
  const [a, b] = [edge[i - 1], edge[i]];
  const t = THREE.MathUtils.clamp((p.z - a[2]) / (b[2] - a[2]), 0, 1);
  return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.003, p.z);
}

/** A strip laid on the seat's left side along `top`, each point's column running down to `down(point)`, `lift` off it. Its other side is its mirror. */
function onSeat(seat: THREE.Mesh, top: readonly Vec3[], steps: number, rows: number, lift: number, down: (p: THREE.Vector3) => THREE.Vector3): THREE.BufferGeometry {
  const ray = new THREE.Raycaster();
  const pts = new THREE.CatmullRomCurve3(top.map((p) => new THREE.Vector3(...p))).getPoints(steps).map((p): THREE.Vector3[] => Array.from({ length: rows + 1 }, (_, k) => {
    const at = p.clone().lerp(down(p), k / rows);
    const from = new THREE.Vector3(0, 0.80, at.z);
    const way = at.clone().sub(from).setZ(0).normalize();
    ray.set(from.addScaledVector(way, 0.6), way.clone().negate());
    const hit = ray.intersectObject(seat, false)[0]?.point ?? at;
    return hit.addScaledVector(way, k === 0 || k === rows ? lift * 0.4 : lift);
  }));
  const pos: number[] = [];
  for (let i = 0; i < steps; i++) for (let k = 0; k < rows; k++) {
    const [a, b, c, d] = [pts[i][k], pts[i + 1][k], pts[i + 1][k + 1], pts[i][k + 1]];
    for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return mergeVertices(g, 1e-5);
}

/** The seat's silver panel and its piping, and the graphics: the maker's name on the tank over its flash, the model's on each rear mudguard, the gears on the panel under the seat and the warnings on the front ones. */
export function addHornetTrim(root: THREE.Object3D): HornetTrim {
  const find = (name: string, i = 0) => {
    const o = root.getObjectsByProperty('name', name)[i];
    if (!(o instanceof THREE.Mesh)) throw new TypeError(`hornetPlastics: the Hornet has no ${name}`);
    return o;
  };
  const silver = paletteMaterial('plastic', { colour: 0xa9adb1 });
  const seat = find('seat');
  root.updateWorldMatrix(true, true);
  const facing = (g: THREE.BufferGeometry) => { g.computeVertexNormals(); return bothSides(strip(g)); };
  put(merged([facing(onSeat(seat, SEAT_PANEL, 16, 5, 0.0028, seatEdge)), seatBackGeometry()]), bothFaces(silver), seat); // it comes off with the seat
  const print = decalSheet([
    { kind: 'lettering', opts: { text: MAKERS[MAKER_FOR.hornet ?? '']?.name, ink: '#141414' } },
    { kind: 'flash', opts: { colours: ['#f6f6f2', '#8a8d90', '#1b1b1c'] } },
    { kind: 'lettering', opts: { text: 'Hornet', ink: '#141414', ground: '#f6f6f2' } },
    { kind: 'lettering', opts: { text: '4-speed', ink: '#141414' } },
    { kind: 'warning' },
    { kind: 'lettering', opts: { text: 'Oil', ink: '#f6f6f2' } },
  ]);
  const [maker, flash, name, gears, warning, oil] = print.places;
  const stuck: THREE.BufferGeometry[] = [];
  const stick = (p: SheetPlace, wide: number, on: string, from: Vec3, way: Vec3, across: Vec3, steps: [number, number], tall = 1) => {
    for (const s of [1, -1]) {
      const i = on === 'sidePlate' && s < 0 ? 1 : 0;
      // The words run forwards on the left and backwards on the right, so they read either side.
      const g = laid([wide, (wide / p.shape) * tall], find(on.replace('*', s > 0 ? 'l' : 'r'), i), [s * from[0], from[1], from[2]], [s * way[0], way[1], way[2]], s > 0 || across[0] ? across : [0, -across[1], -across[2]], steps, { crop: p.v, across: p.u });
      if (g) stuck.push(g);
      else throw new RangeError(`hornetPlastics: a decal hangs over the edge of ${on}`);
    }
  };
  stick(maker, 0.165, 'tank', [0.6, 0.919, 0.118], [-1, 0, 0], [0, 0.10, -1], [10, 4]);
  stick(flash, 0.205, 'tank', [0.6, 0.888, 0.086], [-1, 0, 0], [0, 0.16, -1], [12, 5], 0.75);
  stick(name, 0.270, 'fender_r*', [0.6, 1.20, -0.590], [-0.45, -1, 0], [0, 0, -1], [12, 3], 0.7);
  stick(gears, 0.088, 'sidePlate', [0.6, 0.642, -0.226], [-1, 0, 0], [0, 0.07, -1], [4, 2]);
  stick(warning, 0.125, 'fender_f*', [0.360, 0.755, -0.300], [0, 0, 1], [-1, 0, 0], [6, 4]);
  stick(maker, 0.085, 'fender_f*', [0.310, 1.10, 0.560], [0, -1, 0], [1, 0, 0], [6, 3]);
  put(mergeGeometries(stuck), print.material, root, 'decals');
  return { silver, print: print.material, pad: maker, oil: { ...oil, u: [oil.u[1] * 0.305, oil.u[1] * 0.695] } }; // the word alone, out of the middle of its strip
}
