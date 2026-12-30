import * as THREE from 'three';
import { buildQuadModel, poseSuspension } from './quadModel.ts';
import { REAR_RACK } from './farm300Body.ts';
import { buildTipTrailerModel, TIP_TRAILER_SPEC } from './tipTrailerModel.ts';
import { WHEELS } from './quadPhysics.ts';
import { mergeStatic, rod } from './quadGeometry.ts';
import { context2d } from '../core/pageElement.ts';
import type { QuadLook, TrailerLook } from '../world/neighbourFarm.ts';

// The neighbour's two working vehicles (#925), parked in her yard as scenery: the farm quad she moves the herd with, and the tipping trailer she carries feed and
// bedding in. Both are the farm's own models (the Farm 300's body and the tipper) with what use does to them; vehicleBodies.ts `MODELS` builds them like any other,
// and `look` is what the farm's seed dealt (neighbourFarm.js `dealNeighbourVehicles`, where the looks' types are), so no two farms' are alike.

export const FARM_QUAD_GROUND_OFFSET = -0.36; // chassis origin to the ground at rest, as vehicle/quad.ts has it
export const FARM_QUAD_LAYOUT = { wheels: WHEELS.map((w) => ({ ...w, radius: 0.3 })) };
export const TIP_TRAILER_LAYOUT = { wheels: [{ name: 'wheelLeft', x: TIP_TRAILER_SPEC.halfWidth + 0.11, z: 0, radius: TIP_TRAILER_SPEC.wheelRadius }, { name: 'wheelRight', x: -(TIP_TRAILER_SPEC.halfWidth + 0.11), z: 0, radius: TIP_TRAILER_SPEC.wheelRadius }] };

/** What the farm seed deals when nothing has (a test, a layout without a deal): the same look every time. */
export const DEFAULT_QUAD_LOOK: QuadLook = { fade: 0.5, crate: 0x2c5ea6, blanket: 0, mud: 1, seed: 3 };
// `dropSide` is the side let down on its hinges: -1 is the vehicle's right, the west side as it stands by the barn door, away from where you come into the yard.
export const DEFAULT_TRAILER_LOOK: TrailerLook = { rust: 0.55, straw: 0.5, tarp: 0x2f5f8a, dropSide: -1, seed: 5 };

const rnd = (seed: number): (() => number) => {
  let n = (seed * 2654435761) % 2147483647 || 1;
  return () => ((n = (n * 16807) % 2147483647) / 2147483647);
};

const MUD = [new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x5f4b34, roughness: 1 })];
const CORD = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
const HOOK = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.4, metalness: 0.7 });

/** A dog's blanket's weave: a tartan of two stripes over a dull red, on a canvas; the colour alone with no canvas. Four to choose from (`kind`). */
function blanketMaterial(kind: number): THREE.MeshStandardMaterial {
  const bases = [['#6b2a24', '#2c4a34', '#c9a24a'], ['#2f3e56', '#7a2a26', '#d4c8a8'], ['#4a3a2a', '#6a7a4a', '#b8b0a0'], ['#3a4a3a', '#8a6a2a', '#c8c0a8']];
  const [base, a, b] = bases[kind % bases.length];
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ color: base, roughness: 1 });
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = context2d(c, 'A dog\'s blanket');
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.globalAlpha = 0.7;
  g.fillStyle = a;
  for (const p of [8, 40]) {
    g.fillRect(p, 0, 9, 64);
    g.fillRect(0, p, 64, 9);
  }
  g.globalAlpha = 0.9;
  g.fillStyle = b;
  for (const p of [28, 52]) {
    g.fillRect(p, 0, 2, 64);
    g.fillRect(0, p, 64, 2);
  }
  g.globalAlpha = 0.18; // the worn nap: dog hair and dirt
  for (let i = 0; i < 90; i++) {
    g.fillStyle = i % 2 ? '#e8dcc0' : '#222';
    g.fillRect((i * 37) % 64, (i * 23) % 64, 2 + (i % 3), 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  return new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 1, side: THREE.DoubleSide });
}

