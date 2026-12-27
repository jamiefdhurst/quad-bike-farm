import { cabMats } from './detail/parts.ts';
import * as THREE from 'three';
import { MAT, add, badge, fitText, label, plate, tube, tyre, passingTyre, cached } from './cabModel.ts';
import {
  CRAG_CABIN, CRAG_LAMPS, DEF_ARCH, DEF_BACK_DOOR, DEF_DOOR, DEF_END, DEF_FRONT, DEF_PLATE, DEF_SCREEN, DEF_SCREEN_TOP_Z, DEF_SPARE, DEF_WHEELBASE, defScreenZ,
} from './cragBody.ts';
import { BONNET_SURFACE, CRAG_SURFACE, cragPanels } from './cragPanels.ts';
import { mergeUpholstery } from './detail/carSeats.ts';
import { boxUv, buildDoorCard } from './detail/doorCards.ts';
import { buildWiper } from './detail/fittings.ts';
import { fluteLens } from './detail/lamps.ts';
import { bevelBox, mergeTrim, paddedSlab } from './detail/moulded.ts';
import { buildBonnet } from './engineBay.ts';
import { partMark } from './partMarks.ts';
import { mergeStatic } from './quadGeometry.ts';
import { layOn, litFromWindows, putPair, putPanel } from './skinFit.ts';
import { mirrored } from './skinPanels.ts';
import type { Panel } from './skinPanels.ts';
import { addRainGlassBetween, markWiper } from './wiperModel.ts';
import { boltsMesh } from '../world/kits/fixings.ts';

// The outside of the Crag (#2329): the panels of cragPanels.ts and what is bolted to them. A 90 station wagon: a black slatted grille between two black lamp
// panels, wide arches, a one-piece screen over two vents, doors on outside hinges, a white roof, and the spare on the back door. The inside is cragModel.ts's.
// A Crag that isn't the farm's (`passing`) leaves out the rivets and the bolts, and one that only goes by what is on the door cards too.

/** The model's own materials, made where it is built. */
export interface CragMats {
  paint: THREE.MeshStandardMaterial;
  lens: THREE.MeshStandardMaterial;
  tail: THREE.Material;
  amber: THREE.Material;
  reverse: THREE.Material;
  side: THREE.Material;
  fog: THREE.Material;
  card: THREE.Material;
  /** The small black parts inside. */
  inner: THREE.Material;
  lining: THREE.Material;
  tint: THREE.Material;
}

const ON = CRAG_SURFACE;
const lie = layOn(ON);
const LAMP_Z = DEF_FRONT.wingFace + 0.005; // the black lamp panels' face

/** A shape turned about z, from points of [radius, how far out]. */
const turned = (pts: readonly (readonly [number, number])[], steps = 20) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), steps).rotateX(Math.PI / 2);
/** A small round lamp's lens, ringed as a pressed one is. */
const LENS = [[1, 0], [1, 0.3], [0.88, 0.46], [0.62, 0.55], [0.57, 0.48], [0.3, 0.6], [0, 0.62]] as const;

/** How the steel wheel is shaped, from its outer lip in over the dish to the hub, and its back: [radius, how far out from the tyre's middle]. */
const DISH = [[0.226, 0.088], [0.217, 0.104], [0.212, 0.108], [0.203, 0.106], [0.197, 0.098], [0.193, 0.05], [0.187, 0.036], [0.178, 0.034], [0.165, 0.043], [0.135, 0.052], [0.12, 0.05], [0.106, 0.052],
  [0.097, 0.064], [0.054, 0.067]] as const;
const BACK = [[0, -0.03], [0.19, -0.03], [0.196, -0.09], [0.205, -0.107], [0.226, -0.088]] as const;

