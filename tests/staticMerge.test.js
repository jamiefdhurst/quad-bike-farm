import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { StaticMerge, MERGED_LAYER, fits, mergeByMaterial, mergeCandidate, mergeShadows, shadowMergeable } from '../src/world/staticMerge.ts';
import { FarDetail, MERGED_NAMES, STILL_FIXTURES, BARN_PROP_NAMES } from '../src/world/farDetail.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { sourceFiles } from '../tools/sourceFiles.mjs';

const steel = new THREE.MeshStandardMaterial({ color: 0x888888 });
const paint = new THREE.MeshStandardMaterial({ color: 0xaa2222 });
const box = (material, x, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};
/** A stand-in vehicle: five steel boxes and three painted ones, one of the steel ones on a wheel group that turns. */
function stand() {
  const root = new THREE.Group();
  root.name = 'quad';
  const wheel = new THREE.Group();
  wheel.add(box(steel, 3));
  root.add(wheel, box(steel, 1), box(steel, 2), box(steel, 4), box(steel, 5), box(paint, 6), box(paint, 7), box(paint, 8));
  return { root, wheel };
}
/** What the renderer would draw from `root`: meshes on layer 0 under visible parents. */
const drawn = (root) => {
  const out = [];
  const seen = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  root.updateMatrixWorld(true);
  root.traverse((m) => { if (m.isMesh && seen(m) && m.layers.test(new THREE.Layers())) out.push(m); });
  return out;
};
/** How many vertices a mesh draws: a merged one may be written into arrays bigger than it needs (#1804), and a part blanked out of it draws none (#1824). */
const drawnCount = (m) => {
  const g = m.geometry ?? m; // a mesh or a geometry
  const count = Math.min(g.drawRange.count, (g.index ?? g.attributes.position).count);
  if (!g.index) return count;
  const ix = g.index.array;
  const used = new Set();
  for (let i = 0; i + 2 < count; i += 3) if (ix[i] !== ix[i + 1] || ix[i] !== ix[i + 2]) used.add(ix[i]).add(ix[i + 1]).add(ix[i + 2]);
  return used.size;
};
/** A look the way the game's frames make it: matrices current first, as the renderer leaves them. */
let clock = 0;
const update = (sm, root, fresh = false) => { root.updateMatrixWorld(true); clock += 1; return sm.update(root, clock, fresh); }; // a look is a second after the last
const look = (sm, root, times, fresh = false) => { for (let i = 0; i < times; i++) update(sm, root, fresh); };

