import * as THREE from 'three';
import { glowTexture, LENS_GLOW } from './quadModel.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { boltsMesh } from '../world/kits/fixings.ts';
import { buildToggle } from './detail/switchgear.ts';
import { kitFit, type KitFit } from './kitFit.ts';

// A previous owner's bodges, as you see them (#165; the logic is bodges.js). Each is hidden until the quad has it:
// - the aftermarket exhaust: a fat polished can clamped over the end of the standard silencer, with a wide outlet and a riveted cap;
// - the light bar: a black extruded bar of six square lamps on two brackets bolted to the front rack's front rail, its wire cable-tied
//   along the rack to a toggle in a little black box clamped by the bars;
// - the odd tyre is the wheel itself, scaled down in quad.js.
// The bar's lenses point along +z, as the headlamp beams do, for the light pool (effects/vehicleLights.ts reads `userData.barLamps`).

const CAN = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.95, roughness: 0.22 });
const CAN_END = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, metalness: 0.35, roughness: 0.5 }); // black heat paint
const SOOT = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, metalness: 0.2, roughness: 0.9 });
const BAR = new THREE.MeshStandardMaterial({ color: 0x18191b, metalness: 0.2, roughness: 0.55 }); // black powder coat, so it fades rather than rusts
const BRACKET = new THREE.MeshStandardMaterial({ color: 0x232426, metalness: 0.35, roughness: 0.55 }); // painted steel
const REFLECTOR = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.45, roughness: 0.2 });
const WIRE = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.8 });
const TIE = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.7 });
const BOLT = new THREE.MeshStandardMaterial({ color: 0x9a9da2, metalness: 0.85, roughness: 0.35 });

/** Where the parts go on a quad with a front rack (bodyRoot's frame, metres). The four that can be bodged share the bars and exhaust, and the rack unless a body says otherwise (kitFit.ts). */
export const BODGE_FIT = {
  can: { r: 0.062, len: 0.3, over: 0.02 }, // over: how far past the old tip it sticks out
  bar: { w: 0.56, h: 0.07, d: 0.06, y: 0.97, z: 0.88, lamps: 6 },
  rail: { y: 0.845, z: 0.9 }, // the front rack's top near its front edge (its welds run to y 0.85, z 0.93), where the brackets bolt on
  toggle: { x: 0.2, y: 0.09, z: -0.02, tubeY: 0.066 }, // in the handlebars' frame: on top of the bar tube, inboard of the left grip
  wire: [[0.22, 0.95, 0.85], [0.2, 0.853, 0.722], [0.1, 0.87, 0.6], [0.05, 0.93, 0.5]], // from the bar's back, along the rack to the column
};

const keep = <T extends THREE.Object3D>(o: T): T => {
  o.userData.keep = true;
  return o;
};

/** What setBodges reads of a quad's bodges (bodges.js). */
export interface BodgesShown { has(name: string): boolean; barOn: unknown; barLevel: number }

function buildCan(tip: THREE.Object3D) {
  const { r, len, over } = BODGE_FIT.can;
  const g = new THREE.Group();
  g.name = 'bodgeExhaust';
  g.position.copy(tip.position);
  // Along -z from the old tip: the can's body ends `over` behind it, the clamp band sits on the old pipe at its front.
  const body = keep(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24, 1, true).rotateX(Math.PI / 2), CAN));
  body.position.z = len / 2 - over; // from `over` behind the old tip to len - over in front of it
  const front = keep(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, 0.05, 24).rotateX(-Math.PI / 2), CAN_END));
  front.position.z = len - over + 0.025;
  const band = keep(new THREE.Mesh(new THREE.TorusGeometry(r * 0.56, 0.006, 8, 24), BOLT));
  band.position.z = len - over + 0.045;
  const cap = keep(new THREE.Mesh(new THREE.RingGeometry(r * 0.52, r * 1.02, 24).rotateY(Math.PI), CAN_END));
  cap.position.z = -over - 0.001;
  const lip = keep(new THREE.Mesh(new THREE.TorusGeometry(r, 0.005, 8, 28), CAN_END));
  lip.position.z = -over;
  const outlet = keep(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.05, 20, 1, true).rotateX(Math.PI / 2), CAN_END));
  outlet.position.z = -over - 0.02;
  const throat = keep(new THREE.Mesh(new THREE.CircleGeometry(r * 0.49, 20).rotateY(Math.PI), SOOT));
  throat.position.z = -over + 0.02;
  g.add(body, front, band, cap, lip, outlet, throat);
  const rivets = boltCircleAt(8, r * 0.78, -over - 0.002);
  g.add(keep(boltsMesh(rivets, [0, 0, -1], BOLT, { size: 0.006, kind: 'dome' })));
  return g;
}

function boltCircleAt(n: number, r: number, z: number) {
  return Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, z]);
}

