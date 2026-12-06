import * as THREE from 'three';
import { quickRays } from './rays.js';

// Her legs where she sits on something that isn't a seat (#611): the points of every piece she wears on her legs (her own skin, her shorts,
// her wellies, a coat's skirt), posed as the game sits her, and how far each goes into what she sits on. Rest spots are measured against
// their surface's solid shapes (src/npc/sitSpots.js); a vehicle's seats against the vehicle's own meshes.

const LEG = /^(Left|Right)(UpLeg|Leg|Foot|ToeBase|Toe_End)$/;
const STRIDE = 2; // every other point of a piece: plenty for a leg, and half the rays

/** The pieces she has on that move with her legs, by name: { mesh, points: [vertex index, 'thigh' | 'shin', the bone it moves with] }. */
export function legPieces(rig) {
  const out = [];
  rig.root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible) return;
    const si = o.geometry.attributes.skinIndex;
    const sw = o.geometry.attributes.skinWeight;
    const bones = o.skeleton.bones;
    const drawn = o.geometry.index ? new Set(o.geometry.index.array) : null;
    const points = [];
    for (let i = 0; i < si.count; i += STRIDE) {
      if (drawn && !drawn.has(i)) continue;
      let best = 0;
      let bone = -1;
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(i, k);
        if (w > best) [best, bone] = [w, si.getComponent(i, k)];
      }
      const m = LEG.exec(bones[bone]?.name ?? '');
      if (m) points.push([i, m[2] === 'UpLeg' ? 'thigh' : 'shin', bones[bone]]);
    }
    if (points.length) out.push({ mesh: o, points });
  });
  return out;
}

/** Each leg point of `pieces` as posed now, in world space: { p, part, piece, bone } (`bone` the nearest point on its bone, inside her). */
export function legPoints(pieces) {
  const out = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const line = new THREE.Line3();
  for (const { mesh, points } of pieces) {
    mesh.updateMatrixWorld(true);
    for (const [i, part, bone] of points) {
      const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      bone.getWorldPosition(a);
      const child = bone.children.find((c) => c.isBone);
      if (child) child.getWorldPosition(b);
      else b.copy(a);
      line.set(a, b);
      out.push({ p, part, piece: mesh.name, bone: line.closestPointToPoint(p, true, new THREE.Vector3()) });
    }
  }
  return out;
}

/** Sits her as SitIdle sits her, thighs spread by `spread`, then whatever `after` does (her feet put on their marks). */
export function sitPose(rig, spread = 0, after = null) {
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play('SitIdle', { fade: 0 });
  rig.mixer.update(0);
  rig.legSpread = spread;
  rig.applyProcedural(0);
  rig.root.updateMatrixWorld(true);
  after?.();
  rig.root.updateMatrixWorld(true);
}

const LIGHT = /beam|glow|halo/i; // a lamp's light, drawn as a cone or a sprite: not anything solid
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => new THREE.Vector3(...d));
const ray = new THREE.Raycaster();

/**
 * A vehicle's meshes as solids to measure against: `depth(p)` is how far a world point is inside any of them (0 outside). A point is inside a
 * mesh when all six rays out along the axes cross it an odd number of times, so a part that isn't closed (a fender's shell, a rack's open
 * tubes round a point above the rack) is not counted; how deep is the nearest of its walls along those rays. Only meshes whose box holds the
 * point are tried. `crossed(a, b)` is the first surface of any mesh the segment from a to b passes through, or null: a leg's bone through a
 * thin panel, which no point of her skin is inside.
 */
