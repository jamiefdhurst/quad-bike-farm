// The parts you take off at the bench and hold up to look at (#223): the old plug, the air filter, the piston and the chain, each drawn as
// its reading says (workshop/heldPart.ts). Built at real size in their own space, which items/heldView.ts HELD places in front of the camera with
// the place you'd hold it just out of shot. A part that turns to the light turns its `userData.spin` group about its own axis.

import * as THREE from 'three';
import { CHAIN_HANG, PART_READINGS, PLUG_GAP, type PartReading } from './heldPart.ts';

const std = (color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

const add = <M extends THREE.Material>(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: M, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

// The plug's nose at each reading: the insulator tip and the soot or oil on the shell's end.
const NOSE: Record<string, { tip: number, end: number, roughness: number } | undefined> & { healthy: { tip: number, end: number, roughness: number } } = {
  healthy: { tip: 0xc9a06a, end: 0x6b5a48, roughness: 0.8 },
  rich: { tip: 0x1c1a18, end: 0x161412, roughness: 1 },
  lean: { tip: 0xf2efe6, end: 0xbdb8ae, roughness: 0.5 },
  oily: { tip: 0x2a241c, end: 0x1e1a14, roughness: 0.15 },
  worn: { tip: 0xb8925e, end: 0x5e4e3e, roughness: 0.8 },
};

/**
 * The old spark plug, nose up: its terminal nut at the bottom (y 0, where your fingers are), the white ribbed insulator, the steel hex,
 * the thread, and at the top the nose coloured by the reading, the centre and side electrodes with the gap between them (a worn one's
 * electrode rounded and the gap wider), and a feeler gauge's blade in the gap, coming up from below.
 */
export function buildPlugPart(reading: PartReading): THREE.Group {
  const g = new THREE.Group();
  g.name = 'held-plug';
  const spin = new THREE.Group();
  g.add(spin);
  g.userData.spin = spin;
  const nose = NOSE[reading.kind] ?? NOSE.healthy;
  const steel = std(0x9a9a96, 0.35, 0.8);
  const plated = std(0xc8c6be, 0.3, 0.7);
  const ceramic = std(0xf4f1ea, 0.35);
  // The terminal nut, and the insulator with its ribs.
  add(spin, new THREE.CylinderGeometry(0.0035, 0.0035, 0.008, 12), plated, 0, 0.004, 0);
  add(spin, new THREE.CylinderGeometry(0.0045, 0.006, 0.032, 16), ceramic, 0, 0.024, 0);
  for (let i = 0; i < 5; i++) add(spin, new THREE.TorusGeometry(0.0052, 0.0009, 6, 16).rotateX(Math.PI / 2), ceramic, 0, 0.012 + i * 0.0045, 0);
  add(spin, new THREE.CylinderGeometry(0.0062, 0.0075, 0.006, 16), ceramic, 0, 0.042, 0);
  // The hex (16 mm across the flats), its crimped top, and the sealing washer under it.
  add(spin, new THREE.CylinderGeometry(0.0092, 0.0092, 0.011, 6), plated, 0, 0.0505, 0);
  add(spin, new THREE.CylinderGeometry(0.0078, 0.0092, 0.003, 16), plated, 0, 0.0445, 0);
  add(spin, new THREE.CylinderGeometry(0.0082, 0.0082, 0.0015, 18), steel, 0, 0.0565, 0);
  // The thread: a core with rings round it.
  add(spin, new THREE.CylinderGeometry(0.0062, 0.0062, 0.019, 16), steel, 0, 0.0665, 0);
  for (let i = 0; i < 12; i++) add(spin, new THREE.TorusGeometry(0.0064, 0.0006, 4, 16).rotateX(Math.PI / 2), steel, 0, 0.058 + i * 0.0015, 0);
  // The shell's end, sooted or oily as the reading says, and the insulator tip inside it.
  add(spin, new THREE.TorusGeometry(0.0055, 0.0011, 6, 16).rotateX(Math.PI / 2), std(nose.end, nose.roughness, 0.3), 0, 0.0762, 0);
  add(spin, new THREE.CylinderGeometry(0.0016, 0.0032, 0.004, 12), std(nose.tip, nose.roughness), 0, 0.0765, 0);
  // The centre electrode, and the side electrode bent over it: the gap between them is the reading's, in millimetres.
  const gap = (reading.gap ?? 0.7) / 1000;
  const worn = reading.kind === 'worn';
  const tipTop = 0.0795;
  add(spin, worn ? new THREE.SphereGeometry(0.0011, 10, 8) : new THREE.CylinderGeometry(0.001, 0.001, 0.002, 10), std(0xb7b3aa, 0.4, 0.8), 0, tipTop - 0.001, 0);
  const side = std(reading.kind === 'rich' ? 0x2a2622 : 0x8c8478, 0.6, 0.6);
  add(spin, new THREE.BoxGeometry(0.0026, 0.0055, 0.0013), side, 0.0055, tipTop - 0.0012, 0);
  add(spin, new THREE.BoxGeometry(0.0068, 0.0013, 0.0026), side, 0.0025, tipTop + gap + 0.00065, 0);
  // The feeler gauge: its blade slid into the gap from your side and a little to the right, falling away towards you out of the bottom of
  // the view to the rest of the gauge in your other hand (it doesn't turn with the plug).
  const gauge = new THREE.Group();
  gauge.name = 'gauge'; // left out of a plug lying on the bench or in the scrap bin (workshop/scrapBin.ts)
  const along = new THREE.Vector3(0.6, -0.35, 1).normalize();
  const len = 0.12; // its far end, at (0.059, 0.046, 0.098), is out of shot
  const b = add(gauge, new THREE.BoxGeometry(0.004, len, gap * 0.9), std(0xb9bcbe, 0.25, 0.85), 0, 0, 0);
  b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  b.position.set((along.x * len) / 2, tipTop + gap / 2 + (along.y * len) / 2, (along.z * len) / 2);
  g.add(gauge);
  return g;
}

// The filter's paper by how clogged it is: cream when clean, through dust to caked mud.
const PAPER = [new THREE.Color(0xe9dfb8), new THREE.Color(0xa58c62), new THREE.Color(0x56432d)];

function paperColour(clog: number) {
  const t = Math.max(0, Math.min(1, clog)) * 2;
  return t < 1 ? PAPER[0].clone().lerp(PAPER[1], t) : PAPER[1].clone().lerp(PAPER[2], t - 1);
}

/**
 * The air filter, a pleated panel standing on its long bottom edge (y 0, where your hand is under it): a moulded rubber rim, the pleats
 * folded front to back, coloured by how clogged it is, with lumps of mud in the folds when it is caked and a dusty bloom when dusty.
 */
export function buildFilterPart(reading: PartReading): THREE.Group {
  const g = new THREE.Group();
  g.name = 'held-filter';
  const spin = new THREE.Group();
  g.add(spin);
  g.userData.spin = spin;
  const W = 0.22;
  const H = 0.15;
  const D = 0.04;
  const rubber = std(0x2b2724, 0.85);
  // The rim, all four sides, with a lip round the front face.
  add(spin, new THREE.BoxGeometry(W, 0.012, D), rubber, 0, 0.006, 0);
  add(spin, new THREE.BoxGeometry(W, 0.012, D), rubber, 0, H - 0.006, 0);
  add(spin, new THREE.BoxGeometry(0.012, H - 0.024, D), rubber, -W / 2 + 0.006, H / 2, 0);
  add(spin, new THREE.BoxGeometry(0.012, H - 0.024, D), rubber, W / 2 - 0.006, H / 2, 0);
  add(spin, new THREE.BoxGeometry(W + 0.012, 0.004, 0.006), rubber, 0, H + 0.001, D / 2 + 0.002); // proud of the rim's face, so the two never share a plane
  add(spin, new THREE.BoxGeometry(W + 0.012, 0.004, 0.006), rubber, 0, -0.001, D / 2 + 0.002);
  // The pleats: thin panels folded alternately towards and away from you, darker in the folds.
  const clog = reading.clog ?? 0;
  const paper = std(paperColour(clog), 0.95);
  const fold = std(paperColour(Math.min(1, clog + 0.15)).multiplyScalar(0.8), 1);
  g.userData.paper = paper;
  g.userData.fold = fold;
  const n = 22;
  const pitch = (W - 0.024) / n;
  const face = Math.hypot(pitch / 2, D * 0.9);
  const lean = Math.atan2(pitch / 2, D * 0.9);
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.012 + pitch * (i + 0.25);
    for (const [dx, a] of [[0, lean], [pitch / 2, -lean]] as const) {
      const p = add(spin, new THREE.BoxGeometry(0.0006, H - 0.024, face), paper, x + dx, H / 2, 0);
      p.rotation.y = a;
    }
    add(spin, new THREE.BoxGeometry(0.0015, H - 0.024, 0.0015), fold, x + pitch * 0.5, H / 2, -D * 0.45);
  }
  // Muck: a dusty bloom across the face, or lumps of dried mud wedged in the folds.
  if (reading.kind === 'caked') {
    const mud = std(0x3e2f1f, 1);
    for (let i = 0; i < 26; i++) {
      const s = 0.004 + ((i * 37) % 7) * 0.0012;
      const m = add(spin, new THREE.DodecahedronGeometry(s, 0), mud, -W / 2 + 0.02 + ((i * 53) % 100) / 100 * (W - 0.04), 0.02 + ((i * 29) % 100) / 100 * (H - 0.04), D * 0.42);
      m.scale.set(1.4, 1, 0.6);
    }
  } else if (reading.kind === 'dusty') {
    const dust = new THREE.MeshStandardMaterial({ color: 0x8c7656, roughness: 1, transparent: true, opacity: 0.45 });
    add(spin, new THREE.BoxGeometry(W - 0.03, H * 0.55, 0.001), dust, 0, H * 0.3, D * 0.46);
  }
  return g;
}

/**
 * The piston off a two-stroke, on its con-rod: the rod's lower end is where you hold it (below the view), the gudgeon pin's bosses, the
 * skirt, the ring grooves and rings, and a crown black with carbon. The side facing you shows the reading: a few bright scuffs on the
 * skirt (light), dark scores down one side and the rings stuck (deep), or aluminium smeared and torn down it (seized).
 */
export function buildPistonPart(reading: PartReading): THREE.Group {
  const g = new THREE.Group();
  g.name = 'held-piston';
  const spin = new THREE.Group();
  g.add(spin);
  g.userData.spin = spin;
  const R = 0.033;
  const alu = std(0xb9b8b1, 0.45, 0.75);
  const rodSteel = std(0x5c5d5e, 0.4, 0.85);
  // The con-rod, from the pin down out of the view, with its I-section flanges.
  add(spin, new THREE.BoxGeometry(0.012, 0.11, 0.006), rodSteel, 0, -0.03, 0);
  add(spin, new THREE.BoxGeometry(0.003, 0.106, 0.012), rodSteel, -0.0058, -0.03, 0);
  add(spin, new THREE.BoxGeometry(0.003, 0.106, 0.012), rodSteel, 0.0058, -0.03, 0);
  add(spin, new THREE.TorusGeometry(0.0085, 0.004, 8, 16), rodSteel, 0, 0.022, 0);
  // The skirt, open at the bottom, and the crown.
  add(spin, new THREE.CylinderGeometry(R, R, 0.05, 32, 1, true), alu, 0, 0.025, 0).material.side = THREE.DoubleSide;
  add(spin, new THREE.CylinderGeometry(R * 0.995, R, 0.012, 32), alu, 0, 0.056, 0);
  const carbon = std(0x1a1714, 0.9);
  add(spin, new THREE.CylinderGeometry(R * 0.97, R * 0.97, 0.0015, 32), carbon, 0, 0.0625, 0);
  // The ring grooves and rings: dark grooves with a steel ring in each (stuck in a black gum when deep or seized).
  const stuck = reading.kind !== 'light';
  for (const y of [0.0525, 0.0465]) {
    add(spin, new THREE.TorusGeometry(R + 0.0002, 0.0007, 6, 32).rotateX(Math.PI / 2), stuck ? carbon : std(0x6e6d6a, 0.4, 0.8), 0, y, 0);
  }
  // The gudgeon pin through its bosses either side, with circlips.
  for (const s of [-1, 1]) {
    add(spin, new THREE.CylinderGeometry(0.008, 0.008, 0.006, 16).rotateZ(Math.PI / 2), alu, s * (R - 0.002), 0.022, 0);
    add(spin, new THREE.CylinderGeometry(0.0058, 0.0058, 0.0062, 14).rotateZ(Math.PI / 2), rodSteel, s * (R - 0.0018), 0.022, 0);
  }
  // The marks on the side facing you (+z), and the far side's few.
  const MARKS: Record<string, { n: number, len: number, colour: number, width: number } | undefined> = { light: { n: 4, len: 0.012, colour: 0xe4e4de, width: 0.0012 }, deep: { n: 9, len: 0.04, colour: 0x3c3a36, width: 0.0016 }, seized: { n: 7, len: 0.045, colour: 0xd7d6cf, width: 0.004 } };
  const marks = MARKS[reading.kind] ?? null;
  if (marks) {
    const m = std(marks.colour, reading.kind === 'deep' ? 0.9 : 0.3, 0.8);
    for (let i = 0; i < marks.n; i++) {
      const a = -0.5 + (i / Math.max(1, marks.n - 1)) * 0.9 + ((i * 17) % 5) * 0.02;
      const len = marks.len * (0.7 + ((i * 31) % 10) / 30);
      const s = add(spin, new THREE.BoxGeometry(marks.width, len, 0.0012), m, Math.sin(a) * (R + 0.0003), 0.004 + len / 2 + ((i * 13) % 4) * 0.002, Math.cos(a) * (R + 0.0003));
      s.rotation.y = a;
    }
    if (reading.kind === 'seized') {
      // Aluminium torn off the bore and welded back on in lumps.
      const smear = std(0xa6a59f, 0.7, 0.6);
      for (let i = 0; i < 6; i++) {
        const a = -0.4 + i * 0.16;
        const lump = add(spin, new THREE.SphereGeometry(0.004, 8, 6), smear, Math.sin(a) * R, 0.018 + ((i * 7) % 5) * 0.006, Math.cos(a) * R);
        lump.scale.set(1.2, 2, 0.4);
        lump.rotation.y = a;
      }
    }
  }
  return g;
}

/**
 * The chain, held up by both ends above the view and hanging between your hands in a loop: the deeper the loop, the more it has
 * stretched (the reading's `CHAIN_HANG`). Side plates and rollers, oily black, or rust orange when it is bone dry.
 */
export function buildChainPart(reading: PartReading): THREE.Group {
  const g = new THREE.Group();
  g.name = 'held-chain';
  g.userData.spin = null;
  const hang = CHAIN_HANG[reading.kind] ?? CHAIN_HANG.snug;
  const half = 0.15;
  // A hanging loop between (-half, 0) and (half, 0) with its bottom at -hang: two straight-ish arms falling into a rounded bottom.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-half, 0, 0),
    new THREE.Vector3(-half * 0.8, -hang * 0.55, 0),
    new THREE.Vector3(-half * 0.45, -hang * 0.92, 0.004),
    new THREE.Vector3(0, -hang, 0.006),
    new THREE.Vector3(half * 0.45, -hang * 0.92, 0.004),
    new THREE.Vector3(half * 0.8, -hang * 0.55, 0),
    new THREE.Vector3(half, 0, 0),
  ]);
  const pitch = 0.0127; // a 428 chain's
  const n = Math.floor(curve.getLength() / pitch);
  const dry = reading.dry;
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0165, 0.0072, 0.0012), std(dry ? 0x8a4c24 : 0x46443f, dry ? 0.95 : 0.35, dry ? 0.3 : 0.8), n * 2);
  const rollers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0075, 10).rotateX(Math.PI / 2), std(dry ? 0x9b5a2c : 0x77756f, dry ? 0.9 : 0.3, 0.8), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(d.y, d.x));
    // Inner and outer links alternate: the outer plates stand a little further out.
    const out = i % 2 ? 0.0052 : 0.0042;
    for (const s of [-1, 1]) {
      m.compose(new THREE.Vector3(p.x, p.y, p.z + s * out), q, one);
      plates.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m);
    }
    const r = curve.getPointAt(i / n);
    m.compose(r, q, one);
    rollers.setMatrixAt(i, m);
  }
  g.add(plates, rollers);
  return g;
}

