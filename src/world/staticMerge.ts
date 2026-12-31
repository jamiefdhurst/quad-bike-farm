// A still thing drawn as a few meshes instead of hundreds (#816). A parked quad is 80 to 270 small meshes and the barn about 200, each one a draw call, but most
// of them never move against the thing they belong to. `StaticMerge` watches a root (a vehicle, the barn, the farm animals' pens), and the meshes that have
// held their place, material and shadow for a couple of seconds are merged by material into one mesh each, a child of the root. The originals stay where they
// are, unchanged and still found by name, but on `MERGED_LAYER`, which the camera and the sun's shadow pass do not draw. A mesh that moves, is hidden, changes
// its geometry or material or turns its shadow on or off drops out of the merge, and the merge is made again without it: the wheels of a vehicle that is
// driven, a door that swings. What is drawn is the same triangles with the same materials, so nothing looks different, only the calls are fewer.
// docs/decisions/performance.md, "Merging what stands still (#816)". In play a merge makes no geometry: it is written into a spare, one another merge no
// longer draws or one made behind a card, and a group with no spare to fit is drawn as it is until there is one ("The still merge builds nothing in play (#1804)").

import * as THREE from 'three';

/** The layer a merged-away original is on. Layer 1 is the specks' (`farDetail.ts`); neither is drawn. */
export const MERGED_LAYER = 2;
const DRAWN = 1; // the layer mask of a mesh that is drawn
const EPS = 4e-3; // how far a mesh may drift from where it was merged before it is taken out: a parked vehicle's body jitters by up to 3 parts in 1000 (the suspension at rest), which is a few millimetres at the far end of it and not seen
const RESTLESS = 4; // how many times longer a part has to hold still after each time it changes while merged: a door or a hatch the girls keep using stays out (#1804)
const SPARES = 8; // the most spare merged geometries kept of one layout and size (#1804): what play has let go of and what was made ahead for it
const SPARE_VERTICES = 32768; // as many spares of a size are made behind a card as fit in this many vertices, up to `SPARES`, and one of any size: about 2 MB a layout
const RESTLESS_MAX = 120; // seconds: the longest a part that keeps changing waits before it is merged back in
const MESH_BEFORE_RENDER = THREE.Object3D.prototype.onBeforeRender;
const MATERIAL_BEFORE_RENDER = THREE.Material.prototype.onBeforeRender;

/**
 * Whether a child of a merged root is the root's own to merge: not a merged mesh, not a girl riding on it (#1682) and not an animal that moves about
 * on its own (`userData.creature`, #1398), nor a part that shakes or is merged already (`userData.apart`, the post's Crag's body, #1554). A pig that held still while she slept was merged, and stood up drawn where she lay for up to a look's
 * gap (2 s for a root further than 15 m), her ears left floating at the height they were merged at.
 */
function own(c: THREE.Object3D): boolean {
  return !c.userData.mergedProxy && !c.userData.rider && !c.userData.creature && !c.userData.apart;
}

/** A mesh with one material: what can be merged. */
export type SingleMesh = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

/** An attribute as a geometry holds it. */
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

/** What a merge reads of a geometry: its attributes and its index. */
interface GeometryLike { attributes: Record<string, Attribute>; index: THREE.BufferAttribute | null }

/** A mesh's geometry as it stood when its merge began (`geometryNow`). */
export interface KeptGeometry extends GeometryLike {
  geometry: THREE.BufferGeometry; attributes: Record<string, THREE.BufferAttribute>; sources: Record<string, Attribute>; sourceIndex: THREE.BufferAttribute | null;
}

/** A mesh to merge, its matrix in the root's space, and its geometry as it was when the merge began. */
export interface MergeItem { mesh: SingleMesh; matrix: THREE.Matrix4; kept?: KeptGeometry }

/** A typed array's maker, for a blank merged geometry's arrays. */
type ArrayMaker = new (length: number) => THREE.TypedArray;
const isArrayMaker = (c: unknown): c is ArrayMaker => typeof c === 'function';

/** What a merged geometry is made of: its layout's name, its attributes and whether it is indexed (`templateOf`). */
interface Template { layout: string; attrs: { name: string, itemSize: number, Array: ArrayMaker, normalized: boolean }[]; indexed: boolean }

/** Asked for a spare geometry to write a merge into: one, null for a new one, or false for none (`mergedGeometry`). */
type SpareAsk = (template: Template, vertices: number, indices: number | null) => THREE.BufferGeometry | null | false;

/** The merges of a list by material, and of their shadows. */
interface MergeResult { proxies: SingleMesh[]; merged: SingleMesh[]; shadow: { proxies: SingleMesh[], casters: Set<SingleMesh> } | null }

/** A merge being built over several frames (#1819). */
interface MergeJob { settles?: boolean; /* merged for good */ want: Set<SingleMesh>; list: MergeItem[]; at: number; taken: THREE.BufferGeometry[]; steps: Generator<undefined, MergeResult | undefined, unknown> }

/** How a mesh was at the last look: since when, and what it was then. */
interface Seen {
  since: number; gen: number; shown?: boolean; layers?: number; cast?: boolean; receive?: boolean; geometry?: THREE.BufferGeometry; material?: THREE.Material;
  versions?: number; order?: number;
}

/** A group a merge went without a spare for. */
interface Missing { layout: string; names: string[]; vertices: number; indices: number | null }

