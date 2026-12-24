// The scrap bin by the workbench (#2190): an old 25 litre oil drum with its top cut out with tin snips, standing on the floor at the bench's
// back-wall end for the old parts a job takes off. Straight-sided steel with two pressed hoops, its cut rim uneven and bright with one fold bent
// outward, faded paint with the ghost of a made-up oil firm's label, rust up from the foot, dents on the walkway side, a dribble of old oil
// down one side and a dark ring round its foot, a bed of scrap that is always in it (a bent bracket, two old plugs, a coil of perished hose,
// a torn gasket), an oily rag over the rim and its wire handle folded down against the side. Built at the origin standing on y 0, +z the
// walkway; the old parts thrown in are laid on the bed by workshop/scrapBin.ts at `binSpots`. Every material comes from a kit.

import * as THREE from 'three';
import { FOOT_RING_SIZE, drumPaintMaterial, footRingMaterial, oilRunGeometry, ragMaterial, wetOilMaterial, workshopMaterial } from '../world/kits/workshop.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { dentIn } from '../world/kits/metal.ts';
import { buildHeldPart } from './partModels.ts';

/** The drum's size in metres: a 25 litre drum's, about 0.3 m across and 0.45 m tall, and how high its bed of scrap comes. */
export const SCRAP_BIN = { r: 0.15, h: 0.45, wall: 0.0012, bed: 0.31, hoops: [0.15, 0.3] };

/** Where things are round the drum, in radians from +z (the walkway) towards +x: the label faces the bench, the fold and the handle beside it. */
const ROUND = { label: 0.95, fold: 1.45, handle: 2.35, dribble: 0.45, rag: -0.55, dents: [0.05, -0.3] };

/** A little seeded random, so the rim's cut and the scrap lie the same every time (nothing about the bin is dealt). */
function seeded(seed: number): () => number {
  let v = seed;
  return () => (v = (v * 16807) % 2147483647) / 2147483647;
}

/** The cut rim's height round the drum: a few millimetres up and down where the snips wandered, with a nick here and there. */
function rimHeight(theta: number): number {
  const wander = 0.0028 * Math.sin(theta * 7 + 0.6) + 0.0018 * Math.sin(theta * 13 + 2.1) + 0.0012 * Math.sin(theta * 31 + 4.4);
  const nick = Math.max(0, Math.sin(theta * 5 + 1.3)) ** 24 * 0.006; // where a cut was started again
  return SCRAP_BIN.h - 0.006 + wander - nick;
}

/** How far the fold is bent out at `theta` and height `y`: a tongue of the wall 4 cm deep, opened outward from its root. */
function foldOut(theta: number, y: number): number {
  let d = theta - ROUND.fold;
  d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
  const across = Math.min(1, Math.max(0, (0.13 - Math.abs(d)) / 0.08)); // flat across its middle, easing out either side: about 5 cm wide
  const root = rimHeight(theta) - 0.035;
  if (across <= 0 || y <= root) return 0;
  const eased = across * across * (3 - 2 * across);
  return eased * (y - root) * 0.53; // bent out about 28 degrees from its root

}

/**
 * A wall of the drum: `rows` rings from `y0(theta)` to the rim, at `radius`, facing out (or in, for the inside), its u once round from +z and
 * its v from the foot (0) to the full height (1), the fold bent out with it.
 */
function wallGeometry(radius: number, y0: (theta: number) => number, rows: number, inward: boolean, around = 72): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= around; i++) {
      const theta = (i / around) * Math.PI * 2;
      const top = rimHeight(theta);
      const bottom = y0(theta);
      const y = bottom + ((top - bottom) * j) / rows;
      const out = foldOut(theta, y);
      const r = radius + out;
      pos.push(r * Math.sin(theta), y - out * 0.25, r * Math.cos(theta));
      uv.push(i / around, y / SCRAP_BIN.h);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i;
      const b = a + around + 1;
      if (inward) index.push(a, b, a + 1, a + 1, b, b + 1);
      else index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  for (const [k, angle] of ROUND.dents.entries()) dentIn(geo, angle, k ? 0.235 : 0.085, k ? 0.015 : 0.012, k ? 0.06 : 0.045); // knocked by boots and the barrow on the walkway side
  geo.computeVertexNormals();
  return geo;
}

