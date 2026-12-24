// The scrap bin by the workbench (#2190): an old 25 litre oil drum with its top cut out with tin snips, standing on the floor at the bench's
// back-wall end for the old parts a job takes off. Straight-sided steel with two pressed hoops, its cut rim uneven and bright with one fold bent
// outward, faded paint with the ghost of a made-up oil firm's label, rust up from the foot, dents on the walkway side, a dribble of old oil
// down one side and a dark ring round its foot, a bed of scrap that is always in it (a bent bracket, two old plugs, a coil of perished hose,
// a torn gasket), an oily rag over the rim and its wire handle folded down against the side. Built at the origin standing on y 0, +z the
// walkway; the old parts thrown in are laid on the bed by workshop/scrapBin.ts at `binSpots`. Every material comes from a kit.

import * as THREE from 'three';
import { FOOT_RING_SIZE, drumPaintMaterial, footRingMaterial, oilDribbleMaterial, ragMaterial, workshopMaterial } from '../world/kits/workshop.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { dentIn } from '../world/kits/metal.ts';
import { buildHeldPart } from './partModels.ts';

/** The drum's size in metres: a 25 litre drum's, about 0.3 m across and 0.45 m tall, and how high its bed of scrap comes. */
export const SCRAP_BIN = { r: 0.15, h: 0.45, wall: 0.0012, bed: 0.31, hoops: [0.15, 0.3] };

/** m: how deep the bright band the snips left is, outside and in, under the cut rim. */
const CUT = { out: 0.007, in: 0.006 };

/** Where things are round the drum, in radians from +z (the walkway) towards +x: the label faces the bench, the fold and the handle beside it. */
const ROUND = { label: 0.95, fold: 1.45, handle: 2.35, dribble: 0.62, rag: -0.95, dents: [0.15, -0.12] }; // the dents clear of the rag and the run

/** Scales a geometry's UVs, so a shared tiling texture repeats over it at a size that suits a small part. */
function scaleUVs(geo: THREE.BufferGeometry, u: number, v: number): void {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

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
  return eased * (y - root) * 0.9; // bent out about 42 degrees from its root, so it breaks the drum's outline

}

/**
 * A wall of the drum: `rows` rings from `y0(theta)` to the rim, at `radius`, facing out (or in, for the inside), its u once round from +z and
 * its v from the foot (0) to the full height (1), the fold bent out with it. `drop` stops it that far under the rim, where the bright cut
 * band takes over edge to edge rather than lying a hair off it (two faces that close flicker: tests/barnOne.test.js).
 */
function wallGeometry(radius: number, y0: (theta: number) => number, rows: number, inward: boolean, around = 72, drop = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= around; i++) {
      const theta = (i / around) * Math.PI * 2;
      const top = rimHeight(theta) - drop;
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
  dentAll(geo);
  geo.computeVertexNormals();
  // The ring's first and last columns are the same place round the drum: one normal for both, or a shading seam runs down through the dent.
  const n = geo.getAttribute('normal');
  for (let j = 0; j <= rows; j++) {
    const a = j * (around + 1);
    const b = a + around;
    const nx = n.getX(a) + n.getX(b);
    const ny = n.getY(a) + n.getY(b);
    const nz = n.getZ(a) + n.getZ(b);
    const len = Math.hypot(nx, ny, nz) || 1;
    n.setXYZ(a, nx / len, ny / len, nz / len);
    n.setXYZ(b, nx / len, ny / len, nz / len);
  }
  return geo;
}

