import * as THREE from 'three';

// What of a vehicle's model stands in the air (#2338). The parts of a model are merged by what they are made of, so a bolt, a strap or a rib that
// touches nothing hides in a mesh that does: this takes every mesh apart into the pieces its triangles make, and finds those that reach nothing else.

const KEY = 1e4; // corners within a tenth of a millimetre are one

/** Each piece of a mesh, joined by its corners: its triangles' corners in the world and its box. */
function pieces(mesh) {
  const { position } = mesh.geometry.attributes;
  const { index } = mesh.geometry;
  const n = index ? index.count : position.count;
  const [at, ids, points, up] = [[], new Map(), [], []];
  const root = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    const key = `${Math.round(p.x * KEY)},${Math.round(p.y * KEY)},${Math.round(p.z * KEY)}`;
    if (!ids.has(key)) { ids.set(key, points.length); up.push(points.length); points.push(p); }
    at.push(ids.get(key));
    if (i % 3) up[root(at[i])] = root(at[i - 1]);
  }
  const groups = new Map();
  for (let i = 0; i < n; i += 3) {
    const r = root(at[i]);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(new THREE.Triangle(...[0, 1, 2].map((k) => points[at[i + k]])));
  }
  return [...groups.values()].map((tris) => ({ mesh, tris, box: new THREE.Box3().setFromPoints(tris.flatMap((t) => [t.a, t.b, t.c])) }));
}

const [_q, _s] = [new THREE.Vector3(), new THREE.Line3()];
const _b = new THREE.Box3();
/** Whether two pieces come within `gap`: a corner or a middle of an edge of one by the other's surface, or an edge of one through it. */
function touch(a, b, gap) {
  if (!_b.copy(a.box).expandByScalar(gap).intersectsBox(b.box)) return false;
  const near = (from, to) => {
    const room = to.box.clone().expandByScalar(gap);
    const tris = to.tris.filter((t) => _b.copy(from.box).expandByScalar(gap).intersectsTriangle(t));
    const ray = new THREE.Ray();
    for (const t of from.tris) {
      if (!room.intersectsTriangle(t)) continue;
      for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
        _s.set(p, q);
        const long = _s.distance();
        if (long < 1e-6) continue;
        ray.set(p, q.clone().sub(p).divideScalar(long));
        for (const o of tris) {
          if (o.closestPointToPoint(p, _q).distanceTo(p) < gap) return true;
          if (ray.intersectTriangle(o.a, o.b, o.c, false, _q) && _q.distanceTo(p) < long) return true;
        }
      }
    }
    return false;
  };
  return near(a, b) || near(b, a);
}

/** The pieces of the visible `model` that aren't joined, by touching within `gap` metres, to the biggest lot of it: what each is called or made of, and where. */
export function looseParts(model, gap = 0.0015, skip = () => false) {
  model.updateMatrixWorld(true);
  const all = [];
  model.traverseVisible((o) => { if (o.isMesh && !skip(o)) all.push(...pieces(o)); });
  const seen = new Set();
  let most = [];
  const lots = [];
  for (const p of all) {
    if (seen.has(p)) continue;
    const lot = [p];
    seen.add(p);
    for (let i = 0; i < lot.length; i++) for (const o of all) if (!seen.has(o) && touch(lot[i], o, gap)) { seen.add(o); lot.push(o); }
    lots.push(lot);
    if (lot.length > most.length) most = lot;
  }
  const name = ({ mesh, box }) => `${mesh.name || `(${mesh.parent.name}, #${mesh.material.color?.getHexString()})`} at ${box.getCenter(_q).toArray().map((v) => v.toFixed(3)).join(', ')}`;
  return lots.filter((l) => l !== most).flatMap((l) => l.map(name));
}
