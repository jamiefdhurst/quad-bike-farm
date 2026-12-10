// A cell of the farm compiled before play (#1775): the meshes of its roots that never move are merged into one mesh a material, with one position-only mesh
// for their shadows, and taken out of the scene, so the renderer neither composes their matrices nor walks them every frame. What the game moves, hides, opens
// or gives another material stays a live object where it was. The first step of the rethink (docs/decisions/performance.md, "The rethink (#1776)"): tried on
// the yard behind `?compiled=yard`, measured against the same build without it.
//
// Pure and free of the DOM: it is given the built roots and hands back meshes, so a test can build a cell in node and hold the compiled triangles to the
// builders' (tests/cellCompiler.test.js).

import * as THREE from 'three';
import { BARN_PROP_NAMES, COMPILED, MERGED_NAMES, SET_PIECE_NAMES, VEHICLE_NAMES } from './farDetail.js';
import { attributeKey, casterMaterial, mergeCandidate, mergedGeometry, shadowMergeable } from './staticMerge.js';

/** The yard's cell: the roots `StaticMerge` merges (`MERGED_NAMES`), less the vehicles, which move. */
export const YARD_ROOTS = MERGED_NAMES.filter((n) => !VEHICLE_NAMES.includes(n));

export { COMPILED };

/**
 * The parts of the yard's roots the game moves, hides, opens or gives another material in play, which stay live objects. `root` is the scene child's name and
 * `part` the name of the part or of a group it is in (ending '*', any name it starts; '*' alone, all of the root). Found by `tools/stillProbe.mjs` (every action, prompt, ride and scene, then
 * snow and rain into the night) and by reading each builder for what it keeps to change later.
 */
export const LIVE_PARTS = [
  { root: 'farmAnimals', part: 'animal', why: 'the hens, pigs and sheep walk, peck and turn (farmAnimalsView.js)' },
  { root: 'generator', part: '*', why: 'shakes while it runs, and its needle, switch and cord move (generatorModel.js `set`)' },
  { root: 'bell', part: 'bellPivot', why: 'the bell, its clapper and rope swing when it is rung (bellBuild.js `update`)' },
  { root: 'weatherVane', part: 'vaneHead', why: 'the arrow and cockerel turn into the wind (weatherVane.js `set`)' },
  { root: 'batteryCharger', part: 'chargerNeedle', why: 'the needle shows the charge (chargerModel.js `set`)' },
  { root: 'helmetHooks', part: 'hookItem', why: 'each helmet and hi-vis is shown only while it hangs there (helmetHooks.js)' },
  { root: 'jumperRack', part: 'hungJumper', why: 'each jumper is shown only while it hangs on the rail (jumperRail.js)' },
  { root: 'keyBoard', part: 'hungKey', why: 'a vehicle\'s key leaves its hook while it is driven, and the spares come and go (keyBoardModel.js `setKeys`)' },
  { root: 'sparesRack', part: 'stock', why: 'as many of each part are shown as are in stock (sparesModel.js `setCounts`)' },
  { root: 'tin-set', part: 'tin-lid', why: 'the money tin\'s lid lifts when you open it (moneyTin.js `setOpen`)' },
  { root: 'snackTin', part: 'biscuit-tin-lid', why: 'the biscuit tin\'s lid lifts when a girl takes a biscuit (biscuitTin.js `setOpen`)' },
  { root: 'toolBoard', part: 'tool-*', why: 'each tool is taken off its hook to use and hung back (toolBoardModel.js `hangTool`)' },
];

/** The cell the address asks for (`?compiled=yard`), or null. */
export function compiledCell(search = '') {
  return new URLSearchParams(search).get('compiled') === 'yard' ? 'yard' : null;
}

/** Which of `COMPILED` a root's still meshes go to: what hides the root far away hides them too. */
export function bucketOf(rootName) {
  if (BARN_PROP_NAMES.includes(rootName)) return 'barnProps';
  if (SET_PIECE_NAMES.includes(rootName)) return 'setPieces';
  return 'always';
}

/** The live part `o` (or a group it is in, below `root`) is, by `LIVE_PARTS`, or null. */
function liveRule(o, root, live) {
  const rules = live.filter((r) => r.root === root.name);
  if (!rules.length) return null;
  const all = rules.find((r) => r.part === '*');
  if (all) return all;
  for (let p = o; p && p !== root; p = p.parent) {
    const r = rules.find((x) => (x.part.endsWith('*') ? p.name.startsWith(x.part.slice(0, -1)) : x.part === p.name));
    if (r) return r;
  }
  return null;
}

/**
 * Each mesh under `roots` sorted as still or live: { still: [{ mesh, root, bucket }], live: [{ mesh, root, why }] }. Live is a part in `live`, anything
 * `mergeCandidate` refuses (a skin, an instanced batch, a lamp's lens or glow, several materials, its own `onBeforeRender`), a mesh hidden when built (the game
 * shows it later), one turned inside out by a negative scale, and one already on another layer. A girl riding on something (`userData.rider`) is not its part.
 */
