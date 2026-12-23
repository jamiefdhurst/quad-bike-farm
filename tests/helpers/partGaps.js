import * as THREE from 'three';

// Whether a model's parts are joined (#1396): every mesh of an unmerged model is a part, and a part is joined to another when some point of one is
// within `gap` of the other (they touch, overlap or pass into each other). `partGaps` names each part that stands clear of every other by more than
// that, with how far its nearest is, and each part that can't be reached from the ground (y within `gap` of the model's origin) through joined
// parts, as a group of parts can float together. Distances are exact between the triangles, so a board crossing another counts as joined even
// where none of its corners is near the other.

const v = () => new THREE.Vector3();
const [p, _q, _r, e1, e2, h, s, qv, d1, d2, rr, c1, c2] = Array.from({ length: 13 }, v);
const tri = new THREE.Triangle();

/** Each mesh's triangles in the model's frame, with the box round each. */
function partsOf(group) {
  group.updateMatrixWorld(true);
  const parts = [];
  group.traverse((o) => {
    if (!o.isMesh || !o.visible || (o.material && o.material.visible === false)) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const pos = geo.attributes.position;
    const tris = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(o.matrixWorld));
      if (t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).lengthSq() < 1e-14) continue; // a sliver with no area
      tris.push({ t, box: new THREE.Box3().setFromPoints(t) });
    }
    if (!tris.length) return;
    const box = new THREE.Box3();
    for (const x of tris) box.union(x.box);
    parts.push({ name: o.name || `${o.geometry.type}#${parts.length}`, tris, box });
  });
  return parts;
}

const boxGap = (a, b) => Math.hypot(
  Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x),
  Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y),
  Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z),
);

/** Whether segment a-b passes through triangle t (Moller-Trumbore, the hit between a and b). */
function segmentHits(a, b, t) {
  rr.subVectors(b, a);
  e1.subVectors(t[1], t[0]);
  e2.subVectors(t[2], t[0]);
  h.crossVectors(rr, e2);
  const det = e1.dot(h);
  if (Math.abs(det) < 1e-12) return false;
  const f = 1 / det;
  s.subVectors(a, t[0]);
  const u = f * s.dot(h);
  if (u < 0 || u > 1) return false;
  qv.crossVectors(s, e1);
  const w = f * rr.dot(qv);
  if (w < 0 || u + w > 1) return false;
  const k = f * e2.dot(qv);
  return k >= 0 && k <= 1;
}

/** The distance between segments a-b and c-d. */
function segmentGap(a, b, c, d) {
  d1.subVectors(b, a);
  d2.subVectors(d, c);
  rr.subVectors(a, c);
  const A = d1.dot(d1);
  const E = d2.dot(d2);
  const F = d2.dot(rr);
  let sN;
  let tN;
  if (A < 1e-14 && E < 1e-14) return a.distanceTo(c);
  if (A < 1e-14) {
    sN = 0;
    tN = Math.min(1, Math.max(0, F / E));
  } else {
    const C = d1.dot(rr);
    if (E < 1e-14) {
      tN = 0;
      sN = Math.min(1, Math.max(0, -C / A));
    } else {
      const B = d1.dot(d2);
      const den = A * E - B * B;
      sN = den > 1e-14 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0;
      tN = (B * sN + F) / E;
      if (tN < 0) {
        tN = 0;
        sN = Math.min(1, Math.max(0, -C / A));
      } else if (tN > 1) {
        tN = 1;
        sN = Math.min(1, Math.max(0, (B - C) / A));
      }
    }
  }
  c1.copy(a).addScaledVector(d1, sN);
  c2.copy(c).addScaledVector(d2, tN);
  return c1.distanceTo(c2);
}

/** The distance between two triangles: 0 where one passes through the other. */
export function triangleGap(a, b) {
  for (let i = 0; i < 3; i++) {
    if (segmentHits(a[i], a[(i + 1) % 3], b)) return 0;
    if (segmentHits(b[i], b[(i + 1) % 3], a)) return 0;
  }
  let best = Infinity;
  for (const [from, to] of [[a, b], [b, a]]) {
    tri.set(to[0], to[1], to[2]);
    for (const x of from) best = Math.min(best, tri.closestPointToPoint(x, p).distanceTo(x));
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) best = Math.min(best, segmentGap(a[i], a[(i + 1) % 3], b[j], b[(j + 1) % 3]));
  return best;
}

/** The distance between two parts, looking no further than `limit` (Infinity past it). */
function partGap(a, b, limit) {
  if (boxGap(a.box, b.box) > limit) return Infinity;
  let best = Infinity;
  for (const x of a.tris) {
    if (boxGap(x.box, b.box) > Math.min(best, limit)) continue;
    for (const y of b.tris) {
      if (boxGap(x.box, y.box) > Math.min(best, limit)) continue;
      best = Math.min(best, triangleGap(x.t, y.t));
      if (best === 0) return 0;
    }
  }
  return best;
}

/**
 * The parts of `group` (unmerged) that stand clear: `{ clear: [{ part, nearest }], floating: [part] }`, `nearest` in metres to the nearest other
 * part (looked for up to a metre), `floating` the parts no chain of joins reaches from the ground. `gap` is how near counts as joined (2 cm).
 */
export function partGaps(group, { gap = 0.02, ground = 0 } = {}) {
  const parts = partsOf(group);
  const joins = parts.map(() => []);
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      if (partGap(parts[i], parts[j], gap) <= gap) {
        joins[i].push(j);
        joins[j].push(i);
      }
    }
  }
  const clear = [];
  parts.forEach((part, i) => {
    if (joins[i].length) return;
    let nearest = Infinity;
    parts.forEach((other, j) => {
      if (j !== i) nearest = Math.min(nearest, partGap(part, other, Math.min(nearest, 1)));
    });
    clear.push({ part: part.name, nearest: Number(nearest.toFixed(3)) });
  });
  const reached = parts.map((part) => part.box.min.y <= ground + gap);
  const todo = parts.flatMap((_, i) => (reached[i] ? [i] : []));
  while (todo.length) {
    for (const j of joins[todo.pop()]) {
      if (!reached[j]) {
        reached[j] = true;
        todo.push(j);
      }
    }
  }
  return { clear, floating: parts.filter((_, i) => !reached[i]).map((part) => part.name), parts: parts.length };
}
