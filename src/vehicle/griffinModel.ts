import { addCarAnchors, finishCar, carWheels, poseCarHatch, rbox, wheelBack } from './carShell.ts';
import type { CarWheel } from './carShell.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAR_FLOOR_TOP } from './footMarks.ts';
import { mergeStatic } from './quadGeometry.ts';
import { add, label, fitText, canvasTexture, seeded, tube, axleCyl } from './cabModel.ts';
import { leaveOutDoorCards, leaveOutFarOff } from './detail/parts.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { webbingMaterial } from './detail/belts.ts';
import { trimMaterial } from './detail/trim.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { addGriffinInside } from './griffinInside.ts';
import { markGlass } from './wiperModel.ts';
import { bayMaterials } from './engineBay.ts';
import { addGriffinOutside } from './griffinOutside.ts';
import { GRIFFIN_SURFACE as ON } from './griffinPanels.ts';
import { GRIFFIN_BODY, GRIFFIN_HATCH, GRIFFIN_BOOT, GRIFFIN_TYRE_W, GRIFFIN_RIDE_LIFT } from './griffinBody.ts';

// The Griffin B at its real size (TODO 103), built from griffinBody.js's numbers after the photos. Driven by Quad through the same named parts as the
// the Tor's and Crag's and the Finch's (carModel.js: steeringColumn > handlebars, dash, gearLever, parkBrakeLever, chokeKnob (hidden: it is injected),
// seatBack_driver and seatBack_left that tip, riderAnchor, seatLeft, seatRearLeft, seatRearRight, the cameras, exhaustTip, belt_<seat>), plus:
//
//   doorLeft, doorRight    groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   hatch                  a group hinged along the roof's rear edge, with the glass, the spoiler, the lock and the plate (the tail lamps stay on the body): poseGriffinHatch lifts it on T
//   hatchStrutLeft/Right   the gas struts, stretched and aimed by poseGriffinHatch between the body and the hatch
//   pedalClutch, pedalBrake, pedalAccel   swung by poseCarControls

const c = GRIFFIN_BODY;

// Materials, made once --------------------------------------------------------------------

/** Its black plastic goes dull and grey with age, as rubber does: whitened chips along every slat and seam read as confetti. */
const dulls = <M extends THREE.Material>(m: M): M => {
  m.userData.wearsAs = 'rubber';
  return m;
};

const PAL = {
  rubber: new THREE.MeshStandardMaterial({ color: 0x1a1a19, roughness: 0.95 }),
  black: dulls(paletteMaterial('plastic', { colour: 0x1b1c1d }).clone()),
  plastic: Object.assign(dulls(paletteMaterial('plastic', { colour: 0x2a2b2d }).clone()), { roughness: 0.75, side: THREE.DoubleSide }), // the bumpers, the arch trim, the sills: black plastic gone grey, its back seen past the arches
  chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.22, metalness: 0.9 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.6 }),
  under: new THREE.MeshStandardMaterial({ color: 0x18191a, roughness: 0.9 }),
  glass: markGlass(new THREE.MeshStandardMaterial({ color: 0x9fb3b8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })),
  amber: new THREE.MeshStandardMaterial({ color: 0xa8480c, roughness: 0.25 }), // an amber lens, brighter when it flashes (addSignalLamps)
  smoke: new THREE.MeshStandardMaterial({ color: 0x4d5254, roughness: 0.2 }), // the reverse lens, smoked until it lights
  smoked: new THREE.MeshStandardMaterial({ color: 0x35100e, roughness: 0.2 }), // the dark band across the tail lamps
  rust: new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.7, metalness: 0.5 }),
  primer: new THREE.MeshStandardMaterial({ color: 0x8d9092, roughness: 0.85, side: THREE.DoubleSide }), // the grey wing, never painted
  red: new THREE.MeshStandardMaterial({ color: 0xb02018, roughness: 0.35 }),
  wheelTrim: new THREE.MeshStandardMaterial({ color: 0xb4b8bb, roughness: 0.4, metalness: 0.5 }), // the full wheel trim's silver
  bare: new THREE.MeshStandardMaterial({ color: 0x1e1f21, roughness: 0.6, metalness: 0.4 }), // the bare black steel wheel where the trim has gone
};

