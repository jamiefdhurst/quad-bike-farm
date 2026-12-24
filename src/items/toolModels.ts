import * as THREE from 'three';
import { TOOLS } from './toolKit.ts';
import { TOOL_SHAPES } from './toolShapes.ts';
import { streamFor } from '../world/propStreams.ts';
import { brassMaterial, workshopMaterial } from '../world/kits/workshop.ts';

export { TOOL_SHAPES };

// The kit's hand tools (#517), one model each. Every tool is built standing up in its own frame: the end you'd hold at the origin, its working
// end up the +y axis, and the face you'd see on the board towards +z, so the board hangs them as built, the toolbox's trays lay them flat
// (turned a quarter about x) and your hand holds them by the origin (heldView.ts). Chrome worn and oily at the jaws, handles grimy with
// fingerprints. `TOOL_SHAPES` gives each one's length, where its hook goes on the board and the flat shapes its painted outline is drawn
// from (toolBoardModel.js).

const mat = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

/** A small seeded random, so a tool looks the same every game. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('a tool\'s texture has no 2D canvas');
  return [c, ctx];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Grease smudges and a greasy thumb's whorls over whatever is drawn on `ctx`. */
export function grime(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, n = 10, dark = '30,24,18', prints = true): void {
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h;
    const r = (0.03 + random() * 0.08) * Math.max(w, h);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${dark},${0.12 + random() * 0.2})`);
    g.addColorStop(1, `rgba(${dark},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < (prints ? Math.ceil(n / 3) : 0); i++) {
    const fx = random() * w;
    const fy = random() * h;
    const s = Math.max(w, h) / 200;
    ctx.strokeStyle = `rgba(${dark},0.22)`;
    ctx.lineWidth = Math.max(0.8, s * 0.5);
    const tilt = random() * Math.PI;
    for (let r = 1.2; r < 6; r += 1.1) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, r * 0.75 * s, r * s, tilt, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

interface ToolMaterials {
  chrome: THREE.MeshStandardMaterial;
  oily: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
}
let shared: ToolMaterials | null = null;
/** The materials every tool shares, made once: brushed chrome, chrome dark with oil for the jaws, and plain steel and rubber. */
function materials(): ToolMaterials {
  if (shared) return shared;
  const random = seeded(517);
  const [cc, cx] = canvas(256, 64);
  cx.fillStyle = '#b7babd';
  cx.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 120; i++) {
    cx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '60,62,66'},${0.05 + random() * 0.12})`;
    cx.fillRect(0, random() * 64, 256, 1); // the brushed grain along the shaft
  }
  grime(cx, 256, 64, random, 6, '50,44,36');
  const [oc, ox] = canvas(128, 128);
  ox.fillStyle = '#8b8d8f';
  ox.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    ox.fillStyle = `rgba(${random() < 0.6 ? '25,20,14' : '200,200,205'},${0.08 + random() * 0.2})`;
    ox.fillRect(random() * 128, random() * 128, 2 + random() * 20, 1 + random() * 4); // oil worked into the jaws, and bright where they bite
  }
  grime(ox, 128, 128, random, 10, '20,16,12');
  shared = {
    chrome: mat(0xffffff, { map: texture(cc), roughness: 0.3, metalness: 0.85 }),
    oily: mat(0xffffff, { map: texture(oc), roughness: 0.45, metalness: 0.75 }),
    steel: workshopMaterial('steel', { oil: 0.4 }), // worn bright in streaks, scratched and oily (#1358)
    black: workshopMaterial('plastic', { colour: '#1b1b1c', chips: 0.6, dust: 0.2 }),
    rubber: workshopMaterial('rubber', { dust: 0.3 }),
    brass: brassMaterial(),
  };
  return shared;
}

/**
 * A wooden handle's grain (#1358), from its own stream so no tool's draws move: dark lines wandering along it (canvas y, along the handle), the
 * odd knot they part round, and the middle worn darker and smoother where the hand holds it.
 */
function woodGrain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const random = streamFor('tool handle grain');
  for (let i = 0; i < 26; i++) {
    const x0 = random() * w;
    ctx.strokeStyle = `rgba(60,36,16,${0.12 + random() * 0.18})`;
    ctx.lineWidth = 0.6 + random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    for (let y = 0; y <= h; y += 16) ctx.lineTo(x0 + Math.sin(y * 0.03 + i) * (2 + random() * 3), y);
    ctx.stroke();
  }
  for (let k = 0; k < 2; k++) {
    const kx = random() * w;
    const ky = 40 + random() * (h - 80);
    ctx.fillStyle = 'rgba(70,40,18,0.55)';
    ctx.beginPath();
    ctx.ellipse(kx, ky, 3 + random() * 3, 6 + random() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const held = ctx.createLinearGradient(0, h * 0.3, 0, h * 0.8);
  held.addColorStop(0, 'rgba(40,24,10,0)');
  held.addColorStop(0.5, 'rgba(40,24,10,0.22)');
  held.addColorStop(1, 'rgba(40,24,10,0)');
  ctx.fillStyle = held;
  ctx.fillRect(0, h * 0.3, w, h * 0.5);
}

/** A grimy handle's material: a plastic or wooden colour, with streaks, smudges and fingerprints. */
function handleMaterial(base: string, random: () => number, { plastic = true, chewed = false } = {}): THREE.MeshStandardMaterial {
  const [c, ctx] = canvas(128, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + random() * 0.07})`;
    const at = random() * 256;
    const width = 1 + random() * 3;
    if (plastic) ctx.fillRect(0, at, 128, width); // the moulding's lines round it
    else ctx.fillRect(at / 2, 0, width, 256); // the wood's grain, along it (#1358; the same draws, so nothing after them moves)
  }
  if (!plastic) woodGrain(ctx, 128, 256);
  grime(ctx, 128, 256, random, 12);
  if (chewed) {
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(40,28,10,${0.25 + random() * 0.3})`;
      ctx.fillRect(random() * 128, random() * 40, 2 + random() * 8, 2 + random() * 5); // tooth marks at the end
    }
  }
  return mat(0xffffff, { map: texture(c), roughness: plastic ? 0.4 : 0.75, ...(plastic ? { metalness: 0.05 } : {}) });
}

const box = (w: number, h: number, d: number, m: THREE.Material): THREE.Mesh => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r1: number, r2: number, h: number, m: THREE.Material, seg = 12): THREE.Mesh => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
function add<T extends THREE.Object3D>(g: THREE.Object3D, mesh: T, x = 0, y = 0, z = 0, name: string | null = null): T {
  mesh.position.set(x, y, z);
  if (name) mesh.name = name;
  g.add(mesh);
  return mesh;
}

/**
 * A combination spanner's flat: the shaft from the ring end's middle up to the open jaw, with the slot cut into the jaw, set off at its
 * fifteen degrees, as one outline (so the shaft and jaw share their faces), `t` thick, flat in the xy plane.
 */
function spannerFlat(len: number, r: number, slot: number, w: number, t: number): THREE.ExtrudeGeometry {
  const c = { x: 0, y: len - r };
  const dir = Math.PI / 2 + 0.26; // where the slot opens
  const at = (a: number, rr = r): [number, number] => [c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr];
  const d = Math.asin(w / 2 / r);
  const e = Math.asin(slot / r);
  const s = new THREE.Shape();
  s.moveTo(w / 2, r);
  s.lineTo(...at(-Math.PI / 2 + d));
  s.absarc(c.x, c.y, r, -Math.PI / 2 + d, dir - e, false);
  // Into the slot, square at its bottom, and out again.
  const depth = r * 0.25;
  const [ix, iy] = [Math.cos(dir) * depth, Math.sin(dir) * depth];
  const [px, py] = [Math.cos(dir + Math.PI / 2) * slot, Math.sin(dir + Math.PI / 2) * slot];
  s.lineTo(c.x + ix - px, c.y + iy - py);
  s.lineTo(c.x + ix + px, c.y + iy + py);
  s.lineTo(...at(dir + e));
  s.absarc(c.x, c.y, r, dir + e, Math.PI * 1.5 - d, false);
  s.lineTo(-w / 2, r);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 });
  geo.translate(0, 0, -t / 2);
  return geo;
}

/** A combination spanner: the ring end at the bottom, the flat shaft, and the open end at the top. */
function spanner(size: number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  const len = size === 13 ? 0.17 : 0.14;
  const r = size / 1000 + 0.007; // the head round a nut that size
  const t = 0.005;
  const ring = add(g, new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.32, 8, 18), m.oily), 0, r, 0, 'spanner-ring');
  ring.scale.z = 0.9;
  add(g, new THREE.Mesh(spannerFlat(len, r, size / 2000, r * 0.95, t), [m.chrome, m.oily]), 0, 0, 0, 'spanner-shaft');
  return g;
}

/** The plug spanner: a tube with a hex at its top end and a tommy bar through the bottom, worn bright where it's turned. */
function plugSpanner(): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  add(g, cyl(0.004, 0.004, 0.12, m.steel, 8), 0, 0.012, 0, 'plug-bar').rotation.z = Math.PI / 2;
  add(g, cyl(0.0105, 0.0105, 0.093, m.chrome, 14), 0, 0.0585, 0, 'plug-tube'); // from the collar's top to the hex's foot
  add(g, cyl(0.0125, 0.0125, 0.03, m.oily, 6), 0, 0.12, 0, 'plug-hex');
  add(g, cyl(0.0115, 0.0115, 0.012, m.oily, 14), 0, 0.006, 0, 'plug-collar'); // the bar's end of the tube, a little fatter where the hole is
  return g;
}

/** A feeler gauge: its leaves fanned out from the pivot screw at the bottom, on a split ring. */
function feelerGauge(): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0012, 5, 16), m.steel), 0, -0.006, 0, 'feeler-ring');
  add(g, cyl(0.005, 0.005, 0.0165, m.brass, 8), 0, 0.006, 0, 'feeler-pivot').rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Group();
    const l = 0.075;
    add(leaf, box(0.011, l, 0.0006, i % 2 ? m.chrome : m.oily), 0, l / 2, 0, 'feeler-leaf');
    leaf.position.set(0, 0.006, (i - 1.5) * 0.0032); // fanned out on the pivot, each a little apart from the next
    leaf.rotation.z = (i - 1.5) * 0.2;
    leaf.userData.fan = { turn: leaf.rotation.z, z: leaf.position.z }; // fanned out as it lies; folded in one stack hung on the board (hangPose)
    g.add(leaf);
  }
  return g;
}

/** Pliers: dipped red handles from the bottom up to the joint, and the jaws above it. */
function pliers(random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  const grip = handleMaterial('#b3261e', random);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    add(arm, box(0.011, 0.11, 0.007, grip), 0, 0.055, 0, 'pliers-grip');
    add(arm, box(0.008, 0.03, 0.006, m.chrome), 0, 0.125, 0, 'pliers-arm'); // on from the grip's end
    arm.position.set(s * 0.0095, 0.0, 0);
    arm.rotation.z = -s * 0.11;
    arm.userData.pivot = { side: s, x: arm.position.x, z: arm.rotation.z }; // shut; opened about the joint hung on the board (hangPose)
    g.add(arm);
    const jaw = add(g, box(0.008, 0.05, 0.0065, m.oily), s * 0.0043, 0.165, s * 0.0032, 'pliers-jaw'); // the two jaws cross over each other at the joint
    jaw.rotation.z = s * 0.06;
    jaw.userData.pivot = { side: -s, x: jaw.position.x, y: jaw.position.y, z: jaw.rotation.z };
  }
  add(g, cyl(0.0105, 0.0105, 0.019, m.chrome, 12), 0, 0.137, 0, 'pliers-joint').rotation.x = Math.PI / 2;
  return g;
}

/** A dial tyre gauge: the round dial at the top, its short hose, and the chuck at the bottom. */
function tyreGauge(random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  add(g, cyl(0.006, 0.0065, 0.022, m.brass, 10), 0, 0.011, 0, 'gauge-chuck');
  add(g, cyl(0.0045, 0.0045, 0.05, m.rubber, 8), 0, 0.047, 0, 'gauge-hose');
  const body = new THREE.CylinderGeometry(0.03, 0.03, 0.022, 24);
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#ece8dc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1a1a1a';
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.lineWidth = i % 2 ? 2 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
    ctx.lineTo(128 + Math.cos(a) * (i % 2 ? 88 : 80), 128 + Math.sin(a) * (i % 2 ? 88 : 80));
    ctx.stroke();
    if (i % 2 === 0) ctx.fillText(String(i), 128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62);
  }
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('PSI', 128, 170);
  ctx.strokeStyle = '#a51b16';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(Math.PI * 1.2) * 90, 128 + Math.sin(Math.PI * 1.2) * 90); // the needle, at rest a little off zero
  ctx.stroke();
  grime(ctx, 256, 256, random, 5);
  // The face is the body's end (turned, the cylinder's top faces you), and a chrome bezel rolled round its rim.
  const face = texture(c);
  face.center.set(0.5, 0.5);
  face.rotation = Math.PI / 2; // the cap's own way round is a quarter turn off: so "PSI" reads across, the scale's gap at the foot (#2188)
  add(g, new THREE.Mesh(body, [m.chrome, mat(0xffffff, { map: face, roughness: 0.3 }), m.chrome]), 0, 0.1, 0, 'gauge-body').rotation.x = Math.PI / 2;
  add(g, new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.003, 8, 24), m.chrome), 0, 0.1, 0.011, 'gauge-bezel');
  return g;
}

/** A screwdriver: a fluted handle at the bottom, the shaft, and a flat or cross tip at the top. A chewed one has its end gnawed out of round. */
function screwdriver(colour: string, cross: boolean, chewed: boolean, random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  const handleM = handleMaterial(colour, random, { chewed });
  const geo = new THREE.CylinderGeometry(0.014, 0.0125, 0.1, 8, 6);
  if (chewed) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.025) {
        const k = 1 - (0.12 + random() * 0.25) * ((-0.025 - y) / 0.025); // bitten down at the end, unevenly
        pos.setX(i, pos.getX(i) * k);
        pos.setZ(i, pos.getZ(i) * (k + (random() - 0.5) * 0.12));
        pos.setY(i, y + (random() - 0.5) * 0.004);
      }
    }
    geo.computeVertexNormals();
  }
  add(g, new THREE.Mesh(geo, handleM), 0, 0.05, 0, 'driver-handle');
  add(g, cyl(0.0105, 0.012, 0.012, handleM, 10), 0, 0.104, 0, 'driver-ferrule');
  add(g, cyl(0.0032, 0.0032, 0.1, m.chrome, 8), 0, 0.155, 0, 'driver-shaft');
  if (cross) {
    add(g, cyl(0.0006, 0.0034, 0.012, m.oily, 4), 0, 0.209, 0, 'driver-tip'); // ground to a four-sided point
  } else {
    add(g, box(0.0065, 0.012, 0.0014, m.oily), 0, 0.209, 0, 'driver-tip');
  }
  return g;
}

/** A wire brush: a wooden handle at the bottom and the block of steel bristles on the top half's face. */
function wireBrush(random: () => number): THREE.Group {
  const brass = materials().brass; // the shared materials are made by whichever tool is built first, as before; the brush's eyelet is brass
  const g = new THREE.Group();
  const wood = handleMaterial('#9a6a3a', random, { plastic: false });
  add(g, box(0.022, 0.2, 0.014, wood), 0, 0.1, 0, 'brush-stock');
  for (const z of [-0.0074, 0.0074]) add(g, new THREE.Mesh(new THREE.TorusGeometry(0.0042, 0.0011, 6, 14), brass), 0, 0.012, z, 'brush-eyelet'); // the hole it hangs by
  const [c, ctx] = canvas(64, 256);
  ctx.fillStyle = '#5d5f60';
  ctx.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '210,212,215' : '40,32,22'},0.6)`;
    ctx.fillRect(random() * 64, random() * 256, 1, 1 + random() * 2);
  }
  const bristle = mat(0xffffff, { map: texture(c), roughness: 0.6, metalness: 0.5 });
  for (let row = 0; row < 3; row++) add(g, box(0.006, 0.085, 0.012, bristle), (row - 1) * 0.0068, 0.15, 0.013, 'brush-bristles'); // set in the stock's face
  return g;
}

