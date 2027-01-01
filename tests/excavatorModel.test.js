import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { dealtLayout } from '../src/world/quarry.ts';
import { plantSite, plantPoint, PLANT } from '../src/world/plantSite.ts';
import { seeded } from '../src/world/propStreams.ts';
import { excavatorGrowth, TRACK } from '../src/world/pitGrowth.ts';

// The Old Pit's excavator as Jamie asked for it (#1592, from testing #1202): its bucket on what is under it and not in it, no flicker on its arm, nothing
// growing through its steel, glass sharp at 2 m, and real fittings on its outside where there were plain boxes.

let model;
let group;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  model = await import('../src/world/excavatorModel.ts');
  group = model.buildExcavator(model.excavatorMaterials(seeded(3))).group;
});

/** Every corner of the excavator's steel past `from` along its own x and under `top`, in the game's metres: its bucket, teeth and all. */
function bucketCorners(digger, from = 4.95, top = 0.9) {
  digger.updateWorldMatrix(true, true);
  const out = [];
  for (const m of digger.children) {
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) > from && pos.getY(i) < top) out.push({ x: pos.getX(i), at: new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld) });
  }
  return out;
}

describe('the bucket rests on what is under it (#1592)', () => {
  it('lies on the plant\'s pad on the eight farms tried: nothing of it under, its teeth and its floor within 2 cm', async () => {
    const { buildQuarry } = await import('../src/world/quarryProps.ts');
    let onPad = 0;
    const seeds = [0, 2, 3, 5, 9, 12, 19, 21]; // the plain layout, and the pits whose lie tips the machine most and whose pad stands highest and lowest under it
    for (const n of seeds) {
      const layout = n ? dealtLayout(LAYOUT, n * 7919) : LAYOUT;
      const heights = createTerrainHeight(layout, new Track(layout.trackPoints));
      const c = { ...headlessContext(), layout, heights, fields: createFields(layout), drawDistance: { add: (o) => o } };
      buildQuarry(c);
      const digger = c.scene.getObjectByName('excavator');
      const site = plantSite(heights.quarry, (x, z) => heights.heightAt(x, z));
      const origin = site && plantPoint(site, 0, 0);
      const [ux, uz] = site ? [plantPoint(site, 1, 0).x - origin.x, plantPoint(site, 1, 0).z - origin.z] : [0, 0];
      const pad = (p) => { // how high the pad's top is at a point, if it is there
        if (!site) return -Infinity;
        const [dx, dz] = [p.x - origin.x, p.z - origin.z];
        const [lx, lz] = [dx * ux + dz * uz, dx * -uz + dz * ux];
        return lx > PLANT.padX0 && lx < PLANT.padX1 && Math.abs(lz) < PLANT.padHz ? site.padTop : -Infinity;
      };
      const over = bucketCorners(digger).map(({ x, at }) => ({ x, up: at.y - Math.max(heights.heightAt(at.x, at.z), pad(at)), pad: pad(at) > -Infinity }));
      const least = (list) => Math.min(...list.map((o) => o.up));
      expect(over.length, `farm ${n}`).toBeGreaterThan(500);
      expect(least(over), `farm ${n}: the lowest of it`).toBeGreaterThan(-0.004);
      const teeth = over.filter((o) => o.x < 5.2);
      const floor = over.filter((o) => o.x > 5.55 && o.x < 5.8);
      expect(least(teeth), `farm ${n}: its teeth`).toBeLessThan(0.02);
      expect(least(floor), `farm ${n}: its floor`).toBeLessThan(0.02);
      if (site?.dig) {
        onPad++;
        expect(teeth.every((o) => o.pad), `farm ${n}: every tooth is over the pad`).toBe(true);
      }
    }
    expect(onPad).toBeGreaterThan(5);
  }, 120000);

  it('lies on the floor where there is no plant beside it, whichever way that and the machine are tipped', () => {
    const ground = (x, z) => -20 + x * 0.03 - z * 0.02;
    const stand = new THREE.Object3D();
    stand.position.set(4, ground(4, 7) - 0.03, 7);
    stand.rotation.set(0.03, 1.1, -0.04, 'YXZ');
    stand.updateMatrix();
    const digger = model.buildExcavator(model.excavatorMaterials(seeded(3)), model.bucketRest(stand.matrix, ground)).group;
    digger.applyMatrix4(stand.matrix);
    const over = bucketCorners(digger).map(({ x, at }) => ({ x, up: at.y - ground(at.x, at.z) }));
    for (const [from, to] of [[4.9, 5.2], [5.55, 5.8], [4.9, 7]]) {
      const least = Math.min(...over.filter((o) => o.x > from && o.x < to).map((o) => o.up));
      expect(least).toBeGreaterThan(-0.004);
      expect(least).toBeLessThan(0.02);
    }
  });
});

