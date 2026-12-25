import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boltsMesh, boltRow } from '../world/kits/fixings.ts';

type Xyz = [number, number, number];

/** Where the blade hangs, in the body's frame: the hinge, the angle pin, the strap's eye and the winch's hook, and the moldboard's size. */
export interface SnowBladeRig { pivot: Xyz; pin: Xyz; eyeZ: number; hook: Xyz; width: number; ahead: number; foot: number }

/** How far a blade being fitted or taken off by hand has got: the frame shown once on its hinge, the strap once hooked. */
export interface BladeFitting { frame: boolean; strap: boolean }

/** What `addSnowBlade` keeps on the model, and the pose it last set. */
interface BladeParts {
  group: THREE.Group; frame: THREE.Group; head: THREE.Group; strap: THREE.Mesh; plate: THREE.Mesh; rig: SnowBladeRig;
  lift: number | null; yaw: number | null; fitting: BladeFitting | null;
}

/** The model's blade, if `addSnowBlade` gave it one. */
function bladeParts(model: THREE.Object3D): BladeParts | undefined {
  return model.userData.snowBlade;
}

// The snow blade's look (#141), after a front-mounted ATV snow blade: a curved steel moldboard 1.3 m wide on a push frame that runs back
// under the quad to a mount plate bolted between the front wheels, lifted by a strap from the front winch, and swung left or right on an angle
// pin through a turntable at the frame's nose. Black paint, which the RB300's own wear layer (effects/mudCoat.ts) rubs back to steel and
// rust on the edges, a rubber wear edge bolted along the foot and a skid shoe at each end. Hidden until fitted at the bench. In the body's
// frame (bodyRoot): y = 0 is the ground, +z forward, +x the rider's left.

const PAINT = new THREE.MeshStandardMaterial({ color: 0x1c1d1e, roughness: 0.62, metalness: 0.35 }); // 'painted' to the wear layer
const FRAME = new THREE.MeshStandardMaterial({ color: 0x1f2123, roughness: 0.5, metalness: 0.4 });
const STEEL = new THREE.MeshStandardMaterial({ color: 0x8b8f92, roughness: 0.4, metalness: 0.7 }); // the pin and the bolts
const RUBBER = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.92, metalness: 0 });
const STRAP = new THREE.MeshStandardMaterial({ color: 0x8a6a22, roughness: 0.88, metalness: 0 });
const PACKED = new THREE.MeshStandardMaterial({ color: 0xe4e9ef, roughness: 0.95, metalness: 0 }); // snow packed on the face (#1344)

/** How full the face must be packed (SnowBlade.pack) to show each step of packed snow: the lowest third, half, the whole face. */
export const PACK_STEPS = [0.12, 0.45, 0.8];

/** Where it hangs on the RB300, in the body's frame. The pivot is the mount plate's hinge; the pin is the angle pin at the frame's nose. */
export const SNOW_BLADE_RIG: SnowBladeRig = {
  // The hinge on the mount plate, bolted up under the grey case between the front wheels (its underside 0.225 up, z 0.54 to 0.70), below
  // the drive shafts, their boots and the shocks. The frame runs low, as a real one does, and its tubes start 7 cm either side of the
  // middle, inside the lower arms' bushes, so wound right up they still pass under the front cross tube at z 0.9 and clear the arms.
  pivot: [0, 0.19, 0.62],
  pin: [0, 0.12, 1.38], // the angle pin with the blade right down
  eyeZ: 1.24, // the strap's eye, on the frame's cross tube, in front of the cage's bottom rail
  hook: [0, 0.435, 1.19], // the winch rope's hook below the fairlead (fixedPoints.json, winchHook)
  width: 1.3, // the moldboard, end to end
  ahead: 0.12, // the moldboard's back sits this far in front of the pin
  foot: -0.12, // the skids' soles below the pin: on the ground with it right down
};

const ARC = { cz: 0.28, cy: 0.06, r: 0.28, from: -45, to: 50 }; // the moldboard's curve about a centre in front of it (degrees from level)
const THICK = 0.006;
const SOLE = -0.175; // the skids' soles in the moldboard's own frame, below its face's foot (-0.138)

