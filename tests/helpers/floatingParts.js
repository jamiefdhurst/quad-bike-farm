import * as THREE from 'three';

// Which of a model's parts hang on nothing (#1543): each mesh is held if it is in the ground or touches one that is held (at one end of it is enough), by the parts themselves and not the boxes round them. Boxes
// passed the pub's picnic table, whose braces stopped 24 cm short of its legs: a splayed leg's box takes in all the air beside it.

const TOUCH = 0.004; // m between two surfaces taken as touching
const STEP = 0.012; // m between the points tried along an edge

/** A mesh's triangles in the world, and points along all of their edges. */
function partOf(mesh) {
  const pos = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.index;
  const at = (i) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
  const tris = [];
  const points = [];
  const seen = new Set();
  const key = (v) => `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
  for (let i = 0; i < (index ?? pos).count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    const t = new THREE.Triangle(a, b, c);
    tris.push({ t, box: new THREE.Box3().setFromPoints([a, b, c]).expandByScalar(TOUCH) });
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = [key(p), key(q)].sort().join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const n = Math.max(1, Math.ceil(p.distanceTo(q) / STEP));
      for (let j = 0; j <= n; j++) points.push(p.clone().lerp(q, j / n));
    }
  }
  return { tris, points, box: new THREE.Box3().setFromPoints(points).expandByScalar(TOUCH) };
}

const near = (points, other) => {
  const on = new THREE.Vector3();
  return points.some((p) => other.box.containsPoint(p) && other.tris.some(({ t, box }) => box.containsPoint(p) && t.closestPointToPoint(p, on).distanceTo(p) < TOUCH));
};

const meet = (a, b) => a.box.intersectsBox(b.box) && (near(b.points, a) || near(a.points, b));

/** Whether any of the meshes `a` meets any of the meshes `b`, by the parts themselves (their matrices up to date). */
export function anyMeet(a, b) {
  const [p, q] = [a.map(partOf), b.map(partOf)];
  return p.some((x) => q.some((y) => meet(x, y)));
}

/** The meshes under `model`, by their order in it, that neither reach the ground (`groundAt(x, z)`, the world's) nor touch one that does, through any number of others. */
export function floatingParts(model, groundAt) {
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse((o) => { if (o.isMesh) parts.push(partOf(o)); });
  const held = new Set(parts.flatMap((p, i) => (p.points.some((v) => v.y <= groundAt(v.x, v.z) + TOUCH) ? [i] : [])));
  const queue = [...held];
  while (queue.length) {
    const a = parts[queue.pop()];
    parts.forEach((b, j) => {
      if (held.has(j) || !meet(a, b)) return;
      held.add(j);
      queue.push(j);
    });
  }
  return parts.map((_, i) => i).filter((i) => !held.has(i));
}
