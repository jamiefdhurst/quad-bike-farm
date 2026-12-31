import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { SEATS, STEP, HANDS, RIDES, v, passengers, ride, bodyOf, skinOf, gap, inside } from './helpers/passenger.js';

// Each girl on the back of every vehicle that carries a passenger (after #2342), run through the game's own posers: her friend driving, her hands hold her
// either side of her waist; nobody in front, they lie on her thighs. Her arms are too short for the grab rails and the straps by 13 to 31 cm, so
// her hands used to hang open in the air beside her.

let vehicles;

/** Her hand's skin on `tris` (world): the nearest her palm and her fingers come, and the deepest any of it is in. */
function touch(rig, hand, tris, axis) {
  const mesh = bodyOf(rig);
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const out = { palm: Infinity, fingers: Infinity, thumb: Infinity, deep: 0 };
  for (let i = 0; i < position.count; i += 3) {
    const bone = names[skinIndex.getComponent(i, [0, 1, 2, 3].reduce((m, n) => (skinWeight.getComponent(i, n) > skinWeight.getComponent(i, m) ? n : m), 0))];
    if (!bone.startsWith(`${hand}Hand`)) continue;
    const at = mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld);
    const d = gap(at, tris);
    const part = /Thumb/.test(bone) ? 'thumb' : /Index[23]/.test(bone) ? 'fingers' : 'palm';
    out[part] = Math.min(out[part], d);
    { const q = inside(at, tris, axis.closestPointToPoint(at, false, v()).sub(at).negate().normalize()); if (q > out.deep) { out.deep = q; out.at = bone; } }
  }
  return out;
}

beforeAll(async () => { vehicles = await passengers(); }, 120000);

const mm = (d) => (d * 1000).toFixed(0);
const note = (id, said, t, more) => process.env.SAY && appendFileSync(process.env.SAY, `${id} ${said}: palm ${mm(t.palm)}, fingers ${mm(t.fingers)}, thumb ${mm(t.thumb)}, deep ${mm(t.deep)} at ${t.at} ${more}\n`);
const place = (rig, bone) => rig.bones[bone].getWorldPosition(v());
/** How far her back is from upright, in degrees. */
const leanOf = (rig) => THREE.MathUtils.radToDeg(place(rig, 'Neck').sub(place(rig, 'Hips')).angleTo(new THREE.Vector3(0, 1, 0)));
/** How far one of her wrists is bent, in degrees. */
const bendOf = (rig, h) => {
  const [e, w, f] = ['ForeArm', 'Hand', 'HandIndex1'].map((b) => place(rig, h + b));
  return THREE.MathUtils.radToDeg(f.sub(w).angleTo(w.clone().sub(e)));
};
/** How far a hand is turned about her forearm at the wrist, in degrees: past about 90 her wrist pinches to a point. */
const turnOf = (rig, h) => {
  const hand = rig.bones[`${h}Hand`];
  const rest = rig.restPose.find(([b]) => b === hand)[2];
  const q = hand.quaternion.clone().multiply(rest.clone().invert());
  const turn = THREE.MathUtils.radToDeg(2 * Math.atan2(v().set(q.x, q.y, q.z).dot(hand.position.clone().normalize()), q.w));
  return Math.abs(THREE.MathUtils.euclideanModulo(turn + 180, 360) - 180);
};
/** How much of the longer-stretched arm's length she is using. */
const reachOf = (rig) => Math.max(...HANDS.map((h) => {
  const [s, e, w] = ['Arm', 'ForeArm', 'Hand'].map((b) => place(rig, h + b));
  return s.distanceTo(w) / (s.distanceTo(e) + e.distanceTo(w));
}));