/** A small hard part's box: its edges cut back where they are big enough to catch the light, square where they are not. */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string): THREE.Mesh {
  const m = add(r < 0.0035 ? new THREE.BoxGeometry(w, h, d) : bevelBox(w, h, d, r * 0.7), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** The steel wheel's parts in one piece for each colour, facing +z. */
const wheelParts = (key: string, parts: () => THREE.BufferGeometry[]) => cached(`cragWheel${key}`, () => mergeTrim(parts()));
const ringOf = (n: number, r: number) => Array.from({ length: n }, (_, i) => ({ a: (i / n) * Math.PI * 2, x: Math.cos((i / n) * Math.PI * 2) * r, y: Math.sin((i / n) * Math.PI * 2) * r }));

/** A pressed steel wheel with a deep dish, five nuts and a black hub, facing +z, on `parent`. */
export function addSteelWheel(parent: THREE.Object3D, rim: THREE.Material, place: THREE.Matrix4, steps = 28): void {
  const put = (g: THREE.BufferGeometry, mat: THREE.Material) => add(g, mat, parent).applyMatrix4(place);
  put(wheelParts(`Dish${steps}`, () => [turned(DISH, steps)]), rim);
  put(wheelParts('Black', () => [
    turned(BACK, 14),
    turned([[0.056, 0.06], [0.056, 0.098], [0.05, 0.108], [0.03, 0.112], [0, 0.112]], 14), // the hub, standing through the middle
    ...ringOf(8, 1).map(({ a }) => new THREE.CircleGeometry(1, 8, Math.PI / 8).scale(0.0085, 0.025, 1).rotateY(0.6).translate(0.1715, 0, 0.0402).rotateZ(a)), // the slots round the dish's edge
  ]), MAT.chassis);
  put(wheelParts('Nuts', () => ringOf(5, 0.0825).map(({ x, y }) => new THREE.CylinderGeometry(0.0125, 0.0135, 0.026, 6).rotateX(Math.PI / 2).translate(x, y, 0.075))), MAT.galv);
}

/** The spare's tyre, facing +z, without the side that lies against the door. */
function spareTyre(passing: boolean | 'visits'): THREE.BufferGeometry {
  const g = (passing ? cached('tyrePassing', passingTyre) : cached('tyre', tyre)).clone().rotateY(-Math.PI / 2).toNonIndexed();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const seen = Array.from({ length: p.count / 3 }, (_, i) => i * 3).filter((i) => !(p.getZ(i) < -0.05 && p.getZ(i + 1) < -0.05 && p.getZ(i + 2) < -0.05 && n.getZ(i) < -0.5));
  const wall = new THREE.RingGeometry(0.2, 0.355, 24, 1).rotateY(Math.PI).translate(0, 0, -0.092).toNonIndexed(); // a plain side in its place, for whoever looks out through the back window
  const cut = new THREE.BufferGeometry();
  for (const [name, from] of [['position', p], ['normal', n]] as const) {
    cut.setAttribute(name, new THREE.Float32BufferAttribute([...seen.flatMap((i) => [i, i + 1, i + 2].flatMap((k) => [from.getX(k), from.getY(k), from.getZ(k)])), ...wall.getAttribute(name).array], 3));
  }
  return cut;
}

/** Adds the outside to `root`. `reg` is the number plates' text. */
export function addCragOutside(root: THREE.Group, mats: CragMats, { reg, passing = false }: { reg: string; passing?: boolean | 'visits' }): void {
  const P = cragPanels();
  const { paint } = mats;
  const put = (piece: Panel, mat: THREE.Material, name?: string) => putPanel(root, piece, mat, name);
  const pair = (piece: Panel, mat: THREE.Material, name?: string) => putPair(root, piece, mat, name);
  /** Bolt or rivet heads lying on the skin at points on the left side, and on the right's. */
  const heads = (pts: readonly (readonly number[])[], size: number, kind: string, mat: THREE.Material, sides: readonly number[] = [1, -1], into: THREE.Object3D = root, off: readonly number[] = [0, 0, 0]) => {
    if (passing || !pts.length) return;
    const all = sides.flatMap((s) => pts.map((p) => ({ p: [s * p[0], p[1], p[2]], n: ON.normal([p[0], p[1], p[2]]), s })));
    const m = boltsMesh(all.map(({ p }) => p.map((v, i) => v - off[i])), all.map(({ n, s }) => [s * n[0], n[1], n[2]]), mat, { size, kind, washer: false });
    m.name = '';
    into.add(m);
  };
  const row = (n: number, at: (t: number) => readonly number[]) => Array.from({ length: n }, (_, i) => at(i / (n - 1)));
  const sidePoint = (y: number, z: number) => [ON.side(y, z), y, z];

  /** An upright sheet `thick` thick at `x`, from `y0` up to just inside the wing's top all along. */
  const innerWall = (x: number, thick: number, y0: number, [z0, z1]: readonly [number, number], mat: THREE.Material) => {
    const top = Array.from({ length: 6 }, (_, i) => z0 + ((z1 - z0) * i) / 5).map((z) => new THREE.Vector2(z, ON.top(x, z) - 0.003));
    const sheet = new THREE.Shape([new THREE.Vector2(z1, y0), ...top.reverse(), new THREE.Vector2(z0, y0)]);
    add(new THREE.ExtrudeGeometry(sheet, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(-Math.PI / 2), mat, root).position.x = x;
  };

  /** A small round lamp on a face looking along `dir` (+1 ahead, -1 behind): a black base and the ringed lens. */
  const lamp = ([x, y, r]: readonly number[], z: number, dir: number, mat: THREE.Material) => {
    const base = add(turned([[r * 1.12, -0.028], [r * 1.12, 0.008], [r * 1.02, 0.013], [r * 0.9, 0.013]], 14), MAT.black, root);
    const lens = add(turned(LENS.map(([a, h]) => [a * r, 0.01 + h * r * 0.75]), 14), mat, root);
    for (const o of [base, lens]) {
      o.position.set(x, y, z);
      if (dir < 0) o.rotation.y = Math.PI;
    }
  };

  front();
  bonnet();
  screen();
  sides();
  for (const s of [-1, 1]) door(s);
  top();
  back();
  backDoor();

  function front() {
    pair(P.wing, paint, 'wingTop'); // each wing in one piece, its flat top where a mug stands
    pair(P.flares, MAT.black);
    pair(P.liners, MAT.chassis);
    pair(P.lampPanel, MAT.black);
    pair(P.wingVent, MAT.black);
    put(P.apron, paint);
    for (const s of [-1, 1]) {
      innerWall(s * 0.418, 0.012, 0.63, [0.59, 1.67], paint); // the wing's inner wall beside the engine, up to the wing's top, and black on the wheel's side
      innerWall(s * 0.4285, 0.009, 0.5, [0.6, 1.66], MAT.chassis);
      add(new THREE.CircleGeometry(DEF_ARCH.r - 0.01, 28, -0.12, Math.PI + 0.24).rotateY((s * Math.PI) / 2), MAT.chassis, root).position.set(s * 0.565, DEF_ARCH.y, -DEF_WHEELBASE / 2); // the back of the hole over a rear wheel
      for (let i = 0; i < 6; i++) lie(rbox(0.105 + i * 0.004, 0.006, 0.006, 0.001, MAT.chassis, 0, 0, 0, root), [s * ON.side(0.892 + i * 0.021, 0.662), 0.892 + i * 0.021, 0.662], 0.006); // the vent's bars
      lie(rbox(0.056, 0.022, 0.016, 0.005, mats.amber, 0, 0, 0, root), [s * ON.side(0.988, 1.379), 0.988, 1.379], 0.007); // the indicator's repeater
      // The lamps: the headlamp in its bright ring, the orange indicator above and outboard of it, the sidelamp below, three slots between them.
      const [hx, hy, hr] = CRAG_LAMPS.head;
      add(turned([[hr + 0.02, 0], [hr + 0.02, 0.004], [hr + 0.012, 0.006]], 32), MAT.chassis, root).position.set(s * hx, hy, LAMP_Z);
      const rim = add(turned([[hr + 0.012, 0], [hr + 0.012, 0.012], [hr + 0.007, 0.019], [hr, 0.02], [hr - 0.004, 0.014]], 26), MAT.galv, root);
      rim.position.set(s * hx, hy, LAMP_Z);
      if (s > 0) rim.name = 'headlampRim'; // the nearside one, off for new bulbs by hand (#1468)
      const glass = fluteLens(turned([[hr, -0.002], [hr, 0.012], [hr * 0.92, 0.02], [hr * 0.7, 0.028], [hr * 0.4, 0.033], [0, 0.035]], 28), mats.lens, 'round');
      add(glass, mats.lens, root).position.set(s * hx, hy, LAMP_Z);
      lamp([s * CRAG_LAMPS.indicator[0], CRAG_LAMPS.indicator[1], CRAG_LAMPS.indicator[2]], LAMP_Z, 1, mats.amber);
      lamp([s * CRAG_LAMPS.side[0], CRAG_LAMPS.side[1], CRAG_LAMPS.side[2]], LAMP_Z, 1, mats.side);
      for (const y of [0.871, 0.889, 0.907]) rbox(0.046, 0.008, 0.006, 0.002, MAT.chassis, s * 0.688, y, LAMP_Z + 0.002, root);
    }
    // The grille: a black frame of slats leaning back, with thin uprights through them, over the dark in front of the radiator; the maker's oval on it.
    const gz = DEF_FRONT.panel;
    rbox(0.8, 0.42, 0.012, 0.002, MAT.chassis, 0, 0.86, 1.698, root);
    for (const x of [-0.379, 0.379]) rbox(0.016, 0.326, 0.05, 0.004, MAT.black, x, 0.852, gz, root);
    for (const y of [0.695, 1.009]) rbox(0.774, 0.014, 0.05, 0.004, MAT.black, 0, y, gz, root);
    for (let i = 0; i < 8; i++) rbox(0.75, 0.006, 0.04, 0.002, MAT.black, 0, 0.729 + i * 0.035, gz + 0.004, root).rotation.x = 0.42;
    for (const x of [-0.25, -0.125, 0, 0.125, 0.25]) rbox(0.004, 0.31, 0.03, 0.001, MAT.black, x, 0.852, gz - 0.008, root);
    badge(root, { x: 0.29, y: 0.765, z: gz + 0.0275, facing: 1, w: 0.085 });
    rbox(0.79, 0.052, 0.012, 0.004, paint, 0, 1.045, 1.7075, root); // the strip over the grille, with the maker's name
    const name = label(0.17, 0.032, 1000, (g, W, H) => {
      g.fillStyle = '#d4d7da';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#16171a';
      g.fillRect(H * 0.08, H * 0.08, W - H * 0.16, H * 0.84);
      g.fillStyle = '#d4d7da';
      fitText(g, 'MOORLAND', W / 2, H / 2 + H * 0.04, H * 0.7, W * 0.86);
    }, root);
    name.position.set(0, 1.043, 1.7145);
    partMark(root, 'horn', 0.24, 0.76, gz - 0.08); // the horn behind the grille on the left, for new bulbs, blades and horn by hand (#1468)
    // The bumper: folded channel with its ends turned back, two bolts through its top each side, and the number plate on its face.
    const bend = Array.from({ length: 9 }, (_, i) => [0.8 + 0.088 * Math.sin((i / 8) * Math.PI / 2), DEF_FRONT.bumper - 0.075 * (1 - Math.cos((i / 8) * Math.PI / 2))]).concat([[0.888, DEF_FRONT.bumper - 0.1]]);
    const plan = new THREE.Shape([...bend, ...[...bend].reverse().map(([x, z]) => [-x, z])].map(([x, z]) => new THREE.Vector2(x, z)));
    add(new THREE.ExtrudeGeometry(plan, { depth: 0.11, bevelEnabled: true, bevelSize: 0.004, bevelOffset: -0.004, bevelThickness: 0.004, bevelSegments: 2 }).rotateX(Math.PI / 2), MAT.black, root).position.y = 0.608;
    for (const s of [-1, 1]) rbox(0.06, 0.1, 0.12, 0.004, MAT.chassis, s * 0.43, 0.553, 1.69, root); // its mounts to the rails
    if (!passing) root.add(Object.assign(boltsMesh([-0.46, -0.4, 0.4, 0.46].map((x) => [x, 0.612, 1.765]), [0, 1, 0], MAT.galv, { size: 0.02, kind: 'hex', washer: false }), { name: '' }));
    rbox(0.53, 0.14, 0.008, 0.003, MAT.chassis, 0, 0.578, DEF_FRONT.bumper + 0.003, root);
    plate(reg, '#ece9de', root, { x: 0, y: 0.578, z: DEF_FRONT.bumper + 0.0078, facing: 1 });
  }

  function bonnet() {
    // A flat lid in one skin, hinged at the screen and held down at the front by two catches (engineBay.ts, #920).
    const lid = [0.6, 1.722].map((z) => ({ z, w: 0.86, y0: 1.062, y1: 1.102 }));
    buildBonnet(root, 'crag', {
      stations: lid, paint, under: (z) => BONNET_SURFACE.top(0.3, z) - 0.013,
      skin: (on) => {
        putPanel(on, P.bonnetInner, paint);
        putPanel(on, P.bonnetShut, MAT.chassis); // (the dark under its edge lifts with it)
        return putPanel(on, P.bonnet, paint);
      },
    });
  }

  function screen() {
    put(P.screenFrame, paint);
    pair(P.vents, paint);
    pair(P.pillar, paint);
    put(P.screenGlass, MAT.glass);
    put(P.screenRubber, MAT.black);
    rbox(1.5, 0.6, 0.02, 0.004, paint, 0, 0.8, 0.544, root); // the bulkhead under it, behind the engine
    const group = new THREE.Group(); // in the glass's own frame: up it is y, out of it z
    group.position.set(0, DEF_SCREEN.baseY, DEF_SCREEN.baseZ);
    group.rotation.x = -DEF_SCREEN.rake;
    root.add(group);
    for (const [x, y] of [[-0.415, 0.009], [0.163, 0.012]]) { // both sweep the same way, from the passenger's side up and over
      const wiper = buildWiper({ len: 0.42, mats: { arm: MAT.black } });
      wiper.position.set(x, y, 0.004);
      wiper.rotation.z = 0.17;
      group.add(markWiper(wiper, 1.92));
    }
    const foot = 1.4;
    const head = 1.746;
    addRainGlassBetween(root, { foot: [defScreenZ(foot) - 0.004, foot], top: [defScreenZ(head) - 0.004, head], halfFoot: 0.7, halfTop: 0.65 });
    for (const s of [-1, 1]) { // the brackets the screen folds on, at its feet, and the vents' hinges
      lie(rbox(0.026, 0.1, 0.018, 0.005, MAT.black, 0, 0, 0, root), [s * 0.722, 1.345, defScreenZ(1.345)], 0.008);
      for (const x of [0.16, 0.54]) lie(rbox(0.05, 0.014, 0.012, 0.004, MAT.black, 0, 0, 0, root), [s * x, 1.337, defScreenZ(1.337)], 0.006);
      lie(rbox(0.05, 0.03, 0.014, 0.004, MAT.galv, 0, 0, 0, root), [s * 0.47, 1.205, defScreenZ(1.205)], 0.006); // the bonnet's hinges
    }
    // The rear-view mirror: its glass in a rounded rim with a tab to dip it, on a bent arm from a foot on the header.
    const [mirrorY, mirrorZ] = [DEF_SCREEN.topY - 0.1, DEF_SCREEN_TOP_Z - 0.045];
    add(bevelBox(0.2, 0.062, 0.024, 0.01), mats.inner, root).position.set(0, mirrorY, mirrorZ);
    add(new THREE.BoxGeometry(0.182, 0.045, 0.003), cabMats().mirror, root, 'mirrorGlass').position.set(0, mirrorY, mirrorZ - 0.0125);
    if (!passing) add(new THREE.BoxGeometry(0.022, 0.014, 0.01), mats.inner, root).position.set(0, mirrorY - 0.035, mirrorZ);
    if (!passing) tube([0, mirrorY, mirrorZ + 0.008], [0, mirrorY + 0.05, mirrorZ + 0.026], 0.006, mats.inner, root, 7);
    tube([0, passing ? mirrorY : mirrorY + 0.048, mirrorZ + 0.0255], [0, DEF_SCREEN.topY + 0.012, DEF_SCREEN_TOP_Z - 0.034], 0.006, mats.inner, root, passing ? 4 : 7);
    add(new THREE.BoxGeometry(0.06, 0.02, 0.022), mats.inner, root).position.set(0, DEF_SCREEN.topY + 0.012, DEF_SCREEN_TOP_Z - 0.03);
  }

  function sides() {
    put(P.quarter, paint);
    put(mirrored(P.fillerQuarter), paint); // the offside's has the filler's hole in it
    put(mirrored(P.fillerWell), MAT.black);
    const cap = add(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 20).rotateZ(Math.PI / 2), MAT.chassis, root);
    cap.position.set(-(ON.side(0.955, -1.62) - 0.029), 0.955, -1.62);
    rbox(0.012, 0.016, 0.07, 0.004, MAT.chassis, cap.position.x - 0.02, 0.955, -1.62, root); // the bar you turn it by
    pair(P.sill, paint);
    pair(P.sideGlass, MAT.glass);
    pair(P.sideRubber, MAT.black);
    pair(P.alpineGlass, mats.tint);
    pair(P.alpineRubber, MAT.black);
    pair(P.capping, paint);
    pair(P.jamb, paint);
    pair(P.shutLines, MAT.chassis);
    // Inside the side, behind the door: the pillar its belt hangs on, and the one behind the side window for the back seats'.
    for (const [z, y0, wide, mat] of [[-0.432, 0.62, 0.07, mats.card], [-1.71, 1.1, 0.07, mats.card]] as const) for (const s of [-1, 1]) {
      const at = (y: number, off = 0.046) => ON.side(y, z) - off;
      for (const [a, b] of y0 < 1.2 ? [[y0, 1.21], [1.2, 1.76]] : [[y0, 1.76]]) {
        const up = b > 1.5 ? 1.05 : 1; // the top piece runs on up to the headlining
        const post = add(new THREE.BoxGeometry(0.05, Math.hypot(b - a, at(b) - at(a)) * (up * 2 - 1), b > 1.5 ? wide - 0.008 : wide), mat, root);
        post.position.set(s * (at(a) + (at(b) - at(a)) * (up - 0.5)), a + (b - a) * (up - 0.5), z);
        post.rotation.z = s * Math.atan2(at(a) - at(b), b - a);
      }
    }
    heads(row(11, (t) => sidePoint(1.197, -0.46 - t * 1.28)), 0.011, 'rivet', paint); // along under the capping
    heads(row(13, (t) => sidePoint(1.725, -0.42 - t * 1.32)), 0.01, 'rivet', paint); // and under the gutter
    heads(row(5, (t) => sidePoint(0.62 + t * 0.4, 0.557)), 0.012, 'rivet', paint); // down the wing's back edge
  }

  /** A door on its two outside hinges, its own coordinates: z back from the hinge line. */
  function door(s: number) {
    const D = DEF_DOOR;
    const d = new THREE.Group();
    d.name = s > 0 ? 'doorLeft' : 'doorRight';
    d.userData.keep = true;
    const hinge = [s * D.x, 0, D.hinge];
    d.position.set(hinge[0], 0, hinge[2]);
    d.userData.mudRest = hinge;
    const on = (piece: Panel, mat: THREE.Material) => putPanel(d, s > 0 ? piece : mirrored(piece), mat, undefined, hinge);
    on(P.door, paint);
    on(P.doorInner, paint);
    on(P.doorGlass, MAT.glass);
    on(P.doorRubber, MAT.black);
    on(P.doorCapping, paint);
    const fit = (o: THREE.Object3D, y: number, z: number, off: number) => {
      lie(o, [s * ON.side(y, z), y, z], off);
      o.position.x -= hinge[0];
      o.position.z -= hinge[2];
    };
    // The handle: a black bar over a dished plate, and the lock under it. (What is black on a door is one black, so it is one draw: the wood's view has no room for more.)
    fit(add(paddedSlab(0.19, 0.075, 0.026, 0.008), MAT.black, d), 0.958, -0.22, 0.003);
    fit(rbox(0.15, 0.022, 0.018, 0.007, MAT.black, 0, 0, 0, d), 0.966, -0.228, 0.022);
    for (const z of [-0.16, -0.296]) fit(rbox(0.016, 0.02, 0.022, 0.004, MAT.black, 0, 0, 0, d), 0.966, z, 0.012);
    fit(add(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12).rotateX(Math.PI / 2), MAT.galv, d), 0.935, -0.16, 0.009);
    // The hinges: a leaf on the door and one on the pillar, with the pin between them, two bolts in each.
    for (const y of [1.152, 0.666]) {
      fit(rbox(0.05, 0.078, 0.008, 0.002, MAT.black, 0, 0, 0, d), y, 0.462, 0.004);
      lie(rbox(0.036, 0.078, 0.008, 0.002, MAT.black, 0, 0, 0, root), [s * ON.side(y, 0.535), y, 0.535], 0.004);
      const pin = add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.086, 10), MAT.black, root);
      lie(pin, [s * ON.side(y, 0.508), y, 0.508], 0.009);
      const pairAt = (z: number) => [-0.024, 0.024].map((dy) => [ON.side(y + dy, z) + 0.008, y + dy, z]);
      heads(pairAt(0.45), 0.012, 'hex', MAT.black, [s], d, hinge);
      heads(pairAt(0.539), 0.012, 'hex', MAT.black, [s]);
    }
    // Inside: the card, with its catch, its winder and its pocket, and the bar you pull it shut by on a raised panel.
    const furnished = !passing || (passing === 'visits' && s < 0); // a visitor's only on the driver's door, which it opens beside you
    const card = buildDoorCard(CRAG_CABIN.door, { mats: { card: mats.card, black: mats.inner, bright: mats.inner }, side: s > 0 ? 1 : -1, fine: furnished });
    card.position.set(-hinge[0], 0, -hinge[2]);
    d.add(card);
    if (furnished) {
      const { z0, z1, y } = CRAG_CABIN.pull;
      const x = CRAG_CABIN.door.x;
      const raised = add(boxUv(bevelBox(0.014, 0.15, 0.5, 0.005), 'plastic'), mats.card, card);
      raised.position.set(s * (x - 0.004), 1.085, 0.06);
      const bar = [[x, z0], [x - 0.036, z0 + 0.016], [x - 0.036, z1 - 0.016], [x, z1]].map(([a, z]): [number, number, number] => [s * a, y, z]);
      for (let i = 0; i < 3; i++) tube(bar[i], bar[i + 1], 0.008, mats.inner, card, 7);
    }
    mergeUpholstery(card, [mats.card]);
    mergeStatic(d);
    // The mirror on its arm from the top hinge, so it swings with the door.
    const mirror = new THREE.Group();
    mirror.name = 'mirror';
    mirror.userData.keep = true;
    mirror.position.set(s * 0.885 - hinge[0], 1.355, 0.4 - hinge[2]);
    add(paddedSlab(0.128, 0.2, 0.024, 0.036), MAT.black, mirror);
    rbox(0.108, 0.18, 0.004, 0.0015, MAT.glass, 0, 0, -0.0185, mirror, 'mirrorGlass'); // looking back (mirrorView.ts draws on its back face)
    const elbow: [number, number, number] = [0, -0.143, 0.01];
    tube([0, -0.09, 0.005], elbow, 0.0085, MAT.black, mirror, 8);
    tube(elbow, [s * (ON.side(1.19, 0.468) + 0.012 - 0.885), -0.17, 0.068], 0.0085, MAT.black, mirror, 8);
    d.add(mirror);
    root.add(d);
  }

  function top() {
    put(P.roof, MAT.roof, 'roof');
    litFromWindows(put(P.lining, mats.lining));
    pair(P.gutter, MAT.roof);
    put(P.backGutter, MAT.roof);
  }

  function back() {
    pair(P.corner, paint);
    pair(P.narrowGlass, MAT.glass);
    pair(P.narrowRubber, MAT.black);
    put(P.rearRail, paint);
    put(P.backShut, MAT.chassis);
    put(P.backJamb, paint);
    const L = CRAG_LAMPS;
    const face = DEF_END - 0.001;
    for (const s of [-1, 1]) { // a column of small round lamps down each corner
      lamp([s * L.tail[0], L.tail[1], L.tail[2]], face, -1, mats.tail);
      lamp([s * L.rearIndicator[0], L.rearIndicator[1], L.rearIndicator[2]], face, -1, mats.amber);
      lamp([s * L.inner[0], L.inner[1], L.inner[2]], face, -1, s > 0 ? mats.reverse : mats.fog);
      rbox(0.06, 0.018, 0.008, 0.002, MAT.red, s * 0.77, 0.704, face - 0.003, root); // a reflector
      // The mud flap behind the wheel, leaning back from its bracket, with the maker's oval on it; and the front wheel's.
      const flap = add(bevelBox(0.23, 0.38, 0.02, 0.005), MAT.black, root);
      flap.position.set(s * 0.735, 0.4, -1.79);
      flap.rotation.x = 0.12;
      badge(root, { x: s * 0.735, y: 0.33, z: -1.7875, facing: -1, w: 0.13, h: 0.055, px: 600 }).rotation.set(-0.12, Math.PI, 0);
      const fore = add(bevelBox(0.22, 0.32, 0.02, 0.005), MAT.black, root);
      fore.position.set(s * 0.715, 0.37, 0.6);
      fore.rotation.x = 0.1;
    }
    // The number plate on the left corner between the lamps: a square one in two lines, on a black backing with its lamp over it; the oval opposite it.
    rbox(0.274, 0.194, 0.006, 0.003, MAT.chassis, DEF_PLATE.x, DEF_PLATE.y, face - 0.002, root);
    const words = reg.split(' ');
    const square = label(0.262, 0.182, 800, (g, W, H) => {
      g.fillStyle = '#e8c51c';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#111';
      fitText(g, words[0], W / 2, H * 0.28, H * 0.44, W * 0.88);
      fitText(g, words.slice(1).join(' '), W / 2, H * 0.74, H * 0.44, W * 0.88);
    }, root);
    square.position.set(DEF_PLATE.x, DEF_PLATE.y, face - 0.0056);
    square.rotation.y = Math.PI;
    rbox(0.07, 0.024, 0.03, 0.008, MAT.black, DEF_PLATE.x + 0.005, DEF_PLATE.y + 0.113, face - 0.013, root);
    badge(root, { x: -0.63, y: 0.93, z: face - 0.0004, facing: -1, w: 0.13, h: 0.055, px: 900 });
    // The crossmember under it all, with a bolt in pairs along the rail over it.
    rbox(1.64, 0.14, 0.09, 0.004, MAT.chassis, 0, 0.576, DEF_END - 0.015, root);
    heads([0.66, 0.74, 0.82, 0.9, 0.98, 1.24, 1.31, 1.38, 1.45, 1.52, 1.59, 1.66].flatMap((y) => [[ON.side(y, -1.7) - 0.022, y, DEF_END], sidePoint(y, -1.772)]), 0.01, 'rivet', paint); // down each corner, both sides of it
    if (!passing) {
      const pairs = [-0.72, -0.4, -0.03, 0.4, 0.72].flatMap((x) => [x - 0.014, x + 0.014]).map((x) => [x, 0.676, DEF_END + 0.0035]);
      root.add(Object.assign(boltsMesh(pairs, [0, 0, -1], MAT.galv, { size: 0.016, kind: 'hex', washer: false }), { name: '' }));
    }
  }

  /** The back door, hinged on the offside edge, its own coordinates: x out from the hinge, z from the body's back. The spare hangs on it. */
  function backDoor() {
    const B = DEF_BACK_DOOR;
    const d = new THREE.Group();
    d.name = 'backDoor';
    d.userData.keep = true;
    const hinge = [B.hingeX, 0, DEF_END];
    d.position.set(hinge[0], 0, hinge[2]);
    d.userData.mudRest = hinge; // the dirt on it swings with it
    const on = (piece: Panel, mat: THREE.Material) => putPanel(d, piece, mat, undefined, hinge);
    on(P.backDoor, paint);
    on(P.backDoorEdge, paint);
    on(P.backDoorInner, mats.card);
    on(P.backGlass, MAT.glass);
    on(P.backRubber, MAT.black);
    const box = (w: number, h: number, t: number, mat: THREE.Material, x: number, y: number, z: number) => rbox(w, h, t, 0.004, mat, x - hinge[0], y, z, d);
    for (const y of [1.726, 1.138, 0.803]) { // the hinges, on the door and on the body, a pin between them
      box(0.075, 0.034, 0.01, MAT.black, -0.42, y, -0.005);
      rbox(0.05, 0.034, 0.01, 0.003, MAT.black, -0.502, y, DEF_END - 0.005, root);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 10), MAT.black, root).position.set(B.hingeX - 0.002, y, DEF_END - 0.012);
    }
    box(0.055, 0.075, 0.012, MAT.black, 0.375, 1.165, -0.006); // the handle, on its plate
    box(0.1, 0.02, 0.018, MAT.black, 0.36, 1.175, -0.026);
    if (!passing) { // inside it: the latch, and the handle you pull it to by
      const bit = (w: number, h: number, t: number, x: number, z: number) => { add(new THREE.BoxGeometry(w, h, t), mats.inner, d).position.set(x - hinge[0], 1.165, z); };
      bit(0.075, 0.1, 0.026, 0.365, 0.056);
      bit(0.012, 0.045, 0.02, 0.33, 0.074);
      bit(0.13, 0.022, 0.012, 0.2, 0.078);
      for (const x of [0.147, 0.253]) bit(0.014, 0.018, 0.036, x, 0.06);
    }
    // The spare on its carrier: a whole wheel, its nuts showing.
    const at = new THREE.Vector3(DEF_SPARE.x - hinge[0], DEF_SPARE.y, -0.04 - 0.105);
    const place = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(at);
    add(cached(passing ? 'cragSpareTyrePassing' : 'cragSpareTyre', () => spareTyre(passing)).clone().applyMatrix4(place), MAT.rubber, d);
    addSteelWheel(d, MAT.rim, place, passing ? 22 : 28);
    box(0.24, 0.24, 0.06, MAT.black, DEF_SPARE.x, DEF_SPARE.y, -0.028);
    mergeStatic(d);
    root.add(d);
  }
}
