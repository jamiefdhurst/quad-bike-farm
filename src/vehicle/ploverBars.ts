import * as THREE from 'three';
import { rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { blade, clampRing, hexBolt, movingIn, onBar, plate, rib, standGrips, turned, wholeBar } from './barPieces.ts';
import { inFrame } from './sportControls.ts';
import { ringAt } from './ploverPanels.ts';
import { partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { forkZ, PLOVER_BAR, PLOVER_BARS_AT, PLOVER_BRAKE_WIRE, PLOVER_FORK, PLOVER_LAMP, PLOVER_RAKE } from './ploverBody.ts';

// The old bike's bars and all that turns with them (#2340), in the bars' own frame, each control off a close photo of a real one: green bars held down behind
// the top yoke in two clips, long rubber grips, flat pressed levers on open perches, the clutch's on the left with the round black lights switch beside it
// and the spark lever inboard, and the front brake's on the right by the twist grip's bright drum; then the two yokes, the green shrouds, the rubber
// gaiters, and the headlamp in its two ears.

const BAR = PLOVER_BAR;
/** How far out each control's middle is. */
export const PLOVER_AT = { lights: 0.2320, perch: 0.1960, spark: 0.1640, throttle: 0.2310 } as const;
const [, OY, OZ] = PLOVER_BARS_AT;
/** A point at height y in the world, `ahead` of the fork's axis there, in the bars' frame. */
const local = (x: number, y: number, ahead = 0): Vec3 => [x, y - OY, forkZ(y) + ahead - OZ];
/** A frame square to the fork at height y: x across, y back, z up the legs. */
const square = (y: number): THREE.Matrix4 => {
  const up = new THREE.Vector3(0, 1, -PLOVER_RAKE).normalize();
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0)), up).setPosition(...local(0, y));
};

/** A grip: a flange inboard, a long plain body and a thicker closed end. */
function grip(): THREE.BufferGeometry {
  const [r, long] = [0.0150, 0.098];
  return merged([turned([0, 0, 0], [0, 1, 0], [[0.0100, -0.0030], [0.0218, -0.0030], [0.0225, 0.0000], [0.0200, 0.0025], [r + 0.0008, 0.0050], [r + 0.0008, 0.0070], [r, 0.0080], [r, 0.0840], [0.0168, 0.0860], [0.0182, 0.0885], [0.0182, long - 0.003], [0.0160, long], [0.0001, long]], 14)]);
}

