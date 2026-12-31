import * as THREE from 'three';
import { numberPlate } from '../world/kits/numberPlates.ts';
import { boltsMesh } from '../world/kits/fixings.ts';
import { MAT, add, badge, cached, fitText, label, tube, CRANK_HOLE, R } from './cabModel.ts';
import { treadTyre } from './detail/tread.ts';
import type { Point } from './carSkin.ts';
import { cabMats } from './detail/parts.ts';
import { buildWiper } from './detail/fittings.ts';
import { fluteLens } from './detail/lamps.ts';
import { bevelBox, mergeTrim } from './detail/moulded.ts';
import { buildBonnet } from './engineBay.ts';
import { partMark } from './partMarks.ts';
import { mergeStatic } from './quadGeometry.ts';
import { litFromWindows, putPair, putPanel } from './skinFit.ts';
import { mirrored } from './skinPanels.ts';
import type { Panel } from './skinPanels.ts';
import { all, cabHeader, cabRail, flat, fold, oblong, ringAt, roofPanel, round, rubber, reveal, sheet, sideX, torPanels, SCREEN_PLANE, SHOULDER, SIDE_TOP } from './torPanels.ts';
import {
  TOR_BONNET, TOR_CAB, TOR_DOOR, TOR_END, TOR_FILLER, TOR_FRONT, TOR_GATE, TOR_HITCH, TOR_LAMPS, TOR_ROOF, TOR_SCREEN, TOR_SCUTTLE, TOR_SIDE, TOR_SPARE, TOR_TUB, TOR_WING, cabX, screenZ,
} from './torBody.ts';
import { addRainGlassBetween, markWiper } from './wiperModel.ts';

// The outside of the Tor (#2345): the flat panels of torPanels.ts and what is bolted to them. A short pick-up: two box wings with the lamps in their fronts, a
// silver plastic grille set back between them, the spare on the bonnet, a galvanised screen frame over two vent flaps, doors in two halves on outside hinges,
// a small domed cab with a window round each corner, and an open tub with galvanised cappings and a drop tailgate on chains. The inside is torInside.ts's.
// One that isn't the farm's (`passing`) leaves out the rivets, the links and the mesh you only see from beside it.

/** The model's own materials, made where it is built. */
export interface TorMats {
  paint: THREE.MeshStandardMaterial;
  lens: THREE.MeshStandardMaterial;
  tail: THREE.Material;
  amber: THREE.Material;
  reverse: THREE.Material;
  side: THREE.Material;
  /** The small black parts inside. */
  inner: THREE.Material;
  lining: THREE.Material;
}

/** A shape turned about z, from points of [radius, how far out]. */
const turned = (pts: readonly (readonly [number, number])[], steps = 20) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), steps).rotateX(Math.PI / 2);
/** A small round lamp's lens: a domed one with a ring pressed in it. */
const LENS = [[1, 0], [1, 0.35], [0.9, 0.52], [0.64, 0.62], [0.58, 0.54], [0.3, 0.68], [0, 0.7]] as const;

/** The steel wheel, from its outer lip in over the deep dish to the hub, and its back: [radius, how far out from the tyre's middle]. */
const DISH = [[0.226, 0.09], [0.218, 0.104], [0.21, 0.106], [0.203, 0.1], [0.198, 0.086], [0.186, 0.074], [0.168, 0.07], [0.158, 0.06], [0.154, 0.036], [0.146, 0.027], [0.124, 0.027], [0.119, 0.03], [0.105, 0.052], [0.1, 0.055], [0.06, 0.056]] as const;
const BACK = [[0, -0.03], [0.19, -0.03], [0.196, -0.09], [0.205, -0.107], [0.226, -0.088]] as const;
const wheelParts = (key: string, parts: () => THREE.BufferGeometry[]) => cached(`torWheel${key}`, () => mergeTrim(parts()));

/** Its tyre: narrow, with small blocks close together. */
export const TOR_TYRE = (): THREE.BufferGeometry => treadTyre('trail', { radius: R, width: 0.21, rimR: 0.21, open: true, segments: 36 });

/** The tyre of one that isn't the farm's: fewer and broader blocks. */
export const TOR_PASSING_TYRE = (): THREE.BufferGeometry => treadTyre('allTerrain', { radius: R, width: 0.21, rimR: 0.21, count: 14, segments: 22 });

/** A pressed steel wheel with five nuts and the hub's black flange standing through it, facing +z, on `parent`. */
export function addTorWheel(parent: THREE.Object3D, place: THREE.Matrix4, steps = 24): void {
  const put = (g: THREE.BufferGeometry, mat: THREE.Material) => add(g, mat, parent).applyMatrix4(place);
  const far = steps < 24; // one that isn't the farm's: fewer rings pressed in it, and no bolts round its hub
  put(wheelParts(`Dish${steps}`, () => [turned(far ? DISH.filter((_, i) => i % 2 === 0) : DISH, steps)]), MAT.rim);
  put(wheelParts(`Black${steps}`, () => [
    turned(far ? [BACK[0], BACK[2], BACK[4]] : BACK, 14),
    turned(far ? [[0.062, 0.05], [0.056, 0.07], [0.036, 0.07], [0.03, 0.118], [0, 0.118]] : [[0.062, 0.05], [0.062, 0.066], [0.056, 0.07], [0.036, 0.07], [0.034, 0.112], [0.028, 0.118], [0, 0.118]], far ? 9 : 14), // the drive flange, and the shaft's cap standing out of it
    ...Array.from({ length: far ? 0 : 4 }, (_, i) => new THREE.RingGeometry(0.174, 0.1795, 7, 1, (i * Math.PI) / 2 + 0.2, 0.55).translate(0, 0, 0.0735)), // the narrow slots by its rim
  ]), MAT.chassis);
  const on = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * Math.PI * 2) * r, Math.sin(turn + (i / n) * Math.PI * 2) * r]);
  put(wheelParts(`Nuts${steps}`, () => [
    ...on(5, 0.0825).map(([x, y]) => new THREE.CylinderGeometry(0.0115, 0.0145, 0.018, 6).rotateX(Math.PI / 2).translate(x, y, 0.063)),
    ...on(far ? 0 : 6, 0.048, 0.4).map(([x, y]) => new THREE.ConeGeometry(0.0075, 0.012, 5, 1, true).rotateX(Math.PI / 2).translate(x, y, 0.075)),
  ]), MAT.galv);
}