const BUILDERS: Record<string, ((reading: PartReading) => THREE.Group) | undefined> = { plug: buildPlugPart, filter: buildFilterPart, piston: buildPistonPart, chain: buildChainPart };

/** The filter's paper coloured for how clogged it is, on a model of its kind (buildFilterPart). */
function colourFilter(model: THREE.Object3D, clog = 0) {
  model.userData.paper.color.copy(paperColour(clog));
  model.userData.fold.color.copy(paperColour(Math.min(1, clog + 0.15)).multiplyScalar(0.8));
}

const shelfKey = (r: PartReading) => `${r.part}:${r.kind}${r.part === 'chain' && r.dry ? ':dry' : ''}`;

/**
 * Every part at every reading, made once at load and handed out again each time one is held up (#1806): it was a part's whole model built in
 * the frame you took it off. A reading's kind decides its model; the filter's paper, which goes by how clogged it is, is coloured in place.
 */
export class PartShelf {
  declare models: Map<string, THREE.Group>;

  constructor() {
    this.models = new Map();
    for (const [part, kinds] of Object.entries(PART_READINGS)) {
      for (const kind of kinds ?? []) {
        for (const dry of part === 'chain' ? [false, true] : [false]) {
          const r = { part, kind, gap: PLUG_GAP[kind], hang: CHAIN_HANG[kind], dry };
          this.models.set(shelfKey(r), buildHeldPart(r));
        }
      }
    }
  }