/** A pair of tyre levers side by side: flat steel bars, the spoon at the top bent forward, and a hole through the other end to hang them by. */
function tyreLevers(): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    add(l, box(0.016, 0.19, 0.005, m.chrome), 0, 0.115, 0, 'lever-bar');
    const spoon = add(l, box(0.023, 0.03, 0.005, m.oily), 0, 0.222, 0.004, 'lever-spoon');
    spoon.rotation.x = 0.35;
    add(l, new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0035, 8, 16), m.oily), 0, 0.012, 0, 'lever-eye'); // the rounded end, with its hole
    l.position.set(s * 0.012, 0, s * 0.003); // one lying a little in front of the other
    l.rotation.z = s * 0.03;
    g.add(l);
  }
  return g;
}

/**
 * A foot pump, side on: the base plate up the left, the pedal hinged to it at the bottom and opening out to the right, the cylinder
 * braced between them, a dial on the base and the hose coiled round. Hung on the board by the gap between pedal and base.
 */
function footPump(random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = '#2e5a8c';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '220,220,225' : '20,20,20'},${0.08 + random() * 0.2})`;
    ctx.fillRect(random() * 128, random() * 128, 2 + random() * 14, 1 + random() * 2); // chips in the paint
  }
  grime(ctx, 128, 128, random, 8);
  const paint = mat(0xffffff, { map: texture(c), roughness: 0.5, metalness: 0.3 });
  add(g, box(0.016, 0.2, 0.07, paint), -0.03, 0.1, 0, 'pump-base');
  const open = 0.38; // how far the pedal stands open from the base
  const pedal = new THREE.Group();
  pedal.position.set(-0.022, 0.01, 0);
  pedal.rotation.z = -open;
  add(pedal, box(0.01, 0.19, 0.064, paint), 0.005, 0.095, 0, 'pump-pedal');
  add(pedal, box(0.008, 0.08, 0.05, m.rubber), 0.013, 0.14, 0, 'pump-tread');
  g.add(pedal);
  add(g, cyl(0.006, 0.006, 0.08, m.steel, 8), -0.022, 0.01, 0, 'pump-hinge').rotation.x = Math.PI / 2;
  // The cylinder from the base out to the pedal, its rod into the pedal's underside.
  const strut = new THREE.Group();
  strut.position.set(-0.022, 0.13, 0);
  strut.rotation.z = -Math.PI / 2 + 0.22;
  add(strut, cyl(0.014, 0.014, 0.034, m.chrome, 14), 0, 0.017, 0, 'pump-cylinder');
  add(strut, cyl(0.004, 0.004, 0.024, m.steel, 8), 0, 0.044, 0, 'pump-rod');
  g.add(strut);
  const dial = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 16), [m.chrome, mat(0xeae6da, { roughness: 0.3 }), m.chrome]), -0.03, 0.05, 0.039, 'pump-dial');
  dial.rotation.x = Math.PI / 2; // its face the cylinder's end, out from the base's side
  const coil = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0045, 8, 24), m.rubber), -0.03, 0.15, 0.04, 'pump-hose');
  coil.scale.y = 1.3;
  return g;
}

/** A socket set in its case: a steel case with a carry handle at the top, two catches, its lid pushed in by a dent. */
function socketSet(random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  const [c, ctx] = canvas(256, 128);
  ctx.fillStyle = '#5a5e62';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '200,200,205' : '20,18,16'},${0.06 + random() * 0.18})`;
    ctx.fillRect(random() * 256, random() * 128, 2 + random() * 30, 1 + random() * 2); // scratches
  }
  ctx.fillStyle = '#b8b2a0';
  ctx.fillRect(84, 50, 88, 28); // the maker's plate, with only the sizes on it
  ctx.fillStyle = '#222';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1/4" - 1/2"', 128, 70);
  grime(ctx, 256, 128, random, 10);
  const caseM = mat(0xffffff, { map: texture(c), roughness: 0.5, metalness: 0.5 });
  const w = 0.3;
  const h = 0.17;
  add(g, box(w, h, 0.03, caseM), 0, h / 2 + 0.02, -0.018, 'socket-base');
  const lidGeo = new THREE.BoxGeometry(w, h, 0.03, 12, 8, 1);
  const pos = lidGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < 0.01) continue; // only the lid's front face takes the dent
    const dx = pos.getX(i) - 0.07;
    const dy = pos.getY(i) - 0.02;
    pos.setZ(i, pos.getZ(i) - 0.009 * Math.exp(-(dx * dx + dy * dy) / 0.0012));
  }
  lidGeo.computeVertexNormals();
  add(g, new THREE.Mesh(lidGeo, caseM), 0, h / 2 + 0.02, 0.0125, 'socket-lid');
  for (const s of [-1, 1]) {
    add(g, box(0.022, 0.03, 0.006, m.chrome), s * 0.1, h + 0.012, 0.03, 'socket-catch');
    add(g, box(0.008, 0.024, 0.012, m.steel), s * 0.05, h + 0.032, -0.003, 'socket-handle-post');
  }
  add(g, cyl(0.007, 0.007, 0.1, m.black, 8), 0, h + 0.046, -0.003, 'socket-handle').rotation.z = Math.PI / 2; // its ends in the posts
  return g;
}