/** The Farm 300's seat, measured off its model (#2331): how far out its side is at each height, in rows from the tank back to the pillion's pad. */
const SEAT_SIDE_Y = [0.89, 0.88, 0.86, 0.84, 0.79, 0.76, 0.73];
const SEAT_SIDES: readonly (readonly [number, readonly number[]])[] = [
  [-0.04, [0.074, 0.089, 0.106, 0.118, 0.143, 0.154, 0.167]], [-0.12, [0.099, 0.116, 0.134, 0.144, 0.159, 0.166, 0.172]],
  [-0.2, [0.113, 0.133, 0.151, 0.162, 0.177, 0.183, 0.187]], [-0.37, [0.142, 0.158, 0.175, 0.184, 0.196, 0.202, 0.208]],
];

/** A blanket draped over the rider's seat: its section across lies on the seat and hangs down each side, swept back along it, wrinkled, with tartan UVs. */
function blanketGeometry(seed: number): THREE.BufferGeometry {
  const rows = 9;
  const random = rnd(seed + 11);
  const positions: number[] = [];
  const uvs: number[] = [];
  const front = SEAT_SIDES[0][0];
  const back = SEAT_SIDES[SEAT_SIDES.length - 1][0];
  const across = SEAT_SIDE_Y.length * 2 + 3;
  for (let j = 0; j <= rows; j++) {
    const z = front + ((back - front) * j) / rows;
    const k = Math.max(1, SEAT_SIDES.findIndex(([at]) => at <= z + 1e-9));
    const [z0, from] = SEAT_SIDES[k - 1];
    const [z1, to] = SEAT_SIDES[k];
    const half = from.map((x, i) => [x + ((to[i] - x) * (z - z0)) / (z1 - z0), SEAT_SIDE_Y[i]]);
    half.unshift([half[0][0] * 0.6, 0.9]);
    const section = [...half.map(([x, y]) => [-x, y]).reverse(), [0, 0.902], ...half];
    let run = 0; // along the cloth, so the tartan is as big down the sides as on the top
    section.forEach(([x, y], i) => {
      if (i) run += Math.hypot(x - section[i - 1][0], y - section[i - 1][1]);
      const off = 0.008 + random() * 0.005; // clear of the seat and its tape, and a little rucked
      const side = Math.min(1, Math.abs(x) / 0.12);
      positions.push(x + Math.sign(x) * side * off, y + (1 - side * 0.5) * off, z);
      uvs.push(run * 1.4, z * 1.4);
    });
  }
  const index: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < across - 1; i++) {
      const a = j * across + i;
      index.push(a, a + across, a + 1, a + 1, a + across, a + across + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A plastic crate, `w` across, `d` along and `h` tall: a base, a rim band top and bottom, and the slots between four corner posts and two ribs a side. */
function crateParts(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh[] {
  const parts: Array<{ size: [number, number, number], at: [number, number, number] }> = [];
  const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number): number => parts.push({ size: [sx, sy, sz], at: [x, y, z] });
  const t = 0.014;
  const i = 0.004; // the bands sit this far inside the corner posts' faces, and the posts stand this far over the bands' top, so no two faces share a plane (coplanar test)
  add(w - 0.02, t, d - 0.02, 0, t / 2 + i, 0); // the floor, inside the lowest bands
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) add(0.03, h + i, 0.03, s * (w / 2 - 0.015), (h + i) / 2, z * (d / 2 - 0.015)); // corner posts
    const sideX = s * (w / 2 - t / 2 - i);
    add(t, 0.034, d - 0.06, sideX, h - 0.017 - i, 0); // the sides' top and bottom bands, and a rib across the slots
    add(t, 0.034, d - 0.06, sideX, 0.017 + 2 * i, 0);
    add(t, 0.022, d - 0.06, sideX, h * 0.5, 0);
    const endZ = s * (d / 2 - t / 2 - i);
    add(w - 0.06, 0.034, t, 0, h - 0.017 - i, endZ); // the ends'
    add(w - 0.06, 0.034, t, 0, 0.017 + 2 * i, endZ);
    add(w - 0.06, 0.022, t, 0, h * 0.5, endZ);
    add(0.022, h - 0.15, t, s * w * 0.18, h * 0.5 + 0.0, s * (d / 2 - t / 2 - 2 * i)); // a slot divider each end, behind the ribs' faces
  }
  return parts.map((p) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...p.size), mat);
    m.position.set(...p.at);
    return m;
  });
}

