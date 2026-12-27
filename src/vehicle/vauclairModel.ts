import { addCarAnchors, finishCar, carWheels, poseCarHatch, wheelBack } from './carShell.ts';
import type { CarWheel } from './carShell.ts';
import * as THREE from 'three';
import { mergeStatic } from './quadGeometry.ts';
import { canvasTexture, seeded, axleCyl } from './cabModel.ts';
import { leaveOutFarOff } from './detail/parts.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { webbingMaterial } from './detail/belts.ts';
import { trimMaterial } from './detail/trim.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { markGlass } from './wiperModel.ts';
import { bayMaterials } from './engineBay.ts';
import { CAR_FLOOR_TOP } from './footMarks.ts';
import { addVauclairInside } from './vauclairInside.ts';
import type { VauclairTrim } from './vauclairInside.ts';
import { addVauclairOutside } from './vauclairOutside.ts';
import { VAUCLAIR_SURFACE as ON } from './vauclairPanels.ts';
import { VAUCLAIR_BODY, VAUCLAIR_HATCH, VAUCLAIR_TYRE_W, VAUCLAIR_RIDE_LIFT } from './vauclairBody.ts';

// Your car (#229): a 1987-style three-door diesel at its real size, the Vauclair 39D, built from vauclairBody.ts's numbers after the photos: its outside
// in vauclairOutside.ts and its inside in vauclairInside.ts, through the same named parts as the Tor's and Crag's (carModel.ts: steeringColumn > handlebars, dash, gearLever, parkBrakeLever, chokeKnob, the
// tipping seatBack_driver and seatBack_left, riderAnchor, seatLeft, seatRearLeft, seatRearRight, the cameras, exhaustTip, belt_<seat>), plus:
//
//   doorLeft, doorRight    groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   hatch                  a group hinged along the roof's rear edge: the glass, the bustle's deck and the tail down to the lamps, which stay on the body; poseVauclairHatch lifts it on T
//   hatchStrutLeft/Right   the gas struts, stretched and aimed by poseVauclairHatch between the body and the hatch
//   pedalClutch, pedalBrake, pedalAccel   swung by poseCarControls
//
// A basic one (Jamie): silver-grey paint, grey cloth inside, grey plastic bumpers and a black rubbing strip, steel wheels under slotted plastic trims,
// a couple of bottles in the driver's door pocket, CD cases in the dash tray, and a few dents. No choke: it is a diesel with glow plugs.

const c = VAUCLAIR_BODY;

/** The glasshouse's half width at a height, inside its panels, beside the front seats. */
export const halfAt = (y: number): number => ON.side(y, -0.5) - 0.03;

// Materials, made once --------------------------------------------------------------------

/** Its plastic goes dull and grey with age, as rubber does: whitened chips along every slat and seam read as confetti. */
const dulls = <M extends THREE.Material>(m: M): M => {
  m.userData.wearsAs = 'rubber';
  return m;
};
const plastic = (colour: number) => dulls(paletteMaterial('plastic', { colour }).clone());

const PAL = {
  rubber: new THREE.MeshStandardMaterial({ color: 0x1a1a19, roughness: 0.95 }),
  black: plastic(0x1b1c1d),
  bumper: Object.assign(plastic(0x3b3e41), { roughness: 0.75, side: THREE.DoubleSide }), // the bumpers: grey plastic, their backs showing from under the car
  chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.22, metalness: 0.9 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.6 }),
  under: dulls(new THREE.MeshStandardMaterial({ color: 0x18191a, roughness: 0.9 })),
  glass: markGlass(new THREE.MeshStandardMaterial({ color: 0x9fb3b8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })),
  amber: new THREE.MeshStandardMaterial({ color: 0xc9520f, roughness: 0.2 }), // an amber lens, brighter when it flashes (addSignalLamps)
  smoke: new THREE.MeshStandardMaterial({ color: 0xb4b8b6, roughness: 0.2 }), // the clear band of the tail lamps, which lights when it reverses
  rust: new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.7, metalness: 0.5 }),
  wheelTrim: new THREE.MeshStandardMaterial({ color: 0xa4a8ab, roughness: 0.45, metalness: 0.45 }), // the wheels' silver plastic trims
};

/** The inside's black plastic, apart from the outside's, which the road's mud dries on, the slots and hollows in it, and the seats' steel. */
const INNER = plastic(0x1f2021);
const DEEP = plastic(0x141516);
const SEAT_STEEL = dulls(paletteMaterial('paintedSteel', { colour: 0x3a3c3e }).clone()); // dry indoors, so it dulls and doesn't rust