/** A claw hammer: a wooden shaft from the bottom, the steel head across its top. */
function hammer(random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  const wood = handleMaterial('#a3743f', random, { plastic: false });
  add(g, cyl(0.011, 0.014, 0.3, wood, 10), 0, 0.15, 0, 'hammer-shaft').scale.z = 0.75;
  add(g, box(0.034, 0.03, 0.026, m.oily), 0, 0.305, 0, 'hammer-eye');
  add(g, cyl(0.013, 0.012, 0.04, m.oily, 12), 0.035, 0.305, 0, 'hammer-face').rotation.z = Math.PI / 2;
  const claw = add(g, box(0.06, 0.016, 0.018, m.steel), -0.045, 0.298, 0, 'hammer-claw');
  claw.rotation.z = 0.3;
  return g;
}

/** A points file: a thin steel blade in a little red handle. */
function pointsFile(random: () => number): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  add(g, cyl(0.007, 0.006, 0.06, handleMaterial('#a7231c', random), 8), 0, 0.03, 0, 'file-handle');
  add(g, box(0.007, 0.09, 0.0012, m.oily), 0, 0.105, 0, 'file-blade');
  return g;
}

const BUILD: Record<string, (random: () => number) => THREE.Group> = {
  plugSpanner: () => plugSpanner(),
  spanner10: () => spanner(10),
  spanner13: () => spanner(13),
  feelerGauge: () => feelerGauge(),
  pliers: (r) => pliers(r),
  tyreGauge: (r) => tyreGauge(r),
  flatScrewdriver: (r) => screwdriver('#c22a20', false, false, r),
  wireBrush: (r) => wireBrush(r),
  tyreLevers: () => tyreLevers(),
  footPump: (r) => footPump(r),
  socketSet: (r) => socketSet(r),
  crossScrewdriver: (r) => screwdriver('#e3b51e', true, true, r),
  hammer: (r) => hammer(r),
  pointsFile: (r) => pointsFile(r),
};

