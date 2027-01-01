// The wood's oaks from far away (#683): the farm's oak model is 4,300 triangles of bark and 1,300 to 1,900 of leaf cards, and at the wood's density (about
// 250 oaks) they were most of what the wood gate spot drew (1.0M to 1.5M of its 3.1M triangles). Beyond `treeFullDistance` each tile of oaks is swapped for
// the same oaks with a lighter trunk (the bark's vertices clustered on a grid, keeping its outline) and a quarter of the leaf cards grown to cover the
// gaps, 500 to 750 triangles in all, by the same tile swap the hedges use (hedgeFar.ts `HedgeSwap`). See docs/decisions/performance.md, "Oaks far away (#683)".

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Triangles a far oak's trunk is simplified to at most. */
export const FAR_BARK_TRIANGLES = 260;
/** Triangles a far oak's trunk and boughs are simplified to at most. */
export const FAR_OAK_BARK = 190;
/** How an oak's bark is clustered, chosen out of 200 grids for its outline from eight sides: nearest the near one's, with no gap where the trunk forks (`Grid`). */
const OAK_CELL = { tall: 1.5, shift: [0.75, 0.75, 0.75], swell: 0.7 };
/** One leaf card in this many is kept, each grown by `FAR_LEAF_GROW` about its middle, so the crown keeps its mass. */
export const FAR_LEAF_KEEP = 4;
export const FAR_LEAF_GROW = 1.75;

/** One leaf clump in this many is kept in a far bush (the bush is 15 clumps, 360 triangles), each grown by `FAR_CLUMP_GROW` about its middle. */
export const FAR_CLUMP_KEEP = 2;
export const FAR_CLUMP_GROW = 1.2;

/** Whether a mesh's material is leaf cards (alpha-tested, or with `blended` see-through too); a list of materials is not, as reading one's flags gave nothing. */
function isLeafy(m: THREE.Material | THREE.Material[], blended: boolean): boolean {
  if (Array.isArray(m)) return false;
  return (blended && m.transparent) || m.alphaTest > 0;
}

const trianglesOf = (geo: THREE.BufferGeometry): number => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;

/** How a grid is laid for `cluster`: its cells `tall` times as high as wide, moved by `shift` of a cell, and each point pushed out this share (`swell`) of the way to the furthest it stands for. */
interface Grid { tall?: number, shift?: number[], swell?: number }

/**
 * Averages every attribute of `geo` within each cell of a grid `cell` m across (vertex clustering), and drops the triangles that fall into one point or one line.
 * An averaged point lies inside the surface it came from, so a trunk comes out thin: `swell` puts it back out.
 */
