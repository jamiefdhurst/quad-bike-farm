import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { GRIPS, HOLD, holdOffset, wristFor, holdPoint } from '../src/npc/grips.js';
import { CARRY_ITEMS } from '../src/npc/carrying.js';
import { holdWith, gripInWorld, placeByGrip, putInHand, handHold } from '../src/npc/companionGrip.js';

// Hands that hold things properly (#198): each thing she holds names where and how, and her wrist is aimed so her closed fingers,
// which reach on past it, are on that, not her wrist.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

describe('what each thing is held by', () => {
  it('names grip points for everything she carries, the mug and the flask in both hands, and her phone', () => {
    for (const kind of [...Object.keys(CARRY_ITEMS), 'cup', 'flask', 'phone']) {
      const g = GRIPS[kind];
      expect(g?.hands.length, kind).toBeGreaterThan(0);
      for (const h of g.hands) {
        expect([1, -1], kind).toContain(h.side);
        expect(h.at, kind).toHaveLength(3);
        expect(len(h.fingers), kind).toBeCloseTo(1, 6);
        expect(len(h.palm), kind).toBeCloseTo(1, 6);
        // Her palm is square to her fingers, so they close towards the way it faces.
        expect(Math.abs(dot(h.fingers, h.palm)), kind).toBeLessThan(1e-9);
        expect(h.curl, kind).toBeGreaterThan(0.2);
        expect(h.curl, kind).toBeLessThan(1.2);
      }
    }
    // Carried things are held in her right hand, where carrying.js has her wrist; the two-handed ones by one hand each side.
    for (const kind of Object.keys(CARRY_ITEMS)) expect(GRIPS[kind].hands.map((h) => h.side)).toEqual([-1]);
    for (const kind of ['cup', 'flask']) expect(GRIPS[kind].hands.map((h) => h.side).sort()).toEqual([-1, 1]);
  });

  it('holds the jerry can by its handle on top and a mug by its handle', () => {
    expect(GRIPS.can.hands[0].at[1]).toBeGreaterThan(0.42); // above the can's body (jerryCan.js: 0.42 m)
    expect(GRIPS.can.hands[0].at[1]).toBeLessThan(0.48); // on the bar, not over it
    expect(GRIPS.mug.hands[0].at[0]).toBeGreaterThan(0.038); // out past the mug's side, in its handle
    expect(CARRY_ITEMS.mug.yaw).toBeCloseTo(Math.PI); // the handle turned to her right hand
  });

  it('puts her wrist back along her fingers from the grip, so the inside of her closed hand is on it', () => {
    const hold = holdOffset(0.09, 0.04);
    expect(hold.reach).toBeCloseTo(0.09 + 0.04 * HOLD.along);
    expect(hold.depth).toBeCloseTo(0.09 * HOLD.depth);
    for (const [kind, g] of Object.entries(GRIPS)) {
      for (const h of g.hands) {
        const wrist = wristFor(h, hold);
        const back = [h.at[0] - wrist[0], h.at[1] - wrist[1], h.at[2] - wrist[2]];
        expect(dot(back, h.fingers), kind).toBeCloseTo(hold.reach, 6); // the grip is out along her fingers past the wrist
        expect(holdPoint(wrist, h.fingers, h.palm, hold).map((v, i) => v - h.at[i]).every((v) => Math.abs(v) < 1e-9), kind).toBe(true);
      }
    }
  });
});

/** An arm in bones, at real size: shoulder, elbow, wrist, a mitten's finger chain and a thumb. Her right arm hangs down -y, palm in (+x). */
function makeArm() {
  const bone = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent?.add(b);
    return b;
  };
  const root = new THREE.Object3D();
  const arm = bone('RightArm', null, -0.2, 1.4, 0);
  root.add(arm);
  const fore = bone('RightForeArm', arm, 0, -0.26, 0);
  const hand = bone('RightHand', fore, 0, -0.24, 0);
  const i1 = bone('RightHandIndex1', hand, 0, -0.09, 0);
  const i2 = bone('RightHandIndex2', i1, 0, -0.04, 0);
  const i3 = bone('RightHandIndex3', i2, 0, -0.03, 0);
  bone('RightHandIndex4', i3, 0, -0.02, 0);
  const t1 = bone('RightHandThumb1', hand, 0.01, -0.03, 0.025);
  const t2 = bone('RightHandThumb2', t1, 0, -0.03, 0.01);
  bone('RightHandThumb3', t2, 0, -0.025, 0);
  root.updateMatrixWorld(true);
  const bones = {};
  root.traverse((o) => o.isBone && (bones[o.name] = o));
  const restPose = Object.values(bones).map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  return { root, bones, restPose };
}

