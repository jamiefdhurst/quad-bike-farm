// A still thing drawn as a few meshes instead of hundreds (#816). A parked quad is 80 to 270 small meshes and the barn about 200, each one a draw call, but most
// of them never move against the thing they belong to. `StaticMerge` watches a root (a vehicle, the barn, the farm animals' pens), and the meshes that have
// held their place, material and shadow for a couple of seconds are merged by material into one mesh each, a child of the root. The originals stay where they
// are, unchanged and still found by name, but on `MERGED_LAYER`, which the camera and the sun's shadow pass do not draw. A mesh that moves, is hidden, changes
// its geometry or material or turns its shadow on or off drops out of the merge, and the merge is made again without it: the wheels of a vehicle that is
// driven, a door that swings. What is drawn is the same triangles with the same materials, so nothing looks different, only the calls are fewer.
// docs/decisions/performance.md, "Merging what stands still (#816)".

import * as THREE from 'three';

/** The layer a merged-away original is on. Layer 1 is the specks' (`farDetail.js`); neither is drawn. */
export const MERGED_LAYER = 2;
const DRAWN = 1; // the layer mask of a mesh that is drawn
const EPS = 4e-3; // how far a mesh may drift from where it was merged before it is taken out: a parked vehicle's body jitters by up to 3 parts in 1000 (the suspension at rest), which is a few millimetres at the far end of it and not seen
const MESH_BEFORE_RENDER = THREE.Object3D.prototype.onBeforeRender;
const MATERIAL_BEFORE_RENDER = THREE.Material.prototype.onBeforeRender;

/** Whether a mesh could be merged with others: a plain mesh with one material, which is not a lamp's lens or glow, a skin, an instanced batch or morphed. */
export function mergeCandidate(m) {
  if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m.userData.mergedProxy || m.userData.keepFar || m.name === 'lens') return false;
  const geo = m.geometry;
  const mat = m.material;
  if (!geo || !mat || Array.isArray(mat) || !geo.attributes.position || geo.morphAttributes?.position) return false;
  for (const k in geo.attributes) if (geo.attributes[k].isInterleavedBufferAttribute) return false;
  if (m.onBeforeRender !== MESH_BEFORE_RENDER || mat.onBeforeRender !== MATERIAL_BEFORE_RENDER) return false;
  if (mat.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0) return false;
  return true;
}

// Indexed or not is not part of the kind: the wear bake (vehicle/detail/wear.js) un-indexes a part with creases and leaves a smooth one indexed, so the
// parts of one material came in both and were drawn as two meshes, or left alone (#1041). A merge with any indexed part numbers the others' triangles in order.
const attributeKey = (geo) => `${Object.keys(geo.attributes).sort().map((k) => `${k}${geo.attributes[k].itemSize}${geo.attributes[k].array.constructor.name}${geo.attributes[k].normalized ? 'n' : ''}`).join(',')}`;

const _normal = new THREE.Matrix3();
const _v = new THREE.Vector3();

/** Runs the steps of `gen` to the end and returns what it returns: a merge done at once. */
function whole(gen) {
  let r;
  while (!(r = gen.next()).done);
  return r.value;
}

/**
 * A mesh's geometry as it stands now, kept for a merge built over several frames (#1819): the wear bake (vehicle/detail/wear.js) gives a vehicle's parts new
 * attributes a piece at a time behind the card, so a part read later than its group was sized could have other attributes, or more of them.
 */
export function geometryNow(mesh) {
  const g = mesh.geometry;
  const attributes = {};
  for (const k in g.attributes) attributes[k] = new THREE.BufferAttribute(g.attributes[k].array, g.attributes[k].itemSize, g.attributes[k].normalized);
  return { geometry: g, attributes, index: g.index && new THREE.BufferAttribute(g.index.array, 1), sources: { ...g.attributes }, sourceIndex: g.index };
}

/** Whether `mesh` has the geometry, attributes and arrays it had when `kept` (`geometryNow`) was taken. */
export function sameGeometry(mesh, kept) {
  const g = mesh.geometry;
  if (g !== kept.geometry || g.index !== kept.sourceIndex || (g.index && g.index.array !== kept.index.array)) return false;
  const names = Object.keys(g.attributes);
  if (names.length !== Object.keys(kept.attributes).length) return false;
  return names.every((k) => g.attributes[k] === kept.sources[k] && g.attributes[k].array === kept.attributes[k].array);
}

