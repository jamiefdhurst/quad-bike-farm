import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { LAYOUT } from '../src/world/layout.ts';
import { stream } from '../src/core/random.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { GATE_HALF, hedgeOffset, laneGaps, laneGates, laneHedgeRuns, sidePoint } from '../src/world/laneHedges.ts';
import { laneGatePosts, LANE_POSTS } from '../src/world/lanePlaces.ts';
import { layLaneHedge } from '../src/world/hedgeLay.ts';
import { leafReach } from '../src/world/hedgeSolid.ts';
import { drawnGround } from '../src/world/pitLitter.ts';
import { farmPlacements, overlapDepth, boxCorners } from '../src/world/farmPlacement.ts';
import { buildBackLaneProps } from '../src/world/backLaneProps.ts';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { glbModel } from './helpers/hedgeModels.js';

// Back Lane's five field gateways on the live farm: the ground through them (#1749), the hedge either side (#1748), what stands and grows there (#1747), and the
// way worn from the Moor's gate out to the lane (#1648).

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const gates = laneGates(road);
/** A gate's middle on the hedge line, `t` along the lane and `n` out into the field. */
const frame = (g) => {
  const p = sidePoint(road, g.s, g.side, hedgeOffset(road, g.s, g.side));
  return { x: p.x, z: p.z, off: hedgeOffset(road, g.s, g.side), t: [p.tx, p.tz], n: [p.tz * g.side, -p.tx * g.side] };
};
const point = (f, a, d) => [f.x + f.t[0] * a + f.n[0] * d, f.z + f.t[1] * a + f.n[1] * d];
/** The ground from the tarmac's edge to `past` m beyond the hedge line, `a` m along from a gate's middle, every `step` m. */
function walk(f, a, past, step = 0.25) {
  const out = [];
  for (let d = road.halfWidth - f.off; d <= past + 1e-9; d += step) out.push({ d, h: heights.heightAt(...point(f, a, d)) });
  return out;
}

describe('the ground through each of Back Lane\'s gates (#1749)', () => {
  it('is five gates', () => expect(gates.length).toBe(5));

  it('is no steeper than 1 in 5 from the tarmac\'s edge to 3 m past the gate', () => {
    for (const g of gates) {
      const f = frame(g);
      for (const a of [-1.8, -0.9, 0, 0.9, 1.8]) {
        const line = walk(f, a, 3);
        for (let i = 2; i < line.length; i++) { // over half a metre, a wheel's width
          const slope = Math.abs(line[i].h - line[i - 2].h) / 0.5;
          expect(slope, `${g.id} gate, ${a} m along, ${line[i].d.toFixed(2)} m past the hedge line`).toBeLessThanOrEqual(0.2);
        }
      }
    }
  });

  it('is level enough from post to post for the leaf to hang true, and comes back to the bank beyond them with no cliff', () => {
    for (const g of gates) {
      const f = frame(g);
      const { posts } = laneGatePosts(road, g);
      const [a, b] = posts.map((p) => heights.heightAt(p.x, p.z));
      expect(Math.abs(a - b), `${g.id} gate's posts`).toBeLessThan(0.05);
      for (const end of [-1, 1]) {
        for (const d of [-1, 0, 1, 3]) {
          for (let out = GATE_HALF; out < GATE_HALF + 6; out += 0.25) {
            const [p, q] = [point(f, end * out, d), point(f, end * (out + 0.25), d)];
            const slope = Math.abs(heights.heightAt(...q) - heights.heightAt(...p)) / 0.25;
            expect(slope, `${g.id} gate, ${(end * out).toFixed(2)} m along, ${d} m out`).toBeLessThan(0.85);
          }
        }
      }
    }
  });

  it('lets a quad ride up through the moor gate from a standstill on the lane', async () => {
    await RAPIER.init();
    const g = gates.find((q) => q.id === 'moor');
    const f = frame(g);
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const n = 80;
    const [x0, z0] = [Math.round(f.x) - n / 2, Math.round(f.z) - n / 2];
    const grid = new Float32Array((n + 1) * (n + 1));
    for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) grid[i * (n + 1) + k] = heights.heightAt(x0 + i, z0 + k);
    world.createCollider(RAPIER.ColliderDesc.heightfield(n, n, grid, { x: n, y: 1, z: n }).setTranslation(x0 + n / 2, 0, z0 + n / 2).setFriction(0.9));
    for (const p of laneGatePosts(road, g).posts) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(LANE_POSTS.gate, 0.95, LANE_POSTS.gate).setTranslation(p.x, heights.heightAt(p.x, p.z) + 0.7, p.z));
    }
    const [sx, sz] = point(f, 0, -f.off);
    const quad = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: sx, y: heights.heightAt(sx, sz) + 0.55, z: sz, yaw: Math.atan2(f.n[0], f.n[1]) }, 1, QUAD_LAYOUT);
    const out = () => {
      const p = quad.body.translation();
      return (p.x - f.x) * f.n[0] + (p.z - f.z) * f.n[1];
    };
    const ride = (seconds, driveForce, brake, until = Infinity) => {
      for (let i = 0; i < seconds * 60 && out() < until; i++) {
        quad.applyControls({ driveForce, brake, steer: 0, mudAt: heights.mudAt, dt: 1 / 60 });
        quad.update(1 / 60);
        world.step();
      }
    };
    ride(1, 0, 30);
    expect(out()).toBeLessThan(-f.off + 0.6); // standing on the lane
    ride(10, 800, 0, 8); // a little over half throttle
    expect(out(), 'm past the gate').toBeGreaterThanOrEqual(8);
    const q = quad.body.rotation();
    expect(1 - 2 * (q.x * q.x + q.z * q.z), 'upright').toBeGreaterThan(0.95);
  });
});

