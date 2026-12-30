import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { barAt, blade, box, boot, clampRing, hexBolt, merged, onBar, plate, put, rib, roundedOutline, standGrips, stave, turned, v3, wholeBar } from './barPieces.ts';
import { inFrame } from './sportControls.ts';
import { bothSides, fairNet, thinPanel, turnedEdge } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { agedSteel, blackMat } from './dashParts.ts';
import type { Dash } from './dash.ts';
import { tzGold } from './tz65Chassis.ts';
import { headZ, legZ, PLATE, TZ_BARS, TZ_BARS_AT, TZ_FORK, TZ_RAKE } from './tz65Body.ts';

// The mini moto's bars and everything that turns with them (#2338), in the bars' own frame, each control off a close photo of the real one: a black bar
// in two alloy risers under a fat round pad; on the left the engine stop, a black pod with a red button and a bright clamp, and the clutch's lever on
// its alloy perch in a rubber cover with a knurled adjuster; on the right the twist grip's black housing with its cable off the top, and the brake's
// alloy master cylinder with its reservoir and lever. Under them the two clamps, the fork's gold tubes with their caps, and the number board.

const BAR = TZ_BARS.half;
/** How far out each control's middle is. */
export const TZ_AT = { stop: 0.2555, clutch: 0.2130, throttle: 0.2480, brake: 0.2040 } as const;
const [, OY, OZ] = TZ_BARS_AT;
/** A point at height y in the world on the line of `z`, in the bars' frame. */
const local = (x: number, y: number, z: number): Vec3 => [x, y - OY, z - OZ];

/** A grip: a broad flange inboard, a ribbed half-waffle all along and a closed round end. */
function grip(): THREE.BufferGeometry {
  const [r, long] = [0.0145, 0.084];
  const staves = [0, 1, 2, 3].flatMap((k) => [0, 1, 2].map((q) => stave(r, 0.0016, 0.016 + k * 0.0160, 0.0296 + k * 0.0160, (q / 3) * Math.PI * 2, 1.85)));
  return merged([turned([0, 0, 0], [0, 1, 0], [[0.0100, -0.0030], [0.0275, -0.0030], [0.0285, -0.0005], [0.0270, 0.0025], [0.0180, 0.0050], [r, 0.0110], [r, long - 0.006], [0.0165, long - 0.005], [0.0150, long + 0.0005], [0.0001, long + 0.0015]], 14), ...staves]);
}