/** The geometry an item is merged from: what was kept when its merge began, or its mesh's own. */
const geo = (item) => item.kept ?? item.mesh.geometry;

/**
 * One geometry made of the geometries of `items` ({ mesh, matrix, kept? }) moved by their matrices, written straight into new arrays: the attributes `names`
 * (all of the first's when not given, all of one kind: `attributeKey`). Indexed when any of them is. A step a mesh, so a merge can stop between them (#1819).
 */
function* mergedGeometry(items, names = Object.keys(geo(items[0]).attributes)) {
  let vertices = 0;
  let indices = 0;
  let indexed = false;
  for (const item of items) {
    const g = geo(item);
    vertices += g.attributes.position.count;
    indices += g.index?.count ?? g.attributes.position.count;
    indexed ||= !!g.index;
  }
  const first = geo(items[0]);
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const a = first.attributes[name];
    out.setAttribute(name, new THREE.BufferAttribute(new a.array.constructor(vertices * a.itemSize), a.itemSize, a.normalized));
  }
  const index = indexed ? (vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)) : null;
  let at = 0;
  let ix = 0;
  for (const item of items) {
    const { matrix } = item;
    const g = geo(item);
    const count = g.attributes.position.count;
    _normal.getNormalMatrix(matrix);
    for (const name of names) {
      const from = g.attributes[name];
      const to = out.attributes[name];
      if (name === 'position' || name === 'normal') {
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(from, i);
          if (name === 'position') _v.applyMatrix4(matrix);
          else _v.applyMatrix3(_normal).normalize();
          to.setXYZ(at + i, _v.x, _v.y, _v.z);
        }
      } else to.array.set(from.array, at * from.itemSize);
    }
    if (index && g.index) {
      const src = g.index.array;
      for (let i = 0; i < src.length; i++) index[ix + i] = src[i] + at;
      ix += src.length;
    } else if (index) {
      for (let i = 0; i < count; i++) index[ix + i] = at + i;
      ix += count;
    }
    at += count;
    yield;
  }
  if (index) out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

/**
 * The meshes of `list` ({ mesh, matrix }: the matrix is the mesh's in the root's space) merged by material, shadow and attributes into one mesh each, in the
 * root's space. Returns { proxies, merged }: the new meshes and the sources that went into them. A group of one is left as it is, and so is a mesh turned
 * inside out by a negative scale (merging would not flip its faces).
 */
export function mergeByMaterial(list) {
  return whole(mergeByMaterialSteps(list));
}