  /** The model for `reading` (heldPart.ts partReading), as built for it, out of wherever it was last left. */
  take(reading: PartReading): THREE.Group {
    let m = this.models.get(shelfKey(reading));
    if (!m) {
      m = buildHeldPart(reading);
      this.models.set(shelfKey(reading), m);
    }
    m.removeFromParent();
    m.rotation.order = 'XYZ'; // laid flat on the bench it was turned in another order
    turnPart(m, 0);
    if (reading.part === 'filter') colourFilter(m, reading.clog);
    return m;
  }

  /**
   * A copy of the model for `reading` sharing its geometry and materials, so nothing is built for it in play: an old part lying on the
   * bench, in your hands or in the scrap bin (#2190), still and with the plug's feeler gauge left out, as that was in your other hand.
   */
  copy(reading: PartReading): THREE.Group {
    const m = this.models.get(shelfKey(reading)) ?? this.take(reading);
    const kept = m.userData;
    m.userData = {}; // its turning group, which a copy would otherwise write out whole
    const c = m.clone();
    m.userData = kept;
    c.rotation.set(0, 0, 0);
    const spin = c.children[0];
    if (spin) spin.rotation.set(0, 0, 0);
    const gauge = c.getObjectByName('gauge');
    if (gauge) gauge.visible = false;
    return c;
  }
}

/** The model for a reading from heldPart.ts partReading: a TypeError naming a part with no builder, as calling none threw. */
export const buildHeldPart = (reading: PartReading): THREE.Group => {
  const build = BUILDERS[reading.part];
  if (!build) throw new TypeError(`no model for a held ${reading.part}`);
  return build(reading);
};

/** Turns a part to `angle` about its own axis (one that doesn't turn, the chain, ignores it). */
export function turnPart(model: THREE.Object3D, angle: number): void {
  if (model.userData.spin) model.userData.spin.rotation.y = angle;
}