const merge = (geos: THREE.BufferGeometry[]) => mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
const bx = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** A straight tube from a to b. */
function tubeGeo(a: Xyz, b: Xyz, r: number) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 12, Math.max(1, Math.round(A.distanceTo(B) / 0.05))); // rings every 5 cm, so a test can follow the tube along its length
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}

/** A point on the moldboard's face at `deg` degrees round its curve, as [z, y] from the blade's own origin (its back's foot, at the pin's height). */
export function arcPoint(deg: number, r = ARC.r): [number, number] {
  const t = (deg * Math.PI) / 180;
  return [ARC.cz - r * Math.cos(t), ARC.cy + r * Math.sin(t)];
}

/** A shape in (z, y) drawn between the face's curve and one `back` behind it, extruded across the blade's width (or `width` for a rib). */
function curvedPlate(width: number, back: number, from = ARC.from, to = ARC.to, steps = 14) {
  const shape = new THREE.Shape();
  const front: [number, number][] = [];
  const rear: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const deg = from + ((to - from) * i) / steps;
    front.push(arcPoint(deg));
    rear.push(arcPoint(deg, ARC.r + back));
  }
  shape.moveTo(front[0][0], front[0][1]);
  for (const p of front.slice(1)) shape.lineTo(p[0], p[1]);
  for (const p of rear.reverse()) shape.lineTo(p[0], p[1]);
  shape.closePath();
  // Extruded along +z, then turned so that runs along x and the shape's first axis is the blade's z.
  return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 }).rotateY(-Math.PI / 2).translate(width / 2, 0, 0);
}

/**
 * Snow packed into the face's curve from its foot up to `to` degrees: thickest at the foot, where a real blade fills first, and thinning to a
 * skin at the top, with a lumpy front so it reads as snow rather than a second plate. Held 2 mm off the steel.
 */
function packedSnow(width: number, to: number, steps = 10) {
  const shape = new THREE.Shape();
  const back: [number, number][] = [];
  const front: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const deg = ARC.from + (to - ARC.from) * k;
    back.push(arcPoint(deg, ARC.r - 0.002));
    const lump = 0.012 * Math.sin(k * 17.3 + to) * (1 - k);
    front.push(arcPoint(deg, ARC.r - 0.002 - (0.09 * (1 - k) + 0.012 + lump)));
  }
  shape.moveTo(back[0][0], back[0][1]);
  for (const q of back.slice(1)) shape.lineTo(q[0], q[1]);
  for (const q of front.reverse()) shape.lineTo(q[0], q[1]);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 }).rotateY(-Math.PI / 2).translate(width / 2, 0, 0);
}