/** A root the merge looks at, and what it has made of it. */
interface MergeRoot {
  root: THREE.Object3D; job: MergeJob | null; objects: WeakMap<THREE.Object3D, Float64Array>; seen: Map<SingleMesh, Seen>; merged: Set<SingleMesh>; left: Set<SingleMesh>;
  proxies: SingleMesh[]; shadowProxies: SingleMesh[]; shadowLone: SingleMesh[]; missing: Missing[]; restless: WeakMap<SingleMesh, number>; gen: number;
  mergedAt: number; hold: number; settled: number; quiet: number;
  still: boolean; // merged once for good (`settle`)
}

/** The spares to make behind the next card: a layout and size, and how many. */
interface Room { template: Template; vertices: number; indices: number; count: number }

/** Whether a mesh could be merged with others: a plain mesh with one material, which is not a lamp's lens or glow, a skin, an instanced batch or morphed. */
export function mergeCandidate(m: THREE.Object3D): m is SingleMesh {
  if (!(m instanceof THREE.Mesh) || m instanceof THREE.SkinnedMesh || m instanceof THREE.InstancedMesh || m.userData.mergedProxy || m.userData.keepFar || m.name === 'lens') return false;
  const geo = m.geometry;
  const mat: unknown = m.material;
  if (!geo || !mat || !(mat instanceof THREE.Material) || !geo.attributes.position || geo.morphAttributes?.position) return false;
  for (const k in geo.attributes) if (geo.attributes[k] instanceof THREE.InterleavedBufferAttribute) return false;
  if (m.onBeforeRender !== MESH_BEFORE_RENDER || mat.onBeforeRender !== MATERIAL_BEFORE_RENDER) return false;
  const emissive: unknown = Reflect.get(mat, 'emissive');
  if (emissive instanceof THREE.Color && emissive.getHex() !== 0 && Reflect.get(mat, 'emissiveIntensity') > 0) return false;
  return true;
}

// Indexed or not is not part of the kind: the wear bake (vehicle/detail/wear.ts) un-indexes a part with creases and leaves a smooth one indexed, so the
// parts of one material came in both and were drawn as two meshes, or left alone (#1041). A merge with any indexed part numbers the others' triangles in order.
const attributeKey = (geo: GeometryLike): string => `${Object.keys(geo.attributes).sort().map((k) => `${k}${geo.attributes[k].itemSize}${geo.attributes[k].array.constructor.name}${geo.attributes[k].normalized ? 'n' : ''}`).join(',')}`;

const _normal = new THREE.Matrix3();
const _v = new THREE.Vector3();

/** Runs the steps of `gen` to the end and returns what it returns: a merge done at once. */
function whole<T>(gen: Generator<undefined, T, unknown>): T {
  let r: IteratorResult<undefined, T>;
  while (!(r = gen.next()).done);
  return r.value;
}

/**
 * A mesh's geometry as it stands now, kept for a merge built over several frames (#1819): the wear bake (vehicle/detail/wear.ts) gives a vehicle's parts new
 * attributes a piece at a time behind the card, so a part read later than its group was sized could have other attributes, or more of them.
 */
export function geometryNow(mesh: SingleMesh): KeptGeometry {
  const g = mesh.geometry;
  const attributes: Record<string, THREE.BufferAttribute> = {};
  for (const k in g.attributes) attributes[k] = new THREE.BufferAttribute(g.attributes[k].array, g.attributes[k].itemSize, g.attributes[k].normalized);
  return { geometry: g, attributes, index: g.index && new THREE.BufferAttribute(g.index.array, 1), sources: { ...g.attributes }, sourceIndex: g.index };
}

/** Whether `mesh` has the geometry, attributes and arrays it had when `kept` (`geometryNow`) was taken. */
export function sameGeometry(mesh: SingleMesh, kept: KeptGeometry): boolean {
  const g = mesh.geometry;
  if (g !== kept.geometry || g.index !== kept.sourceIndex || (g.index && g.index.array !== kept.index?.array)) return false;
  const names = Object.keys(g.attributes);
  if (names.length !== Object.keys(kept.attributes).length) return false;
  return names.every((k) => g.attributes[k] === kept.sources[k] && g.attributes[k].array === kept.attributes[k].array);
}

/** The geometry an item is merged from: what was kept when its merge began, or its mesh's own. */
const geo = (item: MergeItem): GeometryLike => item.kept ?? item.mesh.geometry;

/**
 * Whether `g`, a merged geometry no longer drawn, can take a merge of `vertices` vertices of the attributes `names` and, when `indices` is not null, that many
 * indices (#1804): its arrays are big enough, it has the same attributes and is indexed the same way, with an index type that reaches every vertex.
 */
export function fits(g: GeometryLike | null | undefined, names: readonly string[], vertices: number, indices: number | null): boolean {
  if (!g || Object.keys(g.attributes).length !== names.length || !names.every((k) => g.attributes[k]?.count >= vertices)) return false;
  if (indices === null) return !g.index;
  return !!g.index && g.index.count >= indices && (vertices <= 65536 || g.index.array instanceof Uint32Array);
}

/** The size a merged geometry's arrays are made at for `n` (#1804): the power of two at or above it, at least 64, so a spare fits many merges, not one. */
export const capacity = (n: number): number => Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, n))));

/** What a merged geometry of `names` taken from `first` is made of: enough to make a blank one later, behind a card (`blank`). */
function templateOf(first: GeometryLike, names: readonly string[], indexed: boolean): Template {
  const attrs = [...names].sort().map((k) => {
    const maker = first.attributes[k].array.constructor;
    if (!isArrayMaker(maker)) throw new TypeError(`${k} has no array to copy`);
    return { name: k, itemSize: first.attributes[k].itemSize, Array: maker, normalized: first.attributes[k].normalized };
  });
  return { layout: `${attrs.map((a) => `${a.name}${a.itemSize}${a.Array.name}${a.normalized ? 'n' : ''}`).join(',')}|${indexed ? 'i' : ''}`, attrs, indexed };
}

