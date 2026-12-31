import { part } from './part.ts';
import * as THREE from 'three';
import { partMark } from './partMarks.ts';
import { OWN_PLATES } from './ownPlates.ts';
import { addHeadlightBeams, addSignalLamps } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { webbingMaterial } from './detail/belts.ts';
import { leaveOutFarOff } from './detail/parts.ts';
import { bevelBox, mergeTrim } from './detail/moulded.ts';
import { buildEngineBay, bayMaterials } from './engineBay.ts';
import { MAT, add, axleCyl, cached, tube, CAB_SEATS, CRANK_HOLE, R, TOR_LAYOUT, WHEELBASE } from './cabModel.ts';
import { TOR_CAB, TOR_DASH, TOR_DOOR, TOR_END, TOR_GATE, TOR_HITCH, TOR_SCUTTLE, TOR_TUB, TOR_TUB_PROXY, TOR_TUB_SPOTS } from './torBody.ts';
import { addTorInside, torTrim } from './torInside.ts';
import { TOR_PASSING_TYRE, TOR_TYRE, addTorOutside, addTorWheel } from './torOutside.ts';

// The Tor pick-up at its real size (TODO 100, #2345): its outside is torOutside.ts's, of the flat panels in torPanels.ts, its cab is torInside.ts's, and what is
// under it is here. It is driven by Quad through the same named parts as the 200TDi's model (cabModel.ts: steeringColumn > handlebars, dash, gearLever, transferKnob, diffLockKnob,
// chokeKnob, handThrottleKnob, parkBrakeLever, riderAnchor, seatMid, seatLeft, the cameras, crankHole, towHitch, exhaustTip, belt_<seat>), plus:
//
//   doorLeft, doorRight     groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   bonnet, bonnetStay      the bonnet on its hinges at the scuttle with the spare on it, and its stay: poseBonnet lifts it (engineBay.ts)
//   engineBay               what's under it, drawn only while it's up
//   tailgate                a group hinged along the tub floor's rear edge: poseTorTailgate drops it, and stretches the two chains
//   bedCargo0..5, bedProxy  where things stand in the tub and a box to look at to put something in (game.ts addCabCargo)

/** The Tor pick-up. `reg` is the number plate (a visiting one has its own); `passing` leaves out what nobody sees of one that isn't the farm's: `true` for one that only
 * drives by or stands parked, 'visits' for one whose driver gets out beside you, with its cab as the farm's own is. */
