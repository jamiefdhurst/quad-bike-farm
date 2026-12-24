import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { PitBody } from '../src/workshop/pitBody.ts';
import { PitCover } from '../src/workshop/pitCover.ts';
import { pitWay } from '../src/workshop/pitHost.ts';
import { PIT_DEPTH, PIT_RISE, pitDrop, pitWalk, lowerUnderPit, openBox, coverLength, downInPit, inOpening, pitLocal, vehicleDown } from '../src/workshop/pitShape.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { DEFAULT_DETOUR_PARAMS } from '../src/npc/detour.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { chances } from '../src/core/random.ts';

// The inspection pit as a real hole (#329): the barn's floor is a heightfield, lowered under the pit, with the pit's own boxes over it. In a small
// Rapier world built the same way: you walk down its steps, a quad driven carelessly into the open part drops in and stays, and one over the
// shut cover rolls across. The girls go in and out by the steps, and the cover winds over and back.

const DT = 1 / 60;
const PIT = { x: 0, z: 0, yaw: 0, halfX: 1.9, halfZ: 0.45 };
const TURNED = { x: 0, z: 0, yaw: -Math.PI / 2, halfX: 1.9, halfZ: 0.45 }; // as the barn stands on the farm

/** A world with flat ground at y 0 as a heightfield (lowered under the pit as terrain.ts does it) and the pit's colliders, the cover `covered` over. */
function barnFloor(pit, covered) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const grid = { minX: -60, minZ: -60, nx: 120, nz: 120 };
  const heights = lowerUnderPit(new Float32Array(121 * 121), grid, pit, 0);
  world.createCollider(RAPIER.ColliderDesc.heightfield(grid.nz, grid.nx, heights, { x: grid.nx, y: 1, z: grid.nz }).setFriction(0.9));
  const body = new PitBody(world, RAPIER, pit, 0);
  body.setCover(covered);
  return { world, body };
}

/** Walks a character controller like the player's (player.ts) from `from` along `dir` for `seconds`; returns where its feet ended up. */
function walk(world, from, dir, seconds) {
  const half = 0.55;
  const r = 0.3;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(from.x, from.y + half + r, from.z));
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(half, r), body);
  const cc = world.createCharacterController(0.03);
  cc.setUp({ x: 0, y: 1, z: 0 });
  cc.enableAutostep(0.35, 0.2, false);
  cc.enableSnapToGround(0.4);
  cc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
  let vy = 0;
  for (let i = 0; i < seconds / DT; i++) {
    vy = cc.computedGrounded?.() ? -1 : vy - 9.81 * DT;
    cc.computeColliderMovement(collider, { x: dir.x * 1.4 * DT, y: vy * DT, z: dir.z * 1.4 * DT });
    const m = cc.computedMovement();
    const t = body.translation();
    body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    world.step();
  }
  const t = body.translation();
  return { x: t.x, y: t.y - half - r, z: t.z };
}

/** Drives a quad along +x from x -6, `side` metres off the pit's middle, flat out for `seconds`; returns how far it got, how low and how tipped. */
function drive(world, side, seconds) {
  const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: -6, y: 0.5, z: side, yaw: Math.PI / 2 }, 1, QUAD_LAYOUT);
  for (let i = 0; i < 60; i++) {
    phys.applyControls({ driveForce: 0, brake: 30, steer: 0, dt: DT });
    phys.update(DT);
    world.step();
  }
  const y0 = phys.body.translation().y;
  let lowest = y0;
  let tipped = 0;
  for (let i = 0; i < seconds / DT; i++) {
    phys.applyControls({ driveForce: 1500, brake: 0, steer: 0, dt: DT });
    phys.update(DT);
    world.step();
    const q = phys.body.rotation();
    const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
    tipped = Math.max(tipped, (Math.acos(Math.min(1, upY)) * 180) / Math.PI);
    lowest = Math.min(lowest, phys.body.translation().y);
  }
  return { x: phys.body.translation().x, drop: y0 - lowest, tipped };
}

