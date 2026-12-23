import * as THREE from 'three';
import { LAYOUT } from '../../src/world/layout.ts';
import { createTerrainHeight } from '../../src/world/terrainHeight.ts';
import { createFields } from '../../src/world/fields.ts';
import { Track } from '../../src/world/track.ts';
import { roadNetwork } from '../../src/world/roads.ts';
import { streamFor } from '../../src/world/propStreams.ts';
import { boxCorners, circleCorners } from '../../src/world/farmPlacement.ts';
import { buildQuarry } from '../../src/world/quarryProps.ts';
import { buildHill } from '../../src/world/hillProps.ts';
import { buildWoods } from '../../src/world/woodsProps.ts';
import { buildFieldLandmarks } from '../../src/world/landmarkProps.ts';

// The pit's, the hill's, the wood's and the landmarks' builders (#1229) built as buildProps runs them, on the farm's ground from each one's own stream,
// keeping every collider they make, a fixed box or one made in the physics world: for the tests that hold them still (pitHillWoodStill.test.js) and
// hold the placement list to them (pitHillWoodListed.test.js). The document must be stubbed with a fake canvas first (`vi.stubGlobal('document', ...)`).

export const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
export const fields = createFields(LAYOUT);
const roads = roadNetwork(LAYOUT);
export const BUILDERS = { buildQuarry, buildHill, buildWoods, buildFieldLandmarks };

/** The builder's function that made a collider (the nearest in src/world on the stack), for a failure to name. */
function maker() {
  const line = (new Error().stack ?? '').split('\n').slice(2).find((l) => l.includes('/src/world/')) ?? '';
  return line.trim().replace(/^at /, '').split(' ')[0];
}

const stand = () => ({ scene: new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1)), scenes: [], animations: [] });

/**
 * A stand-in for Rapier's collider descriptions that keeps what each is: its shape and sizes (`args`, a hull's points), where it was put (`at`) and
 * how it was turned (`turn`, a quaternion), and any other setting asked of it by name.
 */
function fakeRapier() {
  const desc = (shape, args) => {
    const d = { shape, args: Array.from(args, (a) => (a instanceof Float32Array ? Array.from(a) : a)), at: [0, 0, 0], turn: null, set: [] };
    const self = new Proxy(d, {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'setTranslation') return (x, y, z) => ((t.at = [x, y, z]), self);
        if (k === 'setRotation') return (q) => ((t.turn = [q.x, q.y, q.z, q.w]), self);
        return (...a) => (t.set.push(`${String(k)}(${a.join(',')})`), self);
      },
    });
    return self;
  };
  return { ColliderDesc: new Proxy({}, { get: (_t, shape) => (...args) => desc(String(shape), args) }) };
}

/**
 * Builds `name` as buildProps does and returns what it made: the scene, its fixed boxes (each the arguments `fixedBox` had), what it made in the
 * physics world (each `{ shape, args, at, turn, set }`), the oaks and bushes it handed the scatter (lists of matrices) and the trunks the winch may hook.
 */
export function buildOne(name, random = streamFor(name)) {
  const scene = new THREE.Scene();
  const boxes = [];
  const made = [];
  const oaks = [];
  const bushes = [];
  const anchors = [];
  const enabled = { setEnabled: () => {} };
  BUILDERS[name]({
    scene, layout: LAYOUT, heights, fields, roads, track: new Track(LAYOUT.trackPoints),
    fixedBox: (...a) => (boxes.push(Object.assign(a, { by: maker() })), enabled), random, streamFor, later: [], anchors, gateParams: {},
    physics: { createCollider: (d) => (made.push(Object.assign(d, { by: maker() })), enabled) }, RAPIER: fakeRapier(),
    drawDistance: { add: (o) => o },
    scatter: { oaks: (_m, lists) => oaks.push(...lists), bushes: (_m, list) => bushes.push(list), add: (_m, list) => bushes.push(list) },
    models: new Proxy({}, { get: () => stand() }),
    autumn: false,
  });
  return { scene, boxes, made, oaks, bushes, anchors };
}

/** The turn about the up axis of a quaternion that turns only about it, as `fixedBox` takes it. */
const yawOf = (q) => (q ? 2 * Math.atan2(q[1], q[3]) : 0);
/** Where quaternion `q` = [x, y, z, w] turns a cylinder's axis (up), on the ground: [x, z]. */
const axisOf = ([qx, qy, qz, qw]) => [2 * (qx * qy - qw * qz), 2 * (qy * qz + qw * qx)];

/** Whether (x, z) is inside the convex polygon `poly`, or within `tol` m of it. */
export function inside(poly, [x, z], tol = 0.02) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const d = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / len; // signed distance from the edge's line
    if (Math.abs(d) <= tol) continue;
    const s = Math.sign(d);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

/**
 * Builds `name` and returns every collider it made, in order, as its footprint on the ground: a fixed box or a cuboid as
 * { shape: 'box', x, z, hx, hz, turn, corners }, a cylinder as { shape: 'trunk', x, z, r, corners }, a hull as { shape: 'hull', x, z, corners }, each
 * with `by`, the function that made it.
 */
export function builtColliders(name, random = streamFor(name)) {
  const { boxes, made } = buildOne(name, random);
  const out = boxes.map(([x, _y, z, hx, _hy, hz, turn = 0], i) => ({ shape: 'box', x, z, hx, hz, turn, corners: boxCorners(x, z, hx, hz, turn), by: boxes[i].by }));
  for (const d of made) {
    const [x, , z] = d.at;
    if (d.shape === 'cuboid') {
      const [hx, , hz] = d.args;
      const turn = yawOf(d.turn);
      out.push({ shape: 'box', x, z, hx, hz, turn, corners: boxCorners(x, z, hx, hz, turn), by: d.by });
    } else if (d.shape === 'cylinder' && d.turn && Math.hypot(...axisOf(d.turn)) > 1e-6) {
      // Laid on its side (a root across the trail): a box along its axis on the ground.
      const [hh, r] = d.args;
      const [ax, az] = axisOf(d.turn);
      const turn = Math.atan2(-az, ax);
      out.push({ shape: 'box', x, z, hx: hh, hz: r, turn, corners: boxCorners(x, z, hh, r, turn), by: d.by });
    } else if (d.shape === 'cylinder' || d.shape === 'ball') {
      const r = d.args[d.shape === 'cylinder' ? 1 : 0];
      out.push({ shape: 'trunk', x, z, r, corners: circleCorners(x, z, r), by: d.by });
    } else if (d.shape === 'convexHull') {
      const p = d.args[0];
      const corners = [];
      for (let i = 0; i < p.length; i += 3) corners.push([p[i] + x, p[i + 2] + z]);
      const mx = corners.reduce((s, c) => s + c[0], 0) / corners.length;
      const mz = corners.reduce((s, c) => s + c[1], 0) / corners.length;
      out.push({ shape: 'hull', x: mx, z: mz, corners, by: d.by });
    } else throw new TypeError(`a ${d.shape} collider has no footprint here`);
  }
  return out;
}