/** A forged lever from its pivot out to the ball, level with the grip: `s` +1 on the left. */
const lever = (s: number): THREE.BufferGeometry => merged([
  blade(([[-0.006, 0, 0], [0.014, 0.0005, 0.004], [0.034, 0.0010, 0.006], [0.060, 0.0005, -0.004], [0.090, -0.0015, -0.013], [0.124, -0.0040, -0.017]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => (t < 0.3 ? 0.0078 - t * 0.006 : 0.0060 - (t - 0.3) * 0.0016), 0.62, 0.0082, 7),
  box(0.018, 0.0085, 0.012, 0, 0, 0.0020, 0.002),
]);

/** An alloy clamp round the bar at the origin of a frame of `onBar`, split across with a bolt above and one below: y is ahead, z up. */
const clampAt = (wide: number): THREE.BufferGeometry[] => [clampRing(0, wide, 0.0178, 14), box(wide, 0.0090, 0.0100, 0, 0.0020, 0.0205, 0.0018), box(wide, 0.0090, 0.0100, 0, 0.0020, -0.0205, 0.0018)];

function addLeft(bars: THREE.Object3D, MAT: MatSet): void {
  // The engine stop against the grip: a black pod on top of the bar, its red button in the top and a bright band round the lot, screwed at the front.
  const S = onBar(BAR, TZ_AT.stop, 0.95);
  put(merged([plate(roundedOutline(0.0200, 0.0250, 0.0050), 0.0060, 0.0170, 0.0022), box(0.0180, 0.0300, 0.0180, 0, 0, 0.0040, 0.004)]).applyMatrix4(S), MAT.plastic, bars).userData.part = 'stopHousing';
  put(plate(roundedOutline(0.0120, 0.0145, 0.0028), 0.0215, 0.0052, 0.0012).applyMatrix4(S), paletteMaterial('plastic', { colour: 0xc01c18 }), bars, 'stopButton');
  const P = onBar(BAR, TZ_AT.clutch, 1.35);
  const to = inFrame(P);
  // The perch: the clamp and the arm ahead of it to the pivot, the lever in its fork, and the rubber cover drawn over the lot.
  put(merged([
    ...clampAt(0.0200), box(0.0150, 0.0200, 0.0120, 0.0010, 0.0230, 0, 0.0028), hexBolt([0, 0.0020, 0.0240], [0, 0.0020, 0.0300], 0.0052), hexBolt([-0.004, 0.0330, 0.0050], [-0.004, 0.0330, 0.0115], 0.0058),
  ]).applyMatrix4(P), MAT.alloy, bars).userData.part = 'clutchPerch';
  put(lever(1).applyMatrix4(new THREE.Matrix4().setPosition(...to(-0.004, 0.0330, 0))), MAT.chrome, bars).userData.part = 'clutchLever';
  const cover: [number, number][] = [[-0.0200, 0.0260], [-0.0170, 0.0410], [0.0040, 0.0450], [0.0260, 0.0400], [0.0370, 0.0330], [0.0370, 0.0240], [0.0180, 0.0200], [-0.0080, 0.0190]];
  const knurls = Array.from({ length: 9 }, (_, i) => rib(0.0110, 0.0030, 0.0030, 0.0455, 0, 0.0118).applyMatrix4(new THREE.Matrix4().makeRotationX((i / 9) * 2 * Math.PI)).translate(0, 0.0290, 0));
  const [adj, leaves] = [to(0.0400, 0.0290, 0), to(0.0760, 0.0285, 0)];
  put(merged([
    plate(cover, -0.0098, 0.0060, 0.0024), plate(cover, 0.0044, 0.0052, 0.0022), plate(cover.map(([x, y]): [number, number] => [x * 0.94 + 0.003, y * 0.9 + 0.006]), -0.0070, 0.0140, 0.0010),
    turned([0.0360, 0.0290, 0], [1, 0.0290, 0], [[0.0001, 0], [0.0075, 0], [0.0075, 0.0035], [0.0116, 0.0040], [0.0116, 0.0145], [0.0072, 0.0155], [0.0001, 0.0155]], 14), ...knurls,
  ]).applyMatrix4(P), MAT.plastic, bars).userData.part = 'clutchCover';
  put(merged([boot(to(0.0500, 0.0290, 0), leaves, 0.0070, 0.0050, 3), cableGeometry([adj, leaves, [0.112, 0.040, 0.028], [0.094, -0.002, 0.024], [0.074, -0.018, 0.018], [0.044, -0.090, 0.036], [0.042, -0.208, 0.040]], 0.0036, { sag: 0, steps: 3, radial: 5 })]), MAT.rubber, bars).userData.part = 'clutchCable';
}

function addRight(bars: THREE.Object3D, MAT: MatSet): void {
  // The twist grip's housing: two halves clamped round the grip's drum, a hump over the top the cable is led out of through an elbow.
  const T = onBar(BAR, -TZ_AT.throttle, 1.35);
  const to = inFrame(T);
  const end: [number, number][] = [[-0.0200, -0.0100], [-0.0130, -0.0200], [0.0130, -0.0200], [0.0210, -0.0100], [0.0215, 0.0110], [0.0150, 0.0270], [0.0020, 0.0330], [-0.0120, 0.0280], [-0.0200, 0.0120]];
  const across = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)); // an outline of (ahead, up), its thickness along the bar
  const elbow = [to(0.0020, 0.0040, 0.0270), to(0.0010, 0.0050, 0.0335), to(-0.0110, 0.0060, 0.0360), to(-0.0240, 0.0070, 0.0355)];
  put(merged([
    plate(end, -0.0110, 0.0125, 0.0024).applyMatrix4(across), plate(end.map(([a, u]): [number, number] => [a * 0.93, u * 0.94]), 0.0008, 0.0125, 0.0028).applyMatrix4(across),
  ]).applyMatrix4(T), MAT.plastic, bars).userData.part = 'throttleHousing';
  put(merged([-0.0135, 0.0140].map((a) => hexBolt([0.0125, a, -0.0100], [0.0148, a, -0.0100], 0.0040))).applyMatrix4(T), MAT.alloy, bars);
  const [ex, ey, ez] = elbow[3];
  put(merged([bentTube(elbow, 0.0068, { bend: 0.009, steps: 4, radial: 8 }), cableGeometry([elbow[2], elbow[3], [ex + 0.060, ey + 0.004, ez + 0.012], [-0.112, 0.036, 0.028], [-0.094, -0.002, 0.024], [-0.074, -0.018, 0.018], [-0.044, -0.090, 0.036], [-0.042, -0.208, 0.040]], 0.0034, { sag: 0, steps: 3, radial: 5 })]), MAT.rubber, bars, 'throttleCable');
  put(turned([ex - 0.003, ey, ez], [ex + 0.052, ey + 0.0036, ez + 0.0105], [[0.0001, 0], [0.0078, 0], [0.0078, 0.006], [0.0042, 0.007], [0.0062, 0.007], [0.0062, 0.012], [0.0042, 0.013], [0.0042, 0.019], [0.0056, 0.020], [0.0056, 0.028], [0.0040, 0.030], [0.0001, 0.030]], 8), MAT.alloy, bars).userData.part = 'throttleAdjuster';

  // The brake: a cast master cylinder lying along the bar ahead of it, its square reservoir on top under a two-screw lid, and the lever in its black cover.
  const B = onBar(BAR, -TZ_AT.brake, 1.35);
  const at = inFrame(B);
  put(merged([
    ...clampAt(0.0180), box(0.0160, 0.0180, 0.0130, 0, 0.0210, 0.0020, 0.0028), rod([0.0140, 0.0320, 0.0030], [-0.0330, 0.0320, 0.0030], 0.0088, 12), // (its x runs out to the right, so inboard is -x)
    box(0.0400, 0.0290, 0.0220, -0.0080, 0.0330, 0.0190, 0.0040), box(0.0440, 0.0330, 0.0050, -0.0080, 0.0330, 0.0318, 0.0018),
    hexBolt([0, 0.0020, 0.0240], [0, 0.0020, 0.0300], 0.0050),
  ]).applyMatrix4(B), MAT.alloy, bars).userData.part = 'brakeReservoir';
  put(merged([rod([-0.0220, 0.0330, 0.0335], [-0.0220, 0.0330, 0.0358], 0.0032, 8), rod([0.0060, 0.0330, 0.0335], [0.0060, 0.0330, 0.0358], 0.0032, 6)]).applyMatrix4(B), MAT.plastic, bars);
  put(lever(-1).applyMatrix4(new THREE.Matrix4().setPosition(...at(0.0120, 0.0330, -0.0080))), MAT.chrome, bars).userData.part = 'brakeLever';
  const cover: [number, number][] = [[0.0280, 0.0250], [0.0240, 0.0420], [0.0060, 0.0460], [-0.0060, 0.0420], [-0.0060, 0.0220], [0.0120, 0.0200]];
  put(merged([plate(cover, -0.0175, 0.0055, 0.0022), plate(cover, -0.0040, 0.0060, 0.0022), plate(cover.map(([x, y]): [number, number] => [x * 0.9 + 0.001, y * 0.9 + 0.003]), -0.0140, 0.0120, 0.0010)]).applyMatrix4(B), MAT.plastic, bars).userData.part = 'brakeCover';
  // Its hose, off a banjo on the cylinder's inboard end, over the front of the board and down its left side, through the guide on the clamp and in behind the leg's guard.
  const banjo = at(-0.0370, 0.0320, 0.0030);
  put(merged([
    cableGeometry([at(-0.0310, 0.0320, 0.0030), at(-0.0500, 0.0340, 0.0020), [-0.096, 0.050, 0.052], [-0.020, 0.012, 0.078], [0.062, -0.050, 0.079], [0.092, -0.125, 0.066], [0.1000, -0.190, 0.057], local(0.1070, 0.575, legZ(0.575) + 0.010), local(0.1072, 0.480, legZ(0.480) + 0.004), local(0.0880, 0.412, legZ(0.412))], 0.0046, { sag: 0, steps: 3, radial: 6 }), boot(at(-0.0400, 0.0330, 0.0028), at(-0.0600, 0.0345, 0.0015), 0.0066, 0.0050, 2),
  ]), MAT.rubber, bars).userData.part = 'brakeHose';
  put(merged([hexBolt(at(-0.0310, 0.0320, 0.0030), banjo, 0.0062)]), MAT.alloy, bars);
}

