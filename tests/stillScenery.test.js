import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FarDetail, holdMatrices, skipMatricesWhileHidden } from '../src/world/farDetail.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { DrawDistance, matrixAt, tiledInstances } from '../src/world/tiledInstances.ts';
import { inDrawDistance } from '../src/world/tiles.ts';
import { DEFAULT_ROAD_MUD_PARAMS, RoadMud } from '../src/world/roadMud.ts';
import { remembered, rememberedLie } from '../src/world/groundMemo.ts';
import { withoutSoftBodies } from '../src/core/physicsWorld.ts';
import { fields, heights } from './helpers/pitHillWood.js';
import { buildWorldModels } from './helpers/worldModels.js';

// The farm's scenery stands as its vehicles do (#2289): worked out only where something in it moved, and then on that same frame, with only what is drawn of it
// in the renderer's walk. Held over every set piece, fixture and carried thing the farm builds, each part against a full working out.

let models;
beforeAll(async () => {
  // All but the few whose builders are handed a stand-in for a number (their poses can't be worked out at all).
  const real = (o) => o.children.every((c) => c instanceof THREE.Object3D) && [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()].every((n) => typeof n === 'number' && Number.isFinite(n));
  models = (await buildWorldModels()).models.filter(({ group }) => parts(group).every(real));
  expect(models.length).toBeGreaterThan(100);
}, 120000);

let scene;
let far;
const here = new THREE.Vector3(0, 1.6, 0);
const camera = new THREE.PerspectiveCamera();
const frame = (look = false) => { if (look) far.update(here, 0.3, true); scene.updateMatrixWorld(); };
beforeEach(() => {
  scene = new THREE.Scene();
  far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const { group } of models) { // as built, for the next test's far detail to look after
    far.merge.release(group);
    delete group.updateMatrixWorld;
    group.visible = true;
    group.removeFromParent();
  }
});

const parts = (root) => { const out = []; root.traverse((o) => out.push(o)); return out; };
/** Every part whose matrix isn't what a full working out gives, by name. */
function wrong(root) {
  const bad = [];
  const walk = (o, parent) => {
    const m = o.matrixAutoUpdate ? new THREE.Matrix4().compose(o.position, o.quaternion, o.scale) : o.matrix.clone();
    m.premultiply(parent);
    if (m.elements.some((n, i) => !(Math.abs(n - o.matrixWorld.elements[i]) <= 1e-4))) bad.push(o.name || o.type);
    for (const c of o.children) walk(c, m);
  };
  walk(root, root.parent.matrixWorld);
  return bad;
}
/** What the renderer would draw of `root`, for the picture and for the shadows' pass, and how many it visits. */
function walked(root) {
  const drawn = [];
  let visits = 0;
  const walk = (o) => {
    visits++;
    if (!o.visible) return;
    if (o.layers.test(camera.layers) && (o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight)) drawn.push(o.uuid);
    for (const c of o.children) walk(c);
  };
  walk(root);
  far.merge.shadowPass(true);
  walk(root);
  far.merge.shadowPass(false);
  return { drawn: drawn.sort(), visits };
}
/** The same drawn with what isn't out of the tree as with it all there. Returns how many the walk visits, whole and cut. */
function sameDrawn(root) {
  const whole = walked(root);
  far.standing.begin(camera);
  const cut = walked(root);
  far.standing.end();
  expect(cut.drawn, root.name).toEqual(whole.drawn);
  return [whole.visits, cut.visits];
}
const looked = () => [...far.standing.all.values()].filter((s) => !s.vehicle);