/** A merged geometry of `template` with room for `capacity(vertices)` vertices and `capacity(indices)` indices (with `exact` just as many as asked for), nothing drawn of it yet. */
function blank(template: Template, vertices: number, indices: number, exact = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const room = exact ? vertices : capacity(vertices);
  const indexRoom = exact ? indices : capacity(indices);
  for (const a of template.attrs) g.setAttribute(a.name, new THREE.BufferAttribute(new a.Array(room * a.itemSize), a.itemSize, a.normalized));
  if (template.indexed) g.setIndex(new THREE.BufferAttribute(room > 65536 ? new Uint32Array(indexRoom) : new Uint16Array(indexRoom), 1));
  g.setDrawRange(0, 0);
  g.userData.layout = template.layout; // the spares it can stand in for once it is no longer drawn
  return g;
}

/**
 * One geometry made of the geometries of `items` ({ mesh, matrix, kept? }) moved by their matrices, written straight into arrays: the attributes `names`
 * (all of the first's when not given, all of one kind: `attributeKey`), indexed. A step a mesh, so a merge can stop between them (#1819).
 * Its arrays are bigger than it needs (`capacity`), its draw range what was written, and only that is sent to the card. `spare`, when given, is asked first
 * for a geometry of the same layout that no merged mesh draws any more and that `fits`, written into rather than a new one made (#1804): it gives one, null
 * for a new one, or false for none, when null is returned and the group is not merged.
 */
function* mergedGeometry(
  items: readonly MergeItem[], names: readonly string[] = Object.keys(geo(items[0]).attributes), spare: SpareAsk | null = null,
): Generator<undefined, THREE.BufferGeometry | null, unknown> {
  let vertices = 0;
  let indices = 0;
  for (const item of items) {
    const g = geo(item);
    vertices += g.attributes.position.count;
    indices += g.index?.count ?? g.attributes.position.count;
  }
  // Always indexed, its parts without an index numbered in order, so a merge of the wear bake's un-indexed parts and one of smooth parts can be written into
  // the same spares (#1804: four in five of play's misses were un-indexed merges with no spare of their own).
  const indexed = true;
  const template = templateOf(geo(items.find((i) => names.every((k) => geo(i).attributes[k])) ?? items[0]), names, indexed);
  const reused = spare ? spare(template, vertices, indexed ? indices : null) : null;
  if (reused === false) return null;
  const out = reused ?? blank(template, vertices, indices);
  const index = out.index?.array ?? null;
  const box = (out.boundingBox ??= new THREE.Box3()).makeEmpty();
  let at = 0;
  let ix = 0;
  const spans = (out.userData.spans = new WeakMap()); // mesh -> [first index, how many]: where each part is, so one that changes can be blanked out (#1824)
  out.userData.parts = items.length; // how many of them are not blanked out
  for (const item of items) {
    const from = ix;
    const { matrix } = item;
    const g = geo(item);
    const count = g.attributes.position.count;
    _normal.getNormalMatrix(matrix);
    for (const name of names) {
      const from = g.attributes[name];
      const to = out.attributes[name];
      if (!from) to.array.fill(0, at * to.itemSize, (at + count) * to.itemSize); // a part with none (`settleKey`) is drawn as if it were all 0
      else if (name === 'position' || name === 'normal') {
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(from, i);
          if (name === 'position') box.expandByPoint(_v.applyMatrix4(matrix));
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
    spans.set(item.mesh, [from, ix - from]);
    at += count;
    yield;
  }
  for (const name of names) {
    const a = out.attributes[name];
    if (!(a instanceof THREE.BufferAttribute)) throw new TypeError(`a merged ${name} that is not its own`); // (a merged geometry's are always its own)
    a.clearUpdateRanges();
    a.addUpdateRange(0, vertices * a.itemSize);
    a.needsUpdate = true;
  }
  if (index && out.index) {
    out.index.clearUpdateRanges();
    out.index.addUpdateRange(0, indices);
    out.index.needsUpdate = true;
  }
  out.setDrawRange(0, index ? indices : vertices);
  // Bounded by what is drawn, not the stale rest of the arrays, which three's own bounds would take in.
  box.getBoundingSphere(out.boundingSphere ??= new THREE.Sphere());
  return out;
}

/**
 * The meshes of `list` ({ mesh, matrix }: the matrix is the mesh's in the root's space) merged by material, shadow and attributes into one mesh each, in the
 * root's space. Returns { proxies, merged }: the new meshes and the sources that went into them. A group of one is left as it is, and so is a mesh turned
 * inside out by a negative scale (merging would not flip its faces).
 */
export function mergeByMaterial(list: readonly MergeItem[]): { proxies: SingleMesh[], merged: SingleMesh[] } {
  return whole(mergeByMaterialSteps(list));
}

/**
 * What a mesh of a place merged for good (`StaticMerge.settle`, #2276) is grouped by beside its material: whether it is shaded and its attributes, but not a
 * place in a texture it lacks (none draws as 0, 0, which is what it is given) nor, where `shadows` draws its shadow apart, whether it casts one.
 */
function settleKey(item: MergeItem, shadows: boolean): string {
  const { mesh } = item;
  const { uv: _uv, ...attributes } = geo(item).attributes;
  const cast = mesh.castShadow && !(shadows && shadowMergeable(mesh));
  return `${mesh.material.uuid}|${cast ? 1 : 0}${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}|${attributeKey({ attributes, index: null })}`;
}

/** `spare`, when given, is asked for a geometry to write each group into (`mergedGeometry`, #1804); `keyOf` what to group by in place of the usual. */
function* mergeByMaterialSteps(list: readonly MergeItem[], spare: SpareAsk | null = null, keyOf: ((item: MergeItem) => string) | null = null): Generator<undefined, { proxies: SingleMesh[], merged: SingleMesh[] }, unknown> {
  const groups = new Map<string, MergeItem[]>();
  for (const item of list) {
    if (item.matrix.determinant() <= 0) continue;
    const m = item.mesh;
    const key = keyOf ? keyOf(item) : `${m.material.uuid}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${attributeKey(geo(item))}`;
    const group = groups.get(key) ?? [];
    if (!groups.has(key)) groups.set(key, group);
    group.push(item);
  }
  const proxies: SingleMesh[] = [];
  const merged: SingleMesh[] = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const names = [...new Set(items.flatMap((i) => Object.keys(geo(i).attributes)))];
    const geometry = yield* mergedGeometry(items, names, spare);
    if (!geometry) continue; // no spare to write it into in play: drawn as it is until one is made behind a card (#1804)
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
export function shadowMergeable(m: SingleMesh): boolean {
  const mat = m.material;
  if (!m.castShadow || m.customDepthMaterial || !mat || Array.isArray(mat) || !mat.visible || Reflect.get(mat, 'wireframe')) return false;
  return !(mat.alphaTest > 0) && !mat.alphaToCoverage && !Reflect.get(mat, 'alphaMap') && !Reflect.get(mat, 'displacementMap') && !mat.clippingPlanes?.length;
}

/** Shadow meshes that belong to no root of the merge's: shown for the sun's shadow pass and hidden after it, like its own (#1554). */
export const shadowOnly = new Set<THREE.Object3D>();

const casterMaterials = new Map<string, THREE.MeshBasicMaterial>(); // `side|shadowSide` -> the plain material a shadow mesh is drawn with (only its sides matter to the shadow pass)
/** The plain material for a shadow mesh whose faces are drawn `side` and `shadowSide`; every pair three has is made when this loads, not in play (#1804). */
function casterMaterial(side: THREE.Side, shadowSide: THREE.Side | null): THREE.MeshBasicMaterial {
  const key = `${side}|${shadowSide}`;
  let m = casterMaterials.get(key);
  if (!m) {
    casterMaterials.set(key, (m = new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false })));
    m.shadowSide = shadowSide;
  }
  return m;
}
for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) for (const shadowSide of [null, THREE.FrontSide, THREE.BackSide, THREE.DoubleSide] as const) casterMaterial(side, shadowSide);

