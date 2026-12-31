import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CharacterRig } from '../src/npc/characterRig.ts';
import { loadCompanionGltf } from './helpers/girlModels.js';

// Where a figure's hands are placed from (characterRig.ts `handFrame`, #1557): her own chest or hips and her own heading. It gave the heading of whichever
// figure was posed last, which put Bev's hands half a metre off her parcel when one of the girls had been (#1554).

const HANDS = { bones: {}, hands: { left: { w: 1, frame: 'chest', at: [0.15, -0.1, 0.35], pole: [0.6, -0.5, 0] } } };

describe('a figure\'s hand frame', () => {
  const at = (gltf, heading) => {
    const rig = new CharacterRig(gltf, 1.7);
    rig.root.rotation.y = heading;
    rig.play('Idle', { fade: 0 });
    rig.pose = HANDS;
    return rig;
  };
  /** How far her left wrist is from where the pose asks for it, in her own frame. */
  const miss = (rig) => {
    const chest = rig.bones.Spine2.getWorldPosition(new THREE.Vector3());
    const want = new THREE.Vector3(...HANDS.hands.left.at).applyAxisAngle(new THREE.Vector3(0, 1, 0), rig.root.rotation.y).add(chest);
    return rig.bones.LeftHand.getWorldPosition(new THREE.Vector3()).distanceTo(want);
  };

  it('has her own heading, whoever was posed last', async () => {
    const gltf = await loadCompanionGltf();
    const [one, other] = [at(gltf, 0.4), at(gltf, 2.6)];
    one.update(0.05);
    other.update(0.05);
    for (const rig of [one, other]) {
      for (const name of ['chest', 'hips']) expect(rig.handFrame(name).q.angleTo(rig.root.quaternion), name).toBeLessThan(1e-3);
    }
  });

  it('places her hand where her pose asks, alone or beside someone facing another way', async () => {
    const gltf = await loadCompanionGltf();
    const alone = at(gltf, 1.1);
    alone.update(0.05);
    const [one, other] = [at(gltf, 1.1), at(gltf, -2)];
    for (let i = 0; i < 2; i++) for (const rig of [other, one]) rig.update(0.025);
    expect(miss(alone)).toBeLessThan(0.01);
    expect(miss(one)).toBeLessThan(0.01);
    expect(miss(other)).toBeLessThan(0.01);
  });
});
