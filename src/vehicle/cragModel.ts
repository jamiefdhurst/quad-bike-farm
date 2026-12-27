import { part } from './part.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { partMark } from './partMarks.ts';
import { addHeadlightBeams, addSignalLamps } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { webbingMaterial } from './detail/belts.ts';
import { cabMats, leaveOutFarOff } from './detail/parts.ts';
import { buildEngineBay, bayMaterials } from './engineBay.ts';
import {
  MAT, add, tube, axleCyl, tyre, passingTyre, cached, CAB_SEATS, CRAG_REAR_SEATS, CRAG_LAYOUT, R,
} from './cabModel.ts';
import {
  DEF_WHEELBASE, DEF_TRACK, DEF_END, DEF_CAB, DEF_SCREEN, DEF_BACK_DOOR, DEF_HITCH, DEF_LOAD_PROXY,
  CRAG_FEET, CRAG_FLOOR_TOP,
} from './cragBody.ts';
import { addFloorMarks, addPedalMarks } from './footMarks.ts';
import { addCragInside, cragTrim } from './cragInside.ts';
import { addCragOutside, addSteelWheel } from './cragOutside.ts';

// The 200TDi: a 90 station wagon at its real size (TODO 100, #2329): its outside is cragOutside.ts's, cut from panels measured off photos, and what
// is under and in it is here. Driven by Quad
// through the same named parts as the Tor's (torModel.js: steeringColumn > handlebars, dash, gearLever, transferKnob, diffLockKnob,
// parkBrakeLever, riderAnchor, seatMid, seatLeft, the cameras, towHitch, exhaustTip, belt_<seat>, the back bench's seat<Name> and camera<Name>,
// seatBack_driver and seatBack_left that tip), plus:
//
//   doorLeft, doorRight     groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   bedCargo0, bedCargo1, bedProxy  where things stand on the load floor and a box to look at to put something in (game.ts addCabCargo)
//   backDoor                a group hinged on the offside edge of the back, carrying the spare: poseCragBackDoor swings it out on T

