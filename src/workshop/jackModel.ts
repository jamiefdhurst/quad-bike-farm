import * as THREE from 'three';
import { worldBox } from '../world/outbuildingProps.ts';
import { Parts } from '../world/parts.ts';
import { addBolts } from '../world/entranceKit.ts';
import { WORKSHOP_TILE, stainMaterial, tubeUVs, workshopMaterial } from '../world/kits/workshop.ts';
import { decalMesh } from '../vehicle/detail/decals.ts';
import { boltsMesh } from '../vehicle/detail/fixings.ts';

// The trolley jack and axle stands that wait by the big bay in the barn (layout.jack, layout.axleStands). Props only, built from a few
// dozen primitives each; local axes: +x is the front of the jack (the lifting arm), +y up. Triangle count is small, as there are two stands.

const steel = new THREE.MeshStandardMaterial({ color: 0x777b7f, roughness: 0.45, metalness: 0.8 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xbfc4c8, roughness: 0.2, metalness: 0.95 });
const black = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.85 });

function put(group: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot?: [number, number, number]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

const cyl = (r: number, h: number, seg = 12) => new THREE.CylinderGeometry(r, r, h, seg);

/**
 * A long-reach hydraulic trolley jack: two pressed-steel channels for a chassis, fixed wheels at the front and swivel castors at the back,
 * the red pump housing with its filler plug, a chrome ram, a lift arm with a rubber-padded saddle, and a handle with a grip. About 0.9 m long
 * without the handle, 0.4 m high. Every part is held by another: the housing and the ram stand on plates between the channels, the arm
 * turns on a pin through two ears on them, and the ram's rod pushes up on the arm's underside.
 *
 * #738: in the workshop kit's chipped red with oil on it, the steel worn; lightening holes pressed in the channels; the castors on forks under
 * a swivel plate; hub caps on the front wheels; the handle in two tubes joined by a sleeve; the release valve at its foot; a bolted cover on
 * the housing and the maker's badge on its side; oil on the floor under the pump. The parts the tests find by name stay their own meshes.
 */
export function buildJack(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'trolley-jack';
  const paint = workshopMaterial('paint', { colour: '#a81f19', chips: 0.7, oil: 0.6, dust: 0.3 });
  const worn = workshopMaterial('steel', { oil: 0.6 });
  const rubber = workshopMaterial('rubber', { dust: 0.4 });
  const T = WORKSHOP_TILE;
  const wbox = (x: number, y: number, z: number): THREE.BoxGeometry => worldBox(x, y, z, T);
  const tcyl = (r: number, h: number, seg = 12): THREE.CylinderGeometry => tubeUVs(cyl(r, h, seg), r, h);
  const detail = new Parts(); // the small parts, one mesh a material
  // Chassis: two side channels joined by cross plates, with a lip on the lower edge, and two lightening holes pressed in each.
  for (const z of [-0.085, 0.085]) {
    put(g, wbox(0.78, 0.07, 0.022), paint, 0, 0.1, z);
    put(g, wbox(0.776, 0.012, 0.045), paint, 0, 0.068, z + Math.sign(z) * 0.012); // its ends 2 mm in from the channel's, not in their plane
    for (const x of [0.13, -0.2]) {
      detail.add(black, new THREE.CircleGeometry(1, 16).scale(0.045, 0.018, 1), x, 0.102, z + Math.sign(z) * 0.0125, 0, z > 0 ? 0 : Math.PI, 0);
      detail.add(paint, new THREE.TorusGeometry(1, 0.06, 4, 20).scale(0.046, 0.019, 0.05), x, 0.102, z + Math.sign(z) * 0.011); // its pressed rim
    }
  }
  put(g, wbox(0.03, 0.06, 0.2), paint, -0.36, 0.1, 0);
  put(g, wbox(0.03, 0.06, 0.2), paint, 0.32, 0.1, 0);
  // Deck plates under the pump housing and under the ram, across and into the channels (their tops 5 mm below the channels', so no two share a plane).
  put(g, wbox(0.2, 0.03, 0.2), paint, -0.22, 0.115, 0);
  put(g, wbox(0.1, 0.03, 0.2), paint, 0, 0.115, 0).name = 'jackRamPlate';
  // Front wheels on an axle with hub caps, rear castors on forks under a swivel plate.
  for (const z of [-0.12, 0.12]) {
    put(g, tcyl(0.034, 0.03, 20), rubber, 0.3, 0.034, z, [Math.PI / 2, 0, 0]);
    detail.add(worn, cyl(0.016, 0.034, 12), 0.3, 0.034, z, Math.PI / 2, 0, 0);
  }
  put(g, cyl(0.008, 0.28), steel, 0.3, 0.034, 0, [Math.PI / 2, 0, 0]);
  for (const z of [-0.1, 0.1]) put(g, wbox(0.03, 0.05, 0.012), worn, 0.3, 0.05, z); // the axle's brackets, up into the channels' lips
  for (const z of [-0.115, 0.115]) {
    detail.add(worn, cyl(0.02, 0.005, 12), -0.34, 0.0595, z); // the swivel plate, under the channel's lip
    detail.add(steel, cyl(0.006, 0.008, 8), -0.34, 0.053, z); // its kingpin
    detail.add(worn, wbox(0.034, 0.005, 0.04), -0.346, 0.0465, z); // the fork's crown, trailing
    for (const s of [-1, 1]) detail.add(worn, wbox(0.03, 0.03, 0.003), -0.352, 0.031, z + s * 0.0165); // its legs, either side of the wheel
    detail.add(steel, cyl(0.004, 0.04, 8), -0.355, 0.026, z, Math.PI / 2, 0, 0); // the wheel's spindle
    put(g, tcyl(0.026, 0.026, 16), rubber, -0.355, 0.026, z, [Math.PI / 2, 0, 0]);
  }
  // The pump housing at the back: a red block with a bolted cover, a filler plug, a steel handle socket and the release valve below it.
  put(g, wbox(0.16, 0.13, 0.15), paint, -0.22, 0.192, 0); // its foot 3 mm into the deck plate
  detail.add(paint, wbox(0.13, 0.006, 0.12), -0.22, 0.26, 0); // the cover
  addBolts(detail, steel, [[-0.275, 0.263, -0.05], [-0.275, 0.263, 0.05], [-0.165, 0.263, -0.05], [-0.165, 0.263, 0.05]], [0, 1, 0], 0.01);
  put(g, cyl(0.014, 0.02, 8), black, -0.22, 0.262, 0.03);
  put(g, tcyl(0.02, 0.07, 8), steel, -0.3, 0.2, 0, [0, 0, Math.PI / 2]);
  const valve = new THREE.Group(); // the release valve: a stem out of the housing's back under the socket, a knurled knob on it
  valve.name = 'jackReleaseValve';
  put(valve, cyl(0.005, 0.03, 8), chrome, 0, 0.015, 0);
  put(valve, tubeUVs(cyl(0.012, 0.012, 14), 0.012, 0.012), rubber, 0, 0.034, 0);
  valve.position.set(-0.3, 0.148, 0.03);
  valve.rotation.z = Math.PI / 2;
  g.add(valve);
  const badge = decalMesh('badge', { maker: 'ashby', model: '2.5 tonne' }, { width: 0.1, name: 'jackBadge' });
  badge.position.set(-0.22, 0.2, 0.0755);
  g.add(badge);
  // It weeps oil where it stands: a stain inside its own footprint, so the jack's size is what it was.
  const drips = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26).rotateX(-Math.PI / 2), stainMaterial('oil'));
  drips.position.set(-0.17, 0.013, 0); // 2 mm over the barn's slab, whose top is 11 mm over the floor's height (barnBuild.ts SLAB_TOP)
  drips.name = 'jackOil';
  drips.receiveShadow = true;
  g.add(drips);
  // The ram: a cylinder standing on its deck plate (sunk 1 cm into it, as it leans) with a chrome rod out of the top, leaning towards the arm
  // and ending 3 mm into the arm's underside, 0.108 m up the lean (where a line up that lean meets the arm's underside).
  const ram = new THREE.Group();
  ram.name = 'jackRam';
  put(ram, tcyl(0.03, 0.06), paint, 0, 0.03, 0);
  put(ram, cyl(0.016, 0.058), chrome, 0, 0.079, 0);
  ram.position.set(0, 0.12, 0);
  ram.rotation.z = -0.25;
  g.add(ram);
  // Two ears up from the channels, with the arm's pivot pin through them and the arm.
  for (const z of [-0.082, 0.082]) put(g, wbox(0.06, 0.145, 0.012), worn, -0.06, 0.2025, z).name = 'jackEar';
  // The lift arm: a deep steel box section pivoting on its pin and rising to the saddle, with a cross brace.
  const arm = new THREE.Group();
  arm.name = 'jackArm';
  put(arm, wbox(0.5, 0.07, 0.1), paint, 0.25, 0, 0); // painted with the body, as a jack's arm is (#738's critic: bare grey, it read as a plain beam)
  put(arm, wbox(0.4, 0.012, 0.11), paint, 0.22, 0.04, 0);
  put(arm, cyl(0.012, 0.19, 8), steel, 0.02, 0, 0, [Math.PI / 2, 0, 0]).name = 'jackPivot';
  // Saddle: a rubber pad in a steel cup, with a raised lip round it.
  put(arm, cyl(0.05, 0.022, 16), worn, 0.5, 0.045, 0);
  put(arm, new THREE.TorusGeometry(0.047, 0.007, 6, 16), worn, 0.5, 0.058, 0, [Math.PI / 2, 0, 0]);
  put(arm, cyl(0.04, 0.012, 16), rubber, 0.5, 0.06, 0);
  arm.position.set(-0.08, 0.25, 0);
  arm.rotation.z = 0.12;
  g.add(arm);
  // The handle: two tubes joined by a sleeve, from the socket angled up and back, with a rubber grip and a chrome cap.
  const handle = new THREE.Group();
  handle.name = 'jackHandle';
  put(handle, tcyl(0.011, 0.4, 8), worn, 0, 0.2, 0);
  put(handle, tcyl(0.0145, 0.05, 10), paint, 0, 0.405, 0); // the sleeve the top tube pushes into
  put(handle, tcyl(0.011, 0.4, 8), worn, 0, 0.6, 0);
  put(handle, tubeUVs(cyl(0.015, 0.16, 10), 0.015, 0.16), rubber, 0, 0.74, 0);
  put(handle, cyl(0.016, 0.012, 10), chrome, 0, 0.82, 0);
  handle.position.set(-0.33, 0.2, 0);
  handle.rotation.z = 1.05;
  g.add(handle);
  const small = detail.build();
  small.name = 'jackDetail';
  g.add(small);
  return g;
}