/** The moldboard and what is fixed to it: its ribs and back bar, the wear edge and its bolts, a skid at each end, the pin's quadrant. */
function buildHead(R: SnowBladeRig) {
  const head = new THREE.Group();
  head.name = 'snowBladeHead';
  const blade = new THREE.Group();
  blade.position.set(0, R.foot - SOLE, R.ahead); // so the soles are R.foot below the pin
  head.add(blade);
  const half = R.width / 2;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, parent: THREE.Object3D = blade) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.userData.keep = true;
    parent.add(m);
    return m;
  };
  add(curvedPlate(R.width, THICK), PAINT, 'snowBladeFace');
  // Snow packed on the face as it pushes (#1344): three depths, the one for how packed it is shown (setSnowBlade), none on a clean blade.
  const tops = [ARC.from + 30, ARC.from + 58, ARC.to - 4];
  head.userData.pack = tops.map((to, i) => {
    const m = add(packedSnow(R.width - 0.03, to), PACKED, `snowBladePack${i + 1}`);
    m.visible = false;
    return m;
  });
  // A lip along the top, turned forward, and an end plate at each end so the edges have a section to wear through.
  const [topZ, topY] = arcPoint(ARC.to);
  add(bx(R.width, 0.012, 0.04, 0, topY + 0.004, topZ + 0.012), PAINT, 'snowBladeLip');
  // Ribs on the back: curved plates standing off the back of the face, and a square back bar through them that the quadrant bolts to.
  const ribs = [-half + 0.03, -0.32, 0.32, half - 0.03].map((x) => curvedPlate(0.008, 0.07, ARC.from + 6, ARC.to - 8, 10).translate(x, 0, 0));
  add(merge(ribs), PAINT, 'snowBladeRibs');
  const barY = -(R.foot - SOLE) + 0.005; // level with the pin's quadrant
  const [barZ] = arcPoint(Math.asin((barY - ARC.cy) / (ARC.r + 0.07)) * (180 / Math.PI), ARC.r + 0.07); // the ribs' back edge at that height
  add(bx(R.width - 0.04, 0.05, 0.05, 0, barY, barZ + 0.02), PAINT, 'snowBladeBackBar');
  // The wear edge: a rubber strip bolted to the face's foot, a little below the steel, with a steel clamp strip and a row of bolts.
  const [footZ, footY] = arcPoint(ARC.from);
  add(bx(R.width - 0.02, 0.05, 0.014, 0, footY - 0.002, footZ + 0.004), RUBBER, 'snowBladeWearEdge'); // its foot 1 cm above the soles
  add(bx(R.width - 0.06, 0.03, 0.006, 0, footY + 0.008, footZ + 0.012), PAINT, 'snowBladeClamp');
  const bolts = boltRow([-half + 0.06, footY + 0.008, footZ + 0.015], [half - 0.06, footY + 0.008, footZ + 0.015], 9);
  const boltMesh = boltsMesh(bolts, [0, 0, 1], STEEL, { size: 0.012, name: 'snowBladeBolts' });
  boltMesh.userData.keep = true;
  blade.add(boltMesh);
  // A skid shoe at each end of the foot: a steel sole on a post up the back, holding the rubber just off the ground.
  const skids: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * (half - 0.07);
    skids.push(bx(0.05, 0.016, 0.2, x, SOLE + 0.008, footZ - 0.06));
    skids.push(bx(0.05, 0.014, 0.05, x, SOLE + 0.018, footZ + 0.052).rotateX(0)); // the toe, turned up a little
    skids.push(bx(0.03, footY - SOLE + 0.12, 0.03, x, (SOLE + footY + 0.12) / 2, footZ - 0.08)); // the post, into the face's back
  }
  add(merge(skids), PAINT, 'snowBladeSkids');
  // The quadrant: a flat plate (in the head's frame) from the pin forward into the back bar, with the two spare holes for the other angles,
  // and the pin dropped through it into the turntable.
  const barFront = R.ahead + barZ + 0.02;
  add(bx(0.32, 0.012, barFront + 0.04, 0, 0.006, (barFront - 0.04) / 2), PAINT, 'snowBladeQuadrant', head);
  const holes = [-0.1, 0.1].map((x) => new THREE.CylinderGeometry(0.011, 0.011, 0.004, 10).translate(x, 0.0125, 0.02));
  add(merge(holes), RUBBER, 'snowBladeHoles', head);
  const pin = merge([
    new THREE.CylinderGeometry(0.012, 0.012, 0.13, 10).translate(0, 0.02, 0),
    new THREE.CylinderGeometry(0.009, 0.009, 0.1, 8).rotateZ(Math.PI / 2).translate(0, 0.085, 0), // its T-handle, to pull it by hand
  ]);
  add(pin, STEEL, 'snowBladePin', head);
  return head;
}