/** Knocked by boots and the barrow on the walkway side, each between the hoops (which would stand off a dent across them); the oil on it too. */
function dentAll(geo: THREE.BufferGeometry): void {
  for (const [k, angle] of ROUND.dents.entries()) dentIn(geo, angle, k ? 0.228 : 0.105, k ? 0.026 : 0.036, k ? 0.062 : 0.045); // the low one in the paint, above the rust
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
  const inner = SCRAP_BIN.r - SCRAP_BIN.wall - 0.0004; // hard against the inside wall, so no sliver of the paint shows round its edge
  const floor = new THREE.CircleGeometry(inner, 28, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  const p = floor.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const edge = Math.hypot(p.getX(i), p.getZ(i)) / inner;
    p.setY(i, (1 - edge * edge) * (0.012 + random() * 0.02)); // heaped in the middle and lumpy with what lies under it
  }
  floor.computeVertexNormals();
  scaleUVs(floor, 3, 3); // the rust's blotches a few centimetres across, not one tile over the whole bed
  const bed = new THREE.Mesh(floor, paletteMaterial('rust', { colour: '#7a726c' })); // darker than the wall, in the drum's shadow and oil
  bed.position.y = SCRAP_BIN.bed;
  g.add(bed);
  // Odds and ends among it: nuts, washers and a bolt, steel gone dull with oil.
  const dull = workshopMaterial('steel', { chips: 0, oil: 0.8, dust: 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = random() * Math.PI * 2;
    const d = 0.02 + random() * (inner - 0.04);
    const kind = i % 3;
    const geo = kind === 0 ? new THREE.CylinderGeometry(0.008, 0.008, 0.007, 6) : kind === 1 ? new THREE.CylinderGeometry(0.011, 0.011, 0.0018, 14) : new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8);
    const bit = new THREE.Mesh(geo, dull);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const edge = d / inner;
    bit.position.set(x, SCRAP_BIN.bed + (1 - edge * edge) * 0.014 + 0.004, z);
    bit.rotation.set(kind === 2 ? Math.PI / 2 : (random() - 0.5) * 0.6, random() * Math.PI, (random() - 0.5) * 0.5);
    g.add(bit);
  }
  // The bent bracket: a strip of painted angle bent at about 120 degrees, its holes' bolts long gone.
  const paint = workshopMaterial('paint', { colour: '#7a2a1e', chips: 0.8, oil: 0.5, dust: 0.3 }); // red, off a machine, so it stands apart from the steel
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
  const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns), 90, 0.0075, 7, false), workshopMaterial('rubber', { dust: 0.8, oil: 0.2 })); // dusty grey, so it shows on the dark bed
  hose.position.set(0.035, SCRAP_BIN.bed + 0.016, -0.025);
  hose.rotation.set(0.12, 0.4, -0.08);
  g.add(hose);
  // The torn gasket: a flat fibre ring with a piece gone, lying on the hose's edge.
  const gasket = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.047, 28, 1, 0.4, Math.PI * 2 - 1.1).rotateX(-Math.PI / 2), workshopMaterial('paint', { colour: '#5e4a30', chips: 0.1, oil: 0.9 })); // fibre soaked dark with oil
  gasket.position.set(-0.055, SCRAP_BIN.bed + 0.03, 0.055);
  gasket.rotation.set(-0.15, 0.3, 0.12);
  g.add(gasket);
  return g;
}

/** How wide the patch of side the oil run is painted on, in radians round the drum (about 7.5 cm), and where its foot is. */
const DRIBBLE = { span: 0.5, foot: 0.02 };

/**
 * The oil run down the side at `ROUND.dribble` (second approach, #2190): not a strip of its own but a see-through glossy wet patch of the side,
 * a skin a millimetre off the paint that follows it over the hoops and into the dents, with the run painted on it (oilDribbleMaterial):
 * straight down under its own weight from where it came over the rim, thinning as it goes, beaded along the top of each hoop.
 */
function dribble(): THREE.Mesh {
  const around = 14;
  const rows = 110;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= around; i++) {
      const theta = ROUND.dribble + (i / around - 0.5) * DRIBBLE.span;
      const top = rimHeight(theta) - 0.004;
      const y = DRIBBLE.foot + ((top - DRIBBLE.foot) * j) / rows;
      const bump = SCRAP_BIN.hoops.reduce((s, h) => s + 0.0066 * Math.exp(-(((y - h) / 0.0068) ** 2)), 0); // over the hoops' roll, not through them
      const r = SCRAP_BIN.r + 0.0011 + bump;
      pos.push(r * Math.sin(theta), y, r * Math.cos(theta));
      uv.push(i / around, (y - DRIBBLE.foot) / (SCRAP_BIN.h - 0.004 - DRIBBLE.foot));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i;
      const b = a + around + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  dentAll(geo);
  geo.computeVertexNormals();
  const pools = SCRAP_BIN.hoops.map((h) => (h + 0.007 - DRIBBLE.foot) / (SCRAP_BIN.h - 0.004 - DRIBBLE.foot)); // on top of each hoop's roll
  const m = new THREE.Mesh(geo, oilDribbleMaterial(pools));
  m.name = 'dribble';
  return m;
}

