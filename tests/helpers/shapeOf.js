import * as THREE from 'three';

// What a rebuilt bike's shape test measures its model with (#2340, #2339): how far its surface is from a point marked in photos, and what a part goes through as it moves.

/** Everything drawn under an object. */
export const meshes = (o) => { const all = []; o.traverseVisible((m) => { if (m.isMesh) all.push(m); }); return all; };

/** How far a mesh's surface is from a point in the world. */
export function distance(mesh, p) {
  const local = mesh.worldToLocal(p.clone());
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const t = new THREE.Triangle();
  const hit = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < g.attributes.position.count; i += 3) {
    t.setFromAttributeAndIndices(g.attributes.position, i, i + 1, i + 2);
    best = Math.min(best, t.closestPointToPoint(local, hit).distanceTo(local));
  }
  return best;
}

/** A mesh's triangles' corners in the world, in threes. */
export const corners = (o) => { const { position } = o.geometry.attributes; const { index } = o.geometry; return Array.from({ length: index ? index.count : position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld)); };

/** What `moving` goes through as it is posed (each pose moves a corner in the world), its edges against every face still there near it, but where `joint` says they are meant to meet. */
export function goesThrough(model, moving, poses, reach, joint) {
  const own = new Set(moving);
  const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const label = (o) => o.name || `${o.parent.name} #${o.material.color?.getHexString()}`;
  const fixed = meshes(model).filter((o) => !own.has(o)).map((o) => {
    const c = corners(o);
    const near = [];
    for (let i = 0; i < c.length; i += 3) if (reach.intersectsTriangle(new THREE.Triangle(c[i], c[i + 1], c[i + 2]))) near.push(c[i], c[i + 1], c[i + 2]);
    return Object.assign(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(near), both), { name: label(o) });
  }).filter((m) => m.geometry.attributes.position.count);
  fixed.forEach((m) => m.updateMatrixWorld());
  const ray = new THREE.Raycaster();
  const through = new Set();
  poses.forEach((pose, k) => moving.forEach((o) => {
    const tris = corners(o).map(pose);
    for (let i = 0; i < tris.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = tris[i + e];
      const way = tris[i + ((e + 1) % 3)].clone().sub(a);
      const far = way.length();
      if (far < 1e-5) continue;
      ray.set(a, way.divideScalar(far));
      ray.far = far;
      for (const h of ray.intersectObjects(fixed, false)) if (!joint(h.point)) through.add(`${label(o)} through ${h.object.name} at ${h.point.toArray().map((v) => v.toFixed(2))}, pose ${k}`);
    }
  }));
  return [...through].slice(0, 20);
}
