import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { buildVillage } from '../src/world/villageProps.ts';
import { FarDetail } from '../src/world/farDetail.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The street, its approach and the cars parked in it are merged once for good behind the start card (#2276): a call a material however many pieces the
// builders put there. These build the real village, so a new piece that draws by itself, or brings its own copy of a material, fails here.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
function build() {
  const scene = new THREE.Scene();
  const built = buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
  const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS, fullDistance: 0 });
  far.drawShadowsWith({ shadowMap: { render() {} } });
  return { scene, built, far };
}
const settled = (v) => { v.far.mergeAhead({ x: 0, y: 0, z: 0 }, Infinity); return v; };
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
/** What the camera draws of `root`. */
function drawn(root) {
  const out = [];
  root.traverse((m) => { if ((m.isMesh || m.isSprite) && m.layers.isEnabled(0) && shown(m) && m.material.visible !== false) out.push(m); });
  return out;
}
const inCarPark = (o) => { for (let p = o; p; p = p.parent) if (p.name === 'village-parked') return true; return false; };
const triangles = (m) => (m.isMesh ? Math.min(m.geometry.drawRange.count, (m.geometry.index ?? m.geometry.attributes.position).count) / 3 : 0);
const sum = (list) => list.reduce((n, m) => n + triangles(m), 0);
const stills = (scene) => scene.children.filter((o) => o.userData.still === true);
/** What a material looks like, whatever its name: two the same are one material made twice. */
const lookOf = (m) => JSON.stringify(Object.keys(m).filter((k) => !['uuid', 'name', '_listeners', 'version'].includes(k)).sort().map((k) => {
  const v = m[k];
  return [k, v?.isTexture ? v.uuid : v?.isColor ? v.getHexString() : typeof v === 'function' ? String(v) : v];
}));

describe('the still street drawn a call a material (#2276)', () => {
  let v;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    v = settled(build());
  });
  afterAll(() => vi.unstubAllGlobals());

  it('is the village, its approach, its garage and the cars parked in it, all merged behind the start card', () => {
    expect(stills(v.scene).map((o) => o.name).sort()).toEqual(['village', 'villageApproach', 'villageGarage']);
    expect(v.far.settled).toBe(true);
    const garage = v.built.garage.group;
    for (const o of [...stills(v.scene).filter((p) => p !== garage), v.built.cars[0].object.parent]) expect(v.far.merge.counts(o).proxies, o.name).toBeGreaterThan(10);
    // The garage is one building, merged a mesh a material as it is built (`mergeInto`), so what is left to merge is its shadows (#1518).
    const meshes = drawn(garage).filter((m) => m.isMesh);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(meshes.length);
    v.far.merge.shadowPass(true);
    expect(drawn(garage).filter((m) => m.castShadow).length).toBeLessThan(8);
    v.far.merge.shadowPass(false);
  });

  it('draws no two meshes of one material apart, so a new piece in one of its materials costs nothing', () => {
    for (const place of stills(v.scene)) {
      const seen = new Map();
      const twice = [];
      for (const m of drawn(place)) {
        if (!m.isMesh || m.matrixWorld.determinant() < 0) continue; // (one turned inside out can't be merged)
        const key = `${inCarPark(m)}|${m.material.uuid}|${m.receiveShadow}|${m.renderOrder}`;
        if (seen.has(key)) twice.push(`${m.name || m.parent.name} with ${seen.get(key).name || seen.get(key).parent.name}`);
        seen.set(key, m);
      }
      expect(twice, place.name).toEqual([]);
    }
  });

  it('makes no material twice in the street: a second one that looks the same is a call for nothing', () => {
    const looks = new Map();
    for (const place of stills(v.scene)) {
      place.traverse((m) => {
        if (!m.isMesh || m.userData.mergedProxy || m.userData.proxyId || inCarPark(m)) return;
        const look = `${place.name}|${lookOf(m.material)}`;
        if (!looks.has(look)) looks.set(look, new Map());
        looks.get(look).set(m.material.uuid, `${place.name} ${m.parent.name || m.parent.parent?.name} ${m.material.type} ${m.material.color?.getHexString()}`);
      });
    }
    expect([...looks.values()].filter((l) => l.size > 1).map((l) => [...l.values()].join(' and '))).toEqual([]);
  });

  it('draws and casts every triangle it did, and is put back whole by the Tune tab\'s switch', () => {
    const plain = build();
    const casters = (root) => sum(drawn(root).filter((m) => m.isMesh && m.castShadow));
    plain.scene.traverse((o) => { if (['quad'].includes(o.name)) plain.far.dropSmallShadows(o); }); // a car's bolts cast none, merged or not
    for (const place of stills(plain.scene)) {
      const mine = stills(v.scene).find((o) => o.name === place.name);
      expect(sum(drawn(mine)), place.name).toBe(sum(drawn(place)));
      v.far.merge.shadowPass(true);
      const cast = casters(mine);
      v.far.merge.shadowPass(false);
      expect(cast, `${place.name}'s shadows`).toBe(casters(place));
    }
    const again = settled(build());
    again.far.params = { ...again.far.params, mergeStill: 0 };
    again.far.mergeStill({ x: 0, y: 0, z: 0 });
    for (const place of stills(plain.scene)) {
      const back = stills(again.scene).find((o) => o.name === place.name);
      expect(drawn(back).length, place.name).toBe(drawn(place).length);
    }
  });

  it('still lights its windows and lamps at dusk', () => {
    const glowing = () => stills(v.scene).flatMap(drawn).filter((m) => m.material.emissive?.getHex() && m.material.emissiveIntensity > 0);
    v.built.setNight(0);
    expect(glowing()).toHaveLength(0);
    v.built.setNight(1);
    expect(glowing().filter((m) => m.userData.mergedProxy).length).toBeGreaterThan(3);
    v.built.setNight(0);
  });

  it('leaves a piece marked apart to move and draw by itself, and works nothing else out each frame', () => {
    const w = build();
    const village = stills(w.scene).find((o) => o.name === 'village');
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    flag.userData.apart = true;
    village.add(flag);
    settled(w);
    expect(drawn(village)).toContain(flag);
    const other = village.children.find((c) => c !== flag && c.isGroup);
    const worked = vi.spyOn(other, 'updateMatrixWorld');
    flag.position.x = 5;
    w.scene.updateMatrixWorld();
    expect(flag.matrixWorld.elements[12]).toBeCloseTo(5);
    expect(worked).not.toHaveBeenCalled();
  });

  it('is merged again behind the next card after a switch in play, and works out what is put in it once', () => {
    const w = settled(build());
    const village = stills(w.scene).find((o) => o.name === 'village');
    const before = drawn(village).length;
    w.far.update({ x: 0, y: 0, z: 0 }, 1, true); // play begins
    w.far.update({ x: 0, y: 0, z: 0 }, 1, true);
    for (const mergeStill of [0, 1]) {
      w.far.params = { ...w.far.params, mergeStill };
      w.far.mergeStill({ x: 0, y: 0, z: 0 });
    }
    expect(w.far.settled).toBe(false); // nothing is made in play
    expect(drawn(village).length).toBeGreaterThan(before * 2);
    settled(w);
    expect(w.far.settled).toBe(true);
    expect(drawn(village).length).toBe(before);
    const late = new THREE.Group();
    late.position.x = 7;
    village.add(late);
    w.scene.updateMatrixWorld();
    expect(late.matrixWorld.elements[12]).toBeCloseTo(7);
  });
});