describe('the scenery that stands still (#2289)', () => {
  it('has none of its parts worked out again while it stands, and only what is drawn walked, on everything the farm builds', () => {
    for (const { group } of models) scene.add(group);
    frame();
    for (let i = 0; i < 12; i++) frame(true);
    frame();
    expect(looked().length).toBeGreaterThan(40);
    const work = vi.spyOn(THREE.Matrix4.prototype, 'compose');
    scene.updateMatrixWorld();
    const each = work.mock.calls.length;
    work.mockRestore();
    const n = looked().reduce((sum, s) => sum + s.parts.length, 0);
    expect(n).toBeGreaterThan(3000);
    // What is still worked out is what has too few parts to be worth looking at, and what looks after itself.
    expect(each).toBeLessThan(n * 0.2);
    let whole = 0;
    let cut = 0;
    for (const s of looked()) {
      if (s.root.visible) expect(wrong(s.root), s.root.name).toEqual([]);
      const [a, b] = sameDrawn(s.root);
      whole += a;
      cut += b;
    }
    expect(cut).toBeLessThan(whole);
  }, 60000);

  it('has whatever moves in it right on that frame, whichever part it is', () => {
    for (const { group } of models) scene.add(group);
    for (let i = 0; i < 4; i++) frame(true);
    for (const s of looked()) {
      if (s.root.userData.still) continue; // the village is held whole (`holdMatrices`, tests/villageStreetStill.test.js)
      const all = parts(s.root).slice(1).filter((o) => o.matrixAutoUpdate);
      for (let k = 0; k < 6; k++) {
        const o = all[Math.floor((k * all.length) / 6)];
        if (!o || (o.isInstancedMesh && o.userData.tile) || o.userData.placed) continue; // placed for good
        o.rotation.y += 0.3;
        o.position.x += 0.1;
        if (!s.root.visible) continue;
        frame();
        expect(wrong(s.root), `${s.root.name}: ${o.name || o.type}`).toEqual([]);
      }
      s.root.visible = !s.root.visible; // shown, what moved while it was hidden is right as it shows
      frame();
      if (s.root.visible) expect(wrong(s.root), s.root.name).toEqual([]);
    }
  }, 60000);

  it('is drawn as it should be with parts shown, hidden, hung on and taken off, on that frame', () => {
    const { group } = models.filter((m) => !m.group.userData.still && !m.group.userData.farVersion && m.group.children.length > 3).sort((a, b) => parts(b.group).length - parts(a.group).length)[0];
    scene.add(group);
    far.params.setPieceDistance = far.params.barnPropsDistance = 0; // drawn from wherever
    frame();
    frame(true);
    expect(group.visible).toBe(true);
    parts(group).slice(1, 120).forEach((o, i) => {
      if (o.userData.shadowProxy) return;
      o.visible = !o.visible;
      if (i % 7 === 0) o.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      if (i % 11 === 0 && o.children.length) o.remove(o.children[0]);
      frame();
      sameDrawn(group);
      expect(wrong(group)).toEqual([]);
    });
  });

  it('walks a place held for good only as far as it is drawn, and sees a part of it hidden', () => {
    const place = new THREE.Group();
    for (let i = 0; i < 10; i++) place.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial()));
    scene.add(place);
    frame(true);
    holdMatrices(place);
    for (const m of place.children.slice(0, 8)) m.layers.set(3); // merged away
    far.standing.looked();
    frame();
    expect(sameDrawn(place)).toEqual([22, 6]);
    place.children[9].visible = false;
    frame();
    expect(sameDrawn(place)[1]).toBe(4);
  });

  it('is all worked out, and all walked, with the switch off', () => {
    const { group } = models.find((m) => !m.group.userData.still && !m.group.userData.farVersion && parts(m.group).length > 40);
    scene.add(group);
    far.params.standStill = far.params.setPieceDistance = far.params.barnPropsDistance = 0;
    frame(true);
    const work = vi.spyOn(THREE.Matrix4.prototype, 'compose');
    scene.updateMatrixWorld();
    expect(work.mock.calls.length).toBeGreaterThanOrEqual(parts(group).filter((o) => o.matrixAutoUpdate).length);
    const [a, b] = sameDrawn(group);
    expect(b).toBe(a);
  });
});