describe('the inspection pit as a real hole (#329)', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it('is as deep as its floor and its steps say, and level with the floor off the opening or under the cover', () => {
    expect(pitDrop(PIT, 0, 0, 0)).toBeCloseTo(-PIT_DEPTH, 6);
    expect(pitDrop(PIT, 1.76, 0, 0)).toBeCloseTo(-PIT_RISE, 6); // the top tread
    expect(pitDrop(PIT, 0.92, 0, 0)).toBeCloseTo(-PIT_RISE * 4, 6); // the bottom one
    expect(pitDrop(PIT, 0, 0.6, 0)).toBe(0);
    expect(pitDrop(PIT, 0, 0, coverLength(PIT))).toBe(0); // under the cover
    expect(pitDrop(PIT, -1.5, 0, 1)).toBe(0);
    expect(pitDrop(PIT, 0, 0, 0, false)).toBe(0); // no pit bought
    // Turned with the barn: its length runs along z.
    expect(pitDrop(TURNED, 0, 1.5, 0)).toBeLessThan(0);
    expect(pitDrop(TURNED, 1.5, 0, 0)).toBe(0);
  });

  it('lowers the ground only round the opening, so no triangle of it spans the hole', () => {
    const grid = { minX: -20, minZ: -20, nx: 40, nz: 40 };
    const h = lowerUnderPit(new Float32Array(41 * 41), grid, PIT, 0);
    const at = (x, z) => h[(x + 20) * 41 + (z + 20)];
    for (let x = -2; x <= 2; x++) for (let z = -1; z <= 1; z++) expect(at(x, z), `${x}, ${z}`).toBeLessThan(-PIT_DEPTH);
    expect(at(0, 3)).toBe(0);
    expect(at(6, 0)).toBe(0);
  });

  it('lets you walk down its steps to its floor, and stand at floor level beside it', () => {
    const { world } = barnFloor(PIT, 0);
    const down = walk(world, { x: 3, y: 0.02, z: 0 }, { x: -1, z: 0 }, 4);
    expect(down.y).toBeLessThan(-PIT_DEPTH + 0.1);
    expect(down.y).toBeGreaterThan(-PIT_DEPTH - 0.1);
    expect(down.x).toBeGreaterThan(-PIT.halfX); // stopped by the far wall
    expect(downInPit(PIT, down.x, down.z, down.y, 0)).toBe(true);
    const beside = walk(barnFloor(PIT, 0).world, { x: 3, y: 0.02, z: 1.2 }, { x: -1, z: 0 }, 4);
    expect(beside.y).toBeGreaterThan(-0.05);
    expect(beside.x).toBeLessThan(-2);
  });

  it('holds you up on the cover, at floor level', () => {
    const { world } = barnFloor(PIT, coverLength(PIT));
    const over = walk(world, { x: 3, y: 0.02, z: 0 }, { x: -1, z: 0 }, 4);
    expect(over.y).toBeGreaterThan(-0.05);
    expect(over.x).toBeLessThan(-2);
  });

  it('holds the drum housing\'s lid solid with the cover wound right back, and opens the pit only past it, to fall or climb into (#1423)', () => {
    const { world } = barnFloor(PIT, 0);
    const ball = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.75, 0.2, 0));
    world.createCollider(RAPIER.ColliderDesc.ball(0.04), ball);
    for (let i = 0; i < 90; i++) world.step();
    expect(ball.translation().y).toBeGreaterThan(-0.05);
    expect(pitDrop(PIT, -1.75, 0, 0)).toBe(0);
    expect(downInPit(PIT, -1.75, 0, -1, 0)).toBe(false);
    expect(pitDrop(PIT, -1.5, 0, 0)).toBeCloseTo(-PIT_DEPTH, 6); // past the lid, still open
  });

  it('drops a quad driven carelessly into the open part, which gets stuck or tips', () => {
    const r = drive(barnFloor(PIT, 0).world, 0.35, 4);
    expect(r.drop > 0.3 || r.tipped > 20, JSON.stringify(r)).toBe(true);
    expect(r.x).toBeLessThan(PIT.halfX + 1.5); // it never drove out of the far end
  });

  it('carries a quad over the shut cover', () => {
    const r = drive(barnFloor(PIT, coverLength(PIT)).world, 0.35, 4);
    expect(r.x).toBeGreaterThan(PIT.halfX + 2);
    expect(r.drop).toBeLessThan(0.1);
    expect(r.tipped).toBeLessThan(8);
  });

  it('takes a girl in and out by the steps, never over the side', () => {
    const w = pitWalk(PIT);
    // Steps a point toward the next stop (the host's pitWay, then the target) at a walking pace, as walkToward does, recording where she is.
    const go = (from, to) => {
      const p = { ...from };
      const path = [];
      for (let i = 0; i < 2000; i++) {
        const via = pitWay(PIT, p, to, 0) ?? to;
        const d = Math.hypot(via.x - p.x, via.z - p.z);
        if (Math.hypot(to.x - p.x, to.z - p.z) < 0.1) break;
        const s = Math.min(d, 0.02);
        p.x += ((via.x - p.x) / d) * s;
        p.z += ((via.z - p.z) / d) * s;
        path.push({ ...p, drop: pitDrop(PIT, p.x, p.z, 0) });
      }
      return path;
    };
    const into = go({ x: 6, z: 1.5 }, w.spot);
    expect(into.at(-1).drop).toBeCloseTo(-PIT_DEPTH, 6);
    // Every step from the floor onto the opening is at the steps' end, and each drop is one tread at most.
    const firstIn = into.find((p) => inOpening(PIT, p.x, p.z));
    expect(pitLocal(PIT, firstIn.x, firstIn.z).x).toBeGreaterThan(PIT.halfX - 0.1);
    for (let i = 1; i < into.length; i++) expect(into[i - 1].drop - into[i].drop).toBeLessThanOrEqual(PIT_RISE + 1e-6);
    const out = go(w.spot, { x: 6, z: 1.5 });
    expect(out.at(-1).drop).toBe(0);
    for (let i = 1; i < out.length; i++) expect(out[i].drop - out[i - 1].drop).toBeLessThanOrEqual(PIT_RISE + 1e-6);
  });

  it('is walked round where it is open, and not where the cover is over it', () => {
    const full = openBox(PIT, 0, 0.3);
    expect(full.minX).toBeCloseTo(-PIT.halfX - 0.3, 6);
    expect(openBox(PIT, coverLength(PIT), 0.3)).toBeNull();
    expect(openBox(PIT, 2, 0)?.minX).toBeGreaterThan(-0.1);
  });
});