describe('merging what stands still (#816)', () => {
  it('draws the meshes that hold still as one mesh a material, after they have held still for a while', () => {
    const { root } = stand();
    const sm = new StaticMerge({ hold: 3 });
    expect(drawn(root)).toHaveLength(8);
    look(sm, root, 3);
    expect(drawn(root)).toHaveLength(8); // not yet: the first look only sees where they are
    look(sm, root, 1);
    const now = drawn(root);
    expect(now).toHaveLength(2);
    expect(now.every((m) => m.userData.mergedProxy)).toBe(true);
    expect(sm.counts(root)).toEqual({ merged: 8, proxies: 2 });
    expect(now.map((m) => drawnCount(m)).sort((a, b) => a - b)).toEqual([72, 120]); // 5 and 3 boxes of 24 vertices
  });

  it('never merges an animal that moves about on her own, even while she holds still or judged from scratch (#1398)', () => {
    const { root, wheel } = stand();
    root.remove(wheel);
    const pig = new THREE.Group();
    pig.userData.creature = true;
    const ear = new THREE.Group();
    ear.add(box(paint, 0, 0.6));
    pig.add(box(paint, 0), ear);
    root.add(pig);
    const sm = new StaticMerge({ hold: 1 });
    look(sm, root, 1, true);
    look(sm, root, 6);
    expect(sm.counts(root).merged).toBe(7); // the pen's seven, none of her
    pig.traverse((m) => { if (m.isMesh) expect(m.layers.mask, 'her part on a layer the camera draws').toBe(1); });
  });

  it('leaves a part marked apart alone: one that shakes less than it looks for, as an idling van\'s body does (#1554)', () => {
    const { root } = stand();
    const body = new THREE.Group();
    body.userData.apart = true;
    body.add(box(paint, 0), box(paint, 0, 0.6));
    root.add(body);
    const sm = new StaticMerge({ hold: 1 });
    look(sm, root, 1, true);
    look(sm, root, 6);
    expect(sm.counts(root).merged).toBe(8); // what stands there, none of the body's
  });

  it('puts the originals on a layer nobody draws and leaves them in the root, found by name and in place', () => {
    const { root } = stand();
    root.children[1].name = 'tank';
    const sm = new StaticMerge({ hold: 1 });
    look(sm, root, 3);
    const tank = root.getObjectByName('tank');
    expect(tank.layers.mask).toBe(1 << MERGED_LAYER);
    expect(tank.visible).toBe(true);
    expect(tank.parent).toBe(root);
  });

  it('keeps the same picture: each proxy covers the same triangles in the same places as its sources', () => {
    const { root } = stand();
    root.position.set(10, 2, -5);
    root.rotation.y = 0.7;
    root.updateMatrixWorld(true);
    const before = new THREE.Box3().setFromObject(root);
    const sm = new StaticMerge({ hold: 1 });
    look(sm, root, 3);
    const proxies = drawn(root);
    const after = new THREE.Box3();
    for (const p of proxies) after.union(new THREE.Box3().setFromObject(p));
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-4);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-4);
    expect(proxies.reduce((n, p) => n + drawnCount(p), 0)).toBe(8 * 24);
  });

  it('leaves out a mesh that moves, and puts it back in when it holds still', () => {
    const { root, wheel } = stand();
    const sm = new StaticMerge({ hold: 2 });
    look(sm, root, 3);
    expect(sm.counts(root).merged).toBe(8);
    wheel.rotation.x += 0.3; // it turns: the next look sees it
    update(sm, root);
    const alone = drawn(root).filter((m) => !m.userData.mergedProxy);
    expect(alone).toHaveLength(1);
    expect(alone[0].parent).toBe(wheel);
    expect(sm.counts(root).merged).toBe(7); // the others stay merged, without it
    look(sm, root, 1);
    expect(sm.counts(root).merged).toBe(7); // it has held still for one look only
    look(sm, root, 4);
    expect(sm.counts(root).merged).toBe(7); // a part that changed while merged waits four times as long of its own (8 s, not 2: #1804)
    look(sm, root, 3);
    expect(sm.counts(root).merged).toBe(8);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);
  });

  it('stays merged when the whole root moves, since its meshes have not moved against it', () => {
    const { root } = stand();
    const sm = new StaticMerge({ hold: 2 });
    look(sm, root, 3);
    root.position.x += 5;
    root.rotation.y += 0.4;
    look(sm, root, 3);
    expect(sm.counts(root).merged).toBe(8);
  });

  it('takes a mesh out when it is hidden, loses its shadow or changes its material or geometry', () => {
    for (const change of [(m) => { m.visible = false; }, (m) => { m.castShadow = false; }, (m) => { m.material = paint; }, (m) => { m.geometry = new THREE.BoxGeometry(1, 1, 1); }]) {
      const { root } = stand();
      const sm = new StaticMerge({ hold: 2 });
      look(sm, root, 3);
      change(root.children[1]);
      update(sm, root);
      expect(root.children[1].layers.mask).not.toBe(1 << MERGED_LAYER);
      expect(drawn(root).filter((m) => m.userData.mergedProxy).length).toBeLessThanOrEqual(2);
    }
  });

  it('takes the whole of a hidden group out', () => {
    const { root, wheel } = stand();
    const sm = new StaticMerge({ hold: 2 });
    look(sm, root, 3);
    wheel.visible = false;
    look(sm, root, 3);
    expect(sm.counts(root).merged).toBe(7);
    expect(drawn(root).reduce((n, m) => n + drawnCount(m), 0)).toBe(7 * 24);
  });

  it('merges at once when it is judged from scratch, and puts everything back on release', () => {
    const { root } = stand();
    const sm = new StaticMerge({ hold: 8 });
    update(sm, root, true);
    expect(sm.counts(root).merged).toBe(8);
    sm.release(root);
    expect(drawn(root)).toHaveLength(8);
    expect(root.children.every((c) => !c.userData.mergedProxy)).toBe(true);
    expect(root.getObjectByProperty('isMesh', true).userData.mergedAway).toBeUndefined();
  });

  it('does not touch a lamp, a skin, an instanced batch, a mesh turned inside out or a lone mesh', () => {
    const root = new THREE.Group();
    const lens = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: 1 }));
    const named = box(steel, 1);
    named.name = 'lens';
    const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, 2);
    const mirrored = box(steel, 2);
    mirrored.scale.x = -1;
    const lone = box(paint, 5);
    root.add(lens, named, instanced, mirrored, lone, box(steel, 3), box(steel, 4));
    root.updateMatrixWorld(true);
    expect([lens, named, instanced].map(mergeCandidate)).toEqual([false, false, false]);
    const sm = new StaticMerge({ hold: 1 });
    look(sm, root, 3);
    expect(sm.counts(root)).toEqual({ merged: 2, proxies: 1 }); // the two plain steel boxes
    expect(lone.layers.mask).toBe(1);
    expect(mirrored.layers.mask).toBe(1);
    // and a lone mesh that stays left over does not make the root merge again on every look
    expect(update(sm, root)).toBe(false);
  });

  it('writes each mesh into the merged one where it stands, with its normals turned and its triangles numbered on', () => {
    const a = box(steel, 0);
    const b = box(steel, 0);
    const turn = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(5, 1, 2);
    const { proxies } = mergeByMaterial([{ mesh: a, matrix: new THREE.Matrix4() }, { mesh: b, matrix: turn }]);
    const geo = proxies[0].geometry;
    const n = a.geometry.attributes.position.count;
    expect(drawnCount(geo)).toBe(2 * n);
    expect(geo.drawRange.count).toBe(2 * a.geometry.index.count);
    expect(Math.max(...geo.index.array.slice(0, geo.drawRange.count))).toBe(2 * n - 1);
    const expected = new THREE.Vector3().fromBufferAttribute(b.geometry.attributes.position, 3).applyMatrix4(turn);
    expect(new THREE.Vector3().fromBufferAttribute(geo.attributes.position, n + 3).distanceTo(expected)).toBeLessThan(1e-5);
    const normal = new THREE.Vector3().fromBufferAttribute(b.geometry.attributes.normal, 3).transformDirection(turn);
    expect(new THREE.Vector3().fromBufferAttribute(geo.attributes.normal, n + 3).distanceTo(normal)).toBeLessThan(1e-5);
    expect(new THREE.Vector3().fromBufferAttribute(geo.attributes.normal, 3).distanceTo(new THREE.Vector3().fromBufferAttribute(a.geometry.attributes.normal, 3))).toBeLessThan(1e-6);
    expect(Array.from(geo.attributes.uv.array.slice(2 * n, 4 * n))).toEqual(Array.from(b.geometry.attributes.uv.array));
  });

  it('merges a part with creases (un-indexed by the wear bake) with the smooth ones of its material (#1041)', () => {
    const a = box(steel, 0);
    const b = box(steel, 1);
    b.geometry = b.geometry.toNonIndexed();
    const c = box(steel, 2);
    const { proxies, merged } = mergeByMaterial([a, b, c].map((mesh) => ({ mesh, matrix: new THREE.Matrix4() })));
    expect(proxies).toHaveLength(1);
    expect(merged).toHaveLength(3);
    const geo = proxies[0].geometry;
    const n = a.geometry.attributes.position.count;
    const nb = b.geometry.attributes.position.count; // 36: a vertex for each corner of each triangle
    expect(drawnCount(geo)).toBe(2 * n + nb);
    expect(geo.drawRange.count).toBe(2 * a.geometry.index.count + nb);
    // b's triangles are numbered in order, after a's vertices: the first corner of its first triangle is its own first vertex
    const first = geo.index.array[a.geometry.index.count];
    expect(first).toBe(n);
    expect(new THREE.Vector3().fromBufferAttribute(geo.attributes.position, first).distanceTo(new THREE.Vector3().fromBufferAttribute(b.geometry.attributes.position, 0))).toBeLessThan(1e-6);
    // and c's after b's
    expect(geo.index.array[a.geometry.index.count + nb]).toBe(n + nb);
  });

  it('does not merge the same material over different attributes', () => {
    const a = box(steel, 0);
    const b = box(steel, 1);
    b.geometry.deleteAttribute('uv');
    const { proxies } = mergeByMaterial([a, b, box(steel, 2)].map((mesh) => ({ mesh, matrix: new THREE.Matrix4() })));
    expect(proxies).toHaveLength(1); // a and the third, with uvs; b is left
    expect(proxies[0].userData.sources).toHaveLength(2);
  });

  it('is switched off with the Tune tab\'s mergeStill, which puts everything back', () => {
    const { root } = stand();
    const scene = new THREE.Scene();
    scene.add(root);
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const at = new THREE.Vector3(100, 0, 100);
    far.update(at, 0, true, true);
    expect(far.merge.counts(root).merged).toBe(8);
    far.params = { ...far.params, mergeStill: 0 };
    far.update(at, 0, true, true);
    expect(far.merge.counts(root).merged).toBe(0);
    expect(drawn(root)).toHaveLength(8);
  });

  it('looks at a vehicle near you every quarter second and one far off every couple of seconds', () => {
    const near = stand().root;
    const far = stand().root;
    far.position.set(100, 0, 0);
    const scene = new THREE.Scene();
    scene.add(near, far);
    scene.updateMatrixWorld(true);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const at = new THREE.Vector3(0, 0, 5);
    fd.update(at, 0, true, true);
    expect(fd.merge.counts(near).merged).toBe(8);
    expect(fd.merge.counts(far).merged).toBe(8);
    for (const r of [near, far]) r.children[1].visible = false; // something changes
    fd.update(at, 0.3); // the next look at the scene
    expect(fd.merge.counts(near).merged).toBe(7);
    expect(fd.merge.counts(far).merged).toBe(8);
    for (let i = 0; i < 10; i++) fd.update(at, 0.3); // three seconds on
    expect(fd.merge.counts(far).merged).toBe(7);
  });

  it('puts a vehicle back as it was the moment it is woken, as when you get on it', () => {
    const { root } = stand();
    const scene = new THREE.Scene();
    scene.add(root);
    scene.updateMatrixWorld(true);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    fd.update(new THREE.Vector3(0, 0, 5), 0, true, true);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);
    fd.wake(root);
    expect(drawn(root)).toHaveLength(8);
    expect(drawn(root).some((m) => m.userData.mergedProxy)).toBe(false);
  });

  it('is not fought over with the specks: a merged-away part is left alone by the leaving-out of small parts', () => {
    const { root } = stand();
    const scene = new THREE.Scene();
    scene.add(root);
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    far.pixelsPerRadian = 700;
    far.update(new THREE.Vector3(100, 0, 0), 0, true, true);
    expect(far.merge.counts(root).merged).toBe(8);
    for (let i = 0; i < 3; i++) far.update(new THREE.Vector3(4000, 0, 0), 0, true, true);
    for (const m of root.children.filter((c) => !c.userData.mergedProxy)) expect(m.layers.mask === (1 << MERGED_LAYER) || m.children.length > 0).toBe(true);
  });

  it('names the vehicles, the barn and the farm animals', () => {
    expect(MERGED_NAMES).toEqual(expect.arrayContaining(['quad', 'trailer', 'barn', 'farmAnimals']));
  });

  it('names the barn\'s and the yard\'s fixtures, each one a group the game builds, and nothing you carry (#1041)', () => {
    expect(MERGED_NAMES).toEqual(expect.arrayContaining(STILL_FIXTURES));
    expect(STILL_FIXTURES).toEqual(expect.arrayContaining(BARN_PROP_NAMES));
    for (const carried of ['jerryCan', 'notebook', 'toolbox']) expect(STILL_FIXTURES).not.toContain(carried);
    const source = sourceFiles('src').map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const name of STILL_FIXTURES) expect(source, name).toMatch(new RegExp(`name\\s*[=:]\\s*'${name}'`));
  });
});