/** The inside's trim, made when a Griffin is built (it needs a canvas): greys, with the print of its day on the seats, and Jess's dark buckets in front. */
function trimMaterials(own: boolean) {
  // The seats' print, after the photo's: torn streaks of pinks, purples and blues lying along a grey cloth, a third of a metre to the picture.
  const print = canvasTexture(256, 256, (g, w, h) => {
    const rand = seeded(33);
    g.fillStyle = '#57555d';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 74; i++) {
      const [x, y, long, deep] = [rand() * w, rand() * h, w * (0.1 + rand() * 0.24), h * (0.02 + rand() * 0.045)];
      g.fillStyle = ['#6b4257', '#504763', '#455364', '#624854', '#5c5068', '#75404e'][i % 6];
      const ragged = Array.from({ length: 12 }, () => rand());
      for (const [ox, oy] of [[0, 0], [-w, 0], [0, -h], [-w, -h]]) { // again over each edge, so the picture repeats
        g.beginPath();
        for (let k = 0; k < 12; k++) {
          const t = k < 6 ? k / 5 : (11 - k) / 5;
          g.lineTo(x + ox + long * t, y + oy + long * t * 0.28 + (k < 6 ? -1 : 1) * deep * (0.3 + ragged[k]) * Math.sin(Math.PI * (0.12 + t * 0.76)));
        }
        g.closePath();
        g.fill();
      }
    }
    for (let i = 0; i < 9000; i++) { // the weave
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.13)';
      g.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 1);
    }
  }, { repeat: [0.2, 0.2] });
  // Jess's sports seats, after a mid-2000s Recaro: a dark charcoal cloth with a fine weave and a few red threads in it between black bolsters.
  const loud = canvasTexture(128, 128, (g, w, h) => {
    const rand = seeded(47);
    g.fillStyle = '#24252a';
    g.fillRect(0, 0, w, h);
    g.lineWidth = 1;
    for (let i = -h; i < w; i += 6) { // the weave: crossed fine diagonals
      g.strokeStyle = 'rgba(120,124,134,0.22)';
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h, h);
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.3)';
      g.beginPath();
      g.moveTo(i + h, 0);
      g.lineTo(i, h);
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(168,40,34,0.7)';
      g.fillRect(rand() * w, rand() * h, 3, 1);
    }
  }, { repeat: [0.5, 0.5] });
  const trim = {
    bucket: new THREE.MeshStandardMaterial({ map: loud, roughness: 0.95 }),
    print: new THREE.MeshStandardMaterial({ map: print, roughness: 0.95 }),
    card: trimMaterial('cloth', 0x6d6b75, { roughness: 0.95 }), // the plain cloth: the door cards, and round the seats
    vinyl: trimMaterial('vinyl', own ? 0x2a2b2e : 0x5b5a5e, { roughness: 0.6 }), // the seats' sides
    floor: trimMaterial('carpet', 0x4c4b4e, { roughness: 1 }),
    dash: trimMaterial('plastic', 0x5a5a5d, { roughness: 0.62 }),
    lining: Object.assign(trimMaterial('vinyl', 0x9c968c, { roughness: 0.95 }), { side: THREE.DoubleSide, normalMap: null, bumpMap: null }), // no grain: it is lit as from the windows, and a grain worked out from that light came out as specks
    inner: INNER,
    dark: DEEP,
    metal: SEAT_STEEL,
  };
  for (const m of [trim.bucket, trim.print, trim.card, trim.vinyl, trim.floor, trim.dash]) dulls(m); // out of the sun it only dulls, as the Crag's does (the pale lining would go near black)
  return trim;
}
/** The inside's black plastic, apart from the outside's, which the road's mud dries on, and the seats' steel, which stays as clean as they do. */
const INNER = dulls(paletteMaterial('plastic', { colour: 0x1d1e1f }).clone());
const DEEP = dulls(paletteMaterial('plastic', { colour: 0x141516 }).clone()); // the slots and hollows in it, which no mud gets in
const SEAT_STEEL = paletteMaterial('paintedSteel', { colour: 0x3a3c3e });

/** Jess's fluffy dice and her air freshener. */
const DICE = {
  fluff: dulls(new THREE.MeshStandardMaterial({ color: 0xff7ac8, roughness: 1 })),
  tree: dulls(new THREE.MeshStandardMaterial({ color: 0x3fae4a, roughness: 0.8 })),
};

// Wheels -------------------------------------------------------------------------------

function buildWheel(w: CarWheel, bareWheel: boolean) {
  const side = Math.sign(w.x);
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  const rimR = 0.165;
  spin.add(new THREE.Mesh(treadTyre('road', { radius: c.R, width: GRIFFIN_TYRE_W, rimR, segments: 36 }), PAL.rubber));
  // A silver full wheel trim over the steel wheel, as in the photos; the bare black wheel with its nuts where the trim has come off (Jess's back right).
  // The kit's wheel is built for the +x side (mirrored, its lathed face shows black), so the driver's side is the same wheel turned half a turn about y.
  const kit = bareWheel
    ? buildRoadWheel('steel', { rimR: rimR - 0.004, width: GRIFFIN_TYRE_W - 0.02, side: 1, nuts: 4, mats: { rim: PAL.bare, steel: PAL.chrome } })
    : buildRoadWheel('trim', { style: 'ovals', rimR: rimR - 0.004, width: GRIFFIN_TYRE_W - 0.02, side: 1, nuts: 4, mats: { rim: PAL.wheelTrim, cap: PAL.wheelTrim } });
  if (side < 0) kit.rotation.y = Math.PI;
  spin.add(kit);
  wheelBack(axleCyl, PAL.steel, rimR, GRIFFIN_TYRE_W, side, spin);
  wheel.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  mergeStatic(wheel);
  return wheel;
}