describe("the pit's cover", () => {
  it('starts each day right over, winds back on a hold and over again on the next', () => {
    const c = new PitCover(4);
    expect(c.shut).toBe(true);
    let t = 0;
    for (let i = 0; i < 60; i++) c.hold(DT, (t += DT));
    expect(c.covered).toBeLessThan(4);
    const part = c.covered;
    t += 1; // let go, and hold again
    c.hold(DT, (t += DT));
    expect(c.covered).toBeGreaterThan(part);
    expect(c.wayAt(t)).toBe(1);
  });

  it('can be left part pulled back, and goes only the one way from either end', () => {
    const c = new PitCover(4);
    expect(c.nextWay()).toBe(-1);
    c.set(0);
    expect(c.open).toBe(true);
    expect(c.nextWay()).toBe(1);
    c.set(1.4);
    expect(c.covered).toBeCloseTo(1.4, 6);
  });

  it('will not wind over someone down in the pit', () => {
    const c = new PitCover(4);
    c.set(1);
    c.lastWay = -1; // the next hold goes over
    const r = c.hold(DT, 10, (way) => (way > 0 ? 'Amy is down in the pit' : null));
    expect(r.refused).toMatch(/down in the pit/);
    expect(c.covered).toBe(1);
  });

  it('clacks a slat over the drum every tenth of a metre', () => {
    const c = new PitCover(4);
    let clacks = 0;
    let t = 0;
    for (let i = 0; i < 120; i++) clacks += c.hold(DT, (t += DT)).clacks;
    expect(Math.abs(clacks - (4 - c.covered) / 0.1)).toBeLessThan(1);
  });

  it('is a plate in the physics that follows it, and the whole opening until the pit is bought', () => {
    const { world, body } = barnFloor(PIT, coverLength(PIT));
    const hit = (x) => {
      world.step(); // the query pipeline sees colliders once the world has stepped
      const h = world.castRay(new RAPIER.Ray({ x, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }), 5, true);
      return h.timeOfImpact ?? h.toi;
    };
    expect(1 - hit(1)).toBeGreaterThan(-0.05); // on the plate
    body.setCover(1);
    expect(1 - hit(0)).toBeLessThan(-PIT_DEPTH + 0.05); // down to the floor
    expect(1 - hit(-1.5)).toBeGreaterThan(-0.05);
    body.setCover(0);
    expect(body.lid).toBeNull();
  });
});