export function sortCell(roots, live = LIVE_PARTS) {
  const still = [];
  const kept = [];
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    const bucket = bucketOf(root.name);
    const walk = (o, hidden) => {
      if (o.userData.rider || o.userData.mergedProxy) return;
      hidden = hidden || (o !== root && !o.visible);
      if (o.isMesh) {
        const rule = liveRule(o, root, live);
        const why = rule ? rule.why
          : !mergeCandidate(o) ? 'drawn by itself (a skin, a batch, a glow, several materials or its own drawing)'
            : hidden ? 'hidden when built: the game shows it later'
              : o.layers.mask !== 1 ? 'on another layer'
                : o.matrixWorld.determinant() <= 0 ? 'turned inside out by a negative scale'
                  : null;
        if (why) kept.push({ mesh: o, root, why });
        else still.push({ mesh: o, root, bucket });
      }
      for (const c of o.children) walk(c, hidden);
    };
    walk(root, false);
  }
  return { still, live: kept };
}

/**
 * The still meshes of `sortCell` merged, in world space: for each bucket, one mesh for each material (and the way it takes shadows, its draw order and its
 * attributes), and with `shadows` one position-only mesh for each way round the faces are drawn, carrying the shadows of every caster that `shadowMergeable`
 * allows (the rest cast their own, from their merged mesh). Returns { groups: { [bucket]: THREE.Group }, shadowMeshes, triangles, sources }.
 */
export function compileCell(still, { shadows = true } = {}) {
  const groups = {};
  const shadowMeshes = [];
  let triangles = 0;
  for (const bucket of Object.keys(COMPILED)) {
    // A mesh whose material is never drawn (what you aim at to use a thing) is taken out with the rest and drawn as nothing.
    const items = still.filter((s) => s.bucket === bucket && s.mesh.material.visible).map((s) => ({ mesh: s.mesh, matrix: s.mesh.matrixWorld }));
    if (!items.length) continue;
    const group = new THREE.Group();
    group.name = COMPILED[bucket];
    const byKind = new Map();
    for (const item of items) {
      const m = item.mesh;
      const own = m.castShadow && (!shadows || !shadowMergeable(m)); // casts its own shadow, from the merged mesh
      const key = `${m.material.uuid}|${own ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${attributeKey(m.geometry)}`;
      if (!byKind.has(key)) byKind.set(key, []);
      byKind.get(key).push(item);
    }
    for (const list of byKind.values()) {
      const first = list[0].mesh;
      const mesh = new THREE.Mesh(mergedGeometry(list), first.material);
      mesh.name = 'compiled';
      mesh.castShadow = first.castShadow && (!shadows || !shadowMergeable(first));
      mesh.receiveShadow = first.receiveShadow;
      mesh.renderOrder = first.renderOrder;
      mesh.userData.compiledSources = list.map((i) => i.mesh);
      mesh.matrixAutoUpdate = false;
      triangles += trianglesOf(mesh.geometry);
      group.add(mesh);
    }
    if (shadows) {
      const bySide = new Map();
      for (const item of items) {
        if (!shadowMergeable(item.mesh)) continue;
        const mat = item.mesh.material;
        const pos = item.mesh.geometry.attributes.position;
        const key = `${mat.side}|${mat.shadowSide}|${pos.itemSize}${pos.array.constructor.name}${pos.normalized ? 'n' : ''}`;
        if (!bySide.has(key)) bySide.set(key, []);
        bySide.get(key).push(item);
      }
      for (const list of bySide.values()) {
        const mat = list[0].mesh.material;
        const mesh = new THREE.Mesh(mergedGeometry(list, ['position']), casterMaterial(mat.side, mat.shadowSide));
        mesh.name = 'compiledShadow';
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        mesh.visible = false; // drawn only in the sun's shadow pass (StaticMerge.shadowPass)
        mesh.matrixAutoUpdate = false;
        mesh.userData.shadowProxy = true;
        group.add(mesh);
        shadowMeshes.push(mesh);
      }
    }
    group.matrixAutoUpdate = false;
    groups[bucket] = group;
  }
  return { groups, shadowMeshes, triangles, sources: still.length };
}

/** Triangles a geometry draws. */
export function trianglesOf(geo) {
  return (geo.index?.count ?? geo.attributes.position.count) / 3;
}

/**
 * Takes the still meshes out of the scene. Each is held on its parent's `userData.compiledChildren` with its world matrix frozen, so whatever kept a reference
 * to it (a prompt's target, a look at where it is) still finds it where it was; every group above it lists it in `userData.compiledBelow`, for the prompts'
 * aim (interaction.js). A still mesh with children of its own stays in the tree, on `layer` (which nothing draws), so its children keep their place.
 */
export function takeOut(still, layer) {
  let out = 0;
  for (const { mesh } of still) {
    const parent = mesh.parent;
    if (!parent) continue;
    if (mesh.children.length) {
      mesh.layers.set(layer);
      continue;
    }
    mesh.updateWorldMatrix(true, false);
    parent.remove(mesh);
    mesh.matrixWorldAutoUpdate = false; // detached, its world matrix would become its own local one
    mesh.matrixAutoUpdate = false;
    (parent.userData.compiledChildren ??= []).push(mesh);
    for (let o = parent; o && !o.isScene; o = o.parent) (o.userData.compiledBelow ??= []).push(mesh);
    mesh.userData.compiledOut = true;
    out++;
  }
  return out;
}