describe('what is drawn at each gate (#1749, #1747)', () => {
  let c;
  let groups;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    c = headlessContext();
    ({ groups } = buildBackLaneProps({ ...c, scene: new THREE.Scene() }));
  }, 60000);

  it('hangs each leaf clear of the ground all along it, as it is swung', () => {
    const leaves = groups.flatMap((g) => {
      g.updateMatrixWorld(true);
      return g.getObjectsByProperty('name', 'gateLeaf');
    });
    expect(leaves.length).toBe(5);
    const v = new THREE.Vector3();
    for (const leaf of leaves) {
      leaf.traverse((m) => {
        if (!m.isMesh) return;
        const at = m.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i++) {
          v.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld);
          expect(v.y - drawnGround(heights.heightAt, v.x, v.z), `at ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`).toBeGreaterThan(0.03);
        }
      });
    }
  });

  it('holds each leaf open with a stone that stands over its foot', () => {
    const v = new THREE.Vector3();
    const stands = (o, keep) => {
      const out = [];
      o.traverse((m) => {
        if (!m.isMesh) return;
        const at = m.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i++) if (keep(v.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld))) out.push(v.y);
      });
      return out;
    };
    for (const group of groups) {
      group.updateMatrixWorld(true);
      for (const leaf of group.getObjectsByProperty('name', 'gateLeaf')) {
        const latch = new THREE.Vector3(0, 0, 3.8).applyMatrix4(leaf.matrixWorld);
        const near = (p) => Math.hypot(p.x - latch.x, p.z - latch.z) < 0.35;
        const foot = Math.min(...stands(leaf, near));
        const stone = Math.max(...group.getObjectsByProperty('name', 'gateStones').flatMap((o) => stands(o, near)));
        expect(stone - foot, `at ${latch.x.toFixed(0)}, ${latch.z.toFixed(0)}`).toBeGreaterThan(0.03);
      }
    }
  });

  it('makes the five of the same few materials, a handful of meshes each, with twine round three of the latch posts', () => {
    const count = (name) => groups.flatMap((g) => g.getObjectsByProperty('name', name));
    for (const name of ['gatepost', 'gateLeaf', 'gateCatch', 'gateStones', 'gateNettles', 'gateMud']) expect(count(name).length, name).toBe(5);
    expect(count('gateTwine').length).toBe(3);
    const meshes = [];
    for (const name of ['gatepost', 'gateLeaf', 'gateCatch', 'gateStones', 'gateNettles', 'gateMud', 'gateTwine']) for (const o of count(name)) o.traverse((m) => { if (m.isMesh) meshes.push(m); });
    expect(meshes.length).toBeLessThanOrEqual(5 * 7 + 3);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(6); // timber, iron, stone, nettle, twine and the mud
  });

  it('prints the wheels\' mud on the tarmac outside each gate, thinning away both ways along the lane', async () => {
    const { paintGatewayMud, GATE_MUD } = await import('../src/world/laneGateProps.ts');
    const at = [];
    let y = 0;
    const ctx = new Proxy({}, { get: (_, k) => (k === 'translate' ? (_x, to) => { y = to; } : k === 'stroke' ? () => at.push(y / 100) : () => undefined), set: () => true });
    const h = GATE_MUD.long * 100;
    paintGatewayMud(ctx, 370, h, 3.7, stream(1, 'laneGateMud'));
    const from = at.map((v) => Math.abs(v - GATE_MUD.long / 2));
    const between = (a, b) => from.filter((d) => d >= a && d < b).length;
    expect(between(1, 4)).toBeGreaterThan(2 * between(4, 7));
    expect(between(4, 7)).toBeGreaterThan(between(7, 10));
    expect(at.some((v) => v < 5) && at.some((v) => v > 15), 'both ways').toBe(true);
  });

  it('grows no verge plant on the worn ground of a gateway, and still grows them beside it', async () => {
    const { gatewayWorn } = await import('../src/world/laneGateways.ts');
    const worn = gatewayWorn(road);
    const wanted = groups.length && new THREE.Scene();
    const real = [];
    buildBackLaneProps({ ...c, scene: wanted, drawDistance: { add: (o) => (real.push(o), o) } });
    const plants = [];
    const m = new THREE.Matrix4();
    for (const root of real) {
      root.updateMatrixWorld?.(true);
      root.traverse?.((o) => {
        if (!o.isInstancedMesh) return;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          m.premultiply(o.matrixWorld);
          plants.push([m.elements[12], m.elements[14]]);
        }
      });
    }
    expect(plants.length).toBeGreaterThan(1000);
    for (const [x, z] of plants) expect(worn(x, z), `a plant at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThanOrEqual(0.05);
    for (const g of gates) {
      const f = frame(g);
      expect(worn(...point(f, 0, -1)), `${g.id}: bare in the opening`).toBeGreaterThan(0.9);
      expect(plants.some(([x, z]) => Math.hypot(x - f.x, z - f.z) < 8), `${g.id}: plants beside it`).toBe(true);
    }
  });
});

describe('the hedge either side of each gate (#1748)', () => {
  const deals = [() => 0.5, ...[1, 2, 3, 4, 5, 6].map((n) => stream(n, 'laneHedgeDeal'))];
  const hedge = glbModel('hedge');
  const blockReach = leafReach(hedge.root, hedge.size);
  const laid = deals.map((random) => laneHedgeRuns(road, laneGaps(road)).map((run) => ({ run, lay: layLaneHedge(road, run, { T: LAYOUT.hedgeThickness, H: 2.5, heightAt: heights.heightAt, random, blockReach }) })));
  const HAND = 0.1; // m

  it('runs into both its posts, drawn and solid, with no gap wider than a hand', () => {
    for (const lays of laid) for (const g of gates) {
      for (const end of [-1, 1]) {
        // The run that ends here, and where the post's hedge-side face is, in metres along the lane.
        const at = g.s + end * GATE_HALF;
        const own = lays.find(({ run }) => run.side === g.side && Math.abs((end > 0 ? run.from : run.to) - at) < 0.01);
        expect(own, `${g.id}: a hedge run ends at the gate`).toBeTruthy();
        const face = at - end * (0.1 - LANE_POSTS.gate);
        const leaves = [
          ...own.lay.blocks.map((b) => [b.s - blockReach * b.width, b.s + blockReach * b.width]),
          ...(own.lay.ends ?? []).filter((e) => e.s === at).map((e) => {
            const d = Math.hypot(e.x - e.face.x, e.z - e.face.z); // its middle, from the post's face into the hedge
            return [face + end * d - e.deep / 2, face + end * d + e.deep / 2];
          }),
        ];
        const solid = own.lay.colliders.map((k) => [k.s0, k.s1]);
        for (const [what, spans] of [['drawn', leaves], ['solid', solid]]) {
          let open = 0;
          let worst = 0;
          for (let d = 0; d <= 4; d += 0.02) { // a probe run back from the post into the hedge
            const s = face + end * d;
            open = spans.some(([a, b]) => s >= a - 1e-6 && s <= b + 1e-6) ? 0 : open + 0.02;
            worst = Math.max(worst, open);
          }
          expect(worst, `${g.id} gate, ${end < 0 ? 'its near' : 'its far'} post, ${what}`).toBeLessThanOrEqual(HAND);
        }
      }
    }
  });
});

describe('the way from the Moor\'s gate out to Back Lane (#1648)', () => {
  const way = net.road('moorWay');

  it('runs from within a metre of the gate to within a metre of the lane\'s edge, a grass track worn in the ground', () => {
    expect(way).toBeTruthy();
    expect([way.surface, way.draw]).toEqual(['grass', 'ground']);
    const { samples } = way;
    const gate = LAYOUT.moor.gate;
    const ends = [samples[0], samples[samples.length - 1]];
    const toGate = ends.map((p) => Math.hypot(p.x - gate.x, p.z - gate.z));
    expect(Math.min(...toGate)).toBeLessThan(1);
    const other = ends[toGate[0] < toGate[1] ? 1 : 0];
    const fromEdge = Math.min(...road.samples.map((p) => Math.hypot(p.x - other.x, p.z - other.z))) - road.halfWidth;
    expect(Math.abs(fromEdge)).toBeLessThan(1);
  });

  it('has nothing solid across it but the two gates it goes through', () => {
    const solid = farmPlacements(LAYOUT).filter((t) => t.solid && !t.gate);
    for (const p of way.samples) {
      const box = boxCorners(p.x, p.z, 0.5, 0.95, Math.atan2(-p.tz, p.tx));
      for (const t of solid) {
        if (Math.hypot(t.x - p.x, t.z - p.z) > 60) continue;
        expect(overlapDepth(t.corners, box), `${t.name} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeLessThanOrEqual(0.05);
      }
    }
  });
});