describe('working from down in the pit (#329)', () => {
  it('opens the bench on the vehicle over it, from below, and only from there', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { PitHost } = await import('../src/workshop/pitHost.ts');
    const items = [];
    const opened = [];
    const unit = { label: 'Bruin', quad: { position: new THREE.Vector3(PIT.x, 0.4, PIT.z) }, engine: { isRunning: false, state: 'off' } };
    const player = { position: new THREE.Vector3(0, -PIT_DEPTH, 0) };
    const game = {
      scene: new THREE.Scene(),
      world: { heightAt: () => 0, layout: { bay2: { x: 0, z: 0, halfX: 3, halfZ: 1.9, yaw: 0 } } },
      interaction: { add: (i) => items.push(i) },
      player,
      companions: [],
      units: [unit],
      bench: { params: { bayMargin: 0.4 }, isOpen: false, openFromPit: (u) => opened.push(u) },
    };
    const host = new PitHost(game, {}, PIT);
    host.setStanding(true);
    host.setCovered(0);
    const under = items.find((i) => i.target === host.underProxy);
    expect(under.isAvailable()).toBe(true);
    expect(under.prompt()).toBe('Work on the Bruin from the pit');
    under.interact();
    expect(opened).toEqual([unit]);
    unit.engine.isRunning = true;
    expect(under.prompt()).toEqual({ info: 'Switch the Bruin off first' });
    player.position.set(0, 0, 3); // up on the floor: not from here
    expect(under.isAvailable()).toBe(false);
    // The drum: hold E to wind it; not from down in it.
    const drum = items.find((i) => i.target === host.drumProxy);
    expect(drum.feedback).toBe('hold');
    expect(drum.isAvailable()).toBe(true);
    expect(drum.prompt()).toEqual({ action: 'Wind the pit cover over', hold: true });
    player.position.set(0, -PIT_DEPTH, 0);
    expect(drum.isAvailable()).toBe(false);
  });

  it('refuses to wind the cover over a girl down in it, and to send a girl down under the cover', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { PitHost } = await import('../src/workshop/pitHost.ts');
    const amy = { name: 'Amy', character: { id: 'amy' }, root: { position: new THREE.Vector3(0, -PIT_DEPTH, 0) }, availability: () => ({ free: true }) };
    const game = { scene: new THREE.Scene(), world: { heightAt: () => 0, layout: { bay2: { x: 0, z: 0, halfX: 3, halfZ: 1.9 } } }, player: { position: new THREE.Vector3(5, 0, 5) }, companions: [amy], units: [] };
    const host = new PitHost(game, {}, PIT);
    host.setStanding(true);
    host.setCovered(1);
    host.cover.lastWay = -1;
    expect(host.drumPrompt(100)).toEqual({ info: 'Amy is down in the pit' });
    amy.root.position.set(5, 0, 5);
    host.setCovered(coverLength(PIT));
    expect(host.sendGirl('amy')).toMatch(/wind it back first/);
    host.setCovered(0);
    let walked = null;
    Object.assign(amy, { interrupt() {}, walkTo: (p) => (walked = p) });
    expect(host.sendGirl('amy')).toMatch(/getting down in the pit/);
    expect(pitDrop(PIT, walked.x, walked.z, 0)).toBeCloseTo(-PIT_DEPTH, 6);
    // Standing it lets the world know where the floor is down there; filling it in takes that away.
    expect(game.world.pitDrop(0, 0)).toBeCloseTo(-PIT_DEPTH, 6);
    host.setStanding(false);
    expect(game.world.pitDrop).toBeNull();
  });
});