/**
 * A ratchet axle stand (#1411), after a 3 tonne pressed-steel stand: three legs pressed from sheet, each a channel with its edges folded down
 * and a flat foot turned out at the floor, welded up into a square sleeve; a bare steel column with ratchet teeth up its front sliding in the
 * sleeve; a cast saddle with a V for the axle on top; and the locking handle, a bent bar on a bolted pivot that drops its pawl into the teeth.
 * In the Workshop kit's chipped blue with oil on it, as the trolley jack beside it is in its red. About 0.5 m high, 0.38 m across the feet.
 */
export function buildAxleStand(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'axle-stand';
  const paint = workshopMaterial('paint', { colour: '#1f4f8f', chips: 0.8, oil: 0.2, dust: 0.2 });
  const bare = workshopMaterial('steel', { oil: 0.3 });
  const cast = workshopMaterial('paint', { colour: '#4d5154', chips: 0.6, oil: 0.4, dust: 0.2 }); // a grey casting, worn bright at its edges
  const p = new Parts();
  // The legs: three channels from a foot at the floor up into the sleeve's corners, their sides folded down, each foot a pad turned out flat.
  const foot = { r: 0.17, y: 0.012 };
  const top = { r: 0.026, y: 0.25 };
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new Parts();
    leg.beam(paint, foot.r, foot.y + 0.02, top.r, top.y, 0.004, 0.05, 0, 0.25); // the web, on top
    for (const s of [-1, 1]) leg.beam(paint, foot.r - 0.004, foot.y + 0.004, top.r, top.y - 0.016, 0.03, 0.004, s * 0.023, 0.25); // the folded edges
    leg.box(paint, 0.06, 0.006, 0.058, foot.r + 0.022, 0.003, 0, 0, 0.25); // the foot, flat on the floor
    leg.box(paint, 0.008, 0.026, 0.05, foot.r + 0.003, 0.016, 0, 0, 0.25); // the web turned down into the foot
    p.merge(leg, new THREE.Matrix4().makeRotationY(a));
  }
  // The sleeve, with a collar round its top where the column comes out, and the pawl's housing on its front.
  p.box(paint, 0.062, 0.15, 0.062, 0, 0.215, 0, 0, 0.25);
  p.box(paint, 0.072, 0.016, 0.072, 0, 0.298, 0, 0, 0.25);
  p.box(paint, 0.04, 0.05, 0.022, 0, 0.27, 0.04, 0, 0.25);
  // The column: bare steel, square, with its teeth up the front face from the collar to near the top.
  p.box(bare, 0.044, 0.18, 0.044, 0, 0.385, 0, 0, 0.25);
  for (let i = 0; i < 9; i++) p.add(bare, new THREE.CylinderGeometry(0.0075, 0.0075, 0.04, 3).rotateZ(Math.PI / 2).scale(1, 0.75, 1), 0, 0.312 + i * 0.016, 0.02);
  // The saddle: a cast cup with a V for the axle, on a boss over the column's top.
  p.add(cast, new THREE.CylinderGeometry(0.03, 0.026, 0.02, 12), 0, 0.482, 0);
  p.extrude(cast, [[-0.05, 0], [0.05, 0], [0.05, 0.03], [0.03, 0.03], [0, 0.008], [-0.03, 0.03], [-0.05, 0.03]], 0.07, 0, 0.475, 0);
  // The cup tapering under it down to the column, so it reads as a casting from every side, and the wings' rims standing proud.
  p.add(cast, new THREE.CylinderGeometry(0.05 * Math.SQRT2, 0.025 * Math.SQRT2, 0.03, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.7), 0, 0.46, 0);
  for (const s of [-1, 1]) p.box(cast, 0.006, 0.006, 0.074, s * 0.047, 0.508, 0, 0, 0.25);
  // The locking handle: a bar bent out of the pawl's housing and down, with a grip on its end.
  p.rod(bare, [0, 0.27, 0.053], [0.07, 0.255, 0.075], 0.006);
  p.rod(bare, [0.07, 0.255, 0.075], [0.105, 0.2, 0.08], 0.006);
  p.rod(cast, [0.098, 0.211, 0.079], [0.11, 0.19, 0.081], 0.009);
  g.add(p.build());
  // The pawl's pivot bolt and the bolts holding the housing.
  g.add(boltsMesh([[0, 0.27, 0.051], [-0.013, 0.252, 0.051], [0.013, 0.252, 0.051]], [0, 0, 1], bare, { size: 0.012, kind: 'hex', name: 'standBolts' }));
  return g;
}