describe('the draw distance, looked at only when a tile could have changed (#2289)', () => {
  it('shows the same tiles as looking at every one each frame: walking, riding, teleporting, the distance changed and a tile added', () => {
    const params = { cover: 60 };
    const draw = new DrawDistance(params);
    const matrices = [];
    for (let i = 0; i < 900; i++) matrices.push(matrixAt(((i * 37) % 400) - 200, 0, ((i * 91) % 380) - 190, 0, 1));
    const group = draw.add(tiledInstances(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), matrices), 'cover');
    let looks = 0;
    const at = { x: -180, z: 3 };
    for (let i = 0; i < 3000; i++) {
      at.x += i < 1500 ? 0.05 : 0.4 * Math.cos(i / 300);
      at.z += Math.sin(i / 90) * 0.3;
      if (i % 700 === 699) Object.assign(at, { x: -at.x, z: at.z / 2 });
      if (i % 500 === 250) params.cover = [60, 45, 0, 90][(i / 500) & 3];
      if (i === 2100) group.add(Object.assign(new THREE.Mesh(), { userData: { tile: { minX: at.x + 500, maxX: at.x + 501, minZ: 0, maxZ: 1 } } }));
      const was = draw.groups[0].from?.x;
      draw.update(at);
      if (draw.groups[0].from.x !== was) looks++;
      for (const m of group.children) if (m.visible !== inDrawDistance(m.userData.tile, at.x, at.z, params.cover)) throw new Error(`frame ${i}: a tile wrong`);
    }
    expect(looks).toBeLessThan(2500);
    const n = draw.groups[0].from;
    draw.update(at);
    draw.update(at);
    expect(draw.groups[0].from).toBe(n); // stood still, nothing is made
  });
});

describe('mud on the road, looked at only where there is some (#2289)', () => {
  it('fades, washes off and is packed as if every point were looked at each frame', () => {
    const make = () => new RoadMud({ bounds: { minX: 0, maxX: 20, minZ: 0, maxZ: 6 }, tarmacAt: () => 1, params: { ...DEFAULT_ROAD_MUD_PARAMS } });
    const m = make();
    const plain = make();
    for (let i = 0; i < 4000; i++) {
      if (i % 1500 < 30) for (const g of [m, plain]) g.roll(1, 2 + (i % 1500) * 0.5, 3, 0.5, 0);
      plain.smeared = true; // looked at whatever
      const rain = i % 1500 > 400 ? 1 : 0;
      m.update(1 / 20, rain);
      plain.update(1 / 20, rain);
      expect(m.packed).toBe(plain.packed);
      expect(m.dirty).toBe(plain.dirty);
      m.packed = plain.packed = false;
    }
    expect(m.smears).toEqual(plain.smears);
    expect(m.data).toEqual(plain.data);
    expect(m.smears.some((n) => n > 0)).toBe(true);
    for (let i = 0; i < 3000 && m.smeared; i++) m.update(1, 1);
    expect(m.smears.some((n) => n > 0)).toBe(false);
    expect(m.smeared).toBe(false); // washed off: nothing more to look at
  });
});

describe('a piece hidden, moved whole and shown again (#2289)', () => {
  it('is all where it was put, on the frame it is shown, though its own update leaves it be while it is hidden', () => {
    const root = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const arm = new THREE.Group();
      arm.position.set(i, 1, 0);
      arm.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      root.add(arm);
    }
    root.name = 'a piece';
    skipMatricesWhileHidden(root);
    scene.add(root);
    frame();
    for (let i = 0; i < 4; i++) frame(true);
    expect(looked().map((s) => s.root)).toContain(root);
    expect(wrong(root)).toEqual([]);
    root.visible = false;
    frame();
    root.position.set(40, 0, -12);
    root.rotation.y = 0.7;
    for (let i = 0; i < 4; i++) frame();
    root.visible = true;
    frame();
    expect(wrong(root)).toEqual([]);
  });
});

describe('what the ground says under a wheel that has not moved (#2289)', () => {
  it('is what it says each time it is asked, over the whole farm, and is worked out once for one stood still', () => {
    const asked = { mudAt: heights.mudAt, bogAt: heights.bogAt, tarmacAt: fields.tarmacAt, stubbleAt: fields.stubbleAt, stoneAt: fields.stoneAt };
    for (const [name, at] of Object.entries(asked)) {
      const work = vi.fn((x, z) => at(x, z));
      const kept = remembered(work, 64); // so few that spots push each other out
      for (let i = 0; i < 3000; i++) {
        const x = ((i % 170) * 7.313) % 600 - 300;
        const z = ((i % 170) * 11.77) % 700 - 200;
        expect(kept(x, z), `${name} at ${x}, ${z}`).toBe(at(x, z));
        expect(kept(x + 1e-9, z)).toBe(at(x + 1e-9, z)); // the least thing further on is another spot
      }
      work.mockClear();
      for (let step = 0; step < 100; step++) for (let wheel = 0; wheel < 4; wheel++) kept(12.5 + wheel, -40.25);
      expect(work.mock.calls.length, name).toBeLessThanOrEqual(4);
    }
  });
});