/** The clamps, square to the fork, the steering stem's nut, the tubes and their caps. */
function addFork(bars: THREE.Object3D, MAT: MatSet): void {
  const F = TZ_FORK;
  const up = new THREE.Vector3(0, 1, -TZ_RAKE).normalize();
  const square = (y: number) => new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0)), up).setPosition(...local(0, y, legZ(y))); // x across, y back, z up the legs
  const crown = (w: number, waist: number): [number, number][] => {
    const half: [number, number][] = [[0.032, -waist], [0.056, -0.027], [F.x, -0.033], [F.x + 0.022, -0.024], [F.x + w, -0.004], [F.x + w, 0.012], [F.x + 0.016, 0.028], [F.x - 0.010, 0.030], [0.040, 0.020]];
    return [...half, ...half.slice().reverse().map(([x, y]): [number, number] => [-x, y])];
  };
  put(merged([
    plate(crown(0.027, 0.032), -0.0120, 0.0240, 0.0040).applyMatrix4(square(F.upperClamp)), plate(crown(0.028, 0.034), -0.0170, 0.0340, 0.0050).applyMatrix4(square(F.lowerClamp)),
    turned(local(0, 0.656, headZ(0.656)), local(0, 0.640, headZ(0.640)), [[0.0001, 0], [0.0290, 0], [0.0310, 0.004], [0.0310, 0.018], [0.0001, 0.018]], 18), // the bottom bearing's cover
    turned(local(0, 0.758, headZ(0.758)), local(0, 0.774, headZ(0.774)), [[0.0001, 0], [0.0300, 0], [0.0310, 0.004], [0.0310, 0.014], [0.0001, 0.015]], 18), // the top bearing's cover
  ]), MAT.frame, bars);
  put(merged([rod(local(0, F.lowerClamp, headZ(F.lowerClamp)), local(0, F.upperClamp, headZ(F.upperClamp)), 0.0130, 8)]), MAT.frame, bars);
  const top = square(F.upperClamp);
  put(merged([
    turned([0, -0.012, 0.0100], [0, -0.012, 1], [[0.0190, 0], [0.0190, 0.0030], [0.0001, 0.0030]], 16), rod([0, -0.012, 0.0120], [0, -0.012, 0.0220], 0.0155, 6), // the stem's nut and its washer
    ...[1, -1].flatMap((s) => [hexBolt([s * F.x, 0, 0.0170], [s * F.x, 0, 0.0265], 0.0150), hexBolt([s * (F.x + 0.020), 0.020, 0], [s * (F.x + 0.032), 0.020, 0], 0.0050)]),
  ]).applyMatrix4(top), MAT.alloy, bars);
  const tube = (s: number, y: number): Vec3 => local(s * F.x, y, legZ(y));
  put(merged([1, -1].flatMap((s) => [
    rod(tube(s, F.upperBottom), tube(s, F.upperTop), 0.0195, 14), turned(tube(s, F.upperBottom - 0.004), tube(s, F.upperTop), [[0.0170, 0], [0.0225, 0.001], [0.0225, 0.020], [0.0205, 0.026], [0.0205, 0.040], [0.0190, 0.044]], 12),
    turned([s * F.x, 0, 0.0110], [s * F.x, 0, 1], [[0.0215, 0], [0.0215, 0.0045], [0.0180, 0.0070], [0.0001, 0.0070]], 18).applyMatrix4(top), // the gold ring round each cap
  ])), tzGold(), bars, 'forkTubes');
  // The hose's guide on the left leg, over the clamp's end.
  put(box(0.022, 0.022, 0.022, ...local(0.104, 0.612, legZ(0.612) + 0.022), 0.003), MAT.plastic, bars);
}