/** A stand-in for the renderer's shadow pass: what it would draw, from the meshes that cast under visible parents, on layer 0. */
const shadowCasters = (root) => {
  const out = [];
  const seen = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  root.traverse((m) => { if (m.isMesh && m.castShadow && seen(m) && m.layers.test(new THREE.Layers())) out.push(m); });
  return out;
};

describe('the still things\' shadows as one mesh (#1041)', () => {
  it('draws a merged root\'s shadows in one call, and the camera never sees it', () => {
    const { root } = stand();
    const lone = box(new THREE.MeshStandardMaterial({ color: 0x334455 }), 9); // a part with a material of its own: drawn alone, but its shadow goes in
    root.add(lone);
    const sm = new StaticMerge({ hold: 1, shadows: true });
    look(sm, root, 3);
    expect(sm.counts(root)).toEqual({ merged: 8, proxies: 2, shadowProxies: 1, shadowLone: 1 });
    // the camera: the two merged meshes and the lone part, none of them casting but the lone one, and no shadow mesh
    expect(drawn(root)).toHaveLength(3);
    expect(drawn(root).filter((m) => m.castShadow)).toEqual([lone]);
    expect(drawn(root).some((m) => m.userData.shadowProxy)).toBe(false);
    // the sun's pass: the one shadow mesh, the lone part's own shadow held back
    sm.shadowPass(true);
    const casting = shadowCasters(root);
    expect(casting).toHaveLength(1);
    expect(casting[0].userData.shadowProxy).toBe(true);
    expect(Object.keys(casting[0].geometry.attributes)).toEqual(['position']);
    expect(drawnCount(casting[0])).toBe(9 * 24);
    sm.shadowPass(false);
    expect(lone.castShadow).toBe(true);
    expect(shadowCasters(root).filter((m) => m.userData.shadowProxy)).toHaveLength(0);
  });

  it('covers the same places as the casters it stands in for', () => {
    const { root } = stand();
    root.position.set(10, 2, -5);
    root.rotation.y = 0.7;
    root.updateMatrixWorld(true);
    const before = new THREE.Box3().setFromObject(root);
    const sm = new StaticMerge({ hold: 1, shadows: true });
    look(sm, root, 3);
    sm.shadowPass(true);
    const after = new THREE.Box3().setFromObject(shadowCasters(root)[0]);
    sm.shadowPass(false);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-4);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-4);
  });

  it('leaves a cut-out, a displaced surface or one turned the other way to its own shadow, or a shadow of its own way round', () => {
    const cutOut = new THREE.MeshStandardMaterial({ alphaTest: 0.5 });
    const both = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
    expect(shadowMergeable(box(cutOut, 0))).toBe(false);
    expect(shadowMergeable(box(new THREE.MeshStandardMaterial({ displacementMap: new THREE.Texture() }), 0))).toBe(false);
    const own = box(steel, 0);
    own.customDepthMaterial = new THREE.MeshDepthMaterial();
    expect(shadowMergeable(own)).toBe(false);
    const quiet = box(steel, 0);
    quiet.castShadow = false;
    expect(shadowMergeable(quiet)).toBe(false);
    const list = [box(steel, 0), box(paint, 1), box(both, 2), box(both, 3)].map((mesh) => ({ mesh, matrix: new THREE.Matrix4() }));
    const { proxies, casters } = mergeShadows(list);
    expect(proxies).toHaveLength(2); // the front-faced pair and the two-sided pair
    expect(casters.size).toBe(4);
    expect(proxies.map((p) => p.material.side).sort()).toEqual([THREE.FrontSide, THREE.DoubleSide].sort());
    // and in a root, the cut-out ones keep their own merged mesh casting
    const root = new THREE.Group();
    root.add(box(steel, 0), box(steel, 1), box(cutOut, 2), box(cutOut, 3));
    const sm = new StaticMerge({ hold: 1, shadows: true });
    look(sm, root, 3);
    const casting = drawn(root).filter((m) => m.castShadow);
    expect(casting).toHaveLength(1);
    expect(casting[0].material).toBe(cutOut);
  });

  it('puts every shadow back when the root is taken apart', () => {
    const { root, wheel } = stand();
    const sm = new StaticMerge({ hold: 1, shadows: true });
    look(sm, root, 3);
    wheel.rotation.x += 0.3;
    update(sm, root); // the wheel's box drops out: it casts its own shadow and the shadow mesh is made again without it
    sm.shadowPass(true);
    const casting = shadowCasters(root);
    sm.shadowPass(false);
    expect(casting).toHaveLength(2);
    expect(drawnCount(casting.filter((m) => m.userData.shadowProxy)[0])).toBe(7 * 24);
    sm.release(root);
    expect(shadowCasters(root)).toHaveLength(8);
    expect(root.children.some((c) => c.userData.mergedProxy)).toBe(false);
  });

  it('leaves a hidden root as it is, so it is still merged when it comes back into view', () => {
    const { root } = stand();
    const sm = new StaticMerge({ hold: 1, shadows: true });
    look(sm, root, 3);
    root.visible = false;
    expect(update(sm, root)).toBe(false);
    expect(sm.counts(root).merged).toBe(8);
    root.visible = true;
    expect(update(sm, root)).toBe(false);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);
  });

  it('is drawn only inside the renderer\'s shadow pass once FarDetail wraps it, and mergeShadows 0 gives each mesh its shadow back', () => {
    const { root } = stand();
    const scene = new THREE.Scene();
    scene.add(root);
    const seen = [];
    const renderer = { shadowMap: { render() { seen.push(shadowCasters(root).map((m) => !!m.userData.shadowProxy)); } } };
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    far.drawShadowsWith(renderer);
    const at = new THREE.Vector3(0, 0, 5); // near: a vehicle past `shadowDistance` casts nothing at all
    far.update(at, 0, true, true);
    renderer.shadowMap.render();
    expect(seen[0]).toEqual([true]);
    expect(shadowCasters(root)).toHaveLength(0); // outside the pass the merged meshes cast nothing and the shadow mesh is hidden
    far.params = { ...far.params, mergeShadows: 0 };
    far.update(at, 0, true, true);
    expect(far.merge.counts(root)).toEqual({ merged: 8, proxies: 2 });
    expect(shadowCasters(root)).toHaveLength(2); // the two merged meshes cast their own again
    renderer.shadowMap.render();
    expect(seen[1]).toEqual([false, false]);
  });

  it('casts as before without a renderer to wrap (the merge alone, #816)', () => {
    const { root } = stand();
    const scene = new THREE.Scene();
    scene.add(root);
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    far.drawShadowsWith({}); // a stand-in renderer with no shadow map
    far.update(new THREE.Vector3(0, 0, 5), 0, true, true);
    expect(shadowCasters(root)).toHaveLength(2);
  });
});