/** The cut edge across the wall's thickness, from the inside to the outside, along the rim. */
function rimTopGeometry(around = 72): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const { r, wall } = SCRAP_BIN;
  for (let i = 0; i <= around; i++) {
    const theta = (i / around) * Math.PI * 2;
    const y = rimHeight(theta);
    const out = foldOut(theta, y);
    for (const rr of [r - wall - 0.0016 + out, r + 0.0016 + out]) pos.push(rr * Math.sin(theta), y - out * 0.25, rr * Math.cos(theta));
  }
  for (let i = 0; i < around; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv: number[] = [];
  for (let i = 0; i <= around; i++) uv.push(i / around, 0, i / around, 0.02);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** An old spark plug lying on its side along x, about 6 cm long: the white insulator, the hex and the thread. */
function oldPlug(white: THREE.Material, steel: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number) => {
    const mesh = new THREE.Mesh(geo.rotateZ(Math.PI / 2), m);
    mesh.position.x = x;
    g.add(mesh);
  };
  part(new THREE.CylinderGeometry(0.0045, 0.006, 0.034, 10), white, -0.018);
  part(new THREE.CylinderGeometry(0.0092, 0.0092, 0.011, 6), steel, 0.004);
  part(new THREE.CylinderGeometry(0.0062, 0.0062, 0.019, 10), steel, 0.019);
  part(new THREE.CylinderGeometry(0.003, 0.003, 0.008, 8), steel, -0.039);
  return g;
}

/**
 * The bed of scrap that is always in the bin: a lumpy floor of rusted odds and ends at `SCRAP_BIN.bed`, with a bent bracket, two old plugs,
 * a coil of perished hose and a torn gasket lying on it.
 */
function scrapBed(random: () => number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'scrapBed';
  const rust = paletteMaterial('rust');
  const inner = SCRAP_BIN.r - SCRAP_BIN.wall - 0.002;
  const floor = new THREE.CircleGeometry(inner, 28, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  const p = floor.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const edge = Math.hypot(p.getX(i), p.getZ(i)) / inner;
    p.setY(i, (1 - edge * edge) * (0.006 + random() * 0.012)); // heaped a little in the middle, lumpy
  }
  floor.computeVertexNormals();
  const bed = new THREE.Mesh(floor, rust);
  bed.position.y = SCRAP_BIN.bed;
  g.add(bed);
  // The bent bracket: a strip of painted angle bent at about 120 degrees, its holes' bolts long gone.
  const paint = workshopMaterial('paint', { colour: '#5a646c', chips: 0.8, oil: 0.5, dust: 0.3 });
  const bracket = new THREE.Group();
  const legA = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, 0.026), paint);
  legA.position.x = 0.05;
  const legB = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.004, 0.026), paint);
  legB.position.set(-0.03 * Math.cos(1.05), 0.03 * Math.sin(1.05), 0);
  legB.rotation.z = -1.05;
  bracket.add(legA, legB);
  bracket.position.set(-0.07, SCRAP_BIN.bed + 0.018, -0.02);
  bracket.rotation.set(0.1, 0.6, 0.05);
  g.add(bracket);
  // Two old plugs, one either side.
  const white = workshopMaterial('plastic', { colour: '#e2dccb', dust: 0.5 });
  const steel = workshopMaterial('steel', { chips: 0, oil: 0.7, dust: 0.3 });
  for (const [x, z, ry] of [[0.045, 0.07, 0.9], [-0.02, -0.085, -0.4]]) {
    const plug = oldPlug(white, steel);
    plug.position.set(x, SCRAP_BIN.bed + 0.02, z);
    plug.rotation.set(0, ry, 0.08);
    g.add(plug);
  }
  // The coil of perished hose: two and a bit turns of black rubber, dusty and dull.
  const turns: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const a = t * Math.PI * 2 * 2.2;
    const rr = 0.058 - t * 0.012;
    turns.push(new THREE.Vector3(Math.cos(a) * rr, 0.012 + t * 0.016 + Math.sin(a * 0.5) * 0.004, Math.sin(a) * rr));
  }
  const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns), 90, 0.0075, 7, false), workshopMaterial('rubber', { dust: 0.6, oil: 0.2 }));
  hose.position.set(0.035, SCRAP_BIN.bed + 0.006, -0.025);
  hose.rotation.set(0.12, 0.4, -0.08);
  g.add(hose);
  // The torn gasket: a flat fibre ring with a piece gone, lying on the hose's edge.
  const gasket = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.047, 28, 1, 0.4, Math.PI * 2 - 1.1).rotateX(-Math.PI / 2), workshopMaterial('paint', { colour: '#8a6a40', chips: 0.1, oil: 0.7 }));
  gasket.position.set(-0.055, SCRAP_BIN.bed + 0.03, 0.055);
  gasket.rotation.set(-0.15, 0.3, 0.12);
  g.add(gasket);
  return g;
}