/** A flat pressed lever with its edges turned down, from its pivot out past the grip to a curled end; `s` +1 on the left. */
const lever = (s: number, reach: number): THREE.BufferGeometry => merged([
  blade(([[-0.010, 0, 0], [0.020, 0.0010, 0.006], [0.052, 0.0000, 0.002], [0.090, -0.0040, -0.008], [reach - 0.020, -0.0080, -0.012], [reach, -0.0030, -0.004]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => (t < 0.35 ? 0.0100 - t * 0.0060 : 0.0079 - (t - 0.35) * 0.0032), 0.46, 0.0034, 7),
]);

/** An open perch round the bar at `x`: the clamp, two plates out ahead of it with the pivot's bolt through them and the lever between, and the cable's stop inboard. */
function addPerch(bars: THREE.Object3D, MAT: MatSet, s: number): Vec3 {
  const F = onBar(BAR, s * PLOVER_AT.perch, 1.35);
  const to = inFrame(F);
  const outline: [number, number][] = [[-0.0110, 0.0080], [0.0110, 0.0080], [0.0140, 0.0180], [0.0140, 0.0400], [0.0060, 0.0440], [-0.0080, 0.0440], [-0.0150, 0.0380], [-0.0150, 0.0180]].map(([x, y]): [number, number] => [-s * x, y]);
  put(merged([
    clampRing(0, 0.0170, 0.0142, 10), plate(outline, 0.0050, 0.0022, 0.0005), plate(outline, -0.0072, 0.0022, 0.0005), rib(0.0180, 0.0100, 0.0120, 0, 0.0140, 0),
    hexBolt([0, 0.0165, -0.0100], [0, 0.0165, 0.0112], 0.0042), hexBolt([-s * 0.0040, 0.0350, -0.0110], [-s * 0.0040, 0.0350, 0.0120], 0.0052),
    turned([s * 0.0140, 0.0350, 0], [s, 0.0350, 0], [[0.0048, 0], [0.0048, 0.006], [0.0072, 0.0065], [0.0072, 0.0130], [0.0042, 0.0140], [0.0042, 0.0200], [0.0001, 0.0205]], 8),
  ]).applyMatrix4(F), MAT.steel, bars).userData.part = s > 0 ? 'clutchPerch' : 'brakePerch';
  put(lever(s, s > 0 ? 0.150 : 0.148).applyMatrix4(new THREE.Matrix4().setPosition(...to(-s * 0.0040, 0.0350, 0))), MAT.chrome, bars);
  partMark(bars, s > 0 ? 'clutchLever' : 'brakeLever', ...to(s * 0.0600, 0.0350, 0.0040));
  return to(s * 0.0260, 0.0350, 0);
}

/** A rubber ring where a cable goes from `a` towards `b` through the lamp's shell. */
function grommet(shell: THREE.Object3D, a: Vec3, b: Vec3): THREE.BufferGeometry[] {
  shell.updateMatrixWorld(true);
  const way = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
  const hit = new THREE.Raycaster(shell.localToWorld(new THREE.Vector3(...a)), way.clone().transformDirection(shell.matrixWorld)).intersectObject(shell, false)[0];
  if (!hit) throw new TypeError('ploverBars: a cable misses the lamp it goes into');
  const at = shell.worldToLocal(hit.point.clone()).addScaledVector(way, 0.004);
  return [turned([at.x, at.y, at.z], [at.x - way.x, at.y - way.y, at.z - way.z], [[0.0095, 0], [0.0095, 0.0060], [0.0065, 0.0095], [0.0001, 0.0100]], 7)];
}

function addControls(bars: THREE.Object3D, MAT: MatSet, shell: THREE.Object3D): void {
  const clutch = addPerch(bars, MAT, 1);
  const brake = addPerch(bars, MAT, -1);
  // The lights: a round black switch on top of the bar against the grip, its lid held by a screw, with a wing you push across (P).
  const L = onBar(BAR, PLOVER_AT.lights, 0.95);
  put(merged([
    clampRing(0, 0.0150, 0.0150, 10), turned([0, 0, 0.0080], [0, 0, 1], [[0.0001, 0], [0.0165, 0], [0.0175, 0.0015], [0.0175, 0.0130], [0.0165, 0.0145], [0.0150, 0.0170], [0.0060, 0.0180], [0.0001, 0.0180]], 16), rib(0.0290, 0.0016, 0.0010, 0, 0, 0.0262),
  ]).applyMatrix4(L), MAT.plastic, bars, 'lightsSwitchHousing');
  const wing = movingIn(bars, 'lightsRocker', L, [0, 0, 0.0200]);
  put(merged([rod([0, 0, 0], [0, 0, 0.0072], 0.0058, 10), plate([[-0.0036, -0.0040], [0.0036, -0.0040], [0.0048, 0.0200], [0.0030, 0.0262], [-0.0030, 0.0262], [-0.0048, 0.0200]], 0.0050, 0.0038, 0.0009)]), MAT.steel, wing, 'lightsRockerCap');
  // The spark: a thumb lever on a clip of its own inboard, its short arm swinging about the bar.
  const adv = new THREE.Group();
  adv.name = 'advanceLever';
  adv.userData.keep = true;
  adv.position.copy(new THREE.Vector3().setFromMatrixPosition(onBar(BAR, PLOVER_AT.spark, 1.35)));
  bars.add(adv);
  put(merged([clampRing(0.0030, 0.0110, 0.0150, 10), rod([-0.0080, 0, 0], [-0.0030, 0, 0], 0.0185, 12), box(0.0110, 0.0100, 0.0100, 0.0030, 0.0150, 0, 0.0015)]), MAT.steel, adv);
  const arm = new THREE.Group();
  arm.name = 'advanceArm';
  arm.userData.keep = true;
  adv.add(arm);
  put(merged([rod([-0.0104, 0, 0], [-0.0078, 0, 0], 0.0165, 12), plate([[-0.0060, 0], [0.0060, 0], [0.0042, 0.0420], [-0.0042, 0.0420]], 0, 0.0030, 0.0006).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0))).translate(-0.0078, 0.010, 0)]), MAT.chrome, arm);
  put(new THREE.SphereGeometry(0.0068, 8, 6).translate(-0.0092, 0.010, -0.0450), MAT.rubber, arm, 'advanceKnob');
  // The twist grip: a bright split drum with its two screws against the grip, the cable out of its foot.
  const T = onBar(BAR, -PLOVER_AT.throttle, 1.35);
  const at = inFrame(T);
  put(merged([
    clampRing(0, 0.0270, 0.0205, 12), clampRing(0.0140, 0.0030, 0.0225, 12), clampRing(-0.0135, 0.0022, 0.0175, 10), box(0.0220, 0.0150, 0.0090, -0.0010, -0.0060, -0.0210, 0.0020), rod([-0.0080, -0.0060, -0.0220], [-0.0260, -0.0060, -0.0260], 0.0045, 8),
    ...[-0.0060, 0.0060].map((x) => rod([x, 0.0080, 0.0175], [x, 0.0090, 0.0218], 0.0034, 8)),
  ]).applyMatrix4(T), MAT.chrome, bars, 'throttleHousing');
  // The cables: the clutch's and the throttle's in behind the lamp and down by the head, the brake's across under the lamp and down behind the left leg to the drum.
  const run = (pts: readonly Vec3[], steps = 4): THREE.BufferGeometry => cableGeometry(pts, 0.0031, { sag: 0, steps, radial: 5 });
  put(merged([run([clutch, [clutch[0] - 0.040, 0.052, 0.036], [0.066, 0.026, 0.070], [0.036, -0.040, 0.064], [0.030, -0.110, 0.056], [0.026, -0.138, 0.041]]), ...grommet(shell, [0.066, 0.026, 0.070], [0.036, -0.040, 0.064])]), MAT.rubber, bars, 'clutchCable');
  const [tx, ty, tz] = at(-0.0230, -0.0060, -0.0255);
  put(merged([run([[tx, ty, tz], [tx + 0.045, ty - 0.004, tz + 0.016], [-0.090, -0.004, 0.052], [-0.040, -0.048, 0.064], [-0.031, -0.110, 0.056], [-0.026, -0.138, 0.041]]), ...grommet(shell, [-0.090, -0.004, 0.052], [-0.040, -0.048, 0.064])]), MAT.rubber, bars, 'throttleCable');
  const { stop } = PLOVER_BRAKE_WIRE;
  put(merged([
    run([brake, [brake[0] + 0.036, 0.030, 0.050], [-0.112, -0.050, 0.078], [-0.060, -0.125, 0.100], [0.030, -0.148, 0.100], [0.0930, -0.215, 0.082], local(0.0930, 0.605, -0.026), local(0.0800, 0.535, -0.030), [stop[0], stop[1] - OY, stop[2] - OZ]], 3),
    turned(local(0.0445, 0.512, -0.0115), local(0.0440, 0.488, -0.0115), [[0.0001, 0], [0.0048, 0.003], [0.0048, 0.024], [0.0001, 0.027]], 5), // its ferrule, which the wire to the drum's arm runs up into (buildPloverFork)
  ]), MAT.rubber, bars, 'brakeCable');
}