export function buildTorModel(
  { bodyColor = 0x3b4a36, dashStyle = 'tor', reg = null, passing = false }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string; reg?: string | null; passing?: boolean | 'visits' } = {},
): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55, side: THREE.DoubleSide });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cccb, roughness: 0.14, metalness: 0.55, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x6e0f0a, roughness: 0.2, emissive: 0x000000 }); // dark red until lit
  const amber = new THREE.MeshStandardMaterial({ color: 0xa8480c, roughness: 0.25 }); // the indicators: orange, dull until they flash (addSignalLamps lights each side)
  const smoke = new THREE.MeshStandardMaterial({ color: 0xaab0b0, roughness: 0.16 }); // the reversing lamp's: clear
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xa4abab, roughness: 0.16, metalness: 0.25, emissive: 0x000000 }); // the sidelamps: lit with the headlights (setHeadlights)
  const lining = new THREE.MeshStandardMaterial({ color: 0xb9b6ab, roughness: 0.95, side: THREE.DoubleSide }); // the roof's inside, seen from under it
  lining.userData.wearsAs = 'rubber'; // it only yellows and dulls, with no grime in its folds
  const trim = torTrim();

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = trim.vinyl;
  quad.userData.cleanMaterials = [...Object.values(trim), MAT.belt, lining, ...bayMaterials()]; // the cab's inside and the engine bay never get muddy (effects/mudCoat.ts)
  quad.userData.cabin = { min: [-0.8, 0.4, TOR_CAB.rear - 0.002], max: [0.8, TOR_CAB.top + 0.05, TOR_SCUTTLE.face - 0.028] }; // the paint inside it stays clean too (effects/cabinMud.ts)
  quad.userData.steerGain = 7; // a big wheel, a lot of turns lock to lock
  quad.userData.liveMaterials = [sideMat]; // what the game lights directly (the sidelamps, a radio's display): the mud coat leaves them be
  quad.userData.knobZ = TOR_DASH.knobZ; // where poseCabControls pulls the choke and the hand throttle from
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, c = 0) => {
    const m = add(c ? bevelBox(w, h, d, c) : new THREE.BoxGeometry(w, h, d), mat, root);
    m.position.set(x, y, z);
    return m;
  };
  chassis();
  if (!passing) buildEngineBay(root, 'tor'); // the engine under the bonnet, seen when it's up (#920)
  addTorOutside(root, { paint, lens: lensMat, tail: tailMat, amber, reverse: smoke, side: sideMat, inner: trim.black, lining }, { reg: reg ?? OWN_PLATES.tor, passing: !!passing });
  addTorInside({ quad, root, paint, trim, webbing: webbingMaterial(), dashStyle, passing: passing === true });
  marks();

  /** Two box-section rails with their cross members and the outriggers that carry the sills, live axles on leaf springs, the gearbox and the propshafts, and the exhaust. */
  function chassis() {
    const [zF, zR] = [WHEELBASE / 2, -WHEELBASE / 2];
    for (const s of [-1, 1]) {
      box(0.08, 0.14, 3.33, MAT.chassis, s * 0.43, 0.5, -0.115);
      for (const z of [0.44, -0.5]) box(0.33, 0.07, 0.07, MAT.chassis, s * 0.63, 0.53, z);
      box(0.03, 0.06, 1.05, MAT.chassis, s * 0.79, 0.575, -0.03); // along under the sill
    }
    for (const z of [1.5, 0.6, -0.5, -1.4]) box(0.86, 0.1, 0.08, MAT.chassis, 0, 0.5, z);
    box(0.3, 0.26, 0.62, MAT.chassis, 0, 0.5, 0.05, 0.03); // the gearbox and the transfer box
    tube([0, 0.48, -0.2], [-0.12, R, zR + 0.12], 0.027, MAT.chassis, root);
    tube([0.1, 0.46, 0.35], [0.18, R, zF - 0.12], 0.024, MAT.chassis, root);
    for (const [z, off, ahead] of [[zF, 0.18, 1], [zR, -0.12, -1]]) {
      axleCyl(0.042, 1.31, MAT.chassis, 0, R, z, root);
      const diff = add(new THREE.SphereGeometry(0.145, passing ? 10 : 12, passing ? 6 : 9).scale(1, 1, 0.8), MAT.chassis, root);
      diff.position.set(off, R, z);
      tube([off, R, z - ahead * 0.08], [off, R, z - ahead * 0.17], 0.05, MAT.chassis, root, 10);
      for (const s of [-1, 1]) {
        const spring = add(leafSpring(!!passing), MAT.chassis, root);
        spring.position.set(s * 0.43, 0.405, z);
        box(0.09, 0.02, 0.1, MAT.chassis, s * 0.43, 0.352, z); // the plate under the axle, its U-bolts, and the shackles at the spring's ends
        if (!passing) for (const [dx, dz] of [[-0.035, -0.045], [0.035, -0.045], [-0.035, 0.045], [0.035, 0.045]]) tube([s * 0.43 + dx, 0.345, z + dz], [s * 0.43 + dx, 0.455, z + dz], 0.0055, MAT.galv, root, 5);
        for (const e of [-1, 1]) box(0.075, 0.07, 0.03, MAT.chassis, s * 0.43, 0.475, z + e * 0.44);
        const x = s * (ahead > 0 ? 0.365 : 0.5); // the front ones inside the rail, clear of the wheels at full lock
        tube([x, R - 0.02, z + ahead * 0.06], [x, 0.52, z + ahead * 0.11], 0.027, MAT.black, root, 10); // the damper: its body, and its rod up to the rail
        tube([x, 0.5, z + ahead * 0.105], [x, 0.64, z + ahead * 0.145], 0.012, MAT.galv, root, 6);
        box(0.1, 0.05, 0.05, MAT.chassis, ahead > 0 ? x : s * 0.47, 0.645, z + ahead * 0.145);
      }
    }
    tube([-0.56, 0.42, zF - 0.13], [0.56, 0.42, zF - 0.13], 0.013, MAT.chassis, root, 6); // the track rod
    // The exhaust: a silencer under the right side, inboard of the rail, and a tailpipe running well inside the rear wheel to come out under the back.
    const tail = TOR_END - 0.02;
    const silencer = add(new THREE.CylinderGeometry(0.068, 0.068, 0.56, 14).rotateX(Math.PI / 2), MAT.rust, root);
    silencer.position.set(-0.32, 0.38, -0.6);
    silencer.name = 'silencer'; // the exhaust jobs by hand (#1463): the silencer, and the joint where the tailpipe goes into its back
    partMark(root, 'exhaustJoint', -0.32, 0.38, -0.88);
    const run: [number, number, number][] = [[-0.32, 0.38, -0.88], [-0.31, 0.395, -1.0], [-0.31, 0.49, -1.12], [-0.32, 0.45, -1.3], [-0.33, 0.36, -1.45], [-0.33, 0.35, tail]];
    for (let i = 0; i + 1 < run.length; i++) tube(run[i], run[i + 1], 0.021, MAT.rust, root, 8);
    tube([-0.3, 0.38, -0.33], [-0.2, 0.46, 0.4], 0.021, MAT.rust, root, 8);
    add(new THREE.CircleGeometry(0.016, 8).rotateY(Math.PI), MAT.chassis, root).position.set(-0.33, 0.35, tail - 0.001); // its open end
    for (const z of [-0.42, -0.78]) tube([-0.32, 0.43, z], [-0.405, 0.49, z], 0.008, MAT.chassis, root, 5); // hung from the rail
    const tip = new THREE.Object3D();
    tip.name = 'exhaustTip';
    tip.position.set(-0.33, 0.35, tail);
    root.add(tip);
  }

  /** Where the game finds things: the seats, your eyes, the jaw, the crank's hole, the places in the tub. */
  function marks() {
    const at = (name: string, x: number, y: number, z: number) => {
      const o = new THREE.Object3D();
      o.name = name;
      o.position.set(x, y, z);
      root.add(o);
    };
    at('towHitch', TOR_HITCH.x, TOR_HITCH.y, TOR_HITCH.z);
    at('crankHole', CRANK_HOLE.x, CRANK_HOLE.y, CRANK_HOLE.z);
    // The seats' anchors: hips on the cushions. The driver's is yours; the other two are where the girls sit. And where your eyes are in each.
    for (const [seat, camera, s] of [['riderAnchor', 'cameraAnchor', CAB_SEATS.driver], ['seatMid', 'cameraMid', CAB_SEATS.mid], ['seatLeft', 'cameraLeft', CAB_SEATS.left]] as const) {
      at(seat, s.x, s.y, s.z);
      at(camera, s.x, s.y + 0.69, s.z + 0.02);
    }
    TOR_TUB_SPOTS.forEach((c, i) => at(`bedCargo${i}`, c.x, TOR_TUB.floor + 0.02, c.z));
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(TOR_TUB_PROXY.w, TOR_TUB_PROXY.h, TOR_TUB_PROXY.d), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.name = 'bedProxy';
    proxy.position.set(0, TOR_TUB_PROXY.y, TOR_TUB_PROXY.z);
    root.add(proxy);
  }

  for (const w of TOR_LAYOUT.wheels) {
    const wheelModel = new THREE.Group();
    wheelModel.name = w.name;
    const spin = new THREE.Group();
    spin.name = 'spin';
    spin.userData.keep = true;
    add(passing ? cached('torTyrePassing', TOR_PASSING_TYRE) : cached('torTyre', TOR_TYRE), MAT.rubber, spin);
    addTorWheel(spin, new THREE.Matrix4().makeRotationY((Math.sign(w.x) * Math.PI) / 2), passing ? 16 : 24);
    wheelModel.add(spin);
    quad.add(wheelModel);
  }
  addHeadlightBeams(quad);
  addSignalLamps(quad, amber, smoke);
  quad.userData.sideMaterial = sideMat; // lit with the headlights
  quad.userData.tailMaterial = tailMat; // which setTaillights lights (no halos)
  quad.userData.tailHaloMaterial = new THREE.SpriteMaterial({ transparent: true, opacity: 0 });
  quad.userData.tailHalos = [];
  mergeStatic(root);
  poseTorTailgate(quad, 0); // its chains gathered up, as it is shut
  // Its panels are aluminium, which doesn't rust, and lie flat, so they get a light, patchy grime all over and never a wide brown band along each shut line
  // (detail/wear.ts, `nookMax`). Their edges still rub bare.
  quad.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.material !== lining; // the roof over it casts its shadow: its own would speckle it
    o.receiveShadow = true;
    if (o.material !== paint && o.material !== MAT.roof && o.material !== MAT.black) return;
    o.userData.wearNookMin = 0.2;
    o.userData.wearNookMax = 0.3;
  });
  leaveOutFarOff(quad, [trim.black, trim.rubber, trim.plastic, trim.ribbed, lining]);
  return quad;
}