/** The oil run down the side at `ROUND.dribble`, from just under the rim to the foot, lifted over the hoops. */
function dribble(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'dribble';
  // A run from `from` down to `to` (heights), starting round at `theta0` and wandering, wide where it starts and thin where it ends.
  const run = (theta0: number, from: number, to: number, drift: number, wide: number, narrow: number): void => {
    const path: (readonly [THREE.Vector3, THREE.Vector3])[] = [];
    for (let y = from; y > to; y -= 0.004) {
      const theta = theta0 + 0.02 * Math.sin(y * 23) + (from - y) * drift;
      const bump = SCRAP_BIN.hoops.reduce((s, h) => s + 0.0062 * Math.exp(-(((y - h) / 0.0065) ** 2)), 0); // over the hoops, not through them
      const n = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta));
      path.push([n.clone().multiplyScalar(SCRAP_BIN.r + 0.0016 + bump).setY(y), n] as const);
    }
    g.add(new THREE.Mesh(oilRunGeometry(path, wide, narrow), wetOilMaterial()));
  };
  const top = rimHeight(ROUND.dribble) - 0.01;
  run(ROUND.dribble, top, 0.006, 0.05, 0.025, 0.007); // the main run, down to the ring on the floor
  run(ROUND.dribble + 0.01, SCRAP_BIN.hoops[1] - 0.008, 0.17, -0.25, 0.01, 0.004); // a second, split off under the top hoop
  return g;
}

/** The oily rag over the rim at `ROUND.rag`: a cloth 0.2 m wide hung across it, a short end inside and a longer one down the outside, creased. */
function rag(): THREE.Mesh {
  const W = 0.14;
  const along = 24;
  const across = 12;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const inLen = 0.09;
  const over = 0.014; // the cloth round the rim's edge
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const outLen = 0.16 + 0.025 * Math.sin(i * 1.9 + 0.4) + 0.012 * Math.sin(i * 4.3); // its hem ragged, longer at one corner
      const s = (j / along) * (inLen + over + outLen);
      const w = (i / across - 0.5) * W;
      const theta = ROUND.rag + w / SCRAP_BIN.r;
      const rimY = rimHeight(theta);
      let r: number;
      let y: number;
      const crease = 0.004 * Math.sin(w * 70 + s * 9) + 0.003 * Math.sin(s * 55 - w * 30);
      if (s < inLen) {
        r = SCRAP_BIN.r - SCRAP_BIN.wall - 0.004 - (inLen - s) * 0.12 - Math.max(0, crease);
        y = rimY - (inLen - s) + 0.003;
      } else if (s < inLen + over) {
        const a = ((s - inLen) / over) * Math.PI;
        r = SCRAP_BIN.r - 0.0006 - Math.cos(a) * 0.0045;
        y = rimY + 0.003 + Math.sin(a) * 0.003;
      } else {
        const d = s - inLen - over;
        // Hanging against the side, lifted over the top hoop's roll and lying into the creases, not stood off it.
        r = SCRAP_BIN.r + 0.0025 + Math.max(0, crease) * 0.5 + SCRAP_BIN.hoops.reduce((sum, h) => sum + 0.0062 * Math.exp(-(((rimY - d - h) / 0.009) ** 2)), 0);
        y = rimY + 0.002 - d;
      }
      pos.push(r * Math.sin(theta), y, r * Math.cos(theta));
      uv.push(i / across, j / along);
    }
  }
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i;
      const b = a + across + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1); // its material is two-sided: the underside shows inside the drum
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, ragMaterial());
  m.name = 'rag';
  return m;
}

/** The wire handle folded down against the side at `ROUND.handle`: a bail of wire from lug to lug, hanging in an arc over the top hoop. */
function handle(steel: THREE.Material, lugs: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'handle';
  const lugY = rimHeight(ROUND.handle) - 0.03;
  const half = 0.5;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const theta = ROUND.handle - half + t * half * 2;
    const y = lugY - 0.105 * Math.sin(Math.PI * t) ** 0.8;
    const r = SCRAP_BIN.r + 0.0065 + 0.004 * Math.sin(Math.PI * t);
    pts.push(new THREE.Vector3(r * Math.sin(theta), y, r * Math.cos(theta)));
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0024, 6, false), steel));
  for (const side of [-1, 1]) { // the lugs spot-welded to the side, the wire's ends through them
    const theta = ROUND.handle + side * half;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.006), lugs);
    lug.position.set((SCRAP_BIN.r + 0.0025) * Math.sin(theta), lugY + 0.002, (SCRAP_BIN.r + 0.0025) * Math.cos(theta));
    lug.rotation.y = theta;
    g.add(lug);
  }
  return g;
}