const JOINT = 0.137; // the pliers' joint, up from the handles' ends
const PLIERS_OPEN = 0.25; // how far each handle swings out about the joint, hung open over its peg (radians)

/** Turns a part of the pliers `a` about the joint from where it was built. */
function aboutJoint(o: THREE.Object3D, a: number): void {
  const p = o.userData.pivot;
  const y0 = p.y ?? 0;
  const [dx, dy] = [p.x, y0 - JOINT]; // from the joint
  o.position.x = dx * Math.cos(a) - dy * Math.sin(a);
  o.position.y = JOINT + dx * Math.sin(a) + dy * Math.cos(a);
  o.rotation.z = p.z + a;
}

/**
 * A tool as it hangs on the board (#2188), or back as it is anywhere else: the pliers opened over their peg, handles down, and the feeler
 * gauge's leaves folded together. The rest hang as they are.
 */
export function hangPose(model: THREE.Object3D, id: string, hung: boolean): void {
  if (id === 'pliers') {
    for (const o of model.children) {
      const side = o.userData.pivot?.side;
      if (side) aboutJoint(o, hung ? side * PLIERS_OPEN : 0);
    }
  } else if (id === 'feelerGauge') {
    // Folded, the leaves close up into one stack on the pivot: drawn as the first leaf four thick, the rest in it, as leaves a leaf's
    // thickness apart would lie on one plane and flicker.
    let first = true;
    for (const o of model.children) {
      const fan = o.userData.fan;
      if (!fan) continue;
      o.rotation.z = hung ? 0 : fan.turn;
      o.position.z = hung ? 0 : fan.z;
      o.scale.z = hung && first ? 4 : 1;
      o.visible = !hung || first;
      first = false;
    }
  }
}

/** One tool's model, named `tool-<id>`, casting and taking shadows. */
export function buildToolModel(id: string, random: () => number = seeded(id.length * 97 + id.charCodeAt(0))): THREE.Group {
  const g = BUILD[id](random);
  g.name = `tool-${id}`;
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** Every tool's model, by id. */
export function buildToolModels(): Record<string, THREE.Group> {
  return Object.fromEntries(TOOLS.map((t) => [t.id, buildToolModel(t.id)]));
}