describe('what the ground says once the stream has risen (#2289)', () => {
  it('is what is remembered of it, along the whole stream and over the farm, so nothing the rain moves is remembered', () => {
    const lie = rememberedLie(heights, fields);
    const { hill } = heights;
    const spots = [];
    for (let x = hill.pasture.minX; x < hill.pasture.maxX; x += 9) for (let d = -4; d <= 4; d += 0.25) spots.push([x, hill.streamZ(x) + d]);
    for (let i = 0; i < 1500; i++) spots.push([((i * 7.313) % 600) - 300, ((i * 11.77) % 700) - 200]);
    const water = () => spots.map(([x, z]) => heights.puddleAt(x, z));
    hill.setRise(0);
    const low = water();
    for (const [x, z] of spots) for (const at of Object.values(lie)) at(x, z);
    try {
      hill.setRise(0.4);
      expect(water()).not.toEqual(low); // the water has moved, or this shows nothing
      for (const [x, z] of spots) for (const [name, at] of Object.entries(lie)) expect(at(x, z), `${name} at ${x}, ${z}`).toBe((heights[name] ?? fields[name])(x, z));
    } finally {
      hill.setRise(0);
    }
  });
});

describe('a physics step without the soft bodies the farm has none of (#2289)', () => {
  beforeAll(() => RAPIER.init());
  const farm = (wrap) => {
    const w = wrap(new RAPIER.World({ x: 0, y: -9.81, z: 0 }));
    for (let i = 0; i < 60; i++) w.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.5, 2).setTranslation((i % 10) * 4 - 18, -0.5, Math.floor(i / 10) * 4 - 10));
    const bodies = [];
    for (let i = 0; i < 6; i++) {
      const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i * 1.1 - 3, 2 + i, 0).setAngvel({ x: i, y: 1, z: 0 }));
      w.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.3, 0.4), b);
      bodies.push(b);
    }
    w.createImpulseJoint(RAPIER.JointData.spherical({ x: 0.6, y: 0, z: 0 }, { x: -0.6, y: 0, z: 0 }), bodies[0], bodies[1], true);
    return { w, bodies };
  };

  it('puts everything where it was to the bit, as things are added and taken out', () => {
    const [a, b] = [farm((w) => w), farm(withoutSoftBodies)];
    for (let i = 0; i < 400; i++) {
      for (const f of [a, b]) {
        if (i === 100) f.w.removeRigidBody(f.bodies[0]); // with its collider and its joint
        if (i === 150) f.w.removeCollider(f.w.colliders.getAll()[3], true);
        if (i === 200) f.w.createCollider(RAPIER.ColliderDesc.ball(0.4), f.bodies[2]);
        f.w.step();
      }
      for (let k = i >= 100 ? 1 : 0; k < 6; k++) {
        expect(b.bodies[k].translation()).toEqual(a.bodies[k].translation());
        expect(b.bodies[k].rotation()).toEqual(a.bodies[k].rotation());
      }
      expect([b.w.bodies.len(), b.w.colliders.len(), b.w.impulseJoints.len()]).toEqual([a.w.bodies.len(), a.w.colliders.len(), a.w.impulseJoints.len()]);
    }
    expect(b.w.colliders.getAll().map((c) => c.handle).sort()).toEqual(a.w.colliders.getAll().map((c) => c.handle).sort());
  });

  it('goes over none of the farm on a step, and does as Rapier does with a soft body there', () => {
    const { w } = farm(withoutSoftBodies);
    const over = vi.spyOn(w.colliders, 'mapNewColliders');
    w.step();
    expect(over).not.toHaveBeenCalled();
    vi.spyOn(w.softBodies, 'len').mockReturnValue(1);
    w.step();
    expect(over).toHaveBeenCalledTimes(1);
  });
});