describe('a passenger\'s hands', () => {
  it('has every vehicle that carries one, and no other', () => {
    expect(Object.values(vehicles).filter(({ model }) => model.getObjectByName('pillionAnchor')).map(({ id }) => id).sort()).toEqual(SEATS);
  });

  it.each(SEATS)('holds her friend round the waist on the %s, however they ride', (id) => {
    for (const who of ['amy', 'jess']) {
      for (const [name, r] of Object.entries(RIDES)) {
        ride(who, vehicles[id], { ride: r }, ({ rig, friend }) => {
          const waist = skinOf(friend, /Spine|Hips/);
          const spine = new THREE.Line3(friend.bones.Spine1.getWorldPosition(v()), friend.bones.Spine2.getWorldPosition(v()));
          for (const hand of HANDS) {
            const t = touch(rig, hand, waist, spine);
            const said = `${who}'s ${hand}, ${name}`;
            note(id, said, t, `slid ${mm(rig.gripSlide?.to.distanceTo(rig.gripSlide.from) ?? 0)}`);
            expect(t.palm, `${said}: palm off her waist`).toBeLessThan(0.012);
            expect(t.fingers, `${said}: fingers off her`).toBeLessThan(0.008);
            expect(t.thumb, `${said}: thumb off her`).toBeLessThan(0.012);
            expect(t.deep, `${said}: her hand in her friend`).toBeLessThan(0.016);
          }
          // Sat as she might: still on the seat and leant no more than she can.
          expect(rig.gripSlide.to.distanceTo(rig.gripSlide.from), `${who}, ${name}: slid up the seat`).toBeLessThan(0.17);
          expect(leanOf(rig), `${who}, ${name}: leant to her`).toBeLessThan(50);
          expect(place(rig, 'Head').distanceTo(place(friend, 'Head')), `${who}, ${name}: room for two helmets`).toBeGreaterThan(0.3);
          expect(reachOf(rig), `${who}, ${name}: arms at full stretch`).toBeLessThan(0.99);
        });
      }
    }
  }, 60000);

  it('stays on over the bumps', () => {
    ride('jess', vehicles.farm300, { bump: true }, ({ rig, friend }) => {
      const waist = skinOf(friend, /Spine|Hips/);
      const spine = new THREE.Line3(friend.bones.Spine1.getWorldPosition(v()), friend.bones.Spine2.getWorldPosition(v()));
      for (const hand of HANDS) expect(touch(rig, hand, waist, spine).palm, hand).toBeLessThan(0.02);
    });
  });

  it.each(SEATS)('lies on her thighs on the %s with nobody in front', (id) => {
    for (const who of ['amy', 'jess']) {
      ride(who, vehicles[id], { alone: true }, ({ rig }) => {
        for (const hand of HANDS) {
          const leg = skinOf(rig, new RegExp(`${hand}UpLeg`));
          const t = touch(rig, hand, leg, new THREE.Line3(rig.bones[`${hand}UpLeg`].getWorldPosition(v()), rig.bones[`${hand}Leg`].getWorldPosition(v())));
          note(id, `${who}'s ${hand}, alone`, t, `turned ${turnOf(rig, hand).toFixed(0)} wrist bent ${bendOf(rig, hand).toFixed(0)}`);
          expect(t.palm, `${who}'s ${hand}: palm off her thigh`).toBeLessThan(0.012);
          expect(t.fingers, `${who}'s ${hand}: fingers off her thigh`).toBeLessThan(0.03);
          expect(t.deep, `${who}'s ${hand}: in her thigh`).toBeLessThan(0.016);
          expect(turnOf(rig, hand), `${who}'s ${hand}: wrist wrung`).toBeLessThan(75);
        }
      });
    }
  });

  it.each(SEATS)('holds her with the near one side-saddle on the %s, the other on her thigh', (id) => {
    for (const who of ['amy', 'jess']) {
      for (const side of [1, -1]) {
        ride(who, vehicles[id], { side }, ({ rig, friend }) => {
          const [near, far] = side > 0 ? ['Right', 'Left'] : ['Left', 'Right'];
          const t = touch(rig, near, skinOf(friend, /Spine|Hips/), new THREE.Line3(place(friend, 'Spine1'), place(friend, 'Spine2')));
          const o = touch(rig, far, skinOf(rig, new RegExp(`${far}UpLeg`)), new THREE.Line3(place(rig, `${far}UpLeg`), place(rig, `${far}Leg`)));
          note(id, `${who}, side ${side}'s ${near}`, t, `slid ${mm(rig.gripSlide?.to.distanceTo(rig.gripSlide.from) ?? 0)}`);
          note(id, `${who}, side ${side}'s ${far}`, o, `turned ${turnOf(rig, far).toFixed(0)} wrist bent ${bendOf(rig, far).toFixed(0)} heads ${mm(place(rig, 'Head').distanceTo(place(friend, 'Head')))} lean ${leanOf(rig).toFixed(0)}`);
          expect(Math.min(t.palm, t.fingers), `${who}, side ${side}: her hand off her friend`).toBeLessThan(0.012);
          expect(t.deep, `${who}, side ${side}: her hand in her friend`).toBeLessThan(0.016);
          expect(Math.min(o.palm, o.fingers), `${who}, side ${side}: her other hand off her thigh`).toBeLessThan(0.015);
          expect(o.deep, `${who}, side ${side}: her other hand in her thigh`).toBeLessThan(0.016);
          expect(bendOf(rig, far), `${who}, side ${side}: her other wrist folded`).toBeLessThan(100);
          expect(turnOf(rig, far), `${who}, side ${side}: her other wrist wrung`).toBeLessThan(75);
          expect(place(rig, 'Head').distanceTo(place(friend, 'Head')), `${who}, side ${side}: room for two helmets`).toBeGreaterThan(0.3);
        });
      }
    }
  });

  it('goes on sliding along the seat, not across it, as she gets off side-saddle', () => {
    const { model } = vehicles.farm300;
    model.rotation.y = Math.PI / 2;
    model.updateMatrixWorld(true);
    ride('jess', vehicles.farm300, { side: 1 }, ({ rig, pose }) => {
      new THREE.Scene().attach(rig.root);
      const from = rig.root.position.clone();
      pose.release();
      rig.applyProcedural(STEP);
      const moved = rig.root.position.clone().sub(from);
      expect(moved.length()).toBeGreaterThan(0.05);
      expect(Math.abs(moved.z)).toBeLessThan(0.02);
    });
    model.rotation.y = 0;
    model.updateMatrixWorld(true);
  });

  it('lets go for a fidget with her hands, and once nobody is there', () => {
    ride('amy', vehicles.farm300, { fidget: { type: 'stretch', t: 0.5 } }, ({ pose, rig }) => {
      expect(Math.max(...pose.arms.map((a) => a.weight))).toBeLessThan(0.05);
      expect(rig.gripSlide?.on ? rig.gripSlide.to.distanceTo(rig.gripSlide.from) : 0).toBeLessThan(0.01);
    });
    ride('amy', vehicles.farm300, {}, ({ pose }) => {
      expect(pose.near).toBe(1);
      pose.companion.quad.frontGirl = null;
      for (let t = 0; t < 2; t += STEP) pose.update(STEP);
      expect(pose.near).toBe(0);
      expect(pose.friend).toBe(null);
    });
    // Off and on again behind the same girl, she measures her afresh.
    ride('amy', vehicles.farm300, {}, ({ pose }) => {
      const { across } = pose.waist;
      pose.waist.across = 9;
      pose.release();
      pose.engage();
      expect(pose.waist.across).toBeCloseTo(across, 5);
    });
  });
});