describe('a merge built a few milliseconds a frame (#1819)', () => {
  /** A root of twelve steel boxes and six painted ones. */
  const many = () => {
    const root = new THREE.Group();
    root.name = 'quad';
    for (let i = 0; i < 18; i++) root.add(box(i < 12 ? steel : paint, i, 0, i % 3));
    root.updateMatrixWorld(true);
    return root;
  };
  /** What a root's merged meshes are: each one's vertex count and positions, by material. */
  const proxiesOf = (root) => root.children.filter((c) => c.userData.mergedProxy).map((p) => ({ material: p.material.uuid, shadow: !!p.userData.shadowProxy,
    positions: [...p.geometry.attributes.position.array.slice(0, drawnCount(p) * 3)] })).sort((a, b) => `${a.material}${a.shadow}`.localeCompare(`${b.material}${b.shadow}`));

  it('stops inside a 4 ms budget with the originals drawn, carries on the next frame and ends with the same meshes as a merge done at once', () => {
    let ms = 0;
    const sm = new StaticMerge({ hold: 1, shadows: true, clock: () => ++ms }); // each mesh merged costs a millisecond on this clock
    const root = many();
    sm.update(root, 0, false, ms + 4);
    let deadline = ms + 4;
    expect(sm.update(root, 2, false, deadline)).toBe(true);
    expect(ms).toBe(deadline); // the clock read last at the deadline: nothing merged after it
    expect(sm.building).toBe(true);
    expect(drawn(root)).toHaveLength(18); // the originals, until it is whole
    let frames = 1;
    for (; frames < 50; frames++) {
      deadline = ms + 4;
      const done = sm.carryOn(deadline);
      expect(ms).toBeLessThanOrEqual(deadline);
      if (done) break;
      expect(drawn(root)).toHaveLength(18);
    }
    expect(frames).toBeGreaterThan(2);
    expect(sm.building).toBe(false);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);

    const once = many();
    const at = new StaticMerge({ hold: 1, shadows: true });
    at.update(once, 0);
    expect(at.update(once, 2)).toBe(true);
    expect(sm.counts(root)).toEqual(at.counts(once));
    expect(proxiesOf(root)).toEqual(proxiesOf(once));
  });

  it('draws a changed part at once, the rest of the merge left drawn and nothing built (#1824)', () => {
    let ms = 0;
    const sm = new StaticMerge({ hold: 1, clock: () => ++ms });
    const root = many();
    sm.update(root, 0);
    sm.update(root, 2);
    expect(drawn(root)).toHaveLength(2);
    root.children[0].position.x += 1; // one steel box moves
    root.updateMatrixWorld(true);
    sm.update(root, 3, false, ms + 2);
    expect(drawn(root)).toHaveLength(3); // the two merges, the box blanked out of its own, and the box that moved (until #1824 all 18 while the merge was built again)
    expect(sm.building).toBe(false);
    root.children[0].position.x -= 1;
    root.updateMatrixWorld(true);
    sm.update(root, 3.5, false, ms + 2);
    while (!sm.carryOn(ms + 2));
    expect(drawn(root)).toHaveLength(3); // the two merges and the box that moved, until it has held still again
  });

  it('does not draw a part as it was when the wear bake gives it a new geometry while its merge is built', () => {
    let ms = 0;
    const sm = new StaticMerge({ hold: 1, shadows: true, clock: () => ++ms });
    const root = many();
    sm.update(root, 0);
    sm.update(root, 2, false, ms + 2);
    expect(sm.building).toBe(true);
    const baked = root.children[17]; // the last painted box, not yet read
    baked.geometry = baked.geometry.toNonIndexed(); // as the bake un-indexes a part with creases: 36 vertices for 24
    expect(() => { while (!sm.carryOn(ms + 2)); }).not.toThrow();
    expect(sm.building).toBe(false);
    expect(drawn(root)).toHaveLength(18); // not put in: it would have drawn the box as it was
    root.updateMatrixWorld(true);
    sm.update(root, 3);
    sm.update(root, 5);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);
    const painted = drawn(root).find((m) => m.material === paint);
    expect(drawnCount(painted)).toBe(5 * 24 + 36);
  });

  it('merges what stands at the spawn behind the start card, and play\'s first look keeps it', () => {
    const root = many();
    const scene = new THREE.Scene();
    scene.add(root);
    scene.updateMatrixWorld(true);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const at = new THREE.Vector3(0, 0, 5);
    fd.update(at, 0.1); // the game's first frame, before the card shows
    expect(drawn(root)).toHaveLength(18);
    let frames = 0;
    while (!fd.mergeAhead(at, 0) && frames < 100) frames++; // no time at all a frame: a mesh each
    expect(frames).toBeGreaterThan(1);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);
    const proxies = drawn(root);
    for (let i = 0; i < 4; i++) fd.update(at, 0.3); // the first second of play
    expect(drawn(root)).toEqual(proxies);
    expect(fd.mergeAhead(at, 0)).toBe(true);
  });

  it('never merges what moves at a pause later in play, when the card was clicked before the wear was baked', () => {
    const root = many();
    const scene = new THREE.Scene();
    scene.add(root);
    scene.updateMatrixWorld(true);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const at = new THREE.Vector3(0, 0, 5);
    fd.update(at, 0.1); // the game's first frame
    for (let i = 0; i < 20; i++) { // play, every part turning
      for (const c of root.children) c.rotation.y += 0.3;
      root.updateMatrixWorld(true);
      fd.update(at, 0.1);
    }
    expect(fd.mergeAhead(at, 50)).toBe(true); // the first call, at a pause: does nothing
    expect(drawn(root).some((m) => m.userData.mergedProxy)).toBe(false);
  });

  it('stops merging behind the card once play has begun, leaving the rest to the frame\'s budget', () => {
    const root = many();
    const scene = new THREE.Scene();
    scene.add(root);
    scene.updateMatrixWorld(true);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const at = new THREE.Vector3(0, 0, 5);
    fd.update(at, 0.1); // the game's first frame
    expect(fd.mergeAhead(at, 0)).toBe(false);
    fd.update(at, 0.01); // the click
    expect(fd.mergeAhead(at, 0)).toBe(true); // does nothing now
    for (let i = 0; i < 5 && fd.merge.building; i++) fd.update(at, 0.01); // carried on between looks
    expect(fd.merge.building).toBe(false);
    expect(drawn(root).every((m) => m.userData.mergedProxy)).toBe(true);
  });
});