/** The push frame: two tubes from the mount plate's hinge forward under the quad to a turntable plate at the nose, a cross tube and the strap's eye. */
function buildFrame(R: SnowBladeRig) {
  const frame = new THREE.Group();
  frame.name = 'snowBladeFrame';
  const pin = [R.pin[0] - R.pivot[0], R.pin[1] - R.pivot[1], R.pin[2] - R.pivot[2]]; // the pin in the frame's own coordinates
  const at = (z: number): Xyz => [0, (pin[1] * z) / pin[2], z]; // a point along the line from the hinge to the pin
  const cross = at(pin[2] - 0.14);
  const segs: { a: Xyz; b: Xyz; r: number }[] = [];
  for (const s of [-1, 1]) {
    segs.push({ a: [s * 0.07, 0, 0], b: [s * 0.12, cross[1], cross[2]], r: 0.018 });
    segs.push({ a: [s * 0.12, cross[1], cross[2]], b: [s * 0.05, pin[1] - 0.012, pin[2] - 0.02], r: 0.018 }); // in to the turntable
  }
  segs.push({ a: [-0.12, cross[1], cross[2]], b: [0.12, cross[1], cross[2]], r: 0.016 });
  segs.push({ a: [-0.075, 0, 0], b: [0.075, 0, 0], r: 0.016 }); // the hinge's cross tube, through the brackets
  const tube = new THREE.Mesh(merge(segs.map((t) => tubeGeo(t.a, t.b, t.r))), FRAME);
  tube.userData.tubes = segs; // in the frame's coordinates, for the test that nothing of the quad is inside them
  tube.name = 'snowBladeFrameTubes';
  tube.userData.keep = true;
  frame.add(tube);
  // The turntable the blade's quadrant sits on, the strap's eye standing up off the frame, and its lug.
  const eyeZ = R.eyeZ - R.pivot[2];
  const eyeY = at(eyeZ)[1];
  const parts = [
    new THREE.CylinderGeometry(0.09, 0.09, 0.012, 20).translate(0, pin[1] - 0.006, pin[2]),
    bx(0.012, 0.05, 0.05, 0, eyeY + 0.03, eyeZ),
  ];
  const lug = new THREE.Mesh(merge(parts), FRAME);
  lug.name = 'snowBladeTurntable';
  lug.userData.keep = true;
  frame.add(lug);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 12).rotateY(Math.PI / 2).translate(0, eyeY + 0.04, eyeZ), STEEL);
  eye.name = 'snowBladeEye';
  eye.userData.keep = true;
  frame.add(eye);
  frame.userData.eye = new THREE.Vector3(0, eyeY + 0.04 + 0.018, eyeZ); // the strap hooks over the top of the eye
  return frame;
}

/** Adds the (hidden) blade to an RB300's model. Returns the group. */
export function addSnowBlade(model: THREE.Object3D, R: SnowBladeRig = SNOW_BLADE_RIG): THREE.Group {
  const root = model.getObjectByName('bodyRoot') ?? model;
  const group = new THREE.Group();
  group.name = 'snowBlade';
  group.visible = false;
  // The mount plate stays bolted up under the case between the front wheels (its top 1 mm into it), with a bracket down each side to the hinge.
  const plateY = 0.2185;
  const boxes: { size: Xyz; at: Xyz }[] = [{ size: [0.16, 0.014, 0.14], at: [R.pivot[0], plateY, R.pivot[2]] }];
  for (const s of [-1, 1]) boxes.push({ size: [0.01, plateY - R.pivot[1], 0.05], at: [s * 0.06, (plateY + R.pivot[1]) / 2, R.pivot[2]] });
  const plate = new THREE.Mesh(merge(boxes.map((b) => bx(...b.size, ...b.at))), FRAME);
  plate.userData.boxes = boxes; // in the body's frame, for the same test
  plate.name = 'snowBladeMount';
  plate.userData.keep = true;
  group.add(plate);
  const frame = buildFrame(R);
  frame.position.set(...R.pivot);
  group.add(frame);
  const head = buildHead(R);
  head.position.set(R.pin[0] - R.pivot[0], R.pin[1] - R.pivot[1], R.pin[2] - R.pivot[2]);
  frame.add(head);
  // The lift strap: a flat band from the winch's hook down to the eye, laid between them each time the blade moves.
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.004).translate(0, 0.5, 0), STRAP);
  strap.name = 'snowBladeStrap';
  strap.userData.keep = true;
  group.add(strap);
  root.add(group);
  const parts: BladeParts = { group, frame, head, strap, plate, rig: R, lift: null, yaw: null, fitting: null };
  model.userData.snowBlade = parts;
  poseSnowBlade(model, 1, 0);
  // Dirt and wear on the moving parts work in their own coordinates, so they move with them (effects/mudCoat.ts).
  frame.userData.mudRest = [...R.pivot];
  head.userData.mudRest = [...R.pin];
  return group;
}