/** The two yokes with the fork's nuts, the shrouds with a band round each, and the gaiters under them. Returns the gaiters, hung from the shrouds' feet. */
function addFork(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material): THREE.Object3D {
  const F = PLOVER_FORK;
  const leg = (s: number, y: number): Vec3 => local(s * F.x, y);
  const yoke = (out: number, waist: number, back: number): [number, number][] => {
    const half: [number, number][] = [[0, -waist], [0.036, -waist], [F.x - 0.010, -out + 0.002], [F.x + out * 0.5, -out * 0.87], [F.x + out, 0], [F.x + out * 0.5, out * 0.87], [F.x - 0.010, out], [0.034, back], [0, back + 0.004]];
    return [...half, ...half.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  };
  put(merged([
    plate(yoke(0.0240, 0.034, 0.044), -0.0050, 0.0130, 0.0025).applyMatrix4(square(F.yoke)), plate(yoke(0.0250, 0.024, 0.046), -0.0140, 0.0280, 0.0030).applyMatrix4(square(F.lowerYoke)),
    rod(local(0, F.lowerYoke, -0.03), local(0, 0.905, -0.03), 0.0125, 10),
    ...[1, -1].flatMap((s) => [
      rod(leg(s, F.gaiter[1] - 0.004), leg(s, F.yoke), F.r, 12), rod(leg(s, F.lowerYoke - 0.022), leg(s, F.yoke - 0.004), 0.0190, 12),
      turned(leg(s, F.band - 0.012), leg(s, 1), [[F.r, 0], [0.0188, 0.001], [0.0188, 0.026], [F.r, 0.027]], 12), rib(0.012, 0.016, 0.010, s * (F.x + 0.017), F.band - 0.002 - OY, forkZ(F.band) - OZ),
    ]),
    // The bridge between the shrouds the mudguard's crown is bolted to.
    plate([[-0.058, 0.416], [0.058, 0.416], [0.056, 0.460], [0.034, 0.484], [-0.034, 0.484], [-0.056, 0.460]], 0, 0.0040, 0.0008).rotateX(-Math.PI / 2).scale(1, 1, -1).translate(0, 0.7265 - OY, -OZ),
  ]), paint, bars);
  const top = square(F.yoke);
  put(merged([1, -1].flatMap((s) => [rod([s * F.x, 0, 0.0080], [s * F.x, 0, 0.0180], 0.0185, 6), rod([s * F.x, 0, 0.0180], [s * F.x, 0, 0.0205], 0.0100, 12), rod([s * F.x, 0, 0.0200], [s * F.x, 0, 0.0260], 0.0078, 6)])).applyMatrix4(top), MAT.steel, bars);
  // The bars' two clips on the back of the top yoke, bolted down either side of the speedo.
  put(merged([1, -1].flatMap((s) => [
    rib(0.020, 0.012, 0.040, s * 0.043, 0.0045, -0.052), clampRing(0, 0.019, 0.0152, 10).translate(s * 0.043, 0.015, -0.066), hexBolt([s * 0.043, 0.004, -0.043], [s * 0.043, 0.019, -0.040], 0.0062),
  ])), MAT.steel, bars);
  const [lo, hi] = F.gaiter;
  const long = new THREE.Vector3(...leg(1, hi)).distanceTo(new THREE.Vector3(...leg(1, lo)));
  const bellows: [number, number][] = [[0.0125, 0], [0.0205, 0.002], [0.0205, 0.014]];
  const folds = 5;
  for (let i = 0; i < folds; i++) { const t = (k: number) => 0.016 + ((i + k) / folds) * (long - 0.030); bellows.push([0.0165, t(0.02)], [0.0230, t(0.50)]); }
  bellows.push([0.0165, long - 0.012], [0.0178, long - 0.010], [0.0178, long - 0.001], [0.0125, long]);
  const g = new THREE.Group();
  g.name = 'gaiters';
  g.userData.keep = true;
  g.position.set(...local(0, hi));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, PLOVER_RAKE).normalize());
  put(merged([1, -1].map((s) => turned([s * F.x, 0, 0], [s * F.x, 1, 0], bellows, 10))), MAT.rubber, g);
  bars.add(g);
  return g;
}