describe('a girl walking into the pit and out, with her own walking (#329)', () => {
  /** A stand-in world with the real World's detour and standAt, and a girl with the real walkToward and nothing in her way. */
  async function setUp() {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { World } = await import('../src/world/world.ts');
    const { Companion } = await import('../src/npc/companion.ts');
    const { PitHost } = await import('../src/workshop/pitHost.ts');
    const world = { heightAt: () => 0, detourBuildings: [], detourParams: { ...DEFAULT_DETOUR_PARAMS }, layout: { bay2: { x: 0, z: 0, halfX: 3, halfZ: 1.9 } } };
    world.detour = World.prototype.detour.bind(world);
    world.standAt = World.prototype.standAt.bind(world);
    const girl = Object.assign(Object.create(Companion.prototype), {
    chance: chances(1, 'test'),
      params: { ...DEFAULT_COMPANION_PARAMS }, world, root: { position: new THREE.Vector3(6, 0, 1.5), rotation: { y: 0 } }, tmpV: new THREE.Vector3(), lastPos: new THREE.Vector3(),
      heading: -Math.PI / 2, avoidTimer: 0, holdTimer: 0, stuckTimer: 0, avoidSide: 1, holdAngle: null, detourCorner: null, mayJog: false, jogging: false,
      paceBoost: 1, paceMul: 1, carryPace: 1, rig: { setTimeScale() {} }, blocked: () => false,
    });
    const host = new PitHost({ scene: new THREE.Scene(), world, player: { position: new THREE.Vector3(9, 0, 9) }, companions: [girl], units: [] }, {}, PIT);
    host.setStanding(true);
    host.setCovered(0);
    return { girl, host };
  }
  const walk = (girl, to) => {
    const ys = [];
    for (let i = 0; i < 60 * 40 && !girl.walkToward(DT, to); i++) ys.push(girl.root.position.y);
    return ys;
  };

  it('goes down the steps to the floor, a tread at a time, and climbs out the same way', async () => {
    const { girl } = await setUp();
    const w = pitWalk(PIT);
    const down = walk(girl, new THREE.Vector3(w.spot.x, 0, w.spot.z));
    expect(girl.root.position.y).toBeCloseTo(-PIT_DEPTH, 6);
    for (let i = 1; i < down.length; i++) expect(down[i - 1] - down[i]).toBeLessThanOrEqual(PIT_RISE + 1e-6);
    const up = walk(girl, new THREE.Vector3(6, 0, -1.5));
    expect(girl.root.position.y).toBe(0);
    for (let i = 1; i < up.length; i++) expect(up[i] - up[i - 1]).toBeLessThanOrEqual(PIT_RISE + 1e-6);
  });

  it('walks round the open pit rather than across it, at floor level all the way', async () => {
    const { girl } = await setUp();
    girl.root.position.set(0, 0, 2);
    const ys = walk(girl, new THREE.Vector3(0, 0, -2));
    expect(Math.min(...ys)).toBe(0);
  });

  it('will not wind the cover back from under her, or over her once she is down in it', async () => {
    const { girl, host } = await setUp();
    host.setCovered(coverLength(PIT));
    girl.name = 'Amy';
    girl.root.position.set(1.8, 0, 0); // stood on the cover at the end it winds back from first
    expect(host.windWhyNot(-1)).toBe('Amy is standing on the cover');
    girl.root.position.set(-1, 0, 0); // on it, but further along than this hold's next step opens
    expect(host.windWhyNot(-1)).toBeNull();
    girl.root.position.set(5, 0, 0);
    expect(host.windWhyNot(-1)).toBeNull();
  });
});