function cluster(geo: THREE.BufferGeometry, cell: number, { tall = 1, shift = [0, 0, 0], swell = 0 }: Grid = {}): THREE.BufferGeometry {
  const names = Object.keys(geo.attributes);
  const pos = geo.attributes.position;
  const ids = new Int32Array(pos.count);
  const keys = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) / cell + shift[0])},${Math.round(pos.getY(i) / (cell * tall) + shift[1])},${Math.round(pos.getZ(i) / cell + shift[2])}`;
    let id = keys.get(key);
    if (id === undefined) keys.set(key, (id = keys.size));
    ids[i] = id;
  }
  const count = keys.size;
  const sums = names.map((n) => new Float32Array(count * geo.attributes[n].itemSize));
  const weight = new Float32Array(count);
  for (let i = 0; i < pos.count; i++) {
    weight[ids[i]]++;
    names.forEach((n, k) => {
      const a = geo.attributes[n];
      for (let c = 0; c < a.itemSize; c++) sums[k][ids[i] * a.itemSize + c] += a.array[i * a.itemSize + c];
    });
  }
  const out = new THREE.BufferGeometry();
  names.forEach((n, k) => {
    const a = geo.attributes[n];
    const arr = new Float32Array(count * a.itemSize);
    for (let v = 0; v < count; v++) for (let c = 0; c < a.itemSize; c++) arr[v * a.itemSize + c] = sums[k][v * a.itemSize + c] / weight[v];
    out.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize));
  });
  const normal = out.attributes.normal;
  if (normal) {
    for (let v = 0; v < count; v++) {
      const l = Math.hypot(normal.getX(v), normal.getY(v), normal.getZ(v)) || 1;
      normal.setXYZ(v, normal.getX(v) / l, normal.getY(v) / l, normal.getZ(v) / l);
    }
  }
  if (swell > 0 && normal) {
    const at = out.attributes.position;
    const [n, p, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const reach = new Float32Array(count);
    for (let i = 0; i < pos.count; i++) {
      const id = ids[i];
      const d = v.fromBufferAttribute(pos, i).sub(p.fromBufferAttribute(at, id)).dot(n.fromBufferAttribute(normal, id));
      reach[id] = Math.max(reach[id], d);
    }
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(at, i).addScaledVector(n.fromBufferAttribute(normal, i), reach[i] * swell);
      at.setXYZ(i, p.x, p.y, p.z);
    }
  }
  const indexed = geo.index ? geo.index.array : null;
  const seen = new Set<string>();
  const index: number[] = [];
  for (let t = 0; t < trianglesOf(geo); t++) {
    const a = ids[indexed ? indexed[t * 3] : t * 3];
    const b = ids[indexed ? indexed[t * 3 + 1] : t * 3 + 1];
    const c = ids[indexed ? indexed[t * 3 + 2] : t * 3 + 2];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    index.push(a, b, c);
  }
  out.setIndex(index);
  return out;
}

/** `geo` with its vertices clustered on a grid, coarser until it has `target` triangles or fewer (and at least 12: a trunk of a few planks). */
export function simplifyGeometry(geo: THREE.BufferGeometry, target = FAR_BARK_TRIANGLES, grid: Grid = {}, step = 1.18): THREE.BufferGeometry {
  geo.computeBoundingBox();
  if (!geo.boundingBox) throw new TypeError('a tree with no bounds'); // computed just now, so never
  const size = geo.boundingBox.getSize(new THREE.Vector3());
  let cell = Math.max(size.x, size.y, size.z) / 80;
  let out = cluster(geo, cell, grid);
  for (let tries = 0; trianglesOf(out) > target && tries < 120; tries++) {
    cell *= step;
    out = cluster(geo, cell, grid);
  }
  return out;
}

/**
 * A leaf mesh of cards (two triangles each, in order) with one card in `keep` left, each grown by `grow` about its middle, as a plain list of triangles.
 * The cards are blended, so a missing one is a gap and a bigger one fills it: the crown keeps its mass with a quarter of the triangles.
 */
export function thinCards(geo: THREE.BufferGeometry, keep = FAR_LEAF_KEEP, grow = FAR_LEAF_GROW): THREE.BufferGeometry {
  const names = Object.keys(geo.attributes);
  const index = geo.index ? geo.index.array : null;
  const vertex = (t: number, k: number): number => (index ? index[t * 3 + k] : t * 3 + k);
  const cards = Math.floor(trianglesOf(geo) / 2);
  const kept: number[] = [];
  for (let card = 0; card < cards; card += keep) kept.push(card);
  const arrays = names.map((n) => new Float32Array(kept.length * 6 * geo.attributes[n].itemSize));
  const pos = geo.attributes.position;
  kept.forEach((card, i) => {
    const verts = [0, 1, 2, 3, 4, 5].map((k) => vertex(card * 2 + (k < 3 ? 0 : 1), k % 3));
    const mid = [0, 1, 2].map((c) => verts.reduce((s, v) => s + pos.array[v * 3 + c], 0) / 6);
    verts.forEach((v, k) => {
      names.forEach((n, j) => {
        const a = geo.attributes[n];
        for (let c = 0; c < a.itemSize; c++) {
          let value = a.array[v * a.itemSize + c];
          if (n === 'position') value = mid[c] + (value - mid[c]) * grow;
          arrays[j][(i * 6 + k) * a.itemSize + c] = value;
        }
      });
    });
  });
  const out = new THREE.BufferGeometry();
  names.forEach((n, j) => out.setAttribute(n, new THREE.BufferAttribute(arrays[j], geo.attributes[n].itemSize)));
  return out;
}

/** Triangles `from` to `to` of a plain list of triangles, as a geometry of their own. */
export function sliceTriangles(geo: THREE.BufferGeometry, from: number, to: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const n of Object.keys(geo.attributes)) {
    const a = geo.getAttribute(n);
    g.setAttribute(n, new THREE.BufferAttribute(a.array.slice(from * 3 * a.itemSize, to * 3 * a.itemSize), a.itemSize));
  }
  return g;
}

/** The box round the triangles of `geo` from number `from` on. */
function boxFrom(geo: THREE.BufferGeometry, from: number): THREE.Box3 {
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  const pos = geo.attributes.position;
  for (let i = from * 3; i < pos.count; i++) box.expandByPoint(p.fromBufferAttribute(pos, i));
  return box;
}

/**
 * Moves the grown cards of a far tree, `far`'s triangles from number `farFrom` on, `each` triangles a card, in to the box the near tree's cards fill (`near`'s from
 * `nearFrom`), so the two are as tall and as wide as each other about the same middle and the tree doesn't jump as it changes over (#1569). A card keeps the size it
 * was grown to and its place among the rest, so the crown keeps its mass: squeezed down to fit, it went thin (#1570). Only a card bigger than the box is made
 * smaller. Changes `far` and returns it.
 */
export function fitCards(far: THREE.BufferGeometry, farFrom: number, near: THREE.BufferGeometry, nearFrom: number, each = 2): THREE.BufferGeometry {
  const [was, to] = [boxFrom(far, farFrom), boxFrom(near, nearFrom)];
  if (was.isEmpty() || to.isEmpty()) return far;
  const pos = far.attributes.position;
  for (let at = farFrom * 3; at < pos.count; at += each * 3) {
    const end = Math.min(pos.count, at + each * 3);
    for (let c = 0; c < 3; c++) {
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = at; i < end; i++) {
        const v = pos.getComponent(i, c);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      const [a, b] = [was.min.getComponent(c), was.max.getComponent(c)];
      const [p, q] = [to.min.getComponent(c), to.max.getComponent(c)];
      const size = Math.min(1, (q - p) / Math.max(hi - lo, 1e-6));
      const slack = b - a - (hi - lo);
      const place = slack > 1e-6 ? (lo - a) / slack : 0.5; // 0 for the card that touches the near side of the box, 1 for the far side's
      const from = p + place * (q - p - (hi - lo) * size);
      for (let i = at; i < end; i++) pos.setComponent(i, c, from + (pos.getComponent(i, c) - lo) * size);
    }
  }
  return far;
}

/**
 * The far version of a tree model: the same meshes and materials with each opaque mesh's triangles simplified (`FAR_OAK_BARK`) and each blended
 * one thinned to cards (`thinCards`) that fill the box the near ones do (`fitCards`, #1570: they stood a quarter wider). A group, placed where `root` is, for `instanceModel` to scatter like the near one so their tiles match.
 */
export function farTree(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const group = new THREE.Group();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo: THREE.BufferGeometry = o.geometry;
    if (isLeafy(o.material, true)) {
      const far = new THREE.Mesh(fitCards(thinCards(geo), 0, geo.index ? geo.toNonIndexed() : geo, 0), o.material);
      far.applyMatrix4(o.matrixWorld);
      group.add(far);
      return;
    }
    // The bark as it stands in the tree, so its cells' height is up it.
    group.add(new THREE.Mesh(simplifyGeometry(geo.clone().applyMatrix4(o.matrixWorld), FAR_OAK_BARK, OAK_CELL, 1.03), o.material));
  });
  return group;
}

/**
 * The leaf clumps of `geo` (the parts of it that share no vertex), as lists of triangle numbers, in the order they first appear.
 */
function clumps(geo: THREE.BufferGeometry): number[][] {
  const index = geo.index ? geo.index.array : null;
  const vertex = (t: number, k: number): number => (index ? index[t * 3 + k] : t * 3 + k);
  const parent = new Int32Array(geo.attributes.position.count).map((_, i) => i);
  const root = (v: number): number => {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]];
    return v;
  };
  for (let t = 0; t < trianglesOf(geo); t++) {
    parent[root(vertex(t, 1))] = root(vertex(t, 0));
    parent[root(vertex(t, 2))] = root(vertex(t, 0));
  }
  const out = new Map<number, number[]>();
  for (let t = 0; t < trianglesOf(geo); t++) {
    const r = root(vertex(t, 0));
    let list = out.get(r);
    if (!list) out.set(r, (list = []));
    list.push(t);
  }
  return [...out.values()];
}

/**
 * A mesh of separate leaf clumps with one clump in `keep` left, each grown by `grow` about its middle, as a plain list of triangles with every
 * attribute as it was: the leaf texture and the shading stay the bush's own, and the bigger clumps fill the gaps (as `thinCards` does for the oak).
 */
export function thinClumps(geo: THREE.BufferGeometry, keep = FAR_CLUMP_KEEP, grow = FAR_CLUMP_GROW): THREE.BufferGeometry {
  const names = Object.keys(geo.attributes);
  const index = geo.index ? geo.index.array : null;
  const vertex = (t: number, k: number): number => (index ? index[t * 3 + k] : t * 3 + k);
  const pos = geo.attributes.position;
  const kept = clumps(geo).filter((_, i) => i % keep === 0);
  const count = kept.reduce((n, c) => n + c.length, 0) * 3;
  const arrays = names.map((n) => new Float32Array(count * geo.attributes[n].itemSize));
  let at = 0;
  for (const clump of kept) {
    const verts = clump.flatMap((t) => [vertex(t, 0), vertex(t, 1), vertex(t, 2)]);
    const mid = [0, 1, 2].map((c) => verts.reduce((s, v) => s + pos.array[v * 3 + c], 0) / verts.length);
    for (const v of verts) {
      names.forEach((n, j) => {
        const a = geo.attributes[n];
        for (let c = 0; c < a.itemSize; c++) {
          let value = a.array[v * a.itemSize + c];
          if (n === 'position') value = mid[c] + (value - mid[c]) * grow;
          arrays[j][at * a.itemSize + c] = value;
        }
      });
      at++;
    }
  }
  const out = new THREE.BufferGeometry();
  names.forEach((n, j) => out.setAttribute(n, new THREE.BufferAttribute(arrays[j], geo.attributes[n].itemSize)));
  return out;
}

/**
 * The far version of the farm's bush (#837): its leaves are 15 clumps, not cards, so every other clump is kept, grown to fill the gap (`thinClumps`),
 * with the same material. (Clustering it as the oak's trunk is smeared the leaf texture into smooth pale lumps that stood out of the hedge.)
 */
export function farBush(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const group = new THREE.Group();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const far = new THREE.Mesh(thinClumps(o.geometry), o.material);
    far.applyMatrix4(o.matrixWorld);
    group.add(far);
  });
  return group;
}

/**
 * The far version of a tree whose stems and leaf cards are one mesh (#1004: the tree kit's hawthorn, landmarkProps.ts `hawthornModel`): the first
 * `geometry.userData.solid` triangles, the stems, simplified, and the cards after them thinned as the oak's are (`thinCards`), back in one mesh with the
 * same material, so a far tile is one draw as the near one is. A tree that brings its own few far stems (`geometry.userData.farStems`) keeps those, as three
 * thin stems simplified together went altogether, and its cards are fitted to the near ones' box (`fitCards`). A mesh without `solid` is done as `farTree` does it.
 */
export function farSprayTree(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const group = new THREE.Group();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const solid: unknown = o.geometry.userData.solid;
    let geo: THREE.BufferGeometry;
    if (typeof solid !== 'number') geo = isLeafy(o.material, false) ? thinCards(o.geometry) : simplifyGeometry(o.geometry);
    else {
      const part = (from: number, to: number): THREE.BufferGeometry => sliceTriangles(o.geometry, from, to);
      const all = trianglesOf(o.geometry);
      const light: unknown = o.geometry.userData.farStems;
      const stems = light instanceof THREE.BufferGeometry ? light : simplifyGeometry(part(0, solid), 40).toNonIndexed();
      const cards = part(solid, all);
      geo = mergeGeometries([stems, fitCards(thinCards(cards), 0, cards, 0)]);
    }
    const far = new THREE.Mesh(geo, o.material);
    far.applyMatrix4(o.matrixWorld);
    group.add(far);
  });
  return group;
}