/**
 * The headlamp's glass, domed and pressed in upright flutes, with the bright bowl behind it painted on: paler round the bowl's shoulder, darker at its foot and
 * behind the bulb. Its middle is at the origin and it faces +z.
 */
function flutedGlass(r: number): THREE.BufferGeometry {
  const [cols, rows] = [22, 4];
  const g = new THREE.PlaneGeometry(2, 2, cols, rows);
  const { position: p } = g.attributes;
  const colour = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const col = i % (cols + 1);
    const x = Math.sin((p.getX(i) * Math.PI) / 2) * r;
    const y = p.getY(i) * Math.sqrt(Math.max(0, r * r - x * x));
    const k = Math.hypot(x, y) / r;
    p.setXYZ(i, x, y, 0.0185 * (1 - k * k) + (col % 2 ? 0.0013 : 0) * (1 - k ** 6));
    const light = (0.34 + 0.34 * Math.exp(-(((k - 0.62) / 0.26) ** 2)) + 0.10 * (y / r)) * (col % 2 ? 1.10 : 0.80);
    colour.set([light, light * 0.97, light * 0.86], i * 3); // a little yellow with age
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  const flat = g.toNonIndexed(); // each flute's two sides catch the light apart
  flat.computeVertexNormals();
  return flat;
}