describe('the excavator\'s steel (#1592)', () => {
  it('has no two faces on one plane anywhere on its arm, hidden behind a hose or not', () => {
    for (const lean of [0, ...Object.values(model.ARM_LEANS)]) { // the helper only sees faces square to an axis, so the arm is turned to lay each beam of it square in its turn
      const turned = new THREE.Group();
      for (const m of group.children) turned.add(Object.assign(new THREE.Mesh(m.geometry.clone().rotateZ(-lean), m.material), { name: m.name }));
      turned.updateMatrixWorld(true);
      const back = (at) => new THREE.Vector3(...at).applyAxisAngle(new THREE.Vector3(0, 0, 1), lean);
      const arm = coplanarOverlaps(turned, { gap: 0.003, minArea: 2e-5, textured: true, visibleOnly: false }).filter((f) => back(f.at).x > 1.15 || (back(f.at).x > 0.6 && back(f.at).y > 1.75 && back(f.at).z > 0));
      expect(arm.map((f) => `${f.a}/${f.b} ${f.area?.toFixed(5)} at ${back(f.at).toArray().map((v) => v.toFixed(2))}`), `turned by ${lean.toFixed(2)}`).toEqual([]);
    }
  });

  it('starts every run of rust clear under its pin, so nothing see-through is drawn inside steel', () => {
    const pos = group.getObjectByName('streak').geometry.getAttribute('position');
    const solid = group.children.filter((m) => !m.material.transparent);
    const ray = new THREE.Raycaster();
    for (let i = 0; i < pos.count; i += 6) {
      const box = new THREE.Box3();
      for (let k = 0; k < 6; k++) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i + k));
      const mid = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const out = size.x < 1e-6 ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, Math.sign(mid.z - (Math.abs(mid.z - 0.35) < 1 ? 0.35 : 0)));
      for (const d of [0.3, 0]) { // its middle, and a third of the way up: steel close behind it
        const p = mid.clone().add(new THREE.Vector3(0, size.y * d, 0));
        ray.set(p.clone().addScaledVector(out, 0.001), out.clone().negate());
        ray.far = 0.03;
        const behind = ray.intersectObjects(solid, false)[0];
        expect(behind, `run ${i / 6} has no steel behind it at ${p.toArray().map((v) => v.toFixed(2))}`).toBeDefined();
      }
    }
  });

  it('keeps the windscreen\'s shards on the deck, none of them out past its edge', () => {
    for (const name of ['glass', 'chrome']) {
      const pos = group.getObjectByName(name).geometry.getAttribute('position');
      let n = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 1.27 || pos.getY(i) > 1.28 || pos.getZ(i) > -0.25) continue;
        n++;
        expect(pos.getX(i)).toBeLessThan(1.35);
      }
      expect(n, name).toBeGreaterThan(20);
    }
  });

  it('has its real fittings on its outside', () => {
    const has = group.userData.fittings;
    const least = { handrail: 5, step: 4, louvre: 20, hinge: 10, latch: 5, lamp: 4, 'lifting eye': 2, 'counterweight seam': 1, strap: 4, 'filler cap': 2, 'sight glass': 1, mirror: 1, 'hose fitting': 10, 'hose clip': 4, 'pin keeper': 16, 'grease nipple': 16, sprocket: 2 };
    for (const [name, n] of Object.entries(least)) expect(has[name] ?? 0, name).toBeGreaterThanOrEqual(n);
  });

  it('is crazed on glass fine enough for 2 m, a texel a millimetre, and each big face has a part of the paint of its own', async () => {
    const { YELLOW, WORN } = await import('../src/world/excavatorPaint.ts');
    const image = group.getObjectByName('cracked').material.map.image;
    expect(image.width).toBeGreaterThanOrEqual(1024);
    expect(image.height).toBeGreaterThanOrEqual(1024);
    for (const page of [YELLOW, WORN]) {
      const rects = [...Object.values(page.parts), page.trim];
      rects.forEach(([x, y, w, h], i) => {
        expect(x + w).toBeLessThanOrEqual(page.w);
        expect(y + h).toBeLessThanOrEqual(page.h);
        for (const [x2, y2, w2, h2] of rects.slice(i + 1)) expect(x < x2 + w2 && x2 < x + w && y < y2 + h2 && y2 < y + h).toBe(false);
      });
    }
    const uv = group.getObjectByName('yellow').geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) expect(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1).toBe(true); // it never tiles
  });

  it('takes the numbers its old paint took, from the pit\'s stream and from the weathering\'s, so nothing dealt after it changes', () => {
    for (const [seed, pit, wear] of [[5, 1196, 5279], [77, 1180, 5264], [900, 1200, 5219]]) { // counted on main
      const n = [0, 0];
      const [r, w] = [seeded(seed), seeded(seed + 9)];
      model.excavatorMaterials(() => (n[0]++, r()), () => (n[1]++, w()));
      expect(n).toEqual([pit, wear]);
    }
  });
});

describe('what grows round the excavator\'s tracks (#1592)', () => {
  it('has no foot in the steel: beside the track, or in the gap between two shoes and clear of the frame, rollers, sprocket and idler', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let draws = 0;
      const r = seeded(seed * 31);
      for (const w of excavatorGrowth(() => (draws++, r()))) {
        const z = Math.abs(w.z);
        const tall = { dock: 0.9, nettle: 0.8, grass: 0.45 }[w.kind] * w.s;
        if (z > 1.2) expect(tall, `seed ${seed}: a ${w.kind} up through a step`).toBeLessThan(0.94); // the lowest step's underside
        if (z < 0.69) expect(tall, `seed ${seed}: a ${w.kind} up through the belly`).toBeLessThan(0.5);
        const foot = 0.03; // how thick a clump is where it comes up
        const beside = z > 1.31 || z < 0.69 || Math.abs(w.x) > TRACK.half + TRACK.r + 0.07;
        if (beside) {
          expect(w.through).toBeUndefined();
          continue;
        }
        expect(w.through).toBe(true);
        for (const [name, x, , hx, , z0, z1] of model.TRACK_SOLIDS) expect(Math.abs(w.x - x) < hx + foot && z > z0 - foot && z < z1 + foot, `seed ${seed}: a ${w.kind} in the ${name}`).toBe(false);
        const along = (w.x + TRACK.half) / TRACK.pitch;
        expect(Math.abs(along - Math.floor(along) - 0.5)).toBeLessThan(0.01); // midway between two shoes
        expect(0.9 * w.s, `seed ${seed}: a ${w.kind} up through the top run`).toBeLessThan(0.8);
      }
      expect(draws).toBe(202); // as many as before, so what is dealt after them stands where it did
    }
  });
});