/** A leaf spring, its middle at the origin and its ends turned up: the long leaf over shorter ones. */
function leafSpring(passing: boolean): THREE.BufferGeometry {
  return cached(passing ? 'torSpringPassing' : 'torSpring', () => {
    const up = (z: number) => (z / 0.47) ** 2 * 0.085;
    const leaves = passing ? [0.47] : [0.47, 0.4, 0.31, 0.22, 0.13];
    return mergeTrim(leaves.map((half, i) => {
      const n = passing ? 4 : 6;
      const line = Array.from({ length: n + 1 }, (_, k) => -half + (2 * half * k) / n);
      const low = -i * 0.0085;
      const side = [...line.map((z) => new THREE.Vector2(z, up(z) + low)), ...[...line].reverse().map((z) => new THREE.Vector2(z, up(z) + low - (passing ? 0.035 : 0.007)))];
      return new THREE.ExtrudeGeometry(new THREE.Shape(side), { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03).rotateY(-Math.PI / 2);
    }));
  });
}

/** Swings the Tor's doors, each side on its own: `open` is { left, right }, each 0 (shut) to 1 (swung out on its front edge). */
export function poseTorDoors(model: THREE.Object3D, open: { left: number; right: number }): void {
  const left = part(model, 'doorLeft');
  const right = part(model, 'doorRight');
  if (!left || !right || !left.userData.keep) return; // the 200TDi's doors are still fixed panels
  left.rotation.y = -TOR_DOOR.open * open.left; // the free edge at the back swings out to the side
  right.rotation.y = TOR_DOOR.open * open.right;
}

/** Drops the Tor's tailgate, 0 (shut) to 1 (lying flat behind, level with the floor), and stretches its chains between the tub and its corners. */
export function poseTorTailgate(model: THREE.Object3D, open: number): void {
  const gate = part(model, 'tailgate');
  if (!gate || !gate.userData.keep) return;
  const angle = -open * Math.PI / 2;
  gate.rotation.x = angle;
  const reach = TOR_GATE.height - 0.03; // the gate's top corner, on its inside face, in the body's frame, turning about its hinge
  for (const name of ['gateChainLeft', 'gateChainRight']) {
    const chain = part(model, name);
    // A tailgate that is kept always has its two chains; the JavaScript threw on the next line without one, as this does, naming it.
    if (!chain) throw new TypeError(`torModel: the tailgate has no ${name}`);
    const corner = new THREE.Vector3(chain.position.x, gate.position.y + reach * Math.cos(angle) - TOR_GATE.inside * Math.sin(angle), gate.position.z + reach * Math.sin(angle) + TOR_GATE.inside * Math.cos(angle));
    const way = corner.sub(chain.position);
    chain.scale.z = Math.max(0.001, way.length());
    chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.normalize());
  }
}