/** The headlamp: a deep green shell between two ears off the shrouds, a bright rim and a domed glass (the lens the game lights). */
function addLamp(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material, lensMat: THREE.Material): THREE.Object3D {
  const L = PLOVER_LAMP;
  const y = L.y - OY;
  const shell = put(ringAt(L.shell.map(([r, z]): [number, number] => [r, z - OZ]), y), paint, bars, 'lampShell');
  const rim = L.rimZ - OZ;
  put(ringAt([[0.0700, rim - 0.014], [0.0760, rim - 0.013], [L.r + 0.0015, rim - 0.008], [L.r + 0.0020, rim], [L.r - 0.0015, rim + 0.009], [L.r - 0.0070, rim + 0.0115], [L.r - 0.0090, rim + 0.0060]], y, 28), MAT.chrome, bars);
  put(flutedGlass(L.r - 0.0075).translate(0, y, rim + 0.0080), lensMat, bars, 'headlight');
  const ear: [number, number][] = [[0.330, 0.890], [0.372, 0.796], [0.392, 0.782], [0.408, 0.800], [0.430, 0.828], [0.462, 0.850], [0.486, 0.856], [0.494, 0.871], [0.486, 0.886], [0.462, 0.890], [0.424, 0.876], [0.392, 0.872], [0.352, 0.898]];
  put(merged([1, -1].map((s) => plate(ear.map(([z, h]): [number, number] => [-(z - OZ), h - OY]), s * 0.0775 - 0.0016, 0.0032, 0.0007).rotateY(Math.PI / 2))), paint, bars);
  put(merged([1, -1].flatMap((s) => [hexBolt([s * 0.0700, 0.871 - OY, 0.476 - OZ], [s * 0.0855, 0.871 - OY, 0.476 - OZ], 0.0075), rod([s * 0.0660, 0.871 - OY, 0.476 - OZ], [s * 0.0765, 0.871 - OY, 0.476 - OZ], 0.0105, 12)])), MAT.steel, bars);
  return shell;
}

/** The bars and all that turns with them; the speedo and its key are ploverDash.ts's. Returns the gaiters, for the springs. */
export function addPloverBars(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material, lensMat: THREE.Material): THREE.Object3D {
  put(wholeBar(BAR, 0.0110, 0.030, 8), paint, bars);
  standGrips(bars, BAR, grip(), MAT.rubber);
  addControls(bars, MAT, addLamp(bars, MAT, paint, lensMat));
  const gaiters = addFork(bars, MAT, paint);
  return gaiters;
}
/** A point on the left leg's axis, in the world. */
export const legAt = (y: number): Vec3 => [PLOVER_FORK.x, y, forkZ(y)];
