import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { laneGaps, laneGates, laneHedgeRuns, laneStile, moorStretch, sidePoint, hedgeOffset, MOOR_SIDE, STILE_HALF, STILE_SOLID_TOP } from '../src/world/laneHedges.ts';
import { laneFingerpost, LANE_POSTS } from '../src/world/lanePlaces.ts';
import { layLaneHedge } from '../src/world/hedgeLay.ts';
import { CHASSIS_COLLIDER } from '../src/vehicle/quadPhysics.ts';
import { MOTO_LAYOUT } from '../src/vehicle/miniMotoModel.ts';

// Back Lane's footpath and its stile in a real Rapier world, with the ground held level at the crossing as hutEntry.test.js holds it at the hut, and a
// vehicle's bodywork box driven off the tarmac there with a character controller. The footpath leaves the lane on the Moor's open side (#713), where
// there is no hedge for a stile to cross, so none stands there (#1241): the lane's own builder is built and a quad rides straight out onto the common,
// past the fingerpost by the tarmac. Where a footpath leaves through a hedge (the road with no common) the stile shuts the hedge's whole gap to anything
// on wheels (#1017), laid with the hedge's own colliders: a stile is for walkers.
const road = roadNetwork(LAYOUT).road('backLane');
const hedgedRoad = { ...road, moor: undefined }; // no common, so the hedge runs right up to the stile both sides
const stile = laneGaps(hedgedRoad).find((g) => g.kind === 'stile'); // where the footpath crosses the lane's edge, the same place on both roads
const gate = laneGates(road)[0];
const SPEED = 4; // m/s, a quad nosing into a gateway
const real = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const at = sidePoint(road, stile.s, stile.side, hedgeOffset(road, stile.s, stile.side));
const ground = real.heightAt(at.x, at.z);
let world;
let hedged;
let lane; // what the lane's builder returned: its furniture's groups
const laneBoxes = []; // every fixed box it made: [x, y, z, hx, hy, hz, turn]

const boxAt = (w, k) =>
  w.createCollider(RAPIER.ColliderDesc.cuboid(k.hx, k.hy, k.hz).setTranslation(k.x, k.y, k.z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.turn ?? 0)));

function levelWorld() {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  w.createCollider(RAPIER.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(at.x, ground - 0.5, at.z));
  return w;
}

async function build() {
  await RAPIER.init();
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildBackLaneProps } = await import('../src/world/backLaneProps.ts');
  world = levelWorld();
  const heights = Object.create(real);
  heights.heightAt = () => ground;
  const fixedBox = (x, y, z, hx, hy, hz, turn = 0) => {
    laneBoxes.push([x, y, z, hx, hy, hz, turn]);
    return boxAt(world, { x, y, z, hx, hy, hz, turn });
  };
  lane = buildBackLaneProps({ ...headlessContext(), layout: LAYOUT, heights, fixedBox, physics: world, RAPIER });
  vi.unstubAllGlobals();
  // The stile in a hedge: the hedge's colliders 20 m either side of it, as layLaneHedge lays them, and the stile's box.
  hedged = levelWorld();
  for (const run of laneHedgeRuns(hedgedRoad, laneGaps(hedgedRoad)).filter((r) => r.side === stile.side && r.to > stile.s - 20 && r.from < stile.s + 20)) {
    const lay = layLaneHedge(hedgedRoad, run, { T: LAYOUT.hedgeThickness, H: 2.5, heightAt: () => ground, random: () => 0.5, blockReach: 1 });
    for (const k of lay.colliders) if (Math.abs((k.s0 + k.s1) / 2 - stile.s) < 20) boxAt(hedged, k);
  }
  boxAt(hedged, laneStile(hedgedRoad, () => ground).box);
}

/**
 * Drives the box `chassis` ({ hx, hy, hz, clear: m of ground under it }) on `w` from the tarmac of `r` straight out across the hedge line at `s` on
 * `side`, for ten seconds. Returns how far out from the road's middle its centre ends, and the hedge line's distance there.
 */
function driveOut(w, r, s, side, chassis) {
  const start = sidePoint(r, s, side, r.halfWidth - chassis.hz);
  const out = { x: start.tz * side, z: -start.tx * side }; // straight out from the road on that side, as sidePoint has it
  const yaw = Math.atan2(out.x, out.z); // the box's length along the way it goes
  const body = w.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(start.x, ground + chassis.clear + chassis.hy, start.z)
      .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)),
  );
  const collider = w.createCollider(RAPIER.ColliderDesc.cuboid(chassis.hx, chassis.hy, chassis.hz), body);
  const ctl = w.createCharacterController(0.03);
  ctl.setUp({ x: 0, y: 1, z: 0 });
  ctl.enableAutostep(0.3, 0.2, false); // a wheel's height of step it may climb, more than a quad's box would
  for (let i = 0; i < 600; i++) {
    ctl.computeColliderMovement(collider, { x: (out.x * SPEED) / 60, y: 0, z: (out.z * SPEED) / 60 });
    const m = ctl.computedMovement();
    const t = body.translation();
    body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    w.step();
  }
  const p = body.translation();
  const mid = sidePoint(r, s, side, 0);
  const reached = (p.x - mid.x) * out.x + (p.z - mid.z) * out.z;
  w.removeCharacterController(ctl);
  w.removeRigidBody(body);
  return { reached, line: hedgeOffset(r, s, side) };
}

const QUAD = { ...CHASSIS_COLLIDER, clear: 0.25 }; // the red quad's bodywork box, its belly a quad's ground clearance up
const MOTO = { ...MOTO_LAYOUT.chassis, clear: 0.15 }; // the mini moto's, the narrowest thing on wheels on the farm