describe('a merge again written into the geometry it had (#1804)', () => {
  /** A root of twelve steel boxes and six painted ones, the first steel box on a group of its own that can move. */
  const many = () => {
    const root = new THREE.Group();
    root.name = 'quad';
    const arm = new THREE.Group();
    root.add(arm);
    for (let i = 0; i < 18; i++) (i === 0 ? arm : root).add(box(i < 12 ? steel : paint, i, 0, i % 3));
    root.updateMatrixWorld(true);
    return { root, arm };
  };
  const proxies = (root) => root.children.filter((c) => c.userData.mergedProxy);
  /** The vertices a merged mesh draws: its draw range, not its arrays, which may be bigger. */
  const drawnVertices = (p) => (p.geometry.index ? new Set([...p.geometry.index.array.slice(0, p.geometry.drawRange.count)]).size : Math.min(p.geometry.drawRange.count, p.geometry.attributes.position.count));
  /** Counts the geometries three makes while `f` runs. */
  const made = (f) => {
    let n = 0;
    Object.defineProperty(Object.prototype, 'isBufferGeometry', { configurable: true, get: () => undefined, set(v) { Object.defineProperty(this, 'isBufferGeometry', { value: v, writable: true, configurable: true }); n++; } });
    try { f(); } finally { delete Object.prototype.isBufferGeometry; }
    return n;
  };

  it('blanks a part that moved out of the geometry it drew, and writes it back into the same geometry once it holds still', () => {
    const { root, arm } = many();
    const sm = new StaticMerge({ hold: 1, shadows: true });
    sm.update(root, 0);
    sm.update(root, 2);
    const before = new Map(proxies(root).map((p) => [p.userData.shadowProxy ? 'shadow' : p.material, p.geometry]));
    expect(before.size).toBe(3); // steel, paint, and their shadows as one
    arm.position.y += 1;
    root.updateMatrixWorld(true);
    let n = made(() => sm.update(root, 3));
    expect(n).toBe(0);
    const steelProxy = proxies(root).find((p) => p.material === steel);
    expect(steelProxy.geometry).toBe(before.get(steel)); // the same geometry, the arm's box blanked out of it (#1824)
    expect(drawnCount(steelProxy)).toBe(11 * 24);
    expect(sm.building).toBe(false);
    n = made(() => { sm.update(root, 5); sm.update(root, 9); }); // the arm held still again: merged back in, into the same geometry
    expect(steelProxy.geometry.attributes.position.updateRanges.at(-1)).toEqual({ start: 0, count: 12 * 24 * 3 });
    // the bounds are those of what is drawn, not of the stale end of the arrays
    const want = new THREE.Box3();
    for (const c of root.children.filter((c) => c.isMesh && c.material === steel)) want.union(new THREE.Box3().setFromObject(c));
    for (const c of root.children[0].children) want.union(new THREE.Box3().setFromObject(c)); // the arm's box
    expect(steelProxy.geometry.boundingBox.min.distanceTo(want.min)).toBeLessThan(1e-4);
    expect(steelProxy.geometry.boundingBox.max.distanceTo(want.max)).toBeLessThan(1e-4);
    expect(n).toBe(0);
    expect(sm.counts(root).merged).toBe(18);
    expect(drawnVertices(proxies(root).find((p) => p.material === steel))).toBe(12 * 24);
  });

  it('makes a new geometry only when the merge has grown past every spare, and keeps the one it outgrew', () => {
    const { root } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.update(root, 0);
    sm.update(root, 2);
    for (let i = 0; i < 10; i++) root.add(box(steel, 30 + i));
    root.updateMatrixWorld(true);
    sm.update(root, 3);
    expect(made(() => sm.update(root, 5))).toBe(1); // 22 steel boxes, 528 vertices, fit nothing kept, so one of 1,024 is made
    expect(drawnVertices(proxies(root).find((p) => p.material === steel))).toBe(22 * 24);
    expect(sm.spares().geometries).toBe(1); // the twelve's (512 vertices), for the next merge of that size or smaller
  });

  it('keeps a vehicle\'s merged geometries when you get on it, and its merge once parked is written into them', () => {
    const { root } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.update(root, 0);
    sm.update(root, 2);
    const had = new Set(proxies(root).map((p) => p.geometry));
    sm.release(root, true);
    expect(drawn(root)).toHaveLength(18);
    expect(made(() => { sm.update(root, 3); sm.update(root, 5); })).toBe(0);
    expect(proxies(root).every((p) => had.has(p.geometry))).toBe(true);
    sm.release(root); // switched off: everything let go
    expect(sm.roots.has(root)).toBe(false);
  });

  it('gives back the spare it was writing into when a merge is dropped half built', () => {
    let ms = 0;
    const sm = new StaticMerge({ hold: 1, clock: () => ++ms });
    const { root } = many();
    sm.update(root, 0);
    sm.update(root, 2);
    sm.release(root, true); // got on and parked again: its two geometries are spares
    sm.update(root, 3);
    sm.update(root, 5, false, ms + 2); // begun, into the spares
    expect(sm.building).toBe(true);
    sm.release(root, true);
    expect(sm.spares().geometries).toBe(2);
    expect(made(() => { sm.update(root, 4); sm.update(root, 6); })).toBe(0);
  });

  it('fits a merge only into a geometry with the same attributes, big enough, indexed the same way', () => {
    const g = new THREE.BoxGeometry(1, 1, 1); // 24 vertices, 36 indices, uint16
    const names = Object.keys(g.attributes);
    expect(fits(g, names, 24, 36)).toBe(true);
    expect(fits(g, names, 25, 36)).toBe(false);
    expect(fits(g, names, 24, 37)).toBe(false);
    expect(fits(g, names, 24, null)).toBe(false);
    expect(fits(g, ['position'], 24, 36)).toBe(false);
    expect(fits(g.toNonIndexed(), names, 36, null)).toBe(true);
    expect(fits(null, names, 1, null)).toBe(false);
  });

  it('makes the shadow meshes\' plain materials when it loads, not in play', () => {
    let n = 0;
    const sm = new StaticMerge({ hold: 1, shadows: true });
    const { root } = many();
    const flag = 'isMaterial';
    Object.defineProperty(Object.prototype, flag, { configurable: true, get: () => undefined, set(v) { Object.defineProperty(this, flag, { value: v, writable: true, configurable: true }); n++; } });
    try {
      sm.update(root, 0);
      sm.update(root, 2);
    } finally { delete Object.prototype[flag]; }
    expect(proxies(root).some((p) => p.userData.shadowProxy)).toBe(true);
    expect(n).toBe(0);
  });

  it('leaves a part that keeps changing out of the merge, and merges the rest again only a few times in a minute', () => {
    const { root, arm } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.update(root, 0);
    sm.update(root, 2);
    let installs = 0;
    const install = sm.install.bind(sm);
    sm.install = (...a) => (installs++, install(...a));
    for (let t = 3; t < 60; t++) {
      if (t % 5 === 0) arm.position.y = arm.position.y ? 0 : 0.5; // a door the girls open and shut every five seconds
      root.updateMatrixWorld(true);
      sm.update(root, t);
    }
    expect(installs).toBe(1); // blanked out of the merge each time it moves (#1824), and merged back in once after 4 s: without the longer wait, twice for every time the door moved
    expect(sm.counts(root).merged).toBe(17);
  });

  it('gives a root driven off its merged geometries to the next to arrive', () => {
    const scene = new THREE.Scene();
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS, mergeStill: 1 });
    const a = many().root;
    scene.add(a);
    far.update(new THREE.Vector3(), 0.3, true, true); // merged as behind the start card
    const had = new Set(proxies(a).map((p) => p.geometry));
    expect(had.size).toBe(2);
    scene.remove(a); // a visitor drives off
    const b = many().root;
    scene.add(b);
    const n = made(() => { for (let i = 0; i < 12; i++) far.update(new THREE.Vector3(), 0.3, true); }); // in play, 3.6 s
    expect(n).toBe(0);
    expect(proxies(b).every((p) => had.has(p.geometry))).toBe(true);
  });

  it('merges a hidden root behind the start card, so its first merge is not made when you come near it', () => {
    const { root } = many();
    root.visible = false; // a barn fixture beyond its distance
    const sm = new StaticMerge({ hold: 1 });
    expect(sm.update(root, 0)).toBe(false); // in play a hidden root is left alone
    sm.update(root, 0, true);
    expect(sm.counts(root).merged).toBe(18);
    root.visible = true;
    expect(made(() => { sm.update(root, 1); sm.update(root, 3); })).toBe(0);
    expect(sm.counts(root).merged).toBe(18);
  });

  it('in play leaves a group with no spare to write into unmerged, and merges it once a card has made one', () => {
    const { root } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.makeNew = false; // play has begun
    sm.update(root, 0);
    expect(made(() => sm.update(root, 2))).toBe(0);
    expect(sm.counts(root)).toEqual({ merged: 0, proxies: 0 }); // drawn as it is
    expect(made(() => sm.update(root, 3))).toBe(0); // and not tried again each look
    expect(sm.wanted.size).toBe(2);
    expect(sm.topUp()).toBe(true); // behind a card
    expect(sm.spares().geometries).toBe(16); // eight of each size it went without
    expect(made(() => sm.update(root, 4))).toBe(0);
    expect(sm.counts(root)).toEqual({ merged: 18, proxies: 2 });
  });

  it('makes spares of each size behind the start card, for play to write into', () => {
    const proxiesOf = (root) => root.children.filter((c) => c.userData.mergedProxy).map((p) => p.geometry);
    const { root } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.update(root, 0, true); // merged ahead
    expect(sm.topUp()).toBe(true);
    expect(sm.spares()).toMatchObject({ geometries: 16, vertices: 8 * 512 + 8 * 256, waiting: 0 }); // 12 steel boxes in 512 vertices, 6 painted ones in 256: eight of each, as small
    sm.stash(proxiesOf(root)[0]);
    expect(sm.spares().geometries).toBe(16); // no more than eight of a size are kept
  });

  it('makes a spare each time it is asked, however late, so a slow machine gets through them (#1950)', () => {
    const { root } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.update(root, 0, true);
    sm.clock = () => 100; // the look before it has taken the whole of every frame's share
    let frames = 0;
    while (!sm.topUp(50) && frames < 100) frames++;
    expect(frames).toBe(15); // the sixteenth call makes the last
    expect(sm.spares().geometries).toBe(16);
  });

  it('in play merges a root that went without again once a spare for each group it missed has come back to the pool', () => {
    const sm = new StaticMerge({ hold: 1 });
    const a = many().root;
    sm.update(a, 0, true); // merged ahead: a has the spares it fits
    sm.makeNew = false;
    const b = many().root;
    sm.update(b, 0);
    sm.update(b, 2);
    expect(sm.counts(b).merged).toBe(0); // nothing spare for it
    sm.update(b, 3);
    expect(sm.counts(b).merged).toBe(0); // not tried again: still nothing for it
    sm.release(a, true); // a taken apart: its two come back to the pool
    expect(made(() => sm.update(b, 4))).toBe(0);
    expect(sm.counts(b)).toEqual({ merged: 18, proxies: 2 });
  });

  it('merges a group that went without in play when it is judged from scratch, so the frame budget\'s count does not depend on the pool', () => {
    const { root } = many();
    const sm = new StaticMerge({ hold: 1 });
    sm.makeNew = false;
    sm.update(root, 0);
    sm.update(root, 2);
    expect(sm.counts(root).merged).toBe(0);
    sm.update(root, 3, true);
    expect(sm.counts(root)).toEqual({ merged: 18, proxies: 2 });
    expect(sm.spares().waiting).toBe(0);
  });
});