/**
 * The oily rag over the rim at `ROUND.rag` (second approach, #2190): a soft cotton square folded in half and thrown over the edge, as a rag left
 * to dry is hung, so it lies in a rounded roll over the rim, a short fall inside and a longer one down the outside that gathers into a few broad,
 * soft folds as it hangs, deeper towards the hem. Its outline (rounded corners, a hem that sags a little) and its stains are its material's
 * (ragMaterial), cut out of a plain sheet, so nothing about it is pointed.
 */
function rag(): THREE.Mesh {
  const W = 0.15;
  const along = 30;
  const across = 16;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const inLen = 0.06;
  const lift = 0.004; // how far the cloth lies off the steel either side, its own thickness and give (more than 3 mm: tests/scrapBin.test.js)
  const roll = 0.0095; // the roll's radius over the rim: a soft fold, standing off the steel there and easing in to lie on it below
  const ease = (d: number): number => (roll - SCRAP_BIN.wall / 2 - lift) * Math.exp(-d / 0.014); // how far over `lift` it still stands, `d` below the roll
  const over = Math.PI * roll;
  const outLen = 0.1;
  const total = inLen + over + outLen;
  const mid = SCRAP_BIN.r - SCRAP_BIN.wall / 2;
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const u = i / across - 0.5;
      const s = (j / along) * total;
      const fall = s < inLen ? (inLen - s) / inLen : Math.max(0, s - inLen - over) / outLen; // 0 at the rim, 1 at either end
      const w = u * W * (1 - 0.12 * fall); // drawn in a little as it hangs
      const theta = ROUND.rag + w / SCRAP_BIN.r;
      const rimY = rimHeight(theta);
      // Broad soft folds, about 4.5 cm apart, flat over the rim where it is pulled tight and deepening as it falls.
      const fold = 0.004 * fall * (0.5 + 0.5 * Math.sin((w / 0.045) * Math.PI * 2 + 0.7)) + 0.0012 * fall * (0.5 + 0.5 * Math.sin(w * 90 + 1.3));
      let r: number;
      let y: number;
      if (s < inLen) {
        r = SCRAP_BIN.r - SCRAP_BIN.wall - lift - ease(inLen - s) - fold; // drooping down the inside wall
        y = rimY - (inLen - s);
      } else if (s < inLen + over) {
        const a = ((s - inLen) / over) * Math.PI; // round the rim from the inside to the outside
        r = mid - Math.cos(a) * roll;
        y = rimY + Math.sin(a) * roll;
      } else {
        const d = s - inLen - over;
        r = SCRAP_BIN.r + lift + ease(d) + fold + SCRAP_BIN.hoops.reduce((sum, h) => sum + 0.0062 * Math.exp(-(((rimY - d - h) / 0.009) ** 2)), 0);
        y = rimY - d;
      }
      pos.push(r * Math.sin(theta), y, r * Math.cos(theta));
      uv.push(i / across, 1 - j / along); // the inside end at the canvas's top, the hem at its foot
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
  const bright = workshopMaterial('steel', { chips: 0, oil: 0, dust: 0 });
  const outside = new THREE.Mesh(wallGeometry(r, () => 0, 45, false, 96, CUT.out), paint); // a centimetre a row, fine enough for the dents to shade
  outside.name = 'drum';
  const insideGeo = wallGeometry(r - wall, () => SCRAP_BIN.bed - 0.02, 8, true, 72, CUT.in);
  scaleUVs(insideGeo, 3.8, 1.8); // the kit's quarter-metre tile, as it is laid on everywhere
  const inside = new THREE.Mesh(insideGeo, workshopMaterial('steel', { chips: 0, oil: 0.9, dust: 0.3 })); // dark oily steel, no tiled rust blocks
  inside.name = 'drumInside';
  // The cut: a bright band either side of the edge where the snips went, carrying on from the wall's top, and the edge itself.
  const cutOut = new THREE.Mesh(wallGeometry(r, (t) => rimHeight(t) - CUT.out, 1, false, 96), bright);
  const cutIn = new THREE.Mesh(wallGeometry(r - wall, (t) => rimHeight(t) - CUT.in, 1, true), bright);
  const edge = new THREE.Mesh(rimTopGeometry(), bright);
  g.add(outside, inside, cutOut, cutIn, edge);
  for (const y of hoops) { // the pressed hoops, rolled out of the wall
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.0008, 0.0046, 6, 72).rotateX(Math.PI / 2), paint);
    hoop.position.y = y;
    g.add(hoop);
  }
  // The rolled seam at the foot, rusted through and darker than the wall's rust: the rust tiled ten times round it and a strip of it across,
  // so its blotches and streaks show along the ring rather than one tile stretched round it reading as a flat band.
  const chimeGeo = new THREE.TorusGeometry(r - 0.001, 0.0055, 6, 72).rotateX(Math.PI / 2);
  scaleUVs(chimeGeo, 10, 0.25);
  const chime = new THREE.Mesh(chimeGeo, paletteMaterial('rust', { colour: '#8f8780' }));
  chime.position.y = 0.005;
  g.add(chime);
  g.add(scrapBed(random), dribble(), rag(), handle(workshopMaterial('steel', { chips: 0, oil: 0.4, dust: 0.4 }), paint));
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(FOOT_RING_SIZE, FOOT_RING_SIZE).rotateX(-Math.PI / 2), footRingMaterial()); // the dark ring on the floor round its foot
  ring.position.y = 0.003;
  ring.name = 'footRing';
  g.add(ring);
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o === ring) return;
    o.receiveShadow = true;
    // The oil and the rag lie on the side: their skins cast whole as squares in the shadow map (it reads no see-through), so a hard dark
    // line ran down the drum beside the oil and the rag stood off the side on its own shadow.
    o.castShadow = o.name !== 'dribble' && o.name !== 'rag';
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