/** The inside's trim, made when a Vauclair is built (it needs a canvas): greys, a basic one's (Jamie), after the photos. */
function trimMaterials(): VauclairTrim {
  // The seats' cloth: rows of small pale dashes woven in a charcoal one, each row shifted from the next, 7 mm apart.
  const check = canvasTexture(256, 256, (g, w, h) => {
    const rand = seeded(19);
    g.fillStyle = '#33353a';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        g.fillStyle = ['#7d828b', '#747a85', '#858a92'][Math.floor(rand() * 3)];
        g.fillRect(x + ((y / 8) % 2) * 4, y + 2, 5, 3);
      }
    }
    for (let i = 0; i < 5000; i++) { // the weave
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.14)';
      g.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 1);
    }
  }, { repeat: [0.2, 0.2] });
  const trim = {
    check: new THREE.MeshStandardMaterial({ map: check, roughness: 0.95 }),
    plain: trimMaterial('cloth', 0x4e5159, { roughness: 1 }), // round it, and the headrests
    vinyl: trimMaterial('vinyl', 0x404247, { roughness: 0.6 }), // the seats' sides
    card: trimMaterial('vinyl', 0x5b5e62, { roughness: 0.7 }), // the door cards
    floor: trimMaterial('carpet', 0x585a5e, { roughness: 1 }),
    dash: trimMaterial('plastic', 0x6b6e71, { roughness: 0.62 }),
    lining: Object.assign(trimMaterial('vinyl', 0x9b9a96, { roughness: 0.95 }), { side: THREE.DoubleSide, normalMap: null, bumpMap: null }), // no grain: it is lit as from the windows, and a grain worked out from that light came out as specks
    inner: INNER,
    dark: DEEP,
    metal: SEAT_STEEL,
  };
  for (const m of [trim.check, trim.plain, trim.vinyl, trim.card, trim.floor, trim.dash]) dulls(m); // out of the sun it only dulls (the pale lining would go near black)
  return trim;
}

// Wheels -------------------------------------------------------------------------------

function buildWheel(w: CarWheel): THREE.Group {
  const side = Math.sign(w.x);
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  const rimR = 0.165;
  spin.add(new THREE.Mesh(treadTyre('road', { radius: c.R, width: VAUCLAIR_TYRE_W, rimR, segments: 32 }), PAL.rubber));
  // A steel wheel under a full plastic trim, silver, as in the photos. The kit's wheel is built for the +x side (mirrored, its lathed face shows black), so
  // the driver's side is the same wheel turned half a turn about y.
  const face = buildRoadWheel('trim', { style: 'slots', rimR: rimR - 0.004, width: VAUCLAIR_TYRE_W - 0.02, side: 1, nuts: 4, mats: { rim: PAL.wheelTrim, cap: PAL.wheelTrim } });
  if (side < 0) face.rotation.y = Math.PI;
  spin.add(face);
  wheelBack(axleCyl, PAL.steel, rimR, VAUCLAIR_TYRE_W, side, spin);
  wheel.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  mergeStatic(wheel);
  return wheel;
}

// The car -------------------------------------------------------------------------------

/** Your car. There is only the one, so there is no lighter one of it for the road as there is of the Finch and the Griffin. */
export function buildVauclairModel({ bodyColor = 0x8f9396, reg = null }: { bodyColor?: THREE.ColorRepresentation; reg?: string | null } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }); // metallic silver-grey
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cccb, roughness: 0.14, metalness: 0.55, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xc8130c, roughness: 0.14, emissive: 0x000000 });
  const trim = trimMaterials();
  const webbing = webbingMaterial();

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = trim.check;
  quad.userData.steerGain = 6; // about three and a half turns lock to lock, without power steering
  quad.userData.liveMaterials = [];
  quad.userData.carKind = 'vauclair';
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  body.add(bodyRoot);
  const root = new THREE.Group(); // everything but the wheels, raised on them (VAUCLAIR_RIDE_LIFT)
  root.position.y = VAUCLAIR_RIDE_LIFT;
  bodyRoot.add(root);

  addVauclairOutside(root, {
    paint, lens: lensMat, tail: tailMat, amber: PAL.amber, reverse: PAL.smoke, black: PAL.black, bumper: PAL.bumper, under: PAL.under, chrome: PAL.chrome, steel: PAL.steel, rust: PAL.rust, glass: PAL.glass,
  }, { reg: reg ?? c.plate });
  addVauclairInside({ quad, root, trim, webbing, glass: PAL.glass, chrome: PAL.chrome });
  poseVauclairHatch(quad, 0);
  addCarAnchors(root, c, [-0.42, 0.2, c.tail - 0.05], CAR_FLOOR_TOP); // where the girls' feet go (#610, the back seats #1608): the floor and the pedals

  const car = finishCar(quad, root, c, {
    wheels: carWheels(c),
    wheelFor: buildWheel,
    amber: PAL.amber,
    smoke: PAL.smoke,
    tailMat,
    clean: [...Object.values(trim), webbing, ...bayMaterials()],
    casts: [paint, PAL.rubber, PAL.black, PAL.under, PAL.chrome, PAL.bumper],
    glass: PAL.glass,
  });
  // Its panels lie flush, a few millimetres from their own backs, and the wear layer takes that for a crevice: capped, they get a light, patchy grime and
  // not a crust of dried mud over every panel (detail/wear.ts, `nookMax`; the Griffin's are the same).
  const skin: THREE.Material[] = [paint, PAL.black, PAL.bumper];
  car.traverse((o) => {
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && skin.includes(o.material)) Object.assign(o.userData, { wearNookMin: 0.1, wearNookMax: 0.25 });
  });
  // From across the farm its inside is its seats and its cloth: the dash, the carpet, the trim and the steel go with the bolts, and the wheels' insides, behind their trims.
  leaveOutFarOff(car, [INNER, DEEP, SEAT_STEEL, trim.floor, trim.dash, trim.card, trim.lining]);
  car.traverse((o) => { if ((o.name === 'wheelBarrel' || o.name === 'wheelFace') && o.parent?.name === 'roadWheel_trim') o.userData.farOff = true; });
  return car;
}

/** Lifts the hatch, 0 (shut) to 1 (swung up and back on its hinge), and stretches the two gas struts between the body and it. */
export const poseVauclairHatch = (model: THREE.Object3D, open: number): void => poseCarHatch(model, open, VAUCLAIR_HATCH.open);