export function solids(model, leaveOut) {
  const meshes = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh || leaveOut.has(o) || !o.visible || o.isSkinnedMesh || LIGHT.test(o.name)) return;
    meshes.push({ mesh: o, box: new THREE.Box3().setFromObject(o) });
  });
  quickRays(model);
  return {
    depth(p) {
      let deepest = 0;
      let what = null;
      for (const { mesh, box } of meshes) {
        if (!box.containsPoint(p)) continue;
        let odd = 0;
        let near = Infinity;
        for (const d of DIRS) {
          ray.set(p, d);
          const hits = ray.intersectObject(mesh, false);
          if (hits.length % 2) odd++;
          if (hits.length) near = Math.min(near, hits[0].distance);
        }
        if (odd === 6 && near > deepest) [deepest, what] = [near, mesh.name || mesh.parent?.name || '(unnamed)'];
      }
      return { depth: deepest, what };
    },
    /**
     * How far a point of her skin is past a surface between it and its bone (her leg's middle, which is in her), measured square to that
     * surface: through a fender's shell or into a seat's top, whether or not the part is closed. { depth, what }.
     */
    through(p, bone) {
      const d = p.clone().sub(bone);
      const len = d.length();
      if (len < 1e-6) return { depth: 0, what: null };
      ray.set(bone, d.divideScalar(len));
      ray.far = len;
      const seg = new THREE.Box3().setFromPoints([bone, p]);
      let first = null;
      for (const { mesh, box } of meshes) {
        if (!box.intersectsBox(seg)) continue;
        const hit = ray.intersectObject(mesh, false)[0];
        if (hit && (!first || hit.distance < first.distance)) first = { hit, what: mesh.name || mesh.parent?.name || '(unnamed)' };
      }
      ray.far = Infinity;
      if (!first) return { depth: 0, what: null };
      // How far past the surface, square to it: along the line a point just under a seat's top would read as deep as the line is slanted.
      const { hit } = first;
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      let depth = Math.abs(p.clone().sub(hit.point).dot(n));
      // Nor deeper than its nearest wall along the axes: a line into a narrow seat through its side would read as the distance to that side.
      for (const dir of DIRS) {
        ray.set(p, dir);
        ray.far = depth;
        const h = ray.intersectObject(hit.object, false)[0];
        if (h) depth = Math.min(depth, h.distance);
      }
      ray.far = Infinity;
      return { depth, what: first.what };
    },
    crossed(a, b) {
      const d = b.clone().sub(a);
      const len = d.length();
      ray.set(a, d.normalize());
      ray.far = len;
      const seg = new THREE.Box3().setFromPoints([a, b]);
      for (const { mesh, box } of meshes) {
        if (!box.intersectsBox(seg)) continue;
        const hit = ray.intersectObject(mesh, false)[0];
        if (hit) {
          ray.far = Infinity;
          return mesh.name || mesh.parent?.name || '(unnamed)';
        }
      }
      ray.far = Infinity;
      return null;
    },
  };
}

const BONES = [['UpLeg', 'Leg'], ['Leg', 'Foot'], ['Foot', 'ToeBase'], ['ToeBase', 'Toe_End']];

/** Each leg bone of hers that passes through a surface of `vehicle` (solids), as a line. */
export function bonesThrough(rig, vehicle) {
  const out = [];
  for (const side of ['Left', 'Right']) {
    for (const [from, to] of BONES) {
      const a = rig.bones[side + from]?.getWorldPosition(new THREE.Vector3());
      const b = (rig.bones[side + to] ?? rig.model?.getObjectByName(side + to))?.getWorldPosition(new THREE.Vector3());
      if (!a || !b) continue;
      const what = vehicle.crossed(a, b);
      if (what) out.push(`${side}${from} bone through ${what}`);
    }
  }
  return out;
}

/**
 * How far into what she sits on (more than `allow` { thigh, shin }) her legs go: [] or a line for each piece and part that does,
 * worst first. `depthOf(p, bone)` gives { depth, what } for a point of her and the nearest point on its bone.
 */
export function legsInto(pieces, depthOf, allow) {
  const worst = new Map();
  for (const { p, part, piece, bone } of legPoints(pieces)) {
    const { depth, what } = depthOf(p, bone);
    if (depth <= allow[part]) continue;
    const key = `${piece} ${part}`;
    if (!worst.has(key) || worst.get(key).depth < depth) worst.set(key, { depth, what, at: p.clone() });
  }
  return [...worst.entries()].sort((a, b) => b[1].depth - a[1].depth).map(([k, { depth, what, at }]) => `${k} ${Math.round(depth * 1000)} mm into ${what}${process.env.SIT_AT ? ` at ${at.toArray().map((n) => n.toFixed(2))}` : ''}`);
}