/** How far the look bench's poses tip the drum, in radians from upright. */
const TIP = 1.05;

/**
 * Tips the drum's top over on the edge of its foot, towards a corner between +x and +z, so it is as wide to the look bench's close-up from
 * either side and the close-up is taken from the side its mouth faces (benchViews.ts chooses between sides that wide by what is on them),
 * looking into it at the bed. The ring on the floor is left out: it lies under a drum standing, not on one tipped.
 */
function tipTowards(model: THREE.Object3D): void {
  model.rotation.set(0, -Math.PI / 4, -TIP, 'YXZ'); // tipped towards +x, then turned so that is the corner
  setDown(model);
  const ring = model.getObjectByName('footRing');
  if (ring) ring.visible = false;
}

/** Stands a posed drum on the ground at its lowest point, so a tipped one rests on its chime's edge rather than hanging in the air. */
function setDown(model: THREE.Object3D): void {
  model.updateMatrixWorld(true);
  model.position.y -= new THREE.Box3().setFromObject(model).min.y;
}

/**
 * Turns the drum so what is at `theta` round it (radians from +z towards +x) faces +x, and leans it a little towards +z so it is wider that
 * way: the look bench's close-up is then taken square on from +x or -x (benchViews.ts takes the larger side, and of two the same the one with
 * more on it), and the oil run's and the rag's own triangles put it on +x.
 */
function faceCloseUp(model: THREE.Object3D, theta: number): void {
  model.rotation.set(0.12, Math.PI / 2 - theta, 0);
  setDown(model);
}

/**
 * The look bench's poses (tools/bench.mjs --pose): tipped towards the close-up so the bed shows, and the same with old parts thrown in; and
 * each feature on the side turned square on to the close-up (the walkway side and its dents, the oil run, the rag) or the fold seen edge on.
 */
export const BENCH_POSES: ReadonlyArray<{ name: string, pose(model: THREE.Object3D): void }> = [
  { name: 'tipped', pose: (model: THREE.Object3D): void => tipTowards(model) },
  { name: 'walkway', pose: (model: THREE.Object3D): void => faceCloseUp(model, 0) },
  { name: 'run', pose: (model: THREE.Object3D): void => faceCloseUp(model, ROUND.dribble) },
  { name: 'rag', pose: (model: THREE.Object3D): void => faceCloseUp(model, ROUND.rag) },
  { name: 'fold', pose: (model: THREE.Object3D): void => faceCloseUp(model, ROUND.fold - Math.PI / 2) }, // the fold at +z, on the edge seen from x
  {
    name: 'parts',
    pose: (model: THREE.Object3D): void => {
      tipTowards(model);
      layInBin(model, [buildHeldPart({ part: 'plug', kind: 'oily', gap: 0.7 }), buildHeldPart({ part: 'piston', kind: 'deep', scuff: 0.6 })]);
    },
  },
];