/** The pin's height above the hinge when the blade's foot is `h` metres off the ground: the frame turns about the hinge to put it there. */
function frameTurn(R: SnowBladeRig, h: number) {
  const dy = R.pin[1] - R.pivot[1];
  const dz = R.pin[2] - R.pivot[2];
  const r = Math.hypot(dy, dz);
  const rest = Math.atan2(dy, dz);
  return Math.asin(Math.min(1, (r * Math.sin(rest) + h) / r)) - rest;
}

/** Poses it: `footHeight` metres off the ground, swung `yaw` radians on its pin (positive faces it to the left). */
export function poseSnowBlade(model: THREE.Object3D, footHeight: number, yaw: number): void {
  const b = bladeParts(model);
  if (!b || (b.lift === footHeight && b.yaw === yaw)) return;
  b.lift = footHeight;
  b.yaw = yaw;
  b.frame.rotation.x = -frameTurn(b.rig, footHeight); // nose up (three.js turns +y towards -z for a positive x rotation)
  b.head.rotation.x = -b.frame.rotation.x; // the head stays upright on the frame's nose, so its foot rises just as far as the pin
  b.head.rotation.y = yaw;
  // The strap from the hook to where the eye now is, in the group's frame (the body's).
  b.frame.updateMatrix();
  const rest: THREE.Vector3 = b.frame.userData.eye;
  const eye = rest.clone().applyMatrix4(b.frame.matrix);
  const hook = new THREE.Vector3(...b.rig.hook);
  const d = hook.clone().sub(eye);
  b.strap.position.copy(eye);
  b.strap.scale.set(1, Math.max(0.01, d.length()), 1);
  b.strap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}

/**
 * How far the blade being fitted or taken off by hand has got (#1469): { frame, strap } shown (the mount plate always is), or null when no
 * job is on. setSnowBlade reads it each frame.
 */
export function fittingSnowBlade(model: THREE.Object3D, fitting: BladeFitting | null): void {
  const b = bladeParts(model);
  if (b) b.fitting = fitting;
}

/** Shows or hides it, and poses it from the blade's state (snowBlade.ts) at time `t` and `speed` m/s. */
export function setSnowBlade(
  model: THREE.Object3D,
  blade: { fitted: boolean; footHeight: number; pack?: number; yaw(t: number, speed: number): number },
  t = 0,
  speed = 0,
): void {
  const b = bladeParts(model);
  if (!b) return;
  // A blade going on or coming off by hand (#1469): the mount plate held up, the frame and blade once on its hinge, the strap once hooked.
  const fitting = b.fitting;
  const shown = blade.fitted || !!fitting;
  if (b.group.visible !== shown) b.group.visible = shown;
  b.frame.visible = !fitting || fitting.frame;
  b.strap.visible = !fitting || fitting.strap;
  // Let down on the floor while it goes on or comes off, so with the strap off it rests there rather than hanging in the air.
  if (fitting) poseSnowBlade(model, 0, 0);
  else if (blade.fitted) poseSnowBlade(model, blade.footHeight, blade.yaw(t, speed));
  // The packed snow's step for how full the face is: the highest one it has reached shows, the others hide.
  const steps: THREE.Mesh[] | undefined = b.head.userData.pack;
  if (steps) {
    let show = -1;
    for (let i = 0; i < PACK_STEPS.length; i++) if (blade.fitted && (blade.pack ?? 0) >= PACK_STEPS[i]) show = i;
    for (let i = 0; i < steps.length; i++) if (steps[i].visible !== (i === show)) steps[i].visible = i === show;
  }
}

/** The blade's world position (for the E on foot at it), or null without one. */
export function snowBladeTarget(model: THREE.Object3D): THREE.Group | null {
  return bladeParts(model)?.head ?? null;
}