const world = (o) => o.getWorldPosition(new THREE.Vector3());

describe('her hand closing on a grip', () => {
  it('aims her wrist so her closed fingers are on the jerry can\'s handle, and closes them round it', () => {
    const rig = makeArm();
    // The can beside her at her right, turned along her stride as carrying.js has it.
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), CARRY_ITEMS.can.yaw);
    const canAt = new THREE.Vector3(-0.27, 0.4, 0.05);
    const grip = gripInWorld(GRIPS.can.hands[0], canAt, turn);
    const wristBefore = world(rig.bones.RightHand);
    const out = new THREE.Vector3();
    const short = holdWith(rig, -1, grip, new THREE.Vector3(-0.6, 1.1, -0.3), 1, out);
    expect(short).toBeLessThan(0.005);
    // The inside of her hand is on the handle, and her wrist is not: it is a hand's reach up from it.
    expect(out.distanceTo(grip.at)).toBeLessThan(0.01);
    const wrist = world(rig.bones.RightHand);
    expect(wrist.distanceTo(grip.at)).toBeGreaterThan(handHold(rig, -1).reach * 0.9);
    expect(wrist.distanceTo(wristBefore)).toBeGreaterThan(0.01);
    // Her fingers point down the way the grip says from her wrist, and curl round towards her palm past the handle.
    const fingers = world(rig.bones.RightHandIndex1).sub(wrist).normalize();
    expect(fingers.dot(grip.fingers)).toBeGreaterThan(0.95);
    const tip = world(rig.bones.RightHandIndex4).sub(world(rig.bones.RightHandIndex1));
    const open = makeArm();
    holdWith(open, -1, { ...grip, curl: 0 }, new THREE.Vector3(-0.6, 1.1, -0.3), 1);
    const flat = world(open.bones.RightHandIndex4).sub(world(open.bones.RightHandIndex1));
    expect(tip.normalize().dot(grip.palm) - flat.normalize().dot(grip.palm)).toBeGreaterThan(0.3);
    // The can is put where her hand closed, so its handle is in her hand.
    const pos = placeByGrip(GRIPS.can.hands[0], out, turn, new THREE.Vector3());
    const handle = new THREE.Vector3().fromArray(GRIPS.can.hands[0].at).applyQuaternion(turn).add(pos);
    expect(handle.distanceTo(out)).toBeLessThan(1e-6);
  });

  it('does not curl her fingers further frame after frame', () => {
    const rig = makeArm();
    const grip = gripInWorld(GRIPS.bottle.hands[0], new THREE.Vector3(-0.27, 0.6, 0.05), new THREE.Quaternion());
    const pole = new THREE.Vector3(-0.6, 1.1, -0.3);
    holdWith(rig, -1, grip, pole, 1);
    const once = world(rig.bones.RightHandIndex4);
    for (let i = 0; i < 5; i++) holdWith(rig, -1, grip, pole, 1);
    expect(world(rig.bones.RightHandIndex4).distanceTo(once)).toBeLessThan(1e-4);
  });

  it('puts her phone into her hand as the pose has it, its back in her palm', () => {
    const rig = makeArm();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    expect(putInHand(rig, -1, GRIPS.phone.hands[0], pos, q)).toBe(true);
    const wrist = world(rig.bones.RightHand);
    const { reach } = handHold(rig, -1);
    // Its grip on her hand's inside, a hand's reach from her wrist, and the screen facing the way her palm does.
    const at = new THREE.Vector3().fromArray(GRIPS.phone.hands[0].at).applyQuaternion(q).add(pos);
    expect(Math.abs(at.distanceTo(wrist) - reach)).toBeLessThan(0.03);
    const screen = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(screen.x).toBeGreaterThan(0.9); // her right hand's palm faces in, +x, as the arm is built
  });
});