function buildBar(fit: KitFit) {
  const B = BODGE_FIT.bar;
  const R = fit.rail ?? { x: B.w / 2 - 0.06, ...BODGE_FIT.rail };
  const g = new THREE.Group();
  g.name = 'lightBar';
  // The extrusion: a body with fins on its back and a lip round its face.
  const body = keep(new THREE.Mesh(new THREE.BoxGeometry(B.w, B.h, B.d), BAR));
  body.position.set(0, B.y, B.z);
  g.add(body);
  for (let i = 0; i < 9; i++) {
    const fin = keep(new THREE.Mesh(new THREE.BoxGeometry(B.w - 0.04, 0.004, 0.012), BAR));
    fin.position.set(0, B.y - B.h / 2 + 0.008 + i * ((B.h - 0.016) / 8), B.z - B.d / 2 - 0.004);
    g.add(fin);
  }
  for (const s of [-1, 1]) {
    const end = keep(new THREE.Mesh(new THREE.BoxGeometry(0.012, B.h + 0.008, B.d + 0.006), BRACKET));
    end.position.set(s * (B.w / 2 + 0.004), B.y, B.z);
    g.add(end);
  }
  // Six square lamps across its face, each a reflector cup behind a clear lens.
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, emissive: 0x000000, roughness: 0.12, metalness: 0.1 });
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xf4f8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const lenses = [];
  const step = (B.w - 0.04) / B.lamps;
  const face = B.z + B.d / 2;
  for (let i = 0; i < B.lamps; i++) {
    const x = -B.w / 2 + 0.02 + step * (i + 0.5);
    const cup = keep(new THREE.Mesh(new THREE.BoxGeometry(step - 0.012, B.h - 0.018, 0.004), REFLECTOR));
    cup.position.set(x, B.y, face + 0.001);
    const lens = keep(new THREE.Mesh(new THREE.PlaneGeometry(step - 0.02, B.h - 0.026), lensMat));
    lens.name = 'lens';
    lens.position.set(x, B.y, face + 0.004);
    g.add(cup, lens);
    lenses.push(lens);
  }
  const halo = keep(new THREE.Sprite(haloMat));
  halo.position.set(0, B.y, face + 0.05);
  halo.scale.set(1.1, 0.4, 1);
  g.add(halo);
  // Two brackets: a flat strap from the bar's ends down to the rail, bolted at both ends.
  for (const s of [-1, 1]) {
    const x = s * R.x;
    const h = B.y - R.y;
    const strap = keep(new THREE.Mesh(new THREE.BoxGeometry(0.03, h + 0.02, 0.005), BRACKET));
    strap.position.set(x, R.y + h / 2, B.z - B.d / 2 - 0.003);
    const foot = keep(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.05), BRACKET));
    foot.position.set(x, R.y + 0.004, R.z - 0.03);
    g.add(strap, foot);
    g.add(keep(boltsMesh([[x, B.y, B.z - B.d / 2 - 0.006]], [0, 0, -1], BOLT, { size: 0.009, kind: 'hex' })));
    g.add(keep(boltsMesh([[x, R.y + 0.007, R.z - 0.035]], [0, 1, 0], BOLT, { size: 0.009, kind: 'hex' })));
  }
  // Its wire, along the rack to the steering column, cable-tied as it goes.
  const W = fit.wire ?? BODGE_FIT.wire;
  g.add(keep(new THREE.Mesh(cableGeometry(W, 0.004, { sag: 0.06 }), WIRE)));
  for (const p of W.slice(1, -1)) {
    const tie = keep(new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.0018, 6, 12), TIE));
    tie.position.set(p[0], p[1], p[2]);
    tie.rotation.y = Math.PI / 2;
    g.add(tie);
  }
  g.userData.lensMaterial = lensMat;
  g.userData.haloMaterial = haloMat;
  return { group: g, lenses };
}

function buildSwitchBox(fit: KitFit) {
  const T = fit.toggle ?? BODGE_FIT.toggle;
  const g = new THREE.Group();
  g.name = 'lightBarToggle';
  g.position.set(T.x, T.y, T.z);
  const box = keep(new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.03), BAR)); // its bottom just into the tube's top, so it never floats
  const clamp = keep(new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 6, 16), BRACKET));
  clamp.position.y = T.tubeY - T.y;
  clamp.rotation.y = Math.PI / 2;
  const toggle = buildToggle();
  toggle.rotation.x = -Math.PI / 2; // facing up out of the box's top
  toggle.position.y = 0.012;
  g.add(box, clamp, toggle);
  g.userData.lever = toggle.getObjectByName('toggleLever');
  return g;
}

/** Adds the (hidden) bodges to a quad's model. Returns false if it has nowhere to put them (no exhaust tip, no handlebars). */
export function addBodges(model: THREE.Object3D): boolean {
  const tip = model.getObjectByName('exhaustTip');
  const bars = model.getObjectByName('handlebars');
  const body = model.getObjectByName('bodyRoot') ?? model; // the rack's parent: the game lifts it by the quad's ground offset
  if (!tip || !bars) return false;
  const can = buildCan(tip);
  can.visible = false;
  if (!tip.parent) throw new TypeError('addBodges: the exhaust tip has no parent');
  tip.parent.add(can);
  const { group, lenses } = buildBar(kitFit(model));
  group.visible = false;
  body.add(group);
  const box = buildSwitchBox(kitFit(model));
  box.visible = false;
  bars.add(box);
  model.userData.bodges = { can, bar: group, box };
  model.userData.barLamps = lenses;
  return true;
}

/**
 * Shows what the quad has (a Bodges from bodges.js) and lights the bar to its level. The can is clamped over the standard silencer, so it
 * comes off with it (`silencerOff`, #1615).
 */
export function setBodges(model: THREE.Object3D, bodges: BodgesShown, silencerOff = false): void {
  const b = model.userData.bodges;
  if (!b) return;
  b.can.visible = bodges.has('exhaust') && !silencerOff;
  const bar = bodges.has('lightBar');
  b.bar.visible = bar;
  b.box.visible = bar;
  if (b.box.userData.lever) b.box.userData.lever.rotation.x = bodges.barOn ? -0.35 : 0.35;
  const lvl = bodges.barLevel;
  const lit = lvl > 0.02;
  b.bar.userData.lensMaterial.emissive.setHex(lit ? 0xf4f8ff : 0x000000);
  b.bar.userData.lensMaterial.emissiveIntensity = lit ? LENS_GLOW * lvl : 0;
  b.bar.userData.haloMaterial.opacity = lit ? Math.min(1, 0.8 * lvl) : 0;
}