/** How far the key is turned at OFF and at ON, seen from in front: a quarter of a turn between them. */
const KEY_TURN = { off: Math.PI / 4, on: -Math.PI / 4 } as const;

/**
 * The key switch, let into the back of the pad's top. The real one has none, as you stop it on the button and it needs no starting; every machine on the farm has a
 * key, so this is a small round switch with a steel tumbler, O and I in white on its ring and a key that turns. In its own frame the face looks along -z.
 */
export function buildTzKey(white: THREE.Material): Dash {
  const group = new THREE.Group();
  group.name = 'dash';
  const face = -0.0100;
  put(turned([0, 0, 0.040], [0, 0, -1], [[0.0001, 0], [0.0165, 0], [0.0165, 0.034], [0.0185, 0.036], [0.0185, 0.0485], [0.0172, 0.0500], [0.0088, 0.0500], [0.0080, 0.0475]], 24), blackMat, group, 'dashHousing');
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.z = face;
  group.add(key);
  put(merged([rod([0, 0, 0.004], [0, 0, -0.0015], 0.0085, 16), box(0.0024, 0.0080, 0.0130, 0, 0, -0.0070, 0.0006)]), agedSteel, key);
  const bow: [number, number][] = [[-0.0050, 0], [-0.0100, 0.0050], [-0.0108, 0.0130], [-0.0065, 0.0175], [0.0065, 0.0175], [0.0108, 0.0130], [0.0100, 0.0050], [0.0050, 0]];
  put(plate(bow, -0.0018, 0.0036, 0.0009).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -0.0110), blackMat, key);
  // The marks, on the ring by where the key's blade points at each: O for off, I for on.
  const mark = (turn: number): [number, number] => [-Math.sin(turn) * 0.0133, Math.cos(turn) * 0.0133];
  const [o, i] = [mark(KEY_TURN.off), mark(KEY_TURN.on)];
  put(merged([rod([o[0], o[1], face + 0.0010], [o[0], o[1], face - 0.0004], 0.0026, 10), box(0.0016, 0.0056, 0.0014, 0, 0, 0, 0.0002).applyMatrix4(new THREE.Matrix4().makeRotationZ(KEY_TURN.on)).translate(i[0], i[1], face + 0.0003)]), white, group);
  put(rod([o[0], o[1], face], [o[0], o[1], face - 0.0007], 0.0015, 8), blackMat, group);
  const update = (s: { keyOn?: unknown }) => { key.rotation.z = s.keyOn ? KEY_TURN.on : KEY_TURN.off; };
  update({});
  return { group, mount: null, update };
}