// The car -------------------------------------------------------------------------------

/**
 * `own` is Jess's car, with her additions: the pink-faded roof and bonnet, the primer wing, her sticker and name, the spoiler, the dice and the bass
 * box. One that isn't hers (bought off the small ads, in an ad's photo, passing on the road) is `own: false`: every panel in `bodyColor` and none
 * of hers (#1574), with the seats and the wheel it left the factory with. `passing` is one going by on the road, which nobody gets in: none of the small
 * things inside it. Its even ageing comes from the body's wear, as every other vehicle's does.
 */
export function buildGriffinModel(
  { bodyColor = 0xb8322e, reg = null, own = true, passing = false }: { bodyColor?: THREE.ColorRepresentation; reg?: string | null; own?: boolean; passing?: boolean } = {},
): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.6, side: THREE.DoubleSide });
  // On hers the roof, the bonnet and the nose have faded in the sun: a paler, chalkier red.
  const faded = own ? new THREE.MeshStandardMaterial({ color: new THREE.Color(bodyColor).lerp(new THREE.Color(0xe8b0a8), 0.35), roughness: 0.8, side: THREE.DoubleSide }) : paint;
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cccb, roughness: 0.14, metalness: 0.55, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xc8130c, roughness: 0.14, emissive: 0x000000 });
  const trim = trimMaterials(own);
  const webbing = webbingMaterial();
  const layoutWheels = carWheels(c);
  const reg_ = reg ?? c.plate;

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = own ? trim.bucket : trim.print;
  quad.userData.carKind = 'griffin';
  quad.userData.steerGain = 6; // about three and a half turns lock to lock
  quad.userData.liveMaterials = [];
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  body.add(bodyRoot);
  const root = new THREE.Group(); // everything but the wheels, raised on them (GRIFFIN_RIDE_LIFT)
  root.position.y = GRIFFIN_RIDE_LIFT;
  bodyRoot.add(root);

  addGriffinOutside(root, {
    paint, faded, wing: own ? PAL.primer : paint, lens: lensMat, tail: tailMat, smoked: PAL.smoked, amber: PAL.amber, reverse: PAL.smoke, black: PAL.black, plastic: PAL.plastic, under: PAL.under,
    chrome: PAL.chrome, steel: PAL.steel, rust: PAL.rust, glass: PAL.glass,
  }, { reg: reg_, own, passing });
  addGriffinInside({ quad, root, trim, webbing, dark: DEEP, glass: PAL.glass, chrome: PAL.chrome, red: PAL.red, rubber: PAL.rubber, own, passing });
  const hatch = quad.getObjectByName('hatch');
  if (hatch) mergeStatic(hatch); // the outside's pieces and the trim's, each material in one
  poseGriffinHatch(quad, 0);
  if (own) addJess();
  addAnchors();

  // Jess's additions that are not on the car's shell: fluffy dice and an air freshener off the mirror, a sun strip with her name across the top of the
  // screen, the bass box in the boot (the hatch's own are on it: the spoiler and the sticker).
  function addJess() {
    const [HY, HZ] = [1.19, 0.11]; // under the mirror
    const SPOTS = [[[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]]]; // one, two and three; four and five are two twos, and a one in the middle
    const faces = [SPOTS[0], [...SPOTS[1], [-1, 1], [1, -1]], SPOTS[1], [...SPOTS[2], [-1, 1], [1, -1]], SPOTS[2], [-1, 0, 1].flatMap((y) => [[-1, y], [1, y]])];
    const turns = [[0, 0], [0, Math.PI / 2], [0, Math.PI], [0, -Math.PI / 2], [Math.PI / 2, 0], [-Math.PI / 2, 0]];
    const spots = mergeGeometries(faces.flatMap((face, i) => face.map(([x, y]) => new THREE.CircleGeometry(0.0042, 8).translate(x * 0.0115, y * 0.0115, 0.0234).rotateX(turns[i][0]).rotateY(turns[i][1]))));
    for (const [x, dy, r] of [[-0.027, 0.125, 0.3], [0.03, 0.15, -0.4]]) { // each on its own end of the string
      tube([0, HY, HZ], [x, HY - dy + 0.02, HZ], 0.0012, PAL.black, root, 4);
      const die = new THREE.Group();
      rbox(0.046, 0.046, 0.046, 0.009, DICE.fluff, 0, 0, 0, die);
      add(spots.clone(), INNER, die);
      die.position.set(x, HY - dy, HZ);
      die.rotation.set(r, r * 0.7, 0.2);
      root.add(die);
    }
    // The freshener, a flat card tree.
    const fir = [[0.005, -0.036], [0.005, -0.026], [0.024, -0.026], [0.0135, -0.009], [0.019, -0.009], [0.0095, 0.008], [0.0135, 0.008], [0, 0.034]];
    const tree = new THREE.Shape([...fir, ...fir.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y)));
    const card = add(new THREE.ExtrudeGeometry(tree, { depth: 0.002, bevelEnabled: false }), DICE.tree, root);
    card.position.set(0.06, HY - 0.078, HZ + 0.004);
    card.rotation.y = 0.35;
    tube([0.012, HY, HZ], [0.06, HY - 0.046, HZ + 0.005], 0.001, PAL.black, root, 4);
    const strip = label(1.0, 0.085, 700, (g, Wd, H) => {
      g.fillStyle = 'rgba(20,40,110,0.82)';
      g.fillRect(0, 0, Wd, H);
      g.fillStyle = '#f4f4f4';
      fitText(g, 'JESS', Wd / 2, H * 0.55, H * 0.7, Wd * 0.3);
    }, root);
    strip.name = 'jessStrip';
    // Lying on the outside of the glass across its top, bowed as it is, read from in front, as a sun strip is.
    const bowed = new THREE.PlaneGeometry(2, 1, 20, 3);
    const p = bowed.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = 1.29 + p.getY(i) * 0.062;
      const x = p.getX(i) * (0.532 - (y - 1.26) * 0.55);
      const on = ON.onto([x, y, 0.6], [0, 0, 1]);
      const n = ON.normal([Math.abs(on[0]), on[1], on[2]]);
      p.setXYZ(i, on[0] + Math.sign(x) * n[0] * 0.003, on[1] + n[1] * 0.003, on[2] + n[2] * 0.003);
    }
    bowed.computeVertexNormals();
    strip.geometry = bowed;
    // The bass box in the boot, its speaker facing back out of the hatch.
    rbox(0.7, 0.32, 0.2, 0.02, new THREE.MeshStandardMaterial({ color: 0x232426, roughness: 0.9 }), 0.1, GRIFFIN_BOOT.floor + 0.175, -1.52, root);
    for (const [r, m, dz] of [[0.12, PAL.black, 0.101], [0.035, PAL.chrome, 0.102]] as const) {
      const cone = add(new THREE.CircleGeometry(r, 18), m, root);
      cone.position.set(0.1, GRIFFIN_BOOT.floor + 0.18, -1.52 - dz);
      cone.rotation.y = Math.PI;
    }
  }

  function addAnchors() {
    addCarAnchors(root, c, [-0.5, 0.22, c.tail - 0.046], CAR_FLOOR_TOP); // where the girls' feet go (#610, the back seats #1608): the floor and the pedals
  }

  const car = finishCar(quad, root, c, {
    wheels: layoutWheels,
    wheelFor: (w) => buildWheel(w, own && w.name === 'wheel_rr'),
    amber: PAL.amber,
    smoke: PAL.smoke,
    tailMat,
    clean: [...Object.values(trim), ...Object.values(DICE), webbing, ...bayMaterials()],
    casts: [paint, faded, PAL.rubber, PAL.black, PAL.plastic, PAL.primer, PAL.under, PAL.chrome],
    glass: PAL.glass,
  });
  // Its panels lie flush, a few millimetres from their own backs, and the wear layer takes that for a crevice: capped, they get a light, patchy grime and
  // not a crust of dried mud over every panel (detail/wear.ts, `nookMax`; the Crag's are the same).
  const skin: THREE.Material[] = [paint, faded, PAL.primer, PAL.black, PAL.plastic];
  car.traverse((o) => {
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && skin.includes(o.material)) Object.assign(o.userData, { wearNookMin: 0.1, wearNookMax: 0.25 });
  });
  // From across the farm its inside is its seats and its cloth: the dash, the carpet, the trim and the steel go with the bolts, and the wheels' insides, behind their trims.
  leaveOutFarOff(car, [INNER, DEEP, SEAT_STEEL, trim.floor, trim.dash, trim.lining, ...Object.values(DICE)]);
  leaveOutDoorCards(car, trim.card);
  car.traverse((o) => { if ((o.name === 'wheelBarrel' || o.name === 'wheelFace') && o.parent?.name === 'roadWheel_trim') o.userData.farOff = true; });
  return car;
}

/** Lifts the hatch, 0 (shut) to 1 (swung up and back on its hinge), and stretches the two gas struts between the body and it. */
export const poseGriffinHatch = (model: THREE.Object3D, open: number): void => poseCarHatch(model, open, GRIFFIN_HATCH.open);