describe('a part that changes blanked out of its merge (#1824)', () => {
  /** Eighteen boxes, twelve steel and six painted, each on its own group like a car's wheels and levers. */
  const parked = () => {
    const root = new THREE.Group();
    root.name = 'quad';
    const parts = [];
    for (let i = 0; i < 18; i++) {
      const part = new THREE.Group();
      part.add(box(i < 12 ? steel : paint, i, 0, i % 3));
      root.add(part);
      parts.push(part);
    }
    root.updateMatrixWorld(true);
    return { root, parts };
  };
  const proxies = (root) => root.children.filter((c) => c.userData.mergedProxy);
  const counting = (sm) => {
    const n = { installs: 0 };
    const install = sm.install.bind(sm);
    sm.install = (...a) => (n.installs++, install(...a));
    return n;
  };

  it('draws a changed part as itself and the rest of the merge as it was, sending only that part\'s indices, with its own shadow', () => {
    const { root, parts } = parked();
    const sm = new StaticMerge({ hold: 1, shadows: true });
    sm.update(root, 0);
    sm.update(root, 2);
    const had = proxies(root).map((p) => p.geometry);
    const n = counting(sm);
    parts[0].rotation.x += 0.01; // a wheel settles
    root.updateMatrixWorld(true);
    sm.update(root, 3);
    expect(n.installs).toBe(0);
    expect(sm.building).toBe(false);
    expect(proxies(root).map((p) => p.geometry)).toEqual(had); // nothing built
    const alone = drawn(root).filter((m) => !m.userData.mergedProxy);
    expect(alone).toEqual([parts[0].children[0]]);
    const steelProxy = proxies(root).find((p) => p.material === steel);
    expect(drawnCount(steelProxy)).toBe(11 * 24);
    expect(steelProxy.geometry.index.updateRanges.at(-1)).toEqual({ start: 0, count: 36 }); // the first box's 36 indices and no more, after the merge's own
    sm.shadowPass(true);
    const casting = shadowCasters(root);
    const shadow = casting.filter((m) => m.userData.shadowProxy);
    sm.shadowPass(false);
    expect(casting).toContain(parts[0].children[0]);
    expect(shadow.reduce((v, m) => v + drawnCount(m), 0)).toBe(17 * 24);
  });

  it('takes away a merged mesh once every part of it is blanked out, its geometry a spare again', () => {
    const root = new THREE.Group();
    root.name = 'quad';
    const rubber = new THREE.MeshStandardMaterial();
    const wheels = [0, 1, 2, 3].map((i) => {
      const w = new THREE.Group();
      w.add(box(rubber, i * 2, 0, 5));
      root.add(w);
      return w;
    });
    for (let i = 0; i < 4; i++) root.add(box(paint, i * 2));
    root.updateMatrixWorld(true);
    const sm = new StaticMerge({ hold: 1, shadows: true });
    sm.update(root, 0);
    sm.update(root, 2);
    expect(sm.counts(root).proxies).toBe(2);
    for (const w of wheels) w.rotation.x += 0.01; // all four tyres turn as the car settles
    root.updateMatrixWorld(true);
    sm.update(root, 3);
    expect(proxies(root).filter((p) => !p.userData.shadowProxy).map((p) => p.material)).toEqual([paint]);
    expect(sm.spares().geometries).toBe(1); // the tyres' merge, for the next merge that fits
    sm.shadowPass(true);
    const casting = shadowCasters(root);
    sm.shadowPass(false);
    for (const w of wheels) expect(casting).toContain(w.children[0]);
  });

  it('gives a lone part blanked out of the shadow mesh its own shadow back', () => {
    const { root, parts } = parked();
    const handle = box(new THREE.MeshStandardMaterial(), 40); // a material of its own, so drawn alone, its shadow in the shadow mesh
    const handleGroup = new THREE.Group();
    handleGroup.add(handle);
    root.add(handleGroup);
    root.updateMatrixWorld(true);
    const sm = new StaticMerge({ hold: 1, shadows: true });
    sm.update(root, 0);
    sm.update(root, 2);
    sm.shadowPass(true);
    expect(shadowCasters(root)).not.toContain(handle); // drawn by the shadow mesh
    sm.shadowPass(false);
    handleGroup.rotation.y += 0.2; // the handle turns
    root.updateMatrixWorld(true);
    sm.update(root, 3);
    sm.shadowPass(true);
    expect(shadowCasters(root)).toContain(handle);
    sm.shadowPass(false);
    expect(parts.length).toBe(18);
  });

  it('judged from scratch merges a restless part in too, so the frame budget\'s count does not depend on when the parts settled (#1928)', () => {
    const settle = (moves) => {
      const { root, parts } = parked();
      const sm = new StaticMerge({ hold: 1 });
      sm.update(root, 0);
      sm.update(root, 2); // merged
      for (const [t, i] of moves) { // a wheel settling on its spring after the merge: blanked out, and waits longer of its own to come back
        parts[i].rotation.x += 0.01;
        root.updateMatrixWorld(true);
        sm.update(root, t);
      }
      sm.update(root, 3.5, true); // the count's look
      return { counts: sm.counts(root), drawn: drawn(root).length };
    };
    const still = settle([]);
    expect(still).toEqual({ counts: { merged: 18, proxies: 2 }, drawn: 2 });
    expect(settle([[2.5, 0]])).toEqual(still);
    expect(settle([[2.5, 0], [3, 1]])).toEqual(still); // the second's own wait (8 s) is longer than the root's: on a slower run it was drawn on its own
  });

  it('in play merges a root again at most once in its hold, however soon a part held still again', () => {
    const { root, parts } = parked();
    const sm = new StaticMerge({ hold: 1 });
    sm.update(root, 0);
    sm.update(root, 2); // merged, and not again before 2 + its hold
    const n = counting(sm);
    parts[0].rotation.x += 0.01;
    root.updateMatrixWorld(true);
    sm.update(root, 2.5); // blanked out; the root's hold is now 2
    sm.roots.get(root).restless = new WeakMap(); // as if it had never changed before, so it may come back after the root's hold alone
    sm.roots.get(root).settled = 6; // as a merge at 4 with a hold of 2 would leave it (a spare coming back is the gate's usual case, #1804)
    for (const t of [4.6, 5, 5.5]) sm.update(root, t);
    expect(n.installs).toBe(0); // held still long enough at 4.5, but not merged in before 6
    sm.update(root, 6);
    expect(n.installs).toBe(1);
    expect(sm.counts(root).merged).toBe(18);
  });

  it('merges a parked car whose parts settle one at a time no more than once in 10 s', () => {
    const { root, parts } = parked();
    const mirrored = box(steel, 40);
    mirrored.scale.x = -1; // a door mirrored from the other side: wanted, but left out of the merge by it (`e.left`), as the cars' doors were
    root.add(mirrored);
    root.updateMatrixWorld(true);
    const sm = new StaticMerge(); // the game's 2 s hold
    sm.update(root, 0, true); // merged behind the start card
    const n = counting(sm);
    for (let t = 0.25; t <= 12; t += 0.25) {
      // a wheel, then the bars, the key and the brake lever, each moving once, as the cars by the spawn did five times in 12 s before
      if ([0.5, 1.5, 3, 5, 7, 9.5].includes(t)) parts[[0.5, 1.5, 3, 5, 7, 9.5].indexOf(t)].rotation.x += 0.01;
      root.updateMatrixWorld(true);
      sm.update(root, t);
      while (!sm.carryOn());
    }
    expect(n.installs).toBe(0); // each part blanked out as it moves, and none of them still for long enough yet to be merged back in
    expect(drawn(root).filter((m) => !m.userData.mergedProxy).length).toBeLessThanOrEqual(7); // the parts that moved, drawn as themselves, and the mirrored door
  });
});