/** The bars and all that turns with them. The key switch and the pod's mount are the model's. */
export function addTzBars(bars: THREE.Object3D, MAT: MatSet, white: THREE.Material): void {
  put(wholeBar(BAR, 0.0108, 0.045, 8), MAT.frame, bars);
  standGrips(bars, BAR, grip(), MAT.rubber);
  addLeft(bars, MAT);
  addRight(bars, MAT);
  addFork(bars, MAT);
  // The risers, leaning forward from the top clamp to the bar, each with its cap over the bar on two bolts.
  const bar = barAt(BAR, 0.04);
  for (const s of [1, -1]) {
    const foot = v3(local(s * 0.040, TZ_FORK.upperClamp + 0.008, legZ(TZ_FORK.upperClamp) + 0.008));
    const seat = new THREE.Vector3(s * 0.040, bar.y, bar.z);
    const cap = new THREE.Matrix4().makeTranslation(seat.x, seat.y, seat.z).multiply(new THREE.Matrix4().makeRotationX(0.30));
    put(merged([
      turned(foot, seat, [[0.0001, 0], [0.0185, 0], [0.0185, 0.006], [0.0125, 0.010], [0.0125, 0.020], [0.0170, 0.026], [0.0170, foot.distanceTo(seat) - 0.004], [0.0001, foot.distanceTo(seat) - 0.004]], 10),
      ...[box(0.0260, 0.0140, 0.0420, 0, -0.0070, 0, 0.003), box(0.0250, 0.0150, 0.0400, 0, 0.0085, 0, 0.003), hexBolt([0, 0.0140, 0.0150], [0, 0.0200, 0.0150], 0.0045), hexBolt([0, 0.0140, -0.0150], [0, 0.0200, -0.0150], 0.0045)].map((g) => g.applyMatrix4(cap)),
    ]), MAT.alloy, bars, 'barRiser');
  }
  const P = TZ_BARS.pad;
  const round = (r: number): [number, number][] => Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return [-(P.z + Math.cos(a) * r), P.y + Math.sin(a) * r * 0.98]; });
  put(plate(round(P.r), -P.half, P.half * 2, 0.0035).rotateY(Math.PI / 2), MAT.plastic, bars).userData.part = 'barPad';
  // The white: a striped band round each of the pad's ends, and the board, its top tucked in behind the pad.
  const net = fairNet(PLATE.map((row) => row.map(([x, y, z]) => local(x, y, z))), { along: 2, across: 2 });
  const board = [bothSides(thinPanel(net, { edges: ['last', 'end'], thick: 0.0032, back: 0.006 })), bothSides(turnedEdge(net, 'first', { thick: 0.0032, back: 0.006 }))];
  const ring = (r: number, x: number, w: number) => turned([x - w / 2, P.y, P.z], [x + w / 2, P.y, P.z], [[r, 0], [r, w]], 18);
  put(merged([
    ...board,
    ...[1, -1].flatMap((s) => [0, 1].map((k) => ring(P.r + 0.0008, s * (P.half - 0.007 - k * 0.0085), 0.006))),
  ]), white, bars, 'numberPlate');
}
