import * as THREE from 'three';

// Quicker rays for the tests that fire thousands at a model (#1183).
//
// Three tests a ray against a mesh's bounding sphere, then its bounding box if the geometry has one, and then against every triangle in
// it. A vehicle's merged parts are a few meshes of thousands of triangles that reach from end to end, so a ray anywhere near the vehicle
// tried every one of them: most of the time in the damage and hole tests went there. `quickRays` cuts each large mesh's triangles into runs
// of CHUNK in their own order, each with its own box, and has the mesh's raycast try only the runs whose box the ray passes through, by
// three's own raycast over that run (the geometry's draw range). A triangle in a run the ray misses cannot be hit, and the runs are tried in
// order, so the hits are the same ones in the same order as three's own (#1183 compared the rusty donors' damage to six places).

//
// Since #2022 the runs are 8 triangles, tight round a curved garment where 32 in a row could reach half way round her, and are boxed again
// in groups of 16, so a ray tries a group's box before its runs'. Runs it passes through one after another are tried as one range, which is
// the same triangles in the same order. And a short ray (`far`) skips a box it only reaches past its end.

const RUN = 8 * 3; // indices in a run: 8 triangles
const GROUP = 16; // runs boxed together
const _inverse = new THREE.Matrix4();
const _ray = new THREE.Ray();
const _v = new THREE.Vector3();

/** Gives every mesh under `root` a bounding box and every large one runs of triangles to raycast by. Call once the model is built. Returns `root`. */
export function quickRays(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    // Only a plain mesh of one material: a skinned or morphed mesh moves its vertices when drawn, an instanced one has its own raycast, and
    // one with several materials tries its triangles a group at a time.
    if (o.raycast !== THREE.Mesh.prototype.raycast || o.isSkinnedMesh || Array.isArray(o.material) || g.morphAttributes.position) return;
    const pos = g.attributes.position;
    const index = g.index;
    const n = index ? index.count : pos.count;
    if (n <= 64 * 3) return; // (three's own is quick enough for a small one)
    const groups = [];
    for (let s = 0; s < n; s += RUN * GROUP) {
      const group = { box: new THREE.Box3(), runs: [] };
      for (let r = s; r < Math.min(n, s + RUN * GROUP); r += RUN) {
        const e = Math.min(n, r + RUN);
        const box = new THREE.Box3();
        for (let j = r; j < e; j++) box.expandByPoint(_v.fromBufferAttribute(pos, index ? index.getX(j) : j));
        group.runs.push({ s: r, e, box });
        group.box.union(box);
      }
      groups.push(group);
    }
    const versions = [pos.version, index?.version];
    const whole = g.drawRange;
    const range = { start: 0, count: 0 };
    o.raycast = function (raycaster, intersects) {
      // Should the geometry change or be replaced after this, the runs are out of date: three's own raycast, then.
      if (this.geometry !== g || pos.version !== versions[0] || index?.version !== versions[1] || g.drawRange !== whole || whole.start % 3) return THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
      _inverse.copy(this.matrixWorld).invert();
      _ray.copy(raycaster.ray).applyMatrix4(_inverse);
      const from = whole.start;
      const to = Math.min(n, whole.start + whole.count);
      // A short ray (`far`) skips a box it only reaches past its end: where it enters the box (from outside it) is further in the world
      // than `far`, with a hair to spare, so every hit three would find in it is too, and three drops those (#2022).
      const short = Number.isFinite(raycaster.far);
      const beyond = raycaster.far * (1 + 1e-6) + 1e-6;
      const meets = (box) => {
        if (!short || box.containsPoint(_ray.origin)) return _ray.intersectsBox(box);
        return !!_ray.intersectBox(box, _v) && _v.applyMatrix4(this.matrixWorld).distanceTo(raycaster.ray.origin) <= beyond;
      };
      let start = -1; // the first index of the runs met one after another and not yet tried
      let end = -1;
      const tryMet = () => {
        if (start < 0) return;
        range.start = start;
        range.count = end - start;
        THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
        start = -1;
      };
      g.drawRange = range;
      try {
        for (const group of groups) {
          if (!meets(group.box)) {
            tryMet();
            continue;
          }
          for (const run of group.runs) {
            if (run.e <= from || run.s >= to || !meets(run.box)) {
              tryMet();
              continue;
            }
            if (start < 0) start = Math.max(run.s, from); // (a run met follows straight on from the one before, as one not met is tried first)
            end = Math.min(run.e, to);
          }
        }
        tryMet();
      } finally {
        g.drawRange = whole;
      }
    };
  });
  return root;
}