/**
 * The shadows of `list` ({ mesh, matrix }, each `shadowMergeable`) as one mesh for each way round its faces are drawn, whatever their materials: only their
 * positions, in the root's space. Hidden but for the sun's shadow pass (`StaticMerge.shadowPass`), so the camera never draws it. Returns { proxies, casters }:
 * the new meshes and the meshes whose shadows they draw. A body merged for good (visitors/postVan.ts) puts its own in `shadowOnly` while it is out. A mesh turned inside out by a negative scale is left to cast its own.
 */
export function mergeShadows(list: readonly MergeItem[]): { proxies: SingleMesh[], casters: Set<SingleMesh> } {
  return whole(mergeShadowsSteps(list));
}

const SHADOW_SQUARE = 30; // m: a place merged for good has a shadow mesh for each square of ground this big, so the sun's pass leaves out those beyond its reach (#2276)
/** Which square of the root's ground `item` stands in, by the middle of its mesh. */
function squareOf(item: MergeItem): string {
  const { geometry } = item.mesh;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingSphere) throw new TypeError('a geometry with no bounding sphere'); // (computing it always makes one)
  const { x, z } = _v.copy(geometry.boundingSphere.center).applyMatrix4(item.matrix);
  return `${Math.floor(x / SHADOW_SQUARE)},${Math.floor(z / SHADOW_SQUARE)}`;
}