beforeAll(build);

describe("Back Lane's footpath, where it leaves the lane on the Moor's open side (#1241)", () => {
  it('leaves the lane between the cattle grids, on the side open to the common, where no hedge runs', () => {
    const moor = moorStretch(road);
    expect(stile.side).toBe(MOOR_SIDE);
    expect(stile.s).toBeGreaterThan(moor.from);
    expect(stile.s).toBeLessThan(moor.to);
    expect(laneHedgeRuns(road, laneGaps(road)).some((r) => r.side === stile.side && r.from < stile.s && r.to > stile.s)).toBe(false);
  });

  it('has no stile there, and no gap kept for one', () => {
    expect(laneStile(road)).toBe(null);
    expect(laneGaps(road).filter((g) => g.kind === 'stile')).toEqual([]);
  });

  it('builds no stile: nothing of the lane stands within 1.5 m of the crossing, and no collider is there', () => {
    const near = [];
    for (const g of lane.groups) {
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        if (!o.isMesh) return;
        const p = o.getWorldPosition(new THREE.Vector3());
        if (Math.hypot(p.x - at.x, p.z - at.z) < 1.5) near.push(o.name || o.parent?.name || 'a mesh');
      });
    }
    expect(near).toEqual([]);
    expect(laneBoxes.filter(([x, , z]) => Math.hypot(x - at.x, z - at.z) < 1.5)).toEqual([]);
  });

  it("lets a quad through one of the lane's field gates (the drive below gets through where nothing stands)", () => {
    const { reached, line } = driveOut(world, road, gate.s, gate.side, QUAD);
    expect(reached).toBeGreaterThan(line + 3);
  });

  it('lets a quad and the mini moto ride straight off the lane onto the common at the crossing and to either side of it', () => {
    for (const along of [-1.5, -0.5, 0, 0.5, 1.5]) { // not 3 m back, where the fingerpost stands by the tarmac
      for (const [what, chassis] of [['quad', QUAD], ['mini moto', MOTO]]) {
        const { reached, line } = driveOut(world, road, stile.s + along, stile.side, chassis);
        expect(reached, `the ${what}, ${along} m along`).toBeGreaterThan(line + 3);
      }
    }
  });

  it('still has its fingerpost by the lane, 3 m before the crossing, built, solid and on the list of placed things', async () => {
    const fp = laneFingerpost(road);
    const p = sidePoint(road, stile.s - 3, stile.side, road.halfWidth + 0.8);
    expect(fp.x).toBeCloseTo(p.x, 6);
    expect(fp.z).toBeCloseTo(p.z, 6);
    expect(laneBoxes.filter(([x, , z, hx]) => Math.hypot(x - fp.x, z - fp.z) < 1e-6 && hx === LANE_POSTS.fingerpost).length).toBe(1);
    let built = 0;
    for (const g of lane.groups) for (const o of g.children) if (Math.hypot(o.position.x - fp.x, o.position.z - fp.z) < 1e-6) built++;
    expect(built).toBe(1);
    const { farmPlacements } = await import('../src/world/farmPlacement.ts');
    const listed = farmPlacements(LAYOUT);
    expect(listed.filter((t) => t.name === "Back Lane's fingerpost").length).toBe(1);
    expect(listed.filter((t) => t.name === "Back Lane's stile")).toEqual([]);
  });
});

describe("Back Lane's stile in a hedge", () => {
  it("shuts the hedge's whole gap", () => {
    const st = laneStile(hedgedRoad);
    expect(st.hedged).toBe(true);
    expect(st.box.hx).toBe(STILE_HALF);
  });

  it('stops the quad, and lets nothing by beside the posts from one end of the gap to the other (#1017)', () => {
    for (const along of [-0.5, 0, 0.5]) {
      const { reached, line } = driveOut(hedged, hedgedRoad, stile.s + along, stile.side, QUAD);
      expect(reached, `the quad, ${along} m along`).toBeLessThan(line);
    }
    // A 10 cm probe, far thinner than anything on wheels: the mini moto doesn't fit the 0.37 m between the posts and the hedge's end on this bend,
    // but the probe does, so it finds a box no wider than the stile itself (0.75 to 1.1 m along went 41 m on with one).
    const PROBE = { hx: 0.05, hy: 0.2, hz: 0.3, clear: 0.1 };
    for (let along = -1.05; along <= 1.05 + 1e-9; along += 0.1) {
      const { reached, line } = driveOut(hedged, hedgedRoad, stile.s + along, stile.side, PROBE);
      expect(reached, `the probe, ${along.toFixed(2)} m along`).toBeLessThan(line);
    }
  });
});

describe("A stile in a hedge on the farm's own ground", () => {
  it('is solid from under the ground to over its posts, wherever the ground falls under it', () => {
    const st = laneStile(hedgedRoad, (x, z) => real.heightAt(x, z)); // at the footpath's crossing, with the hedge run up to it
    expect(st.s).toBeCloseTo(stile.s, 6);
    for (const a of [-st.box.hx, 0, st.box.hx]) {
      const p = sidePoint(road, st.s + a, st.side, hedgeOffset(road, st.s, st.side));
      const h = real.heightAt(p.x, p.z);
      expect(st.box.y - st.box.hy).toBeLessThan(h);
      expect(st.box.y + st.box.hy).toBeGreaterThanOrEqual(h + STILE_SOLID_TOP - 0.05);
    }
  });
});