/** Nobody works her quad's controls, so what the Farm 300 keeps apart on its bars to move is one mesh to a material here, and what only shows while it is worked goes. */
function stillBars(bars: THREE.Object3D): void {
  const hidden: THREE.Object3D[] = [];
  bars.traverse((o) => {
    if (!o.visible && !o.name.endsWith('Hands')) hidden.push(o);
    if (o === bars) return;
    delete o.userData.keep;
    if (o instanceof THREE.Mesh) o.name = '';
  });
  for (const o of hidden) o.removeFromParent();
  mergeStatic(bars);
}

/**
 * The farm quad: the Farm 300 body (front and rear racks) in the layout's green, worn: its paint chalked and thin (`look.fade`), a plastic crate bungeed to the
 * rear rack, a dog's blanket over the seat and dried mud on the boards behind its pegs.
 */
export function buildFarmQuad(colour: THREE.ColorRepresentation | undefined, look: QuadLook = DEFAULT_QUAD_LOOK): THREE.Group {
  const object = buildQuadModel({ bodyColor: colour, dashStyle: 'farm300', style: 'utility', chokeStyle: 'slide' }); // the slider is what gives it the Farm 300's own bars (quadModel.ts)
  poseSuspension(object, FARM_QUAD_LAYOUT.wheels.map((w) => w.radius)); // parked level on its wheels: unposed, its springs point straight up through its mudguards
  const root = object.getObjectByName('bodyRoot');
  if (!root) throw new TypeError('The farm quad has no bodyRoot');
  const bars = root.getObjectByName('handlebars');
  if (bars) stillBars(bars);
  const random = rnd(look.seed);
  // The paint: chalked towards a dusty green-grey and dulled, so it reads as years out in the weather and not the showroom's. (Its own material, per quad.)
  const panel = root.getObjectByName('frontPanel');
  const paint = panel instanceof THREE.Mesh ? panel.material : undefined;
  if (paint instanceof THREE.MeshStandardMaterial) {
    paint.color.lerp(new THREE.Color(0x8a8f72), 0.5 * look.fade);
    paint.roughness = 0.62 + 0.25 * look.fade;
  }
  // Mud, dried, where boots leave it: flat clods on the slotted board behind each peg.
  for (const side of [-1, 1]) {
    for (let i = 0; i < Math.round(9 * look.mud); i++) {
      const r = 0.012 + random() * 0.016;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), MUD[i % 2]);
      m.scale.set(1.2, 0.22, 1.5);
      m.position.set(side * (0.335 + random() * 0.09), 0.336 + r * 0.1, -0.135 - random() * 0.065);
      m.rotation.y = random() * 3;
      root.add(m);
    }
  }
  // The crate on the rear rack's deck, behind the pillion's pad, with two bungee cords across its top hooked round the deck's side rails.
  const crateMat = new THREE.MeshStandardMaterial({ color: look.crate, roughness: 0.6 });
  const crate = new THREE.Group();
  crate.name = 'crate';
  const [wide, high, long] = [0.42, 0.27, 0.24];
  for (const p of crateParts(wide, high, long, crateMat)) crate.add(p);
  crate.position.set(0, REAR_RACK.deck + 0.0125, -0.958); // on the deck's tubes
  crate.rotation.y = (random() - 0.5) * 0.08;
  root.add(crate);
  const top = crate.position.y + high + 0.002;
  const rail = REAR_RACK.deckHalf;
  for (const [z, over] of [[-0.868, -0.9], [-0.935, -1.015]]) {
    const pts = [[-rail - 0.008, REAR_RACK.deck + 0.012, z], [-wide / 2, top, over], [wide / 2, top, over], [rail + 0.008, REAR_RACK.deck + 0.012, z]];
    for (let i = 0; i < pts.length - 1; i++) {
      const c = new THREE.Mesh(rod(pts[i], pts[i + 1], 0.006, 5), CORD);
      c.name = 'bungee';
      root.add(c);
    }
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.003, 4, 8), HOOK); // round the rail
      h.name = 'bungeeHook';
      h.position.set(s * rail, REAR_RACK.deck, z);
      root.add(h);
    }
  }
  // The dog's blanket: a tartan thrown over the rider's seat, hanging down its sides and wrinkled.
  const blanket = new THREE.Mesh(blanketGeometry(look.seed), blanketMaterial(look.blanket));
  blanket.name = 'blanket';
  root.add(blanket);
  return object;
}

export const buildFarmTrailer = (look: TrailerLook = DEFAULT_TRAILER_LOOK): THREE.Group => buildTipTrailerModel({ farm: look });