/** Adds the outside to `root`. `reg` is the number plates' text. */
export function addTorOutside(root: THREE.Group, mats: TorMats, { reg, passing = false }: { reg: string; passing?: boolean }): void {
  const P = torPanels();
  const { paint } = mats;
  const put = (piece: Panel, mat: THREE.Material, name?: string) => putPanel(root, piece, mat, name);
  const pair = (piece: Panel, mat: THREE.Material, name?: string) => putPair(root, piece, mat, name);
  /** A small hard part's box, its edges cut back where they are big enough to catch the light. */
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root, name?: string, c = 0) => {
    const m = add(c ? bevelBox(w, h, d, c) : new THREE.BoxGeometry(w, h, d), mat, parent, name);
    m.position.set(x, y, z);
    return m;
  };
  /** Rivets' (or bolts') heads at points on the left side, and on the right's, all facing `n`. */
  const heads = (pts: readonly (readonly number[])[], n: Point, size: number, mat: THREE.Material, { kind = 'rivet', sides = [1, -1], into = root, off = [0, 0, 0] }: { kind?: string; sides?: readonly number[]; into?: THREE.Object3D; off?: readonly number[] } = {}) => {
    if (passing || !pts.length) return;
    if (kind === 'rivet') { // hundreds of them: a low cone each, shaded round, which at this size is a dome's look for a quarter of its triangles
      const heads = sides.flatMap((s) => pts.map((p) => {
        const g = new THREE.ConeGeometry(size * 0.6, size * 0.4, 7, 1, true).translate(0, size * 0.17, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(s * n[0], n[1], n[2]).normalize()));
        return g.translate(s * p[0] - off[0], p[1] - off[1], p[2] - off[2]);
      }));
      add(mergeTrim(heads), mat, into);
      return;
    }
    const at = sides.flatMap((s) => pts.map((p) => ({ p: [s * p[0] - off[0], p[1] - off[1], p[2] - off[2]], n: [s * n[0], n[1], n[2]] })));
    into.add(Object.assign(boltsMesh(at.map((a) => a.p), at.map((a) => a.n), mat, { size, kind, washer: false }), { name: '' }));
  };
  const row = (n: number, at: (t: number) => readonly number[]) => Array.from({ length: n }, (_, i) => at(i / (n - 1)));
  /** A small round lamp on a face looking along `dir` (+1 ahead, -1 behind): a black base and the ringed lens. */
  const lamp = (x: number, y: number, r: number, z: number, dir: number, mat: THREE.Material) => {
    const base = add(turned([[r * 1.14, -0.006], [r * 1.14, 0.006], [r * 1.02, 0.012], [r * 0.9, 0.012]], passing ? 9 : 14), MAT.black, root);
    const lens = add(turned(LENS.filter((_, i) => !passing || i % 3 !== 2).map(([a, h]) => [a * r, 0.009 + h * r * 0.8]), passing ? 9 : 14), mat, root);
    for (const o of [base, lens]) {
      o.position.set(x, y, z);
      if (dir < 0) o.rotation.y = Math.PI;
    }
  };

  front();
  bonnet();
  scuttle();
  screen();
  for (const s of [-1, 1]) door(s);
  cab();
  tub();
  tail();
  tailgate();

  function front() {
    const F = TOR_FRONT;
    const L = TOR_LAMPS;
    pair(P.wing, paint, 'wingTop'); // each wing in one piece, its flat top where a mug stands
    pair(P.pillar, paint);
    if (!passing) pair(P.lampSeams, MAT.chassis);
    pair(P.sill, paint);
    pair(P.dark, MAT.chassis);
    for (const s of [-1, 1]) {
      box(0.012, 0.485, F.wingFace - 0.48, MAT.chassis, s * 0.397, 0.8525, (F.wingFace + 0.34) / 2); // the wheel's side of the wall beside the engine
      box(0.36, 0.37, 0.012, MAT.chassis, s * 0.578, 0.84, F.wingFace - 0.072); // and what closes the arch ahead of the wheel, behind the lamps
      box(0.42, 0.51, 0.012, MAT.chassis, s * 0.61, 0.785, 0.52); // the mud shield behind the wheel, ahead of the door's pillar
      // The lamps: the headlamp in its bright ring in the recess, the sidelamp above and outboard of it, the orange indicator below that.
      const [hx, hy, hr] = L.head;
      const z = F.wingFace - 0.013;
      const rim = add(turned([[hr + 0.013, 0], [hr + 0.013, 0.012], [hr + 0.008, 0.02], [hr, 0.021], [hr - 0.004, 0.014]], passing ? 18 : 28), MAT.galv, root);
      rim.position.set(s * hx, hy, z);
      if (s > 0) rim.name = 'headlampRim'; // the nearside one, off for new bulbs by hand (#1468)
      add(fluteLens(turned([[hr, -0.002], [hr, 0.012], [hr * 0.92, 0.018], [hr * 0.7, 0.025], [hr * 0.4, 0.03], [0, 0.0315]], passing ? 18 : 28), mats.lens, 'round'), mats.lens, root).position.set(s * hx, hy, z);
      lamp(s * L.side[0], L.side[1], L.side[2], F.wingFace + 0.004, 1, mats.side);
      lamp(s * L.indicator[0], L.indicator[1], L.indicator[2], F.wingFace + 0.004, 1, mats.amber);
    }
    heads([[0.443, 0.826, F.wingFace - 0.012], [0.63, 0.826, F.wingFace - 0.012], [0.443, 1.027, F.wingFace - 0.012], [0.63, 1.027, F.wingFace - 0.012]], [0, 0, 1], 0.01, MAT.galv); // the lamp panel's screws
    heads(row(5, (t) => [TOR_SIDE.x, 0.66 + t * 0.36, 0.42]), [1, 0, 0], 0.01, paint); // down the wing's back edge

    // The panel between them, set back, and the apron sloping down from it to the bumper.
    const half = TOR_WING.inner + 0.002;
    const z = F.panel;
    put(flat([[-half, 0.7], [half, 0.7], [half, 1.122], [0.35, 1.13], [0.31, 1.166], [-0.31, 1.166], [-0.35, 1.13], [-half, 1.122]], (x, y) => [x, y, z], [0, 0, 1]), paint);
    const slope = [[0.745, z], [0.738, z + 0.012], [0.7, 1.5], [0.69, 1.524], [0.676, 1.535], [0.6, 1.535]];
    put(sheet(slope.map(([y, zz]) => [-half, 0, half].map((x): Point => [x, y, zz])), () => [0, 0.7, 0.7]), paint);
    // The grille: a silver plastic frame, slats down its middle over a dark mesh, a panel of mesh either side, and the maker's name on a plate at its top.
    const [top, foot] = [1.148, 0.744];
    const midAt = (y: number) => 0.17 + ((y - foot) / (top - foot)) * 0.042; // half its middle part's width: it widens upwards
    /** A flat frame with round corners, `t` wide, from its [x, y] corners. */
    const frame = (corners: readonly (readonly [number, number])[], t: number, r: number, deep: number) => {
      const centre = corners.reduce((c, [x, y]) => [c[0] + x / 4, c[1] + y / 4], [0, 0]);
      const trace = (path: THREE.Path, inBy: number) => {
        const q = corners.map(([x, y]) => new THREE.Vector2(x - Math.sign(x - centre[0]) * inBy, y - Math.sign(y - centre[1]) * inBy));
        q.forEach((v, i) => {
          const [from, to] = [q[(i + 3) % 4], q[(i + 1) % 4]].map((o) => o.clone().sub(v).setLength(Math.max(0.004, r - inBy)).add(v));
          if (i) path.lineTo(from.x, from.y); else path.moveTo(from.x, from.y);
          path.quadraticCurveTo(v.x, v.y, to.x, to.y);
        });
        path.closePath();
        return path;
      };
      const shape = new THREE.Shape();
      trace(shape, 0);
      shape.holes.push(trace(new THREE.Path(), t));
      return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: passing ? 2 : 4 });
    };
    box(0.75, 0.27, 0.012, MAT.chassis, 0, 0.932, z - 0.001);
    box(0.33, top - foot - 0.02, 0.012, MAT.chassis, 0, (top + foot) / 2, z + 0.002);
    add(frame([[-midAt(foot), foot], [midAt(foot), foot], [midAt(top), top], [-midAt(top), top]], 0.02, 0.04, 0.026), MAT.galv, root).position.z = z;
    for (const s of [-1, 1]) {
      const outer: [number, number][] = [[midAt(0.792) - 0.006, 0.792], [0.358, 0.792], [0.386, 1.072], [midAt(1.072) - 0.006, 1.072]];
      add(frame(s > 0 ? outer : outer.map(([x, y]): [number, number] => [-x, y]).reverse(), 0.011, 0.03, 0.017), MAT.galv, root).position.z = z;
      const bars = passing ? 5 : 11;
      for (let i = 0; i < bars; i++) { const y = 0.803 + ((i + 0.5) * 0.258) / bars; const [x0, x1] = [midAt(y) - 0.003, 0.3525 + (y - 0.792) * 0.09]; box(x1 - x0, 0.0035, 0.004, MAT.galv, (s * (x0 + x1)) / 2, y, z + 0.008); }
      for (let i = 0; i < (passing ? 0 : 8); i++) box(0.0035, 0.26, 0.004, MAT.galv, s * (0.196 + (i * 0.155) / 7), 0.932, z + 0.0095);
      if (!passing) box(0.0035, 0.09, 0.004, MAT.galv, s * 0.371, 1.012, z + 0.0095);
    }
    for (let i = 1; i < 8; i++) { const y = foot + 0.008 + ((top - 0.04 - foot) * i) / 8; box(midAt(y) * 2 - 0.02, 0.013, 0.021, MAT.galv, 0, y, z + 0.0145); }
    for (let i = 0; i < (passing ? 0 : 15); i++) { const x = -0.154 + i * 0.022; box(0.0035, top - foot - 0.02, 0.004, MAT.galv, x, (top + foot) / 2, z + 0.0085); }
    if (!passing) for (const s of [-1, 1]) box(0.0035, 0.13, 0.004, MAT.galv, s * 0.176, 1.075, z + 0.0085); // and one more each side where it widens
    box(0.318, 0.05, 0.026, MAT.galv, 0, 1.139, z + 0.0175, root, undefined, 0.008);
    const name = label(0.292, 0.038, 1000, (g, W, H) => {
      g.fillStyle = '#16171a';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#d4d7da';
      fitText(g, 'MOORLAND', W / 2, H / 2 + H * 0.04, H * 0.74, W * 0.9);
    }, root);
    name.position.set(0, 1.139, z + 0.0315);
    partMark(root, 'horn', 0.22, 0.8, z - 0.05); // the horn behind the grille on the left, for new bulbs, blades and horn by hand (#1468)

    // The bumper: a galvanised box with its ends cut back, on two brackets from the rails, the starting handle's hole and the number plate in its face.
    const [y0, y1, w] = [F.bumperLow, F.bumperHigh, F.bumperHalf];
    const y = (y0 + y1) / 2;
    box(w * 2, y1 - y0, 0.09, MAT.galv, 0, y, F.bumper - 0.045, root, undefined, 0.009);
    for (const s of [-1, 1]) box(0.07, 0.1, 0.13, MAT.chassis, s * 0.43, 0.6, 1.585);
    add(new THREE.TorusGeometry(0.03, 0.006, 6, 16), MAT.chassis, root).position.set(CRANK_HOLE.x, y, F.bumper);
    add(new THREE.CircleGeometry(0.029, 14), MAT.chassis, root).position.set(CRANK_HOLE.x, y, F.bumper + 0.002);
    heads([[0.4, y - 0.022, F.bumper], [0.4, y + 0.022, F.bumper], [0.2, y - 0.03, F.bumper], [0.2, y + 0.03, F.bumper]], [0, 0, 1], 0.02, MAT.galv, { kind: 'hex', sides: [-1] });
    const plate = numberPlate(reg, { plain: passing, end: 'front' });
    plate.position.set(0.45, y, F.bumper + 0.0035);
    root.add(plate);
  }

  function bonnet() {
    // Hinged at the bulkhead and held down at the front by two catches; it lifts with the spare still strapped on it (engineBay.ts, #920).
    const B = TOR_BONNET;
    const lid = [B.back, B.front - 0.004].map((z) => ({ z, w: 0.86, y0: B.foot, y1: B.foot + 0.034 }));
    buildBonnet(root, 'tor', {
      stations: lid, paint, under: (z) => (z > 1.3 ? B.edge - 0.006 : B.edge + 0.008), catchX: 0.3,
      skin: (on) => putPanel(on, P.bonnet, paint),
      extras: (on) => {
        const place = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, TOR_SPARE.y, TOR_SPARE.z);
        add((passing ? cached('torTyrePassing', TOR_PASSING_TYRE) : cached('torTyre', TOR_TYRE)).clone().rotateY(-Math.PI / 2).applyMatrix4(place), MAT.rubber, on);
        addTorWheel(on, place, passing ? 16 : 24);
        for (const s of [-1, 1]) box(0.05, 0.034, 0.05, paint, s * 0.3, 1.134, B.front - 0.008, on); // what its catches are riveted to, behind the lip
        for (const s of [-1, 1]) box(0.05, 0.007, 0.1, MAT.galv, s * 0.42, 1.2075, B.back + 0.045, on, undefined, 0.002); // its hinges' straps
        box(0.03, 0.05, 0.03, paint, 0.3, 1.162, B.back + 0.512, on); // the lug the stay hooks into
        // The dished ring it sits in, and the clamp through its middle with a wing nut.
        const ring = add(new THREE.LatheGeometry([[0.3, -0.108], [0.3, -0.094], [0.286, -0.09], [0.24, -0.094], [0.235, -0.108]].map(([r, h]) => new THREE.Vector2(r, h)), passing ? 16 : 28), paint, on);
        ring.position.set(0, TOR_SPARE.y, TOR_SPARE.z);
        const pan = add(new THREE.LatheGeometry([[0, 1.178], [0.395, 1.178]].map(([r, h]) => new THREE.Vector2(r, h - TOR_SPARE.y)), passing ? 16 : 28), paint, on); // the dish pressed in the lid for it, from below
        pan.position.set(0, TOR_SPARE.y, TOR_SPARE.z);
        box(0.24, 0.014, 0.05, MAT.galv, 0, TOR_SPARE.y + 0.096, TOR_SPARE.z, on, undefined, 0.004);
        for (const s of [-1, 1]) box(0.045, 0.02, 0.012, MAT.galv, s * 0.026, TOR_SPARE.y + 0.128, TOR_SPARE.z, on, undefined, 0.004);
        add(new THREE.CylinderGeometry(0.012, 0.014, 0.04, 8), MAT.galv, on).position.set(0, TOR_SPARE.y + 0.12, TOR_SPARE.z);
      },
    });
    for (const s of [-1, 1]) { // its hinges, on the bulkhead
      box(0.06, 0.035, 0.012, MAT.galv, s * 0.42, 1.232, TOR_SCUTTLE.face + 0.006);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8).rotateZ(Math.PI / 2), MAT.galv, root).position.set(s * 0.42, 1.214, TOR_SCUTTLE.face + 0.012);
    }
  }

  /** The bulkhead behind the bonnet: its painted face with the two vents' flaps, its ends seen beside the bonnet, and the shelf the screen stands on. */
  function scuttle() {
    const K = TOR_SCUTTLE;
    const V = K.vent;
    const [half, z] = [0.772, K.face];
    box(1.5, 0.79, 0.02, paint, 0, 0.965, z - 0.017);
    for (const s of [-1, 1]) {
      const ends: [number, number][] = s > 0 ? [[0, 1.09], [half, 1.09], [half, K.top], [0, K.top]] : [[-half, 1.09], [0, 1.09], [0, K.top], [-half, K.top]];
      put(flat(ends, (x, y) => [x, y, z], [0, 0, 1]), paint);
      // The flap: hung on two straps at its top, standing a little proud of the face, round-cornered, with its black seal showing all round it.
      const [seal, lid] = [0, 0.007].map((by) => oblong(V.x0 + by, V.y0 + by, V.x1 - by, V.y1 - by, 0.024 - by, passing ? 2 : 4));
      const rim = flat(seal, (x, y) => [x, y, z + 0.0025], [0, 0, 1]);
      const flap = all(flat(lid, (x, y) => [x, y, z + 0.012], [0, 0, 1]), fold(ringAt(lid, (x, y) => [x, y, z + 0.012]), [0, 0, -0.011], [0.36, 1.32, z]));
      put(s > 0 ? rim : mirrored(rim), MAT.chassis);
      put(s > 0 ? flap : mirrored(flap), paint);
      for (const x of [0.14, 0.58]) box(0.045, 0.034, 0.008, paint, s * x, V.y1 - 0.006, z + 0.0125, root, undefined, 0.002);
      const side: [number, number][] = [[z, 1.09], [z, K.top], [screenZ(K.top) - 0.05, K.top], [screenZ(1.25) - 0.05, 1.236], [z - 0.02, 1.236], [z - 0.02, 1.09]];
      const end = flat(side, (zz, y) => [half, y, zz], [1, 0, 0]);
      put(s > 0 ? end : mirrored(end), paint);
      const lining = flat(side, (zz, y) => [half - 0.004, y, zz], [-1, 0, 0]); // and its back, seen from the seats past the dash's end
      put(s > 0 ? lining : mirrored(lining), paint);
      // The bracket the screen folds on, and the top hinge's plate on the pillar.
      box(0.022, 0.09, 0.05, MAT.galv, s * (half + 0.004), K.top + 0.002, screenZ(K.top) + 0.014, root, undefined, 0.005);
    }
    put(flat([[-half, z], [half, z], [half, 0.286], [-half, 0.286]], (x, zz) => [x, K.top, zz], [0, 1, 0]), paint);
  }

  /** The windscreen: two flat panes in a galvanised frame leaning back, a post between them, a wiper on each, the rain on them and the mirror inside. */
  function screen() {
    const S = TOR_SCREEN;
    const { at, out } = SCREEN_PLANE;
    const halfAt = (y: number) => S.half + ((S.halfTop - S.half) * (y - S.baseY)) / (S.topY - S.baseY);
    const [y0, y1] = [S.baseY + 0.036, S.topY - 0.044];
    const pane = (s: number): [number, number][] => [[s * 0.022, y0], [s * (halfAt(y0) - 0.045), y0], [s * (halfAt(y1) - 0.042), y1], [s * 0.022, y1]];
    const dense = (l: [number, number][]) => l.flatMap((a, i): [number, number][] => { const b = l[(i + 1) % 4]; return [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]; });
    for (const s of [-1, 1]) {
      const outer: [number, number][] = [[0, S.baseY], [s * S.half, S.baseY], [s * S.halfTop, S.topY], [0, S.topY]];
      const place = (off: number) => (x: number, y: number) => at(x, y, off);
      put(all(round(outer, dense(pane(s)), place(0), () => out), round(outer, dense(pane(s)), place(-0.046), () => [-out[0], -out[1], -out[2]]),
        reveal(ringAt(pane(s), place(0)), [0, 0, -0.046])), MAT.galv);
      put(flat([[S.baseY, 0], [S.topY, 0], [S.topY, -0.0495], [S.baseY, -0.0495]], (y, d) => at(s * halfAt(y), y, d), [s, 0, 0]), MAT.galv);
      const lap: [number, number][] = [[halfAt(S.baseY) - 0.012, S.baseY], [cabX(S.baseY) - 0.003, S.baseY], [cabX(S.topY) - 0.003, S.topY], [halfAt(S.topY) - 0.012, S.topY]];
      const flange = all(flat(lap, (x, y) => at(x, y, -0.0465), out), flat(lap, (x, y) => at(x, y, -0.0495), [-out[0], -out[1], -out[2]])); // the flange the door shuts against
      put(s > 0 ? flange : mirrored(flange), MAT.galv);
      put(flat(pane(s), place(-0.02), out), MAT.glass);
      if (!passing) put(rubber(pane(s), place(0), () => out, 0.012, 0.004), MAT.black);
    }
    put(flat([[-S.half, 0], [S.half, 0], [S.half, -0.046], [-S.half, -0.046]], (x, d) => at(x, S.baseY, d), [0, -1, 0]), MAT.galv);
    put(flat([[-S.halfTop, 0], [S.halfTop, 0], [S.halfTop, -0.046], [-S.halfTop, -0.046]], (x, d) => at(x, S.topY, d), [0, 1, 0]), MAT.galv);
    heads([...row(4, (t) => at(0.06 + t * 0.64, S.baseY + 0.016)), ...row(4, (t) => at(0.06 + t * 0.6, S.topY - 0.016))], out, 0.01, MAT.galv);
    const g = new THREE.Group(); // in the glass's own frame: up it is y, out of it z
    g.position.set(0, S.baseY, S.baseZ);
    g.rotation.x = -S.rake;
    root.add(g);
    for (const s of [-1, 1]) {
      const wiper = buildWiper({ len: 0.35, mats: { arm: MAT.black } });
      wiper.position.set(s * 0.41, 0.026, 0.002); // its spindle in the bottom rail, below the glass
      wiper.rotation.z = s > 0 ? Math.PI - 0.17 : 0.17;
      g.add(markWiper(wiper, -s * 1.95)); // each lies in towards the middle and sweeps up and out over its own pane, past upright (#103)
    }
    addRainGlassBetween(root, { foot: [screenZ(y0) - 0.016, y0], top: [screenZ(y1) - 0.016, y1], halfFoot: halfAt(y0) - 0.05, halfTop: halfAt(y1) - 0.047 });
    const [my, mz] = [S.topY - 0.075, screenZ(S.topY) - 0.085];
    add(bevelBox(0.2, 0.062, 0.022, 0.009), mats.inner, root).position.set(0, my, mz);
    box(0.184, 0.047, 0.003, cabMats().mirror, 0, my, mz - 0.0125, root, 'mirrorGlass');
    tube([0, my, mz + 0.008], [0, S.topY - 0.012, screenZ(S.topY) - 0.04], 0.006, mats.inner, root, 6);
  }

  /** A door on its two outside hinges, its own coordinates: z back from the hinge line. The top half is bolted on the lower one. */
  function door(s: number) {
    const D = TOR_DOOR;
    const hinge = [s * D.x, 0, D.hinge];
    const d = new THREE.Group();
    d.name = s > 0 ? 'doorLeft' : 'doorRight';
    d.userData.keep = true;
    d.position.set(hinge[0], 0, hinge[2]);
    d.userData.mudRest = hinge; // the dirt on it swings with it (effects/mudCoat.ts)
    const on = (piece: Panel, mat: THREE.Material) => putPanel(d, s > 0 ? piece : mirrored(piece), mat, undefined, hinge);
    const fit = (w: number, h: number, t: number, mat: THREE.Material, x: number, y: number, z: number, c = 0) => box(w, h, t, mat, s * x - hinge[0], y, z - hinge[2], d, undefined, c);
    const [z0, z1] = [D.hinge - 0.004, D.rear + 0.004];
    on(P.door, paint);
    on(P.doorTop, paint);
    on(P.doorTopInner, paint);
    on(P.doorGlass, MAT.glass);
    // The capping: a galvanised rail along the top of the lower half, which the door's top stands on.
    fit(0.052, 0.04, z0 - z1, MAT.galv, 0.781, 1.232, (z0 + z1) / 2, 0.005);
    // The glass: black channel round it, and the bright bar where the back pane slides behind the front one.
    const G = D.glass;
    const gx = (y: number) => cabX(y);
    const lineZ = (y: number) => screenZ(y) - 0.094;
    const channel: [number, number][] = [[lineZ(G.y1), G.y1], [G.back, G.y1], [G.back, G.y0], [lineZ(G.y0), G.y0]];
    on(rubber(channel, (z, y) => [gx(y), y, z], () => [1, 0.05, 0], 0.012, 0.004), MAT.black);
    const bar = (off: number, w: number): Panel => flat([[G.bar - w, G.y0], [G.bar + w, G.y0], [G.bar + w, G.y1], [G.bar - w, G.y1]], (z, y) => [gx(y) + off, y, z], [off > -0.01 ? 1 : -1, 0, 0]);
    on(all(bar(-0.004, 0.009), bar(-0.022, 0.009)), MAT.galv);
    // The handle, let in to the panel: a dark pocket, a black lever across it and the lock over it.
    const H = D.handle;
    const pocket = oblong(H.z0, H.y0, H.z1, H.y1, 0.012, 2);
    const hz = (H.z0 + H.z1) / 2;
    on(flat(pocket, (z, y) => [D.x + 0.0026, y, z], [1, 0, 0]), MAT.chassis);
    on(rubber(pocket, (z, y) => [D.x, y, z], () => [1, 0, 0], 0.009, 0.005), paint);
    const disc = (r: number, t: number, mat: THREE.Material, y: number, z: number) => add(new THREE.CylinderGeometry(r, r, t, 12).rotateZ(Math.PI / 2), mat, d).position.set(s * (D.x + t / 2) - hinge[0], y, z - hinge[2]);
    disc(0.015, 0.012, MAT.black, 1.008, hz + 0.024); // the lever's pivot, the lever back from it with its turned-down end, and the lock's barrel under it
    fit(0.01, 0.02, 0.066, MAT.black, D.x + 0.0065, 1.008, hz - 0.006, 0.004);
    fit(0.01, 0.05, 0.016, MAT.black, D.x + 0.0065, 0.988, hz - 0.034, 0.004);
    disc(0.0095, 0.007, MAT.galv, 0.952, hz + 0.006);
    heads([[H.y0 + 0.03, H.z1 + 0.017], [H.y1 - 0.03, H.z1 + 0.017], [H.y0 - 0.016, H.z0 + 0.025], [H.y0 - 0.016, H.z1 - 0.025]].map(([y, z]) => [D.x, y, z]), [1, 0, 0], 0.01, MAT.galv, { sides: [s], into: d, off: hinge }); // its plate's screws
    // The hinges: a leaf on the door and one on the pillar with the pin between them, two bolts in each. The upper one is at the capping.
    for (const y of [1.226, 0.715]) {
      const x = y > 1 ? 0.809 : D.x + 0.0015;
      fit(0.009, 0.074, 0.058, MAT.galv, x, y, D.hinge - 0.031, 0.002);
      box(0.009, 0.074, 0.05, MAT.galv, s * x, y, D.hinge + 0.0265, root, undefined, 0.002);
      add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.08, 10), MAT.galv, root).position.set(s * (x + 0.001), y, D.hinge);
      const two = (z: number) => [-0.022, 0.022].map((dy) => [x + 0.0045, y + dy, z]);
      heads(two(D.hinge - 0.044), [1, 0, 0], 0.01, MAT.galv, { kind: 'hex', sides: [s], into: d, off: hinge });
      heads(two(D.hinge + 0.034), [1, 0, 0], 0.01, MAT.galv, { kind: 'hex', sides: [s] });
    }
    heads(row(8, (t) => [TOR_SIDE.in, 1.2, z0 - 0.08 - t * 0.7]), [1, 0, 0], 0.009, paint, { sides: [s], into: d, off: hinge }); // the capping's rivets
    inside(d, s, hinge, on, fit);
    // The mirror on its arm from the top hinge, so it swings with the door.
    const mirror = new THREE.Group();
    mirror.name = 'mirror';
    mirror.userData.keep = true;
    mirror.position.set(s * 0.925 - hinge[0], 1.415, 0.3 - hinge[2]);
    add(cached('torMirror', () => new THREE.ExtrudeGeometry(new THREE.Shape(oblong(-0.055, -0.09, 0.055, 0.09, 0.026, 3).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.016, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 1 }).translate(0, 0, -0.01)), MAT.black, mirror);
    box(0.092, 0.158, 0.004, MAT.glass, 0, 0, -0.0185, mirror, 'mirrorGlass'); // inside the case's round corners, looking back (mirrorView.ts draws on its back face)
    tube([0, -0.05, 0.008], [s * -0.04, -0.12, 0.045], 0.007, MAT.black, mirror, 6);
    tube([s * -0.04, -0.12, 0.045], [s * -0.101, -0.17, 0.05], 0.008, MAT.black, mirror, 6);
    tube([s * -0.101, -0.2, 0.05], [s * -0.101, -0.15, 0.05], 0.013, MAT.black, mirror, 8);
    d.add(mirror);
    mergeStatic(d);
    root.add(d);
  }

  /** A door from the inside: its bare painted skin in a frame of folded channel, the latch's box with its lever, the pull and the glass's catch. */
  function inside(d: THREE.Group, s: number, hinge: readonly number[], on: (piece: Panel, mat: THREE.Material) => THREE.Mesh, fit: (w: number, h: number, t: number, mat: THREE.Material, x: number, y: number, z: number, c?: number) => THREE.Mesh) {
    const D = TOR_DOOR;
    const [z0, z1] = [D.hinge - 0.02, D.rear + 0.02];
    const mid = (z0 + z1) / 2;
    const x = 0.782;
    on(flat([[z0, 0.63], [z1, 0.63], [z1, 1.235], [z0, 1.235]], (z, y) => [x + 0.014, y, z], [-1, 0, 0]), paint); // the skin's back, let in
    for (const [y, h] of [[0.65, 0.05], [1.105, 0.045], [1.205, 0.04]]) fit(y > 1.2 ? 0.014 : 0.03, h, z0 - z1, paint, y > 1.2 ? x - 0.003 : x, y, mid, 0.004);
    for (const z of [z0 - 0.022, z1 + 0.022]) fit(0.012, 0.58, 0.044, paint, x - 0.016, 0.93, z, 0.004);
    fit(0.03, 0.5, 0.03, paint, x + 0.004, 0.88, 0.02, 0.004);
    fit(0.014, 0.05, 0.052, paint, x - 0.0215, 1.193, z1 + 0.012, 0.003); // the gusset over the end of the door's turned edge, under the capping
    // The latch: a steel box screwed to the back edge, its black lever, and the bolt that goes into the pillar.
    fit(0.03, 0.12, 0.13, MAT.chassis, x - 0.02, 0.965, z1 + 0.075, 0.004);
    fit(0.012, 0.022, 0.1, MAT.black, x - 0.044, 0.95, z1 + 0.15, 0.004).rotation.x = 0.2;
    fit(0.014, 0.024, 0.024, MAT.black, x - 0.036, 0.962, z1 + 0.105, 0.003);
    if (passing) return;
    // The pull: a black bar on two feet under the capping. The strap that stops the door, and the catch that locks the sliding glass.
    for (const z of [-0.27, -0.09]) fit(0.07, 0.02, 0.022, mats.inner, x - 0.015, 1.155, z, 0.004);
    fit(0.018, 0.026, 0.23, mats.inner, x - 0.052, 1.155, -0.18, 0.007);
    tube([s * (x - 0.012) - hinge[0], 1.02, z0 + 0.012 - hinge[2]], [s * (x + 0.012) - hinge[0], 1.02, z0 - 0.11 - hinge[2]], 0.005, MAT.galv, d, 6);
    fit(0.024, 0.026, 0.06, paint, x + 0.006, 1.02, z0 - 0.115, 0.003); // the channel on the door it slides in
    // The grab handle you pull yourself in by, slanting across the capping at the front of it.
    for (const [out, w, y, z] of [[x - 0.031, 0.044, 1.155, z0 - 0.16], [cabX(1.28) - 0.032, 0.026, 1.28, z0 - 0.081]]) fit(w, 0.026, 0.026, mats.inner, out, y, z, 0.004); // both feet go out to the door, the lower one further
    fit(0.02, 0.2, 0.032, mats.inner, x - 0.058, 1.2225, z0 - 0.1175, 0.008).rotation.x = 0.56;
    fit(0.014, 0.046, 0.026, mats.inner, cabX(1.31) - 0.034, 1.304, -0.24, 0.004);
    fit(0.012, 0.016, 0.014, MAT.galv, cabX(1.31) - 0.043, 1.31, -0.24);
    heads([[0.93, z1 + 0.03], [1.0, z1 + 0.03], [0.93, z1 + 0.12], [1.0, z1 + 0.12]].map(([y, z]) => [x - 0.035, y, z]), [-1, 0, 0], 0.01, MAT.galv, { sides: [s], into: d, off: hinge });
    heads(row(6, (t) => [x - 0.015, 0.65, z0 - 0.06 - t * 0.7]), [-1, 0, 0], 0.009, paint, { sides: [s], into: d, off: hinge });
  }

  /** The cab behind the doors: its sides and corners in one sheet with a window round each corner, the sliding window between them, and the roof. */
  function cab() {
    const C = TOR_CAB;
    pair(P.cab, paint);
    pair(P.cornerGlass, MAT.glass);
    pair(P.cornerRubber, MAT.black);
    if (!passing) pair(P.cornerSeal, MAT.black);
    const B = C.back;
    const z = C.rear;
    box(1.55, 1.25 - TOR_TUB.floor + 0.05, 0.022, paint, 0, (1.25 + TOR_TUB.floor - 0.05) / 2, z + 0.016); // below the window, down into the tub
    box(1.06, 0.03, 0.014, paint, 0, 1.256, z + 0.016, root, 'cabBack'); // and up to the window's frame between the corners
    const outer: [number, number][] = [[-B.half, B.y0], [B.half, B.y0], [B.half, C.top], [-B.half, C.top]];
    const hole: [number, number][] = [[-B.glassHalf, B.glass0], [0, B.glass0], [B.glassHalf, B.glass0], [B.glassHalf, (B.glass0 + B.glass1) / 2], [B.glassHalf, B.glass1], [0, B.glass1], [-B.glassHalf, B.glass1], [-B.glassHalf, (B.glass0 + B.glass1) / 2]];
    put(all(round(outer, hole, (x, y) => [x, y, z - 0.004], () => [0, 0, -1]), reveal(ringAt(hole, (x, y) => [x, y, z - 0.004]), [0, 0, 0.03])), paint);
    for (const s of [-1, 1]) box(0.022, C.top - 1.25, 0.018, MAT.galv, s * (B.half + 0.002), (C.top + 1.25) / 2, z - 0.007, root, undefined, 0.004); // the galvanised frame it is bolted into
    box(B.half * 2, 0.02, 0.018, MAT.galv, 0, C.top - 0.018, z - 0.007);
    box(B.glassHalf * 2 + 0.01, 0.3, 0.004, MAT.glass, 0, (B.glass0 + B.glass1) / 2 + 0.0075, z + 0.008).scale.y = (B.glass1 - B.glass0 + 0.01) / 0.3;
    box(0.016, B.glass1 - B.glass0, 0.014, MAT.black, 0.02, (B.glass0 + B.glass1) / 2, z + 0.008);
    for (const [y, h] of [[B.glass0 + 0.003, 0.012], [B.glass1 - 0.003, 0.012]]) box(B.glassHalf * 2, h, 0.026, MAT.black, 0, y, z + 0.005);
    for (const s of [-1, 1]) box(0.012, B.glass1 - B.glass0, 0.02, MAT.black, s * (B.glassHalf - 0.0085), (B.glass0 + B.glass1) / 2, z + 0.008);
    heads([...row(6, (t) => [B.half + 0.002, 1.3 + t * 0.44, z - 0.016]), ...row(3, (t) => [0.08 + t * 0.36, 1.29, z - 0.004])], [0, 0, -1], 0.01, MAT.galv);
    heads([...row(6, (t) => [cabX(1.29 + t * 0.46), 1.29 + t * 0.46, -0.552])], [1, 0.05, 0], 0.01, paint);
    // The roof: a shallow dome in Limestone with a rolled gutter round its foot, and its lining.
    put(roofPanel(0, passing ? 3 : 6), MAT.roof, 'roof');
    put(cabRail(passing ? 3 : 6), paint);
    if (!passing) put(cabHeader(), paint);
    if (!passing) litFromWindows(put(roofPanel(0.014, 2), mats.lining));
    const R = TOR_ROOF;
    const [w, r] = [R.w / 2, 0.11];
    const edge = oblong(-w, R.z1, w, R.z0, r, passing ? 3 : 5);
    const lip = (d: number, y: number) => [...edge, edge[0]].map(([x, zz]): Point => { const c: [number, number] = [Math.max(-w + r, Math.min(w - r, x)), Math.max(R.z1 + r, Math.min(R.z0 - r, zz))]; const l = Math.hypot(x - c[0], zz - c[1]) || 1; return [x + ((x - c[0]) / l) * d, y, zz + ((zz - c[1]) / l) * d]; });
    const away = (p: Point): Point => [p[0], 0.2, (p[2] + 0.3) * 1.4];
    const foot = R.y - 0.022;
    put(all(sheet([lip(0.004, foot), lip(0.011, foot + 0.007), lip(0.012, R.y), lip(0.007, R.y + 0.006), lip(-0.004, R.y + 0.007)], away), sheet([lip(-0.05, foot), lip(0.004, foot)], () => [0, -1, 0])), MAT.roof);
  }

  /** The tub: its floor, the boxes over the wheels, the sides with their cappings and the hooks for a rope under them. */
  function tub() {
    const T = TOR_TUB;
    const [z0, z1] = [T.front + 0.004, TOR_END + 0.012];
    const [len, mid] = [z0 - z1, (z0 + z1) / 2];
    put(P.tub, paint);
    putPanel(root, mirrored(P.tubRight), paint);
    box(0.95, 0.02, len, paint, 0, T.floor - 0.01, mid);
    for (const x of [-0.36, -0.18, 0, 0.18, 0.36]) box(0.03, 0.006, len - 0.12, paint, x, T.floor + 0.002, mid, root, undefined, 0.002); // its ribs, for things to slide on
    for (const s of [-1, 1]) {
      box(T.side - T.boxIn + 0.02, 0.012, len, paint, (s * (T.side + 0.03 + T.boxIn + 0.01)) / 2, T.box - 0.006, mid); // the wheel box: its top, its inner face with a rolled edge between them
      box(0.012, T.box - T.floor + 0.04, len, paint, s * (T.boxIn + 0.0085), (T.box + T.floor - 0.04) / 2 - 0.004, mid);
      add(new THREE.CylinderGeometry(0.0095, 0.0095, len, 8).rotateX(Math.PI / 2), paint, root).position.set(s * (T.boxIn + 0.0065), T.box - 0.0065, mid);
      box(0.012, 0.5, len - 0.08, MAT.chassis, s * (T.boxIn + 0.027), 0.69, mid + 0.04); // dark on the wheel's side, stopping short of the crossmember
      box(0.34, 0.012, len, MAT.chassis, s * 0.64, T.box - 0.02, mid);
      box(0.34, 0.36, 0.012, MAT.chassis, s * 0.64, 0.77, z0 - 0.004); // and ahead of the wheel, against the cab's back
      // The capping: a galvanised rail from the door to the tail, standing on the side, and the pieces under the cab's foot.
      box(0.052, 0.04, D_BACK - TOR_END, MAT.galv, s * 0.781, 1.2345, (D_BACK + TOR_END) / 2, root, undefined, 0.005);
      box(0.052, 0.04, TOR_WING.rear - TOR_DOOR.hinge + 0.001, MAT.galv, s * 0.781, 1.232, (TOR_WING.rear + TOR_DOOR.hinge + 0.007) / 2);
      box(0.046, 0.007, 0.12, MAT.galv, s * 0.757, 1.2565, T.front - 0.075, root, undefined, 0.002); // the cab's foot: a flat bracket on the capping, and a long angle from it bolted up the cab's back
      box(0.262, 0.007, 0.036, MAT.galv, s * 0.65, 1.2585, T.front - 0.0205, root, undefined, 0.002);
      box(0.13, 0.036, 0.008, MAT.galv, s * 0.58, 1.279, T.front - 0.0065, root, undefined, 0.002);
      for (const z of [-0.855, -1.222, -1.6]) { // the hooks: a loop of rod with its ends in the side
        const x = TOR_SIDE.in;
        const loop: [number, number, number][] = [[x - 0.004, 1.204, z + 0.02], [x + 0.014, 1.204, z + 0.02], [x + 0.014, 1.186, z + 0.012], [x + 0.014, 1.186, z - 0.012], [x + 0.014, 1.204, z - 0.02], [x - 0.004, 1.204, z - 0.02]];
        for (let i = 0; i + 1 < loop.length; i++) tube([s * loop[i][0], loop[i][1], loop[i][2]], [s * loop[i + 1][0], loop[i + 1][1], loop[i + 1][2]], 0.0035, paint, root, passing ? 4 : 6);
      }
    }
    const clear = ([, , z]: readonly number[]) => Math.abs(z - TOR_FILLER.z) > 0.08; // none under the filler's plate
    const under = row(15, (t) => [TOR_SIDE.in, 1.203, -0.58 - t * 1.2]);
    heads(under, [1, 0, 0], 0.009, paint, { sides: [1] });
    heads(under.filter(clear), [1, 0, 0], 0.009, paint, { sides: [-1] });
    pair(flat([[0.75, 0.955], [TOR_SIDE.x, 0.955], ...SHOULDER, [TOR_SIDE.in, 1.216], [0.75, 1.216]], (x, y) => [x, y, T.front - 0.034], [0, 0, -1]), paint); // the tub's front corner, closed in behind the filler
    heads(row(13, (t) => [TOR_SIDE.x, 0.985, -0.66 - t * 1.0]), [1, 0, 0], 0.007, paint);
    heads([[0.757, 1.26, T.front - 0.05], [0.757, 1.26, T.front - 0.115]], [0, 1, 0], 0.012, MAT.galv); // the brackets' bolts
    // The filler, let in to the offside behind the door: a galvanised surround bent to the shoulder, the dish in it, and its cap leaning out with a ring round it
    // and the bar you turn it by.
    const { z: fz, half: fh, y0, y: fy } = TOR_FILLER;
    const deep = 0.784; // the dish's back
    const [w0, w1, r] = [y0 + 0.016, 1.2, 0.03];
    const halfAt = (y: number) => 0.02 + Math.sqrt(Math.max(0, r * r - Math.max(0, w0 + r - y, y - w1 + r) ** 2)); // half the dish's width, its corners round
    const ys = [0, 0.004, 0.012, 0.03, ...(passing ? [0.055] : [0.042, 0.054, 0.066, 0.078]), 0.099, 0.117, 0.125, 0.129].map((d) => w0 + d);
    const skin = (z: number, y: number): Point => [sideX(y) + 0.004, y, z];
    const out = (): Point => [1, 0.3, 0];
    const edge = fh + 0.009;
    const across = (from: number, to: number) => sheet([from, (from + to) / 2, to].map((y) => [skin(fz - edge, y), skin(fz + edge, y)]), out);
    const beside = (d: number) => sheet(ys.map((y) => [skin(fz + d * edge, y), skin(fz + d * halfAt(y), y)]), out);
    const lip = [...ys.map((y) => skin(fz + halfAt(y), y)), ...[...ys].reverse().map((y) => skin(fz - halfAt(y), y)), skin(fz + halfAt(w0), w0)];
    const back = [...ys.map((y): [number, number] => [fz + halfAt(y), y]), ...[...ys].reverse().map((y): [number, number] => [fz - halfAt(y), y])];
    putPanel(root, mirrored(all(across(y0 - 0.01, w0), across(ys[ys.length - 1], 1.217), beside(1), beside(-1), sheet([lip, lip.map((p): Point => [deep, p[1], p[2]])], (p) => [0, fy - p[1], fz - p[2]]), flat(back, (z, y) => [deep, y, z], [1, 0, 0]))), MAT.galv);
    const cap = new THREE.Group(); // out of it is +y
    cap.position.set(-deep, fy - 0.004, fz);
    cap.rotation.z = Math.PI / 2 - 0.3;
    root.add(cap);
    const n = passing ? 10 : 22;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, n, 1, true), MAT.galv, cap);
    add(new THREE.CylinderGeometry(0.036, 0.04, 0.02, n), MAT.galv, cap).position.y = 0.019;
    if (!passing) add(new THREE.TorusGeometry(0.0395, 0.003, 5, n).rotateX(Math.PI / 2), MAT.chassis, cap).position.y = 0.012;
    box(0.012, 0.016, 0.06, MAT.chassis, 0, 0.034, 0, cap, undefined, 0.004);
    heads([[y0 + 0.004, fz - 0.05], [y0 + 0.004, fz + 0.05], [1.2, fz - 0.06], [1.2, fz + 0.06]].map(([y, z]) => [sideX(y) + 0.004, y, z]), [1, 0.1, 0], 0.009, MAT.galv, { sides: [-1] });
  }

  /** The tail: a corner panel each side of the tailgate with its galvanised angles, the lamps and the plate, the crossmember, the handles and the flaps. */
  function tail() {
    const L = TOR_LAMPS;
    const z = TOR_END;
    const inX = TOR_TUB.gateHalf;
    const face: (readonly [number, number])[] = [[inX, 0.655], [TOR_SIDE.x, 0.625], [TOR_SIDE.x, TOR_SIDE.turn], ...SHOULDER, [TOR_SIDE.in, SIDE_TOP], [inX, SIDE_TOP]];
    pair(all(flat(face, (x, y) => [x, y, z], [0, 0, -1]), flat([[0.655, z], [SIDE_TOP, z], [SIDE_TOP, z + 0.04], [0.655, z + 0.04]], (y, zz) => [inX, y, zz], [-1, 0, 0]), flat(face, (x, y) => [x - (x > 0.6 ? 0.012 : 0), y, z + 0.012], [0, 0, 1])), paint);
    pair(flat([[inX, 0.6088], [0.68, 0.6088], [0.68, 0.645], [inX, 0.67]], (x, y) => [x, y, z + 0.0185], [0, 0, -1]), paint); // and down on to the crossmember behind its sloping foot
    // The angles down its corners, over both sheets, and the caps along its top.
    const ys = [0.622, 0.9, ...SHOULDER.map(([, y]) => y), 1.212];
    const proud = 0.0025;
    pair(all(sheet(ys.map((y) => [z - proud, z + 0.034].map((q): Point => [sideX(y) + proud, y, q])), () => [1, 0, 0]), sheet(ys.map((y) => [0, 0.034].map((q): Point => [sideX(y) + proud - q, y, z - proud])), () => [0, 0, -1]),
      fold(ys.map((y): Point => [sideX(y) + proud, y, z + 0.034]), [-0.006, 0, 0], [0.8, 0.9, 0]), fold(ys.map((y): Point => [sideX(y) + proud - 0.034, y, z - proud]), [0, 0, 0.006], [0.9, 0.9, z])), MAT.galv);
    heads([0.66, 0.76, 0.86, 0.96, 1.06, 1.2].flatMap((y) => [[sideX(y) - 0.016, y, z - proud]]), [0, 0, -1], 0.01, MAT.galv);
    heads([0.66, 0.76, 0.86, 0.96, 1.06, 1.2].map((y) => [sideX(y) + proud, y, z + 0.018]), [1, 0, 0], 0.01, MAT.galv);
    for (const s of [-1, 1]) {
      box(0.348, 0.044, 0.05, MAT.galv, s * 0.633, 1.2275, z + 0.02, root, undefined, 0.004);
      // The plate the tailgate's pin goes through, the pin on its short chain, and the hook beside it.
      box(0.075, 0.1, 0.008, MAT.galv, s * 0.505, 1.151, z - 0.003);
      box(0.018, 0.034, 0.03, MAT.galv, s * 0.476, 1.152, z - 0.018, root, undefined, 0.003);
      tube([s * 0.45, 1.152, z - 0.024], [s * 0.5, 1.152, z - 0.024], 0.005, MAT.galv, root, 6);
      if (!passing) add(new THREE.TorusGeometry(0.012, 0.003, 5, 10), MAT.galv, root).position.set(s * 0.508, 1.142, z - 0.024);
      if (!passing) add(new THREE.TorusGeometry(0.014, 0.0035, 5, 10, 4.4), MAT.galv, root).position.set(s * 0.715, 1.185, z - 0.003);
      lamp(s * L.rearIndicator[0], L.rearIndicator[1], L.rearIndicator[2], z - 0.002, -1, mats.amber);
      lamp(s * L.tail[0], L.tail[1], L.tail[2], z - 0.002, -1, mats.tail);
      const spot = add(turned([[L.reflector[2] * 1.15, 0], [L.reflector[2] * 1.15, 0.006], [L.reflector[2], 0.009], [0, 0.009]], 14), MAT.red, root); // a round reflector, low down
      spot.position.set(s * L.reflector[0], L.reflector[1], z + 0.001);
      spot.rotation.y = Math.PI;
      // The handle you lift it by, on the crossmember, and the mud flap hung behind the wheel.
      const bar: [number, number, number][] = [[0.425, 0.604, z + 0.045], [0.445, 0.63, z - 0.034], [0.6, 0.63, z - 0.034], [0.62, 0.604, z + 0.045]];
      for (const x of [0.425, 0.62]) box(0.036, 0.01, 0.046, MAT.black, s * x, 0.612, z + 0.05, root, undefined, 0.003); // its flat ends, bolted down
      for (let i = 0; i < 3; i++) tube([s * bar[i][0], bar[i][1], bar[i][2]], [s * bar[i + 1][0], bar[i + 1][1], bar[i + 1][2]], 0.0105, MAT.black, root, 8);
      const flap = box(0.3, 0.4, 0.014, MAT.black, s * 0.61, 0.385, z + 0.045, root, undefined, 0.004);
      flap.rotation.x = 0.06;
      badge(root, { x: s * 0.61, y: 0.32, z: z + 0.0325, facing: -1, w: 0.16, h: 0.065, px: 600 }).rotation.set(0.06, Math.PI, 0);
      box(0.32, 0.03, 0.03, MAT.chassis, s * 0.61, 0.585, z + 0.05);
    }
    lamp(L.reverse[0], L.reverse[1], L.reverse[2], z - 0.001, -1, mats.reverse); // the reversing lamp, on the nearside
    // The number plate on the nearside panel, a square one in two lines on a black backing, its lamp over it; the maker's oval opposite it.
    const [px, py] = [0.612, 0.865];
    box(0.293, 0.211, 0.006, MAT.chassis, px, py, z - 0.003);
    const rear = numberPlate(reg, { plain: passing, end: 'rear', shape: 'square' });
    rear.position.set(px, py, z - 0.0085);
    rear.rotation.y = Math.PI;
    root.add(rear);
    box(0.08, 0.026, 0.034, MAT.black, px, py + 0.121, z - 0.014, root, undefined, 0.006);
    badge(root, { x: -0.632, y: 1.045, z: z - 0.0012, facing: -1, w: 0.15, h: 0.088, twoLines: true });
    // The crossmember under it all with its row of brackets, and the towing jaw out of its middle.
    box(1.36, 0.115, 0.07, MAT.chassis, 0, 0.552, z + 0.055, root, undefined, 0.006);
    box(TOR_TUB.gateHalf * 2, 0.084, 0.012, paint, 0, 0.646, z + 0.032); // the tub's sill, down on to it under the tailgate
    for (const x of [-0.66, -0.3, 0.3, 0.66]) box(0.05, 0.075, 0.008, MAT.galv, x, 0.64, z + 0.0165);
    const H = TOR_HITCH;
    box(0.13, 0.13, 0.014, MAT.black, H.x, H.y, z + 0.013, root, undefined, 0.003);
    for (const dy of [-0.034, 0.034]) box(0.078, 0.014, 0.127, MAT.black, H.x, H.y + dy, H.z - 0.001, root, undefined, 0.004);
    add(new THREE.CylinderGeometry(0.039, 0.039, 0.014, 14), MAT.black, root).position.set(H.x, H.y - 0.034, H.z - 0.0275);
    add(new THREE.CylinderGeometry(0.039, 0.039, 0.014, 14), MAT.black, root).position.set(H.x, H.y + 0.034, H.z - 0.0275);
    tube([H.x, H.y + 0.066, H.z - 0.01], [H.x, H.y - 0.06, H.z - 0.01], 0.01, MAT.galv, root, 8); // the pin a trailer's ring drops over
    if (!passing) add(new THREE.TorusGeometry(0.015, 0.0035, 5, 12), MAT.galv, root).position.set(H.x, H.y + 0.079, H.z - 0.01);
    heads([[0.05, H.y - 0.05, z + 0.006], [0.05, H.y + 0.05, z + 0.006]], [0, 0, -1], 0.018, MAT.galv, { kind: 'hex' });
  }

  /** The tailgate: hinged along the tub floor's back edge, so it drops flat behind (T), held by its chains. Its own coordinates run up from the hinge. */
  function tailgate() {
    const G = TOR_GATE;
    const gate = new THREE.Group();
    gate.name = 'tailgate';
    gate.userData.keep = true;
    gate.position.set(0, G.hingeY, TOR_END);
    gate.userData.mudRest = [0, G.hingeY, TOR_END];
    const [w, h] = [G.half * 2, G.height];
    const fit = (a: number, b: number, c: number, mat: THREE.Material, x: number, y: number, z: number, cut = 0) => box(a, b, c, mat, x, y, z, gate, undefined, cut);
    fit(w, h - 0.036, 0.008, paint, 0, h / 2 - 0.012, 0.006); // the skin, let in to its frame
    fit(w, 0.03, 0.022, paint, 0, 0.016, 0, 0.004);
    fit(w, 0.036, 0.022, paint, 0, h - 0.047, 0, 0.004);
    for (const x of [-G.half + 0.016, 0, G.half - 0.016]) fit(x ? 0.032 : 0.05, h - 0.06, x ? 0.022 : 0.026, paint, x, h / 2 - 0.015, 0, x ? 0.004 : 0.007);
    if (!passing) for (const x of [-0.31, 0, 0.31]) for (const [y, z, c] of [[h - 0.088, -0.004, 0.02], [h - 0.1, -0.02, 0.008]]) fit(0.034, c === 0.02 ? 0.03 : 0.026, c === 0.02 ? 0.028 : 0.006, paint, x, y, z); // the three hooks for a sheet's rope
    for (const s of [-1, 1]) fit(0.13, 0.05, 0.02, paint, s * (G.half - 0.08), 0.062, -0.0045, 0.005).rotation.z = s * 0.75; // the pressing's cut corners
    fit(w, 0.036, 0.036, MAT.galv, 0, h - 0.018, 0.006, 0.005); // the rail along its top
    for (const s of [-1, 1]) {
      fit(0.03, 0.34, 0.012, MAT.galv, s * 0.425, 0.155, -0.015, 0.003); // the hinge's strap up its face
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.036, 10).rotateZ(Math.PI / 2), MAT.galv, gate).position.set(s * 0.425, -0.012, -0.015);
      fit(0.04, 0.05, 0.012, MAT.galv, s * (G.half - 0.01), G.pinY + 0.032 - G.hingeY, -0.014, 0.003); // where the pin goes through
    }
    // Inside it: a plain sheet with four ribs pressed along it, which things slide out over.
    fit(w - 0.02, h - 0.05, 0.009, paint, 0, (h - 0.03) / 2, 0.012);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) fit(0.034, h - 0.13, 0.01, paint, x, h / 2 - 0.015, 0.0175, 0.004);
    if (!passing) for (const s of [-1, 1]) for (const y of [0.05, 0.12, 0.19, 0.26]) gate.add(Object.assign(boltsMesh([[s * 0.425, y, -0.021]], [0, 0, -1], MAT.galv, { size: 0.012, kind: 'rivet', washer: false }), { name: '' }));
    mergeStatic(gate);
    root.add(gate);
    for (const s of [-1, 1]) {
      box(0.05, 0.05, 0.03, MAT.galv, s * 0.39, G.hingeY - 0.03, TOR_END + 0.012, root, undefined, 0.004); // its hinge on the crossmember
      // Its chain: from a pin on the corner panel to the gate's corner, aimed and stretched by poseTorTailgate as the gate swings, its links true when it is down.
      const chain = new THREE.Group();
      chain.name = s > 0 ? 'gateChainLeft' : 'gateChainRight';
      chain.userData.keep = true;
      chain.position.set(s * G.chainX, G.pinY, TOR_END + 0.03);
      if (passing) add(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.5), MAT.galv, chain);
      else add(chainLinks(), MAT.galv, chain);
      root.add(chain);
      tube([s * 0.412, G.pinY, TOR_END + 0.03], [s * 0.468, G.pinY, TOR_END + 0.03], 0.005, MAT.galv, root, 6); // the pin it hangs on
    }
  }
}
const D_BACK = TOR_DOOR.rear - 0.003;

/** A chain a metre long along z as it is scaled to `down` metres: oval links, every other one turned a quarter round. Not the kit's `linkChainGeometry`, as
 * its links are for a chain that hangs still: these are few-sided, and are true to shape only once the gate's pose has scaled them. */
function chainLinks(): THREE.BufferGeometry {
  return cached('torGateChain', () => {
    const down = Math.hypot(TOR_GATE.height, TOR_GATE.pinY - TOR_GATE.hingeY - 0.03);
    const n = 20;
    const pitch = 1 / n;
    return mergeTrim(Array.from({ length: n }, (_, i) => new THREE.TorusGeometry(0.0125, 0.0028, 3, 8).scale(0.72, 1, 1).rotateX(Math.PI / 2).rotateZ(i % 2 ? Math.PI / 2 : 0).scale(1, 1, ((pitch * down) / 0.025) * 1.32 / down).translate(0, 0, (i + 0.5) * pitch)));
  });
}


