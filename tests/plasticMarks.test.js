import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { bodyMeshes, rayHit } from '../src/vehicle/rustyDamage.ts';

const DROP = 0.006; // (plasticMarks.js)

// A cracked plastic drawn on any quad (#144): the crack and the dropped piece on every mudguard and the front plastics, found by ray on
// whatever body there is, and three or four cable ties on a tied one, as the RB300's own tied mudguard has (the same kit piece).

let quads;
let PlasticMarks;
let tiePlan;

beforeAll(async () => {
  const all = await buildAllModels();
  ({ PlasticMarks, tiePlan } = await import('../src/vehicle/plasticMarks.ts'));
  // The quads: the vehicles built from the quad model (the bikes, the mower, the tractor, the cabs and the cars bring their own).
  quads = all.filter(({ spec }) => !(spec.miniMoto || spec.farmBike || spec.mower || spec.classicBike || spec.threeWheeler || spec.tractor || spec.utv || spec.landRover || spec.car));
  for (const q of quads) {
    q.model.getObjectByName('bodyRoot').position.y = -0.36; // set down on its wheels as the game sets it (quad.js), so the body frame isn't the world's
    q.model.updateMatrixWorld(true);
    quickRays(q.model);
  }
});

const named = (root, name) => {
  const out = [];
  root.traverse((o) => o.name === name && out.push(o));
  return out;
};

/** The marks shown for a piece: each piece's cracked and tied marks are both made once and kept, the one not wanted hidden (#1801). */
const shownMark = (marks, name) => marks.group.children.find((c) => c.name === name && c.visible);

describe('the cracked plastic on every quad', () => {
  it('finds all four mudguards and the front plastics on each, with each mudguard looking out to its own side', () => {
    expect(quads.length).toBeGreaterThanOrEqual(7);
    for (const { id, model, layout } of quads) {
      const marks = new PlasticMarks(model, layout.wheels);
      expect(marks.pieces, id).toEqual([0, 1, 2, 3, 4]);
      for (const i of [0, 1, 2, 3]) {
        const s = marks.sites[i];
        expect(Math.sign(s.normal.x), `${id} ${i}`).toBe(Math.sign(layout.wheels[i].x));
        expect(s.point.y, `${id} ${i} above the tyre`).toBeGreaterThan(0.45);
        expect(Math.abs(s.point.z - layout.wheels[i].z), `${id} ${i} over its wheel`).toBeLessThan(0.4);
        expect(s.object.name, `${id} ${i} on the mudguard, not the rack`).toMatch(/^(flare|fender|skirt)_/);
      }
      expect(marks.sites[4].normal.z, `${id} nose looks forward`).toBeGreaterThan(0.4);
      expect(marks.sites[4].object.name, `${id} nose on its front plastics`).toMatch(/^(frontPanel|nose|shroud|frontBody)$/);
    }
  });

  it('draws the crack, and the piece past it dropped a few millimetres, on a cracked piece; and the ties only once it is tied', () => {
    for (const { id, model, layout } of quads) {
      const marks = new PlasticMarks(model, layout.wheels);
      marks.sync({ cracked: 0, tied: 0 });
      const cracked = shownMark(marks, 'plastic_frontLeft');
      expect(named(cracked, 'plasticCrack').length, id).toBe(1);
      expect(named(cracked, 'cableTie').length, id).toBe(0);
      const drop = named(cracked, 'plasticDrop')[0];
      if (drop) {
        // Each corner of the dropped piece sits a few millimetres lower than the surface behind it: the ray straight in from beside it
        // lands that much higher up.
        model.updateMatrixWorld(true);
        const root = model.getObjectByName('bodyRoot');
        const body = bodyMeshes(root);
        const n = marks.sites[0].normal;
        const pos = drop.geometry.attributes.position;
        let lower = 0;
        let tried = 0;
        for (let k = 0; k < pos.count; k += 3) {
          const v = new THREE.Vector3().fromBufferAttribute(pos, k);
          const hit = rayHit(body, root.localToWorld(v.clone().addScaledVector(n, 0.03).add(new THREE.Vector3(0, DROP, 0))), n.clone().negate(), 0.08);
          if (!hit) continue;
          tried++;
          if (Math.abs(root.worldToLocal(hit.point.clone()).y - DROP - v.y) < 0.002) lower++;
        }
        expect(lower, id).toBeGreaterThan(tried * 0.8);
      }
      marks.sync({ cracked: -1, tied: 1 << 0 });
      const tied = shownMark(marks, 'plastic_frontLeft');
      expect(named(tied, 'plasticCrack').length, `${id} still cracked under the ties`).toBe(1);
      expect(named(tied, 'cableTie').length, id).toBe(tiePlan(0).length);
      expect(named(tied, 'cableTieHead').length, id).toBe(tiePlan(0).length);
      expect(named(tied, 'cableTieTail').length, `${id} one tail left long`).toBe(1);
      marks.sync({ cracked: -1, tied: 0 });
      expect(marks.group.children.filter((c) => c.visible).length, `${id} new plastics`).toBe(0);
    }
  });

  it('gives a piece three or four ties, the last with its tail left long', () => {
    expect([3, 4]).toContain(tiePlan(0).length);
    expect(new Set([0, 1, 2, 3, 4].map((i) => tiePlan(i).length))).toEqual(new Set([3, 4]));
    for (let i = 0; i < 5; i++) expect(tiePlan(i).filter((t) => t.tail > 0).length).toBe(1);
  });

  it('keeps the ties and crack on the body: every tie within a few millimetres of the surface it holds', () => {
    const { model, layout } = quads.find((q) => q.id === 'farm300');
    const marks = new PlasticMarks(model, layout.wheels);
    marks.sync({ cracked: -1, tied: 0b11111 });
    model.updateMatrixWorld(true);
    const site = marks.sites[2];
    for (const tie of named(shownMark(marks, 'plastic_rearLeft'), 'cableTie')) {
      // From the plastic straight under it, which rolls away at the flare's top edge; past its lower edge, from the crack's own face.
      const root = model.getObjectByName('bodyRoot'); // only moved down, never turned
      const from = root.localToWorld(tie.position.clone().addScaledVector(site.normal, 0.03));
      const under = new THREE.Raycaster(from, site.normal.clone().negate(), 0, 0.08).intersectObject(site.object, false)[0];
      const off = tie.position.clone().sub(under ? root.worldToLocal(under.point.clone()) : site.point).dot(site.normal);
      expect(off).toBeGreaterThan(-0.004);
      expect(off).toBeLessThan(0.012);
    }
  });

  it('leaves the RB300 its own tied mudguard, from the same cable ties', () => {
    const { model } = quads.find((q) => q.id === 'rb300');
    const ties = model.getObjectByName('mudguardTies');
    expect(named(ties, 'cableTie').length).toBe(3);
    expect(named(ties, 'cableTieTail').length).toBe(1);
    expect(ties.parent.name).toBe('bodyRoot');
    void THREE;
  });
});