function* mergeByMaterialSteps(list) {
  const groups = new Map();
  for (const item of list) {
    if (item.matrix.determinant() <= 0) continue;
    const m = item.mesh;
    const key = `${m.material.uuid}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${attributeKey(geo(item))}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const proxies = [];
  const merged = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const geometry = yield* mergedGeometry(items);
    const first = items[0].mesh;
    const proxy = new THREE.Mesh(geometry, first.material);
    proxy.castShadow = first.castShadow;
    proxy.receiveShadow = first.receiveShadow;
    proxy.renderOrder = first.renderOrder;
    proxy.name = 'merged';
    proxy.userData.mergedProxy = true;
    proxy.userData.sources = items.map((i) => i.mesh);
    proxies.push(proxy);
    for (const { mesh } of items) merged.push(mesh);
  }
  return { proxies, merged };
}

/**
 * Whether a mesh's shadow is the same whatever its material: the sun's shadow pass draws every caster with one plain depth material, unless its material cuts
 * holes (an alpha test or map), moves its surface (a displacement map) or is clipped, or the mesh has a depth material of its own. Those keep their own shadow.
 */
export function shadowMergeable(m) {
  const mat = m.material;
  if (!m.castShadow || m.customDepthMaterial || !mat || Array.isArray(mat) || !mat.visible || mat.wireframe) return false;
  return !(mat.alphaTest > 0) && !mat.alphaToCoverage && !mat.alphaMap && !mat.displacementMap && !mat.clippingPlanes?.length;
}

const casterMaterials = new Map(); // `side|shadowSide` -> the plain material a shadow mesh is drawn with (only its sides matter to the shadow pass)
function casterMaterial(side, shadowSide) {
  const key = `${side}|${shadowSide}`;
  let m = casterMaterials.get(key);
  if (!m) {
    casterMaterials.set(key, (m = new THREE.MeshBasicMaterial({ side, colorWrite: false })));
    m.shadowSide = shadowSide;
  }
  return m;
}

/**
 * The shadows of `list` ({ mesh, matrix }, each `shadowMergeable`) as one mesh for each way round its faces are drawn, whatever their materials: only their
 * positions, in the root's space. Hidden but for the sun's shadow pass (`StaticMerge.shadowPass`), so the camera never draws it. Returns { proxies, casters }:
 * the new meshes and the meshes whose shadows they draw. A mesh turned inside out by a negative scale is left to cast its own.
 */
export function mergeShadows(list) {
  return whole(mergeShadowsSteps(list));
}

function* mergeShadowsSteps(list) {
  const groups = new Map();
  for (const item of list) {
    if (item.matrix.determinant() <= 0) continue;
    const mat = item.mesh.material;
    const pos = geo(item).attributes.position;
    const key = `${mat.side}|${mat.shadowSide}|${pos.itemSize}${pos.array.constructor.name}${pos.normalized ? 'n' : ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const proxies = [];
  const casters = new Set();
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const mat = items[0].mesh.material;
    const proxy = new THREE.Mesh(yield* mergedGeometry(items, ['position']), casterMaterial(mat.side, mat.shadowSide));
    proxy.castShadow = true;
    proxy.receiveShadow = false;
    proxy.visible = false;
    proxy.name = 'mergedShadow';
    proxy.userData.mergedProxy = true;
    proxy.userData.shadowProxy = true;
    proxies.push(proxy);
    for (const { mesh } of items) casters.add(mesh);
  }
  return { proxies, casters };
}

/** The merge of `list` by material and, with `shadows`, its shadows, a step a mesh: what `StaticMerge` builds a few milliseconds a frame (#1819). */
function* mergeSteps(list, shadows) {
  const { proxies, merged } = yield* mergeByMaterialSteps(list);
  const shadow = shadows ? yield* mergeShadowsSteps(list.filter((i) => shadowMergeable(i.mesh))) : null;
  return { proxies, merged, shadow };
}

/** Whether `set` holds the meshes of `list` and no others. */
const holds = (set, list) => set.size === list.length && list.every((m) => set.has(m));

/** Whether the 16 numbers of `m` are within `EPS` of those in `kept`; when they are not, `kept` takes them (and says so). */
function drifted(kept, m) {
  for (let i = 0; i < 16; i++) {
    if (Math.abs(kept[i] - m[i]) > EPS) {
      kept.set(m);
      return true;
    }
  }
  return false;
}

export class StaticMerge {
  /** `hold`: how many seconds a mesh has to hold still for before it is merged, so a vehicle that stops at a gate is not merged and taken apart each time. */
  /** `shadows`: whether a root's casters are also merged into one shadow mesh, which only `shadowPass` shows (so only when something calls it: `FarDetail.drawShadowsWith`). */
  /** `clock`: milliseconds now, against which a look's `deadline` is held (a stand-in in the tests). */
  constructor({ hold = 2, shadows = false, clock = () => performance.now() } = {}) {
    this.hold = hold;
    this.shadows = shadows;
    this.clock = clock;
    this.roots = new WeakMap(); // root -> { root, objects: WeakMap(object -> Float64Array of its local matrix), seen: Map(mesh -> state), merged: Set, left: Set, proxies, shadowProxies, shadowLone, gen, mergedAt, hold, job }
    this.jobs = new Set(); // the roots' entries with a merge being built: { want: Set of meshes, at: the look's time, steps } (#1819)
    this.live = new Set(); // the roots' entries that have shadow meshes
    this.held = []; // the lone meshes whose shadows were turned off for the shadow pass in progress
  }

  /**
   * Around the sun's shadow pass (#1041): with `on`, the shadow meshes are shown and the meshes drawn alone whose shadows they carry stop casting their own;
   * after it (`on` false) all is as it was, so the camera never draws a shadow mesh and nothing else ever sees a cast turned off.
   */
  shadowPass(on) {
    if (on) {
      for (const e of this.live) {
        for (const p of e.shadowProxies) p.visible = true;
        for (const m of e.shadowLone) {
          if (!m.castShadow) continue;
          m.castShadow = false;
          this.held.push(m);
        }
      }
    } else {
      for (const e of this.live) for (const p of e.shadowProxies) p.visible = false;
      for (const m of this.held) m.castShadow = true;
      this.held.length = 0;
    }
  }

  /**
   * One look at `root` at time `now` (seconds). It walks the root once comparing each object's own matrix with the one it last saw (so a mesh under a group
   * that moves counts as moved, and the root's own movement does not count), and each mesh's visibility, layer, shadow, geometry and material. A mesh that has
   * not changed for `hold` seconds is to be merged. When the set that should be merged is not the set that is, it is merged again. With `fresh` every mesh counts
   * as having held still (the frame budget's count, which is judged from scratch). A new merge is built until `deadline` (on `clock`) and carries on at the
   * next look or `carryOn`, what was merged before staying drawn until it is whole, unless a part of it has changed (#1819). Returns whether it merged again
   * or is building a merge. A hidden root is not looked at.
   */
  update(root, now, fresh = false, deadline = Infinity) {
    // A hidden root (a barn fixture or a set piece beyond its distance, farDetail.js) is left as it is: nothing of it is drawn, and taken apart it would be
    // drawn unmerged for a while each time it came back into view.
    if (!root.visible) return false;
    let e = this.roots.get(root);
    if (!e) this.roots.set(root, (e = { root, job: null, objects: new WeakMap(), seen: new Map(), merged: new Set(), left: new Set(), proxies: [], shadowProxies: [], shadowLone: [], gen: 0, mergedAt: -Infinity, hold: this.hold }));
    const gen = ++e.gen;
    const want = [];
    const walk = (o, moved, hidden) => {
      let kept = e.objects.get(o);
      if (!kept) e.objects.set(o, (kept = new Float64Array(o.matrix.elements)));
      else if (drifted(kept, o.matrix.elements)) moved = true;
      hidden = hidden || !o.visible;
      if (o.isMesh && mergeCandidate(o)) {
        let s = e.seen.get(o);
        const layers = o.userData.mergedAway ? DRAWN : o.layers.mask; // a mesh we have put on the merged layer reads as drawn
        let versions = 0;
        for (const k in o.geometry.attributes) versions += o.geometry.attributes[k].version;
        if (!s) e.seen.set(o, (s = { since: now, gen }));
        else if (!moved && s.shown === !hidden && s.layers === layers && s.cast === o.castShadow && s.receive === o.receiveShadow && s.geometry === o.geometry
          && s.material === o.material && s.versions === versions && s.order === o.renderOrder) {
          // as it was
        } else s.since = now;
        s.shown = !hidden;
        s.layers = layers;
        s.cast = o.castShadow;
        s.receive = o.receiveShadow;
        s.geometry = o.geometry;
        s.material = o.material;
        s.versions = versions;
        s.order = o.renderOrder;
        s.gen = gen;
        if (fresh) s.since = Math.min(s.since, now - e.hold); // judged from scratch: as if it had held still all along, so the look after this one does not take it apart
        if (s.shown && s.layers === DRAWN && now - s.since >= e.hold) want.push(o);
      }
      for (const c of o.children) if (!c.userData.mergedProxy && !c.userData.rider) walk(c, moved, hidden); // not into a girl riding on it (#1682)
    };
    for (const c of root.children) if (!c.userData.mergedProxy && !c.userData.rider) walk(c, false, !root.visible);
    for (const [m, s] of e.seen) if (s.gen !== gen) e.seen.delete(m);
    let changed = false;
    for (const m of e.merged) {
      const s = e.seen.get(m);
      if (!s || s.since > e.mergedAt) changed = true;
    }
    if (changed) e.hold = Math.min(e.hold * 2, 30); // a root that keeps changing is left alone for longer each time
    if (!changed && e.merged.size + e.left.size === want.length && want.every((m) => e.merged.has(m) || e.left.has(m))) {
      this.drop(e); // as it is merged now: a merge being built of something else is not wanted
      return false;
    }
    if (changed) this.unmerge(e); // a changed part is drawn as it is at once; otherwise what is merged stays drawn until the new merge is whole
    if (want.length < 2) {
      this.drop(e);
      this.unmerge(e);
      return true;
    }
    if (!e.job || !holds(e.job.want, want)) {
      this.drop(e);
      root.updateWorldMatrix(true, true);
      const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const list = want.map((mesh) => ({ mesh, matrix: new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld), kept: geometryNow(mesh) }));
      e.job = { want: new Set(want), list, at: now, steps: mergeSteps(list, this.shadows) };
      this.jobs.add(e);
    }
    this.carry(e, deadline);
    return true;
  }

  /** Builds the merges in hand until `deadline` (on `clock`), each put in whole when it is done. Returns whether none is left (#1819). */
  carryOn(deadline = Infinity) {
    for (const e of this.jobs) if (!this.carry(e, deadline)) return false;
    return true;
  }

  /** Whether a merge is being built. */
  get building() {
    return this.jobs.size > 0;
  }

  /** Builds `e`'s merge a mesh at a time until `deadline`, and puts it in once it is whole. Returns whether it is. */
  carry(e, deadline) {
    for (;;) {
      let step;
      try {
        step = e.job.steps.next();
      } catch (err) {
        this.drop(e); // nothing half built is left in hand; the next look begins it again
        throw err;
      }
      if (step.done) {
        // A part given a new geometry while it was built (the wear bake) would be drawn as it was: the merge is begun again at the next look instead.
        if (e.job.list.every((i) => sameGeometry(i.mesh, i.kept))) this.install(e, step.value);
        else this.drop(e);
        return true;
      }
      if (deadline !== Infinity && this.clock() >= deadline) return false;
    }
  }

  /** Stops building `e`'s merge, if it has one: what it built was never drawn. */
  drop(e) {
    if (!e.job) return;
    e.job.steps.return();
    e.job = null;
    this.jobs.delete(e);
  }

  /** Draws `e`'s finished merge in place of what was merged before. */
  install(e, { proxies, merged, shadow }) {
    const { want, at } = e.job;
    e.job = null;
    this.jobs.delete(e);
    this.unmerge(e);
    const root = e.root;
    for (const p of proxies) root.add(p);
    for (const m of merged) {
      e.merged.add(m);
      m.userData.mergedAway = true;
      m.layers.set(MERGED_LAYER);
    }
    for (const m of want) if (!e.merged.has(m)) e.left.add(m);
    e.proxies = proxies;
    if (shadow) {
      // The shadows of all of it in a call or two (#1041): a merged mesh whose sources are all in the shadow mesh stops casting, and a mesh drawn alone has
      // its own shadow turned off during the shadow pass only.
      for (const p of shadow.proxies) root.add(p);
      for (const p of proxies) if (p.castShadow && p.userData.sources.every((m) => shadow.casters.has(m))) p.castShadow = false;
      e.shadowProxies = shadow.proxies;
      e.shadowLone = [...shadow.casters].filter((m) => !e.merged.has(m));
      if (shadow.proxies.length) this.live.add(e);
    }
    e.mergedAt = at; // a part that changed while it was built counts as changed at the next look
  }

  /** Puts everything back as it was. */
  unmerge(e) {
    for (const m of e.merged) {
      delete m.userData.mergedAway;
      m.layers.set(0);
    }
    e.merged.clear();
    e.left.clear();
    for (const p of [...e.proxies, ...e.shadowProxies]) {
      p.parent?.remove(p);
      p.geometry.dispose();
    }
    e.proxies = [];
    e.shadowProxies = [];
    e.shadowLone = [];
    this.live.delete(e);
  }

  /** `root` as it was before any merge (the switch in the Tune tab, or a root taken out of the scene). */
  release(root) {
    const e = this.roots.get(root);
    if (e) {
      this.drop(e);
      this.unmerge(e);
    }
    this.roots.delete(root);
  }

  /** How many meshes of `root` are merged away, and how many meshes stand in for them; with shadows merged, how many shadow meshes and how many casters they carry. */
  counts(root) {
    const e = this.roots.get(root);
    const c = { merged: e?.merged.size ?? 0, proxies: e?.proxies.length ?? 0 };
    if (this.shadows) Object.assign(c, { shadowProxies: e?.shadowProxies.length ?? 0, shadowLone: e?.shadowLone.length ?? 0 });
    return c;
  }
}
