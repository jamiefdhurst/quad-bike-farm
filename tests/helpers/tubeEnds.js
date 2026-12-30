import * as THREE from 'three';

// Whether a tube's cut end shows (#2333). A rack's bar can touch the rail that holds it and still have its flat end lying over it, open to the eye
// from above: touching is not enough, the whole round of the cut has to be inside the rail, or turned into it. `sweepGeometry` closes a tube
// with a flat fan of triangles round the end's middle, so the ends are found from the mesh itself, and nothing has to list them.

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** Every flat round end in a mesh, in the world: its middle, the way it faces and the corners round it. */
export function tubeEnds(mesh) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry;
  const at = (i, v) => v.fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i) : i);
  const n = g.index ? g.index.count : g.attributes.position.count;
  const ends = [];
  let run = null;
  const close = () => { if (run && run.ring.length >= 5 && run.last.distanceTo(run.ring[0]) < 1e-5) ends.push(run); run = null; };
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [at(i, _a).clone(), at(i + 1, _b).clone(), at(i + 2, _c).clone()];
    const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    // The fan goes round one way or the other, so the next triangle starts where the last one ended, by its second corner or its third.
    const same = run && a.distanceTo(run.middle) < 1e-6 && face.dot(run.out) > 0.999;
    const on = same && (b.distanceTo(run.last) < 1e-5 ? c : c.distanceTo(run.last) < 1e-5 ? b : null);
    if (on) { run.ring.push(run.last); run.last = on; continue; }
    close();
    run = { middle: a, out: face, ring: [b], last: c, first: [b, c] };
    // (which way it goes shows at its second triangle: if that starts from this one's second corner, it was the other way round)
    const j = i + 3;
    if (j < n && at(j, _a).distanceTo(a) < 1e-6 && at(j + 2, _c).distanceTo(b) < 1e-5) { run.ring = [c]; run.last = b; }
  }
  close();
  return ends.map((e) => ({
    mesh: mesh.name,
    middle: e.middle.applyMatrix4(mesh.matrixWorld),
    out: e.out.transformDirection(mesh.matrixWorld),
    ring: e.ring.map((p) => p.applyMatrix4(mesh.matrixWorld)),
  }));
}

/** Rays the inside of a solid is told by: a point is in one when it goes out through more faces than it comes in by. */
const WAYS = [[0.31, 0.94, 0.14], [-0.82, 0.37, 0.43], [0.47, -0.52, -0.71]].map((w) => new THREE.Vector3(...w).normalize());
const ray = new THREE.Raycaster();

/** Whether a point is inside any of the solids in `meshes` (each mesh's material drawn from both sides while it is asked). */
export function inside(point, meshes) {
  const votes = WAYS.filter((way) => {
    ray.set(point, way);
    let out = 0;
    for (const m of meshes) {
      const side = m.material.side;
      m.material.side = THREE.DoubleSide;
      const seen = new Set(); // (a ray through the edge between two triangles meets both)
      for (const h of ray.intersectObject(m, false)) {
        const s = Math.sign(h.face.normal.clone().transformDirection(m.matrixWorld).dot(way));
        const key = `${h.distance.toFixed(6)},${s}`;
        if (!seen.has(key)) out += s;
        seen.add(key);
      }
      m.material.side = side;
    }
    return out > 0;
  });
  return votes.length >= 2;
}

/**
 * The tube ends in `tubes` whose cut can be seen: those with any of the round, taken half a millimetre past the end and 4% in from the edge,
 * outside every solid in `solids`. As [mesh, the middle to the millimetre, how many of its corners show].
 */
export function openTubeEnds(tubes, solids) {
  return tubes.flatMap(tubeEnds).flatMap((e) => {
    const bare = e.ring.filter((p) => !inside(p.clone().lerp(e.middle, 0.04).addScaledVector(e.out, 0.0005), solids));
    return bare.length ? [`${e.mesh} at ${e.middle.toArray().map((v) => v.toFixed(3)).join(', ')}: ${bare.length} of ${e.ring.length}`] : [];
  });
}