/**
 * A box with its edges rounded, or, for the panels and small parts whose rounding (a centimetre or so) you could not see, a plain one: a third of
 * the triangles each, and, more to the point, watertight. Panels of rounded boxes butted edge to edge leave a notch where two rounded corners meet,
 * and where three do it goes right through: pinholes at the corners of every door, post and panel. Plain boxes butted together leave none.
 */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string) {
  const m = add(r > 0.012 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new THREE.BoxGeometry(w, h, d), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** The 200TDi's registration (an H, 1990). */
const PLATE_200 = 'H471 DKP';

/** The 90 station wagon. `reg` is the number plate (a visiting one has its own); `passing` leaves out what nobody sees of one that isn't the farm's:
 * `true` for one that only drives by, 'visits' for one whose driver gets out beside you, with the driver's door open. */
export function buildCragModel(
  { bodyColor = 0x4f6f86, dashStyle = 'crag', reg = null, passing = false }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string; reg?: string | null; passing?: boolean | 'visits' } = {},
): THREE.Group {
  const regText = reg ?? PLATE_200;
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.5, side: THREE.DoubleSide });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cccb, roughness: 0.14, metalness: 0.55, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x6e0f0a, roughness: 0.2, emissive: 0x000000 }); // dark red until lit
  const amber = new THREE.MeshStandardMaterial({ color: 0xa8480c, roughness: 0.25 }); // the indicators: orange, dull until they flash
  const smoke = new THREE.MeshStandardMaterial({ color: 0xaab0b0, roughness: 0.16 }); // the reversing lamp's: clear
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xa4abab, roughness: 0.16, metalness: 0.25, emissive: 0x000000 }); // the sidelamps: lit with the headlights
  const fogMat = new THREE.MeshStandardMaterial({ color: 0x6a1410, roughness: 0.2 }); // the rear fog lamp, red
  const trim = cragTrim();
  const webbing = webbingMaterial();
  const lining = new THREE.MeshStandardMaterial({ color: 0xccc9be, roughness: 0.95, side: THREE.DoubleSide }); // the headlining, pale, seen from under it
  lining.userData.wearsAs = 'rubber'; // it only yellows and dulls, with no grime in its folds

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = trim.vinyl;
  quad.userData.cleanMaterials = [...Object.values(trim), MAT.belt, lining, ...bayMaterials()]; // the cab's inside and the engine bay never get muddy (effects/mudCoat.ts)
  quad.userData.cabin = { min: [-0.9, 0.4, DEF_CAB.rear - 0.04], max: [0.9, DEF_CAB.top + 0.05, DEF_SCREEN.baseZ + 0.02] }; // the paint inside it stays clean too (cabinMud.js)
  quad.userData.steerGain = 7; // a big wheel, a lot of turns lock to lock
  quad.userData.liveMaterials = [sideMat]; // what the game lights directly (the sidelamps, a radio's display): the mud coat leaves them be
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);
  const zF = DEF_WHEELBASE / 2;
  const zR = -DEF_WHEELBASE / 2;
  const bulkhead = 0.54; // the inside face of the wall behind the engine

  // Chassis: two box-section rails and cross members, the engine and gearbox, live axles with their diffs, coil springs and dampers (not
  // leaf springs), and the radius arms.
  for (const s of [-1, 1]) {
    rbox(0.08, 0.15, 2.95, 0.01, MAT.chassis, s * 0.43, 0.5, 0.275, root);
    rbox(0.066, 0.08, 0.66, 0.01, MAT.chassis, s * 0.43, 0.548, -1.515, root); // shallower at the back, up behind the crossmember
  }
  for (const z of [1.62, 0.6, -0.5, -1.55]) rbox(0.86, z < -1 ? 0.07 : 0.1, 0.08, 0.01, MAT.chassis, 0, z < -1 ? 0.55 : 0.5, z, root);
  buildEngineBay(root, 'crag'); // the engine under the bonnet, seen when it's up (#920)
  rbox(0.3, 0.3, 0.6, 0.04, MAT.steel, 0, 0.6, 0.3, root); // gearbox and transfer box under the seat
  tube([0, 0.48, 0.05], [0, 0.4, zR + 0.25], 0.03, MAT.steel, root); // the propshafts
  tube([0, 0.48, 0.55], [0, 0.4, zF - 0.25], 0.03, MAT.steel, root);
  for (const [z, off] of [[zF, 0.18], [zR, -0.12]]) {
    axleCyl(0.05, DEF_TRACK, MAT.chassis, 0, R, z, root);
    add(new THREE.SphereGeometry(0.15, 12, 8), MAT.chassis, root).position.set(off, R, z); // the diff casing
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 12), MAT.steel, root).position.set(s * 0.58, 0.58, z); // the coil spring
      tube([s * 0.5, 0.42, z + 0.1], [s * 0.5, 0.7, z + 0.14], 0.022, MAT.steel, root); // the damper
      tube([s * 0.43, 0.46, z - Math.sign(z) * 0.7], [s * 0.4, R + 0.05, z], 0.018, MAT.chassis, root); // the radius arm, from the chassis to the axle
    }
  }

  const unseen = new THREE.Group(); // for what is left out: never put on the truck
  addCragOutside(root, { paint, lens: lensMat, tail: tailMat, amber, reverse: smoke, side: sideMat, fog: fogMat, card: trim.plastic, inner: trim.black, lining, tint: cabMats().tintedGlass }, { reg: regText, passing });
  addCragInside({ quad, root, lining, trim, webbing, dashStyle, passing, unseen, bulkhead, paint });
  addTail();

  // The tow jaw (a pin through a jaw, where the trailer's ring goes) behind the crossmember, the exhaust, and the anchors people hang from.
  function addTail() {
    rbox(0.24, 0.12, 0.1, 0.01, MAT.chassis, 0, 0.56, DEF_END - 0.12, root); // the tow mount behind the crossmember, narrow so the plate beside it is not hidden
    rbox(0.08, 0.08, 0.1, 0.01, MAT.steel, DEF_HITCH.x, DEF_HITCH.y, DEF_HITCH.z + 0.02, root);
    tube([DEF_HITCH.x, DEF_HITCH.y + 0.06, DEF_HITCH.z - 0.01], [DEF_HITCH.x, DEF_HITCH.y - 0.06, DEF_HITCH.z - 0.01], 0.01, MAT.galv, root, 6);
    rbox(0.1, 0.05, 0.4, 0.01, MAT.steel, 0, 0.56, DEF_HITCH.z + 0.2 - 0.0, root); // the tow plate, out from the crossmember to the jaw
    const loadProxy = new THREE.Mesh(new THREE.BoxGeometry(DEF_LOAD_PROXY.w, DEF_LOAD_PROXY.h, DEF_LOAD_PROXY.d), new THREE.MeshBasicMaterial({ visible: false }));
    loadProxy.name = 'bedProxy';
    loadProxy.position.set(0, DEF_LOAD_PROXY.y, DEF_LOAD_PROXY.z);
    root.add(loadProxy);
    const hitch = new THREE.Object3D();
    hitch.name = 'towHitch';
    hitch.position.set(DEF_HITCH.x, DEF_HITCH.y, DEF_HITCH.z);
    root.add(hitch);
    // The exhaust: a silencer under the right side, inboard of the rail, and a tailpipe running under the back.
    const tail = DEF_END - 0.1;
    const silencer = add(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 14).rotateX(Math.PI / 2), MAT.rust, root);
    silencer.position.set(-0.34, 0.38, -0.7);
    silencer.name = 'silencer'; // the exhaust jobs by hand (#1463): the silencer, and the joint where the tailpipe goes into its back
    partMark(root, 'exhaustJoint', -0.34, 0.38, -1.0);
    tube([-0.34, 0.38, -1.0], [-0.36, 0.34, tail], 0.022, MAT.rust, root, 6);
    add(new THREE.CircleGeometry(0.017, 8).rotateY(Math.PI), MAT.chassis, root).position.set(-0.36, 0.34, tail - 0.002); // its open end
    const tip = new THREE.Object3D();
    tip.name = 'exhaustTip';
    tip.position.set(-0.36, 0.34, tail);
    root.add(tip);
    if (!passing) {
      addPedalMarks(root);
      for (const [anchor, feet] of Object.entries(CRAG_FEET)) addFloorMarks(root, anchor, feet, CRAG_FLOOR_TOP);
    }
    // The seats' anchors: hips on the cushions. The driver's is yours; the others are where the girls sit; the back bench's too.
    for (const [name, seat] of [['riderAnchor', CAB_SEATS.driver], ['seatMid', CAB_SEATS.mid], ['seatLeft', CAB_SEATS.left]] as const) {
      const a = new THREE.Object3D();
      a.name = name;
      a.position.set(seat.x, seat.y, seat.z);
      root.add(a);
    }
    const cap = (n: string) => n[0].toUpperCase() + n.slice(1);
    for (const [name, seat] of Object.entries(CRAG_REAR_SEATS)) {
      const a = new THREE.Object3D();
      a.name = `seat${cap(name)}`;
      a.position.set(seat.x, seat.y, seat.z);
      const eyes = new THREE.Object3D();
      eyes.name = `camera${cap(name)}`;
      eyes.position.set(seat.x, seat.y + 0.69, seat.z + 0.02);
      root.add(a, eyes);
    }
    const cameraAnchor = new THREE.Object3D();
    cameraAnchor.name = 'cameraAnchor';
    cameraAnchor.position.set(CAB_SEATS.driver.x, CAB_SEATS.driver.y + 0.69, CAB_SEATS.driver.z + 0.02);
    root.add(cameraAnchor);
    for (const [name, seat] of [['cameraMid', CAB_SEATS.mid], ['cameraLeft', CAB_SEATS.left]] as const) {
      const a = new THREE.Object3D();
      a.name = name;
      a.position.set(seat.x, seat.y + 0.69, seat.z + 0.02);
      root.add(a);
    }
  }

  for (const w of CRAG_LAYOUT.wheels) {
    const wheelModel = new THREE.Group();
    wheelModel.name = w.name;
    const spin = new THREE.Group();
    spin.name = 'spin';
    spin.userData.keep = true;
    add(passing ? cached('tyrePassing', passingTyre) : cached('tyre', tyre), MAT.rubber, spin);
    addSteelWheel(spin, MAT.rim, new THREE.Matrix4().makeRotationY((Math.sign(w.x) * Math.PI) / 2), passing ? 22 : 28);
    wheelModel.add(spin);
    quad.add(wheelModel);
  }
  addHeadlightBeams(quad);
  addSignalLamps(quad, amber, smoke);
  quad.userData.sideMaterial = sideMat; // lit with the headlights
  quad.userData.tailMaterial = tailMat;
  quad.userData.tailHaloMaterial = new THREE.SpriteMaterial({ transparent: true, opacity: 0 });
  quad.userData.tailHalos = [];
  mergeStatic(root);
  // Its panels are aluminium, which doesn't rust, and lie flush, so they get a light, patchy grime all over and never a wide brown band along each
  // shut line (detail/wear.ts, `nookMax`). Their edges still rub bare.
  quad.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (o.material !== paint && o.material !== MAT.roof && o.material !== MAT.black)) return;
    o.userData.wearNookMin = 0.2;
    o.userData.wearNookMax = 0.3;
  });
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = o.material !== lining; // the roof over it casts its shadow: its own would speckle it
      o.receiveShadow = true;
    }
  });
  leaveOutFarOff(quad, [trim.black, trim.rubber]);
  return quad;
}

/** Swings the back door out on its offside hinge: 0 (shut) to 1 (swung right out behind, a little past square). */
export function poseCragBackDoor(model: THREE.Object3D, open: number): void {
  const door = part(model, 'backDoor');
  if (!door || !door.userData.keep) return;
  door.rotation.y = DEF_BACK_DOOR.open * open;
}