/** The scrap bin, whole: see the file's head. */
export function buildScrapBin(): THREE.Group {
  const random = seeded(2190);
  const g = new THREE.Group();
  g.name = 'scrapBin';
  const { r, wall, hoops } = SCRAP_BIN;
  const paint = drumPaintMaterial('#2d6a4c', ROUND.label / (Math.PI * 2));
  const rust = paletteMaterial('rust');
  const bright = workshopMaterial('steel', { chips: 0, oil: 0, dust: 0 });
  const outside = new THREE.Mesh(wallGeometry(r, () => 0, 20, false), paint);
  outside.name = 'drum';
  const inside = new THREE.Mesh(wallGeometry(r - wall, () => SCRAP_BIN.bed - 0.02, 8, true), rust);
  inside.name = 'drumInside';
  // The cut: a bright band either side of the edge where the snips went, and the edge itself.
  const cutOut = new THREE.Mesh(wallGeometry(r + 0.0015, (t) => rimHeight(t) - 0.007, 1, false), bright);
  const cutIn = new THREE.Mesh(wallGeometry(r - wall - 0.0015, (t) => rimHeight(t) - 0.006, 1, true), bright);
  const edge = new THREE.Mesh(rimTopGeometry(), bright);
  g.add(outside, inside, cutOut, cutIn, edge);
  for (const y of hoops) { // the pressed hoops, rolled out of the wall
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.0008, 0.0046, 6, 72).rotateX(Math.PI / 2), paint);
    hoop.position.y = y;
    g.add(hoop);
  }
  const chime = new THREE.Mesh(new THREE.TorusGeometry(r - 0.001, 0.0055, 6, 72).rotateX(Math.PI / 2), rust); // the rolled seam at the foot, rusted through
  chime.position.y = 0.005;
  g.add(chime);
  g.add(scrapBed(random), dribble(), rag(), handle(workshopMaterial('steel', { chips: 0, oil: 0.4, dust: 0.4 }), paint));
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(FOOT_RING_SIZE, FOOT_RING_SIZE).rotateX(-Math.PI / 2), footRingMaterial()); // the dark ring on the floor round its foot
  ring.position.y = 0.003;
  ring.name = 'footRing';
  g.add(ring);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== ring) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/**
 * Where the old parts thrown in lie on the bed, newest first, in the bin's own frame: spread over the bed and a little higher for each, each
 * turned its own way, so the last few show on top of the scrap. `n` places.
 */
export function binSpots(n: number): { x: number, y: number, z: number, yaw: number }[] {
  const spots = [];
  for (let i = 0; i < n; i++) {
    const a = 0.9 + i * 2.2;
    const rr = i ? 0.045 : 0.015;
    spots.push({ x: Math.sin(a) * rr, y: SCRAP_BIN.bed + 0.03 + i * 0.006, z: Math.cos(a) * rr, yaw: 0.7 + i * 1.9 });
  }
  return spots;
}

/** How high an old part's middle lies above what it lies on, on its side: its radius (the bench's own laying, bench.ts layOnBench). */
export function lyingLift(part: string): number {
  return LIFT[part] ?? 0.02;
}
const LIFT: Record<string, number | undefined> = { plug: 0.009, piston: 0.033, filter: 0.02, chain: 0.004 };

/** Lays copies of old parts' models on the bed at `binSpots`, each as it looked held up (workshop/scrapBin.ts does the same in the game). */
export function layInBin(bin: THREE.Object3D, models: THREE.Object3D[]): void {
  binSpots(models.length).forEach((s, i) => {
    const m = models[i];
    const gauge = m.getObjectByName('gauge'); // the feeler gauge was in your other hand, not in the plug
    if (gauge) gauge.visible = false;
    m.position.set(s.x, s.y, s.z);
    m.rotation.set(0, s.yaw, Math.PI / 2, 'YXZ'); // on its side, as it falls
    bin.add(m);
  });
}

/** Tips the drum's top towards the bench's close-up (at -z) on the edge of its foot, so the bed inside shows. */
function tipTowards(model: THREE.Object3D): void {
  model.rotation.x = -0.75;
  model.position.y += SCRAP_BIN.r * Math.sin(0.75);
}

/** The look bench's poses (tools/bench.mjs --pose): tipped towards the close-up so the bed shows, and the same with old parts thrown in. */
export const BENCH_POSES: ReadonlyArray<{ name: string, pose(model: THREE.Object3D): void }> = [
  { name: 'tipped', pose: (model: THREE.Object3D): void => tipTowards(model) },
  { name: 'walkway', pose: (model: THREE.Object3D): void => void (model.rotation.y = Math.PI / 2) }, // its +z side, the dents, to the close-up
  {
    name: 'parts',
    pose: (model: THREE.Object3D): void => {
      tipTowards(model);
      layInBin(model, [buildHeldPart({ part: 'plug', kind: 'oily', gap: 0.7 }), buildHeldPart({ part: 'piston', kind: 'deep', scuff: 0.6 })]);
    },
  },
];
