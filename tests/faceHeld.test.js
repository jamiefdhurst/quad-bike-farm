import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllGirls } from './helpers/girlModels.js';
import { shapeFigure } from '../src/npc/figure.js';

// Both girls built from one model, as the game builds them: each one's face from her chin up follows her head alone, so it can't lag
// and come up over the mouth laid on her Head bone (#1632), and it still does after her figure is shaped again live.

let girls;
beforeAll(async () => {
  girls = await buildAllGirls();
}, 120000);

/** The least share of her Head bone among her face's points round her mouth (Head-bone space, as faceShape.js measures). */
function leastHeadRoundMouth(rig) {
  let body = null;
  rig.root.traverse((o) => {
    if (o.isSkinnedMesh && !body && o.geometry.attributes.skinIndex) body = o;
  });
  const head = rig.bones.Head;
  const headIndex = body.skeleton.bones.indexOf(head);
  const { skinIndex, skinWeight } = body.geometry.attributes;
  let least = 1;
  let seen = 0;
  rig.withRestPose(() => {
    rig.root.updateMatrixWorld(true);
    body.skeleton.update();
    const inverse = head.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    for (let i = 0; i < skinIndex.count; i++) {
      body.localToWorld(body.getVertexPosition(i, v.set(0, 0, 0))).applyMatrix4(inverse);
      if (v.y < 0.09 || v.y > 0.26 || v.z < 0.28 || Math.abs(v.x) > 0.1) continue;
      let w = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === headIndex) w += skinWeight.getComponent(i, k);
      least = Math.min(least, w);
      seen++;
    }
  });
  return { least, seen };
}

describe('her face held to her head', () => {
  it('holds each girl\'s face round her mouth wholly to her head', () => {
    expect(girls.length).toBe(2);
    for (const { id, rig } of girls) {
      const { least, seen } = leastHeadRoundMouth(rig);
      expect(seen, id).toBeGreaterThan(50);
      expect(least, id).toBeGreaterThan(0.999);
    }
  });

  it('holds it again when her figure is shaped again live', () => {
    const { rig } = girls[1];
    shapeFigure(rig, { bust: 1.2, waist: 1.1, hips: 1.1 });
    expect(leastHeadRoundMouth(rig).least).toBeGreaterThan(0.999);
  });
});