describe('a vehicle down in the pit (#329)', () => {
  it('is known by a wheel below the floor over the opening, or its body sunk by it', () => {
    expect(vehicleDown(PIT, 0, [{ contact: true, point: { x: 0, y: -0.6, z: 0.3 } }])).toBe(true);
    expect(vehicleDown(PIT, 0, [{ contact: true, point: { x: 0, y: 0, z: 0.55 } }])).toBe(false); // on the floor beside it
    expect(vehicleDown(PIT, 0, [], { x: 0.5, y: -0.6, z: 0.2 })).toBe(true);
    expect(vehicleDown(PIT, 0, [], { x: 0.5, y: 0.3, z: 0.2 })).toBe(false); // parked over it
  });

  it('stops the cover winding over it, which would lift it out', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { PitHost } = await import('../src/workshop/pitHost.ts');
    const unit = { label: 'Bruin', quad: { position: { x: 0.9, y: 0.08, z: 0.3 }, physics: { wheelInfo: [{ contact: true, point: { x: 0.6, y: -0.7, z: -0.1 } }] } } };
    const game = { scene: new THREE.Scene(), world: { heightAt: () => 0, layout: { bay2: { x: 0, z: 0, halfX: 3, halfZ: 1.9 } } }, player: { position: new THREE.Vector3(9, 0, 9) }, companions: [], units: [unit] };
    const host = new PitHost(game, {}, PIT);
    host.setStanding(true);
    host.setCovered(0);
    expect(host.windWhyNot(1)).toBe('The Bruin is down in the pit');
    unit.quad.physics.wheelInfo[0].point.y = 0;
    expect(host.windWhyNot(1)).toBeNull();
  });
});

describe('the bench opened from down in the pit (#329)', () => {
  it('lets the pit jobs go without the toolbox, but nothing else', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), body: { classList: { add() {}, remove() {} } } });
    const { Bench } = await import('../src/workshop/bench.ts');
    const bench = Object.assign(Object.create(Bench.prototype), { fromPit: true, shedWhyNot: () => null, partOk: () => true, batteryHandsOk: () => true, toolboxHere: () => false, stillFound: () => false });
    const unit = { engine: {}, quad: { faults: { plasticPieces: [], has: () => false, canHave: () => true } } };
    expect(bench.canBegin('exhaust', unit)).toBe(true);
    expect(bench.canBegin('plug', unit)).toBe(false);
    bench.fromPit = false;
    expect(bench.canBegin('exhaust', unit) || bench.canBegin('pressures', unit)).toBe(true);
  });
});

describe("the cover's look", () => {
  it('has no two faces on one plane, alone or over the pit, however far it is wound', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildPit, buildPitCover } = await import('../src/workshop/shedModels.ts');
    const { coplanarOverlaps } = await import('./helpers/coplanar.js');
    for (const covered of [0.05, 1.4, coverLength(PIT)]) {
      const cover = buildPitCover(PIT);
      cover.setCovered(covered);
      for (const m of [...cover.group.children]) if (!m.visible) cover.group.remove(m);
      const both = new THREE.Group().add(buildPit(PIT).group, cover.group);
      expect(coplanarOverlaps(both, { gap: 0.003, minArea: 2e-5, textured: true }).length, `covered ${covered}`).toBe(0);
    }
  });
});