describe('a vehicle taken out of the merge whole at any touch (#1402)', () => {
  /** A parked stand-in quad: a sprung body that shakes with its bars on it, and parts on the root itself (eight boxes, two materials). */
  function quad() {
    const root = new THREE.Group();
    root.name = 'quad';
    const body = new THREE.Group();
    const bars = new THREE.Group();
    bars.add(box(steel, 0, 2), box(steel, 1, 2));
    body.add(box(paint, 0, 1), box(paint, 1, 1), box(steel, 2, 1), bars);
    root.add(body, box(steel, 3), box(steel, 4), box(paint, 5));
    root.updateMatrixWorld(true);
    return { root, body, bars };
  }
  /** The parts a merged copy draws: frozen where they were merged, however the vehicle shakes. */
  const inCopy = (root) => drawn(root).filter((p) => p.userData.mergedProxy).flatMap((p) => p.userData.sources.filter((m) => p.geometry.userData.spans?.get(m)));
  /** The parts drawn as themselves. */
  const alone = (root) => drawn(root).filter((m) => !m.userData.mergedProxy);
  /** A frame of the engine turning: the body heaves by under `EPS` (1 mm) and the bars by over it (1 cm), back and forth. */
  const shake = ({ root, body, bars }, i) => {
    body.position.y = i % 2 ? 0.001 : -0.001;
    bars.position.x = i % 2 ? 0.01 : 0;
    root.updateMatrixWorld(true);
  };
  const frame = (sm, root, t) => {
    sm.update(root, t);
    while (!sm.carryOn());
  };

  it('takes the whole of it out the moment it is cranked or mounted, and never draws a part both alone and in the merged copy', () => {
    const q = quad();
    const { root } = q;
    const sm = new StaticMerge(); // the game's 2 s hold
    sm.update(root, 0, true); // merged behind the start card
    expect(sm.counts(root)).toEqual({ merged: 8, proxies: 2 });
    let i = 0;
    for (let t = 1; t <= 3; t += 0.25) {
      sm.touch(root, t); // the starter turning, then the engine running
      expect(inCopy(root)).toEqual([]); // the moment it is touched: nothing of it in a merged copy
      shake(q, i++);
      frame(sm, root, t);
      expect(inCopy(root)).toEqual([]); // the parts shaken by under EPS too, not left merged where they were
      expect(alone(root)).toHaveLength(8);
      expect(sm.counts(root)).toEqual({ merged: 0, proxies: 0 });
    }
    // Still from 3 s on: merged again only once it has held still for its hold after the last touch.
    for (let t = 3.25; t < 5; t += 0.25) {
      frame(sm, root, t);
      expect(sm.counts(root).merged).toBe(0);
      expect(alone(root)).toHaveLength(8);
    }
    frame(sm, root, 5);
    expect(sm.counts(root)).toEqual({ merged: 8, proxies: 2 });
    expect(alone(root)).toEqual([]);
    // Mounted at 6 s: all of it put back at once, before a look, and merged again at its hold after the last touch.
    sm.touch(root, 6);
    expect(inCopy(root)).toEqual([]);
    expect(alone(root)).toHaveLength(8);
    for (const t of [6, 6.5, 7, 7.75]) frame(sm, root, t);
    expect(sm.counts(root).merged).toBe(0);
    frame(sm, root, 8);
    expect(sm.counts(root)).toEqual({ merged: 8, proxies: 2 });
    for (const m of drawn(root)) expect(inCopy(root).includes(m)).toBe(false); // never a part both alone and in the copy
  });

  it('does not make a touched vehicle restless: its hold is the same after as before', () => {
    const q = quad();
    const sm = new StaticMerge({ hold: 2 });
    sm.update(q.root, 0, true);
    for (let t = 1, i = 0; t <= 3; t += 0.25, i++) {
      sm.touch(q.root, t);
      shake(q, i);
      frame(sm, q.root, t);
    }
    expect(sm.roots.get(q.root).hold).toBe(2);
  });

  it('merges a vehicle nobody touches exactly as before, whatever is done to the one beside it', () => {
    const touched = quad();
    const left = quad();
    const alone2 = quad(); // the same vehicle under a merge that is never touched at all: how it merges now
    const sm = new StaticMerge();
    const before = new StaticMerge();
    const seen = [];
    const was = [];
    sm.update(touched.root, 0, true);
    for (let t = 0, i = 0; t <= 8; t += 0.25, i++) {
      if (t >= 1 && t <= 3) {
        sm.touch(touched.root, t);
        shake(touched, i);
      }
      if (t === 4) for (const v of [left, alone2]) { v.bars.position.x = 0.02; v.root.updateMatrixWorld(true); } // its own bars knocked once
      frame(sm, touched.root, t);
      frame(sm, left.root, t);
      frame(before, alone2.root, t);
      seen.push(JSON.stringify([sm.counts(left.root), alone(left.root).length]));
      was.push(JSON.stringify([before.counts(alone2.root), alone(alone2.root).length]));
    }
    expect(seen).toEqual(was);
    expect(sm.counts(left.root)).toEqual({ merged: 6, proxies: 2 }); // its knocked bars still out, waiting longer of their own (RESTLESS), as before
  });

  it('merges a touched vehicle at once when judged from scratch, so the frame budget\'s count is as it was', () => {
    const q = quad();
    const sm = new StaticMerge();
    sm.touch(q.root, 0); // touched before it was ever looked at
    sm.update(q.root, 0.25, true);
    expect(sm.counts(q.root)).toEqual({ merged: 8, proxies: 2 });
  });

  it('is stirred through FarDetail, which puts the vehicle back whole and keeps it out for its hold, and leaves what is not merged alone', () => {
    const { root } = quad();
    const scene = new THREE.Scene();
    const other = new THREE.Group();
    other.name = 'not-merged';
    scene.add(root, other);
    scene.updateMatrixWorld(true);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const at = new THREE.Vector3(0, 0, 5);
    fd.update(at, 0, true, true);
    expect(fd.merge.counts(root).merged).toBe(8);
    fd.stir(root);
    fd.stir(other);
    expect(fd.merge.roots.has(other)).toBe(false);
    expect(fd.merge.counts(root).merged).toBe(0);
    for (let i = 0; i < 7; i++) fd.update(at, 0.25); // 1.75 s on
    expect(fd.merge.counts(root).merged).toBe(0);
    for (let i = 0; i < 2; i++) fd.update(at, 0.25);
    expect(fd.merge.counts(root).merged).toBe(8);
  });
});