/** `forGood`: a place merged once (`StaticMerge.settle`), its shadows a mesh a square, one of a single caster too. */
function* mergeShadowsSteps(list: readonly MergeItem[], spare: SpareAsk | null = null, forGood = false): Generator<undefined, { proxies: SingleMesh[], casters: Set<SingleMesh> }, unknown> {
  const groups = new Map<string, MergeItem[]>();
  for (const item of list) {
    if (item.matrix.determinant() <= 0) continue;
    const mat = item.mesh.material;
    const pos = geo(item).attributes.position;
    const key = `${mat.side}|${mat.shadowSide}|${pos.itemSize}${pos.array.constructor.name}${pos.normalized ? 'n' : ''}${forGood ? `|${squareOf(item)}` : ''}`;
    const group = groups.get(key) ?? [];
    if (!groups.has(key)) groups.set(key, group);
    group.push(item);
  }
  const proxies: SingleMesh[] = [];
  const casters = new Set<SingleMesh>();
  for (const items of groups.values()) {
    if (items.length < 2 && !forGood) continue;
    const mat = items[0].mesh.material;
    const geometry = yield* mergedGeometry(items, ['position'], spare);
    if (!geometry) continue; // each casts its own shadow until a spare is made behind a card (#1804)
    const proxy = new THREE.Mesh(geometry, casterMaterial(mat.side, mat.shadowSide));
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
function* mergeSteps(list: readonly MergeItem[], shadows: boolean, spare: SpareAsk, forGood = false): Generator<undefined, MergeResult, unknown> {
  const { proxies, merged } = yield* mergeByMaterialSteps(list, spare, forGood ? (i) => settleKey(i, shadows) : null);
  const shadow = shadows ? yield* mergeShadowsSteps(list.filter((i) => shadowMergeable(i.mesh)), spare, forGood) : null;
  return { proxies, merged, shadow };
}

/** Whether `set` holds the meshes of `list` and no others. */
const holds = <T>(set: Set<T>, list: readonly T[]): boolean => set.size === list.length && list.every((m) => set.has(m));

/** Whether the 16 numbers of `m` are within `EPS` of those in `kept`; when they are not, `kept` takes them (and says so). */
function drifted(kept: Float64Array, m: ArrayLike<number>): boolean {
  for (let i = 0; i < 16; i++) {
    if (Math.abs(kept[i] - m[i]) > EPS) {
      kept.set(m);
      return true;
    }
  }
  return false;
}

export class StaticMerge {
  declare hold: number;
  declare shadows: boolean;
  declare clock: () => number;
  declare roots: WeakMap<THREE.Object3D, MergeRoot>;
  declare jobs: Set<MergeRoot>;
  declare live: Set<MergeRoot>;
  declare spare: Map<string, THREE.BufferGeometry[]>;
  declare makeNew: boolean;
  declare wanted: Map<string, Room>;
  declare retry: Set<MergeRoot>;
  declare held: SingleMesh[];

  /** `hold`: how many seconds a mesh has to hold still for before it is merged, so a vehicle that stops at a gate is not merged and taken apart each time. */
  /** `shadows`: whether a root's casters are also merged into one shadow mesh, which only `shadowPass` shows (so only when something calls it: `FarDetail.drawShadowsWith`). */
  /** `clock`: milliseconds now, against which a look's `deadline` is held (a stand-in in the tests). */
  constructor({ hold = 2, shadows = false, clock = () => performance.now() }: { hold?: number, shadows?: boolean, clock?: () => number } = {}) {
    this.hold = hold;
    this.shadows = shadows;
    this.clock = clock;
    this.roots = new WeakMap(); // root -> { root, objects: WeakMap(object -> Float64Array of its local matrix), seen: Map(mesh -> state), merged: Set, left: Set, proxies, shadowProxies, shadowLone, restless: WeakMap(mesh -> its own hold), gen, mergedAt, hold, settled, job }
    this.jobs = new Set(); // the roots' entries with a merge being built: { want: Set of meshes, at: the look's time, steps } (#1819)
    this.live = new Set(); // the roots' entries that have shadow meshes
    this.spare = new Map(); // layout -> the merged geometries no merged mesh draws any more, written into by the next merge that fits (#1804)
    this.makeNew = true; // whether a merge with no spare to write into makes a new geometry: behind the start card; in play (false) it waits for a card (#1804)
    this.wanted = new Map(); // `layout|vertices|indices` -> { template, vertices, indices }: the spares to make behind the next card (`topUp`)
    this.retry = new Set(); // the roots' entries with a group left unmerged for want of a spare (`e.missing`), merged again once there is one for each
    this.held = []; // the lone meshes whose shadows were turned off for the shadow pass in progress
  }

  /**
   * Around the sun's shadow pass (#1041): with `on`, the shadow meshes are shown and the meshes drawn alone whose shadows they carry stop casting their own;
   * after it (`on` false) all is as it was, so the camera never draws a shadow mesh and nothing else ever sees a cast turned off.
   */
  shadowPass(on: boolean): void {
    for (const p of shadowOnly) p.visible = on;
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
   * as having held still, a part that keeps changing too (the frame budget's count, which is judged from scratch, #1928). A new merge is built until
   * `deadline` (on `clock`) and carries on at the next look or `carryOn` (#1819), the originals drawn until it is whole, written into spares (#1804).
   * Returns whether it merged again or is building a merge. In play a hidden root is not looked at.
   */
  update(root: THREE.Object3D, now: number, fresh = false, deadline = Infinity): boolean {
    // A hidden root (a barn fixture or a set piece beyond its distance, farDetail.ts) is left as it is: nothing of it is drawn, and taken apart it would be
    // drawn unmerged for a while each time it came back into view. Judged from scratch (behind the start card) it is merged as if it were in view, so its
    // first merge is not made in play when you come near it (#1804).
    if (!root.visible && !fresh) return false;
    const e = this.entry(root);
    const gen = ++e.gen;
    const want: SingleMesh[] = [];
    const walk = (o: THREE.Object3D, moved: boolean, hidden: boolean): void => {
      let kept = e.objects.get(o);
      if (!kept) e.objects.set(o, (kept = new Float64Array(o.matrix.elements)));
      else if (drifted(kept, o.matrix.elements)) moved = true;
      hidden = hidden || !o.visible;
      if (o instanceof THREE.Mesh && mergeCandidate(o)) {
        let s = e.seen.get(o);
        const layers = o.userData.mergedAway ? DRAWN : o.layers.mask; // a mesh we have put on the merged layer reads as drawn
        let versions = 0;
        for (const k in o.geometry.attributes) versions += Reflect.get(o.geometry.attributes[k], 'version'); // (a candidate's are never interleaved)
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
        // In the merge (or left out of it by it) and unchanged since, it stays wanted however long the root's hold has grown, or each change elsewhere
        // took the rest apart (#1824).
        const kept = (e.merged.has(o) || e.left.has(o)) && s.since <= e.mergedAt;
        // Judged from scratch, a part's own longer wait counts for nothing either: which parts have one depends on when the looks fell as the vehicles
        // settled in play's first seconds, and on a slow runner it moved the yard's count by about 100 calls with nothing new drawn (#1928).
        if (s.shown && s.layers === DRAWN && (kept || fresh || now - s.since >= Math.max(e.hold, e.restless.get(o) ?? 0))) want.push(o);
      }
      for (const c of o.children) if (own(c)) walk(c, moved, hidden);
    };
    for (const c of root.children) if (own(c)) walk(c, false, false);
    for (const [m, s] of e.seen) if (s.gen !== gen) e.seen.delete(m);
    let changed = false;
    for (const m of [...e.merged, ...e.left]) {
      const s = e.seen.get(m);
      if (s && s.since <= e.mergedAt) continue;
      changed = true;
      // A part that changes while merged waits longer of its own each time, so the rest are merged again without it and not again each time it moves.
      e.restless.set(m, Math.min(Math.max(e.hold, e.restless.get(m) ?? 0) * RESTLESS, RESTLESS_MAX));
      this.punch(e, m);
    }
    if (changed) e.hold = Math.min(e.hold * 2, 30); // a root that keeps changing is left alone for longer each time
    // Something is being done to it (`touch`, #1402): it stays out whole until it has held still for its hold after the last touch. Judged from scratch
    // it is merged as if it stood still, so the frame budget's count does not depend on what was being done to it.
    if (!fresh && now < e.quiet) {
      this.drop(e);
      return false;
    }
    // A root that went without a spare is merged again once there is one for each group it went without: made behind a card (`topUp`), or come back to
    // the pool from another root in play. Judged from scratch (the frame budget's count) it is merged at once, so the count does not depend on the pool.
    const retry = this.retry.has(e) && (fresh || this.spareFor(e));
    if (!retry && e.merged.size + e.left.size === want.length && want.every((m) => e.merged.has(m) || e.left.has(m))) {
      this.drop(e); // as it is merged now: a merge being built of something else is not wanted
      return false;
    }
    if (want.length < 2) {
      this.drop(e);
      this.unmerge(e);
      return true;
    }
    if (!e.job || !holds(e.job.want, want)) {
      // In play a root is merged again at most once in its `hold` (#1824): a group's spare coming back or a part held still again had each rebuilt
      // its 230 meshes. Until then what is merged stays drawn, without what has changed (`punch`).
      if (!fresh && now < e.settled) {
        this.drop(e);
        return false;
      }
      this.drop(e);
      // What is merged now is taken apart as the new merge begins, its originals drawn for the few frames it takes, so the new one is written into its
      // geometries rather than new ones made beside them (#1804; until then it stayed drawn, #1819).
      this.unmerge(e);
      this.retry.delete(e); // a miss in this merge puts it back
      e.missing = [];
      root.updateWorldMatrix(true, true);
      const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const list = want.map((mesh) => ({ mesh, matrix: new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld), kept: geometryNow(mesh) }));
      const entry = e;
      // (The steps ask for spares only once they are run, after `job` is made.)
      const job: MergeJob = { want: new Set(want), list, at: now, taken: [], steps: mergeSteps(list, this.shadows, (template, vertices, indices) => this.take(entry, job, template, vertices, indices, fresh)) };
      e.job = job;
      this.jobs.add(e);
    }
    this.carry(e, deadline);
    return true;
  }

  /** The entry for `root`, made the first time it is asked for. */
  entry(root: THREE.Object3D): MergeRoot {
    let e = this.roots.get(root);
    if (!e) this.roots.set(root, (e = { root, job: null, objects: new WeakMap(), seen: new Map(), merged: new Set(), left: new Set(), proxies: [], shadowProxies: [], shadowLone: [], missing: [], restless: new WeakMap(), gen: 0, mergedAt: -Infinity, hold: this.hold, settled: -Infinity, quiet: -Infinity, still: false }));
    return e;
  }

  /**
   * Merges `root` once for good (#2276): a place that never moves (the village's street, a car parked in it), whose every shown mesh is merged as it stands
   * and never looked at again, so it costs nothing a look and no spares are kept for it; its geometries are made just big enough. Behind a card only, as it
   * makes them. `apart` says what is left to draw itself, with all under it. Built until `deadline`, the rest at the next `carryOn`. Returns whether it has
   * been merged.
   */
  settle(root: THREE.Object3D, apart: (o: THREE.Object3D) => boolean = () => false, deadline = Infinity): boolean {
    const e = this.entry(root);
    if (e.still) return true;
    if (e.job) return this.carry(e, deadline) && e.still;
    root.updateWorldMatrix(true, true);
    const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const list: MergeItem[] = [];
    const walk = (o: THREE.Object3D): void => {
      if (!o.visible || !own(o) || apart(o)) return;
      if (o instanceof THREE.Mesh && mergeCandidate(o) && o.material.visible && o.layers.mask === DRAWN) {
        list.push({ mesh: o, matrix: new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld), kept: geometryNow(o) });
      }
      for (const c of o.children) walk(c);
    };
    for (const c of root.children) walk(c);
    const fit: SpareAsk = (template, vertices, indices) => blank(template, vertices, indices ?? 0, true);
    e.job = { settles: true, want: new Set(list.map((i) => i.mesh)), list, at: -Infinity, taken: [], steps: mergeSteps(list, this.shadows, fit, true) };
    this.jobs.add(e);
    return this.carry(e, deadline) && e.still;
  }

  /**
   * Something is being done to `root` at `now` (seconds, the clock `update` is given): cranked, its key or choke worked, mounted, pushed or open at the
   * bench (#1402). All of it is put back at once, its merged geometries kept as spares, and it is not merged again until it has held still for its hold after
   * the last touch. A part at a time, as each drifted past `EPS`, left the parts shaken by less drawn still in the merged copy while the rest shook: a
   * parked quad looked like two as it was cranked. Nothing it does while touched makes it restless, as none of it is merged then.
   */
  touch(root: THREE.Object3D, now: number): void {
    const e = this.entry(root);
    e.quiet = Math.max(e.quiet, now + e.hold);
    if (!e.job && !e.proxies.length && !e.shadowProxies.length && !e.merged.size && !e.left.size) return; // already out: a touch a frame costs nothing more
    this.drop(e);
    this.unmerge(e);
  }

  /** Builds the merges in hand until `deadline` (on `clock`), each put in whole when it is done. Returns whether none is left (#1819). */
  carryOn(deadline = Infinity): boolean {
    for (const e of this.jobs) if (!this.carry(e, deadline)) return false;
    return true;
  }

  /** Whether a merge is being built. */
  get building(): boolean {
    return this.jobs.size > 0;
  }

  /** Builds `e`'s merge a mesh at a time until `deadline`, and puts it in once it is whole. Returns whether it is. */
  carry(e: MergeRoot, deadline: number): boolean {
    const job = e.job;
    if (!job) throw new TypeError('no merge to carry on with'); // reading its steps threw
    for (;;) {
      let step: IteratorResult<undefined, MergeResult | undefined>;
      try {
        step = job.steps.next();
      } catch (err) {
        this.drop(e); // nothing half built is left in hand; the next look begins it again
        throw err;
      }
      if (step.done) {
        // A part given a new geometry while it was built (the wear bake) would be drawn as it was: the merge is begun again at the next look instead.
        const result = step.value;
        if (!result) throw new TypeError('a merge that was stopped'); // putting it in threw
        if (job.list.every((i) => !!i.kept && sameGeometry(i.mesh, i.kept))) this.install(e, result);
        else this.drop(e);
        return true;
      }
      if (deadline !== Infinity && this.clock() >= deadline) return false;
    }
  }

  /** Stops building `e`'s merge, if it has one: what it built was never drawn, and the spare geometries it was writing into are spare again. */
  drop(e: MergeRoot): void {
    if (!e.job) return;
    e.job.steps.return(undefined);
    for (const g of e.job.taken) this.stash(g);
    e.job = null;
    this.jobs.delete(e);
  }

  /**
   * The smallest spare geometry of `template`'s layout that `fits` a merge of that size, taken for `job` to write into (#1804). A spare is one no merged
   * mesh draws any more (any root's: a vehicle that drives off leaves its spares to one that arrives), so writing into it changes nothing on the screen until
   * the merge goes in. With none: null (make one) behind the start card or judged from scratch, where another of that size is asked for as well, kept ahead
   * for play; in play false (leave the group unmerged), and one is asked for behind the next card, after which `e` is merged again.
   */
  take(e: MergeRoot, job: MergeJob, template: Template, vertices: number, indices: number | null, fresh: boolean): THREE.BufferGeometry | null | false {
    const names = template.attrs.map((a) => a.name);
    const list = this.spare.get(template.layout) ?? [];
    let best = -1;
    for (let i = 0; i < list.length; i++) {
      if (fits(list[i], names, vertices, indices) && (best < 0 || list[i].attributes.position.count < list[best].attributes.position.count)) best = i;
    }
    if (best >= 0) {
      const [g] = list.splice(best, 1);
      job.taken.push(g);
      return g;
    }
    const room: Room = { template, vertices: capacity(vertices), indices: capacity(indices ?? 0), count: 0 }; // a merge is always indexed (`mergedGeometry`)
    room.count = Math.min(SPARES, Math.max(1, SPARE_VERTICES / room.vertices)); // several merges of a size go in at once: a crowd of vehicles merged together
    this.wanted.set(`${template.layout}|${room.vertices}|${room.indices}`, room);
    if (this.makeNew || fresh) return null;
    this.retry.add(e);
    e.missing.push({ layout: template.layout, names, vertices, indices });
    return false;
  }

  /** Whether there is a spare for each of the groups `e` went without, so merging it again would leave none of them out. */
  spareFor(e: MergeRoot): boolean {
    const taken = new Set<THREE.BufferGeometry>();
    return e.missing.every(({ layout, names, vertices, indices }) => {
      const g = (this.spare.get(layout) ?? []).find((h) => !taken.has(h) && fits(h, names, vertices, indices));
      if (g) taken.add(g);
      return !!g;
    });
  }

  /**
   * Makes the spares asked for (`take`) until `deadline` (on `clock`), behind a card where nothing is in play (#1804), so the roots that went without
   * are merged again at their next look (`spareFor`). Returns whether it is done. One is made however late it is called: on a slow machine the look
   * before it took the whole share every frame, none was ever made, and the start card waited on the yard until it gave up (#1950).
   */
  topUp(deadline = Infinity): boolean {
    let made = false;
    for (const [key, w] of this.wanted) {
      while (this.kept(w.template.layout, w.vertices, w.indices) < w.count) {
        if (made && deadline !== Infinity && this.clock() >= deadline) return false;
        this.stash(blank(w.template, w.vertices, w.indices));
        made = true;
      }
      this.wanted.delete(key);
    }
    return true;
  }

  /** How many spares of `layout` there are with room for exactly `vertices` vertices and `indices` indices. */
  kept(layout: string, vertices: number, indices: number): number {
    let n = 0;
    for (const g of this.spare.get(layout) ?? []) if (g.attributes.position.count === vertices && g.index?.count === indices) n++;
    return n;
  }

  /** Keeps `g`, a merged geometry no longer drawn, as a spare: at most `SPARES` of a layout and size, any more let go. */
  stash(g: THREE.BufferGeometry): void {
    const layout = g.userData.layout;
    let list = this.spare.get(layout);
    if (!list) this.spare.set(layout, (list = []));
    if (list.includes(g)) return;
    const size = (h: THREE.BufferGeometry): string => `${h.attributes.position.count}|${h.index?.count ?? 0}`;
    if (list.filter((h) => size(h) === size(g)).length >= SPARES) {
      g.dispose();
      return;
    }
    list.push(g);
  }

  /** Lets every spare geometry go (the merge switched off in the Tune tab). */
  dropSpares(): void {
    for (const list of this.spare.values()) for (const g of list) g.dispose();
    this.spare.clear();
  }

  /** How many spare geometries are kept, their vertices and bytes, and how many roots are waiting for one with a group left unmerged (the panel, `perf`). */
  spares(): { geometries: number, vertices: number, bytes: number, waiting: number } {
    let geometries = 0;
    let vertices = 0;
    let bytes = 0;
    for (const list of this.spare.values()) for (const g of list) {
      geometries++;
      vertices += g.attributes.position.count;
      for (const k in g.attributes) bytes += g.attributes[k].array.byteLength;
      bytes += g.index?.array.byteLength ?? 0;
    }
    return { geometries, vertices, bytes, waiting: this.retry.size };
  }

  /**
   * Takes `m` out of `e`'s merge without building it again (#1824): its triangles in each merged mesh and shadow mesh are blanked (every corner the same
   * point, which draws nothing), only those indices sent to the card, and the part is drawn and casts as itself. Each part's first change had rebuilt all
   * the rest: a parked car's wheels settling one at a time, and its bars, key and brake lever shaking at idle, rebuilt its 230 meshes five times in 12 s.
   */
  punch(e: MergeRoot, m: SingleMesh): void {
    for (const p of [...e.proxies, ...e.shadowProxies]) {
      const span = p.geometry.userData.spans?.get(m);
      if (!span) continue;
      const [from, count] = span;
      const index = p.geometry.index;
      if (!index) throw new TypeError('a merged mesh with no index'); // (a merge is always indexed) blanking it threw
      index.array.fill(index.array[from], from, from + count);
      index.addUpdateRange(from, count);
      index.needsUpdate = true;
      p.geometry.userData.spans.delete(m);
      if (--p.geometry.userData.parts > 0) continue;
      // Every part of it blanked out (a group of wheels' tyres, all turning): it would cost a call for nothing, and its geometry is a spare again.
      p.parent?.remove(p);
      this.stash(p.geometry);
      e.proxies = e.proxies.filter((q) => q !== p);
      e.shadowProxies = e.shadowProxies.filter((q) => q !== p);
      if (!e.shadowProxies.length) this.live.delete(e);
    }
    e.merged.delete(m);
    e.left.delete(m);
    const lone = e.shadowLone.indexOf(m);
    if (lone >= 0) e.shadowLone.splice(lone, 1); // its shadow was drawn by the shadow mesh: now its own
    if (m.userData.mergedAway) {
      delete m.userData.mergedAway;
      m.layers.set(0);
    }
  }

  /** Draws `e`'s finished merge in place of what was merged before. */
  install(e: MergeRoot, { proxies, merged, shadow }: MergeResult): void {
    const job = e.job;
    if (!job) throw new TypeError('no merge to put in'); // reading it threw
    const { want, at } = job;
    e.still = !!job.settles;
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
      for (const p of proxies) if (p.castShadow && p.userData.sources.every((m: SingleMesh) => shadow.casters.has(m) || (job.settles && !m.castShadow))) p.castShadow = false;
      e.shadowProxies = shadow.proxies;
      e.shadowLone = [...shadow.casters].filter((m) => !e.merged.has(m));
      if (shadow.proxies.length) this.live.add(e);
    }
    e.mergedAt = at; // a part that changed while it was built counts as changed at the next look
    e.settled = Math.max(e.settled, at + e.hold); // and not merged again for a while, whatever comes back or comes still (#1824)
  }

  /** Puts everything back as it was: the merged meshes' geometries are kept as spares to write the next merge into (#1804), or with `keep` false let go. */
  unmerge(e: MergeRoot, keep = true): void {
    for (const m of e.merged) {
      delete m.userData.mergedAway;
      m.layers.set(0);
    }
    e.merged.clear();
    e.left.clear();
    for (const p of [...e.proxies, ...e.shadowProxies]) {
      p.parent?.remove(p);
      if (keep) this.stash(p.geometry);
      else p.geometry.dispose();
    }
    e.proxies = [];
    e.shadowProxies = [];
    e.shadowLone = [];
    this.live.delete(e);
  }

  /**
   * `root` as it was before any merge (the switch in the Tune tab, or a root taken out of the scene). With `keep` (a vehicle you get on, which is merged
   * again once it is parked) its merged geometries are kept to write that merge into, rather than made again (#1804).
   */
  release(root: THREE.Object3D, keep = false): void {
    const e = this.roots.get(root);
    if (!e) return;
    this.drop(e);
    this.unmerge(e, keep);
    this.retry.delete(e);
    e.missing = [];
    if (!keep) {
      this.roots.delete(root);
      return;
    }
    // Begun again as if never seen, but with its spares: what it was merged of is looked at afresh.
    e.objects = new WeakMap();
    e.seen.clear();
    e.mergedAt = -Infinity;
    e.settled = -Infinity;
    e.hold = this.hold;
  }

  /** How many meshes of `root` are merged away, and how many meshes stand in for them; with shadows merged, how many shadow meshes and how many casters they carry. */
  counts(root: THREE.Object3D): { merged: number, proxies: number, shadowProxies?: number, shadowLone?: number } {
    const e = this.roots.get(root);
    const c: { merged: number, proxies: number, shadowProxies?: number, shadowLone?: number } = { merged: e?.merged.size ?? 0, proxies: e?.proxies.length ?? 0 };
    if (this.shadows) Object.assign(c, { shadowProxies: e?.shadowProxies.length ?? 0, shadowLone: e?.shadowLone.length ?? 0 });
    return c;
  }
}
