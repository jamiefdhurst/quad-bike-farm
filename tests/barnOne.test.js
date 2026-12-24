import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { PLAN_ORIGIN } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { barnShape, barnFrame, barnDoors, localWallBoxes, detourBoxes, barnLampShare, insideBarn, lampShadowLive, lightBarn, DEFAULT_BARN_PARAMS } from '../src/world/barn.ts';
import { barnFrameZs, barnColumns } from '../src/world/barnWide.ts';
import { BALE } from '../src/world/outbuildings.ts';
import { restStandAt } from '../src/npc/companionResting.ts';
import { CAPSULE_RADIUS } from '../src/player/player.ts';
import { DEFAULT_PLAYER_PARAMS } from '../src/player/playerParams.ts';

// The barn as one building on the new farm (#818): its size and place on the plan, its one pair of doors, the lamps, and that a walking player can get in at the doors
// and not through a wall.
const two = LAYOUT;
const L = { ...two, ...two.barnLocal };
const shape = barnShape(L);
const frame = barnFrame(two);
const HALF_HEIGHT = 0.55;
const WALK = DEFAULT_PLAYER_PARAMS.walkSpeed;
const GRAVITY = DEFAULT_PLAYER_PARAMS.gravity;
let built;
let world;
let ground;
const boxes = [];

beforeAll(async () => {
  await RAPIER.init();
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildBarnShed } = await import('../src/world/barnBuild.ts');
  const heights = createTerrainHeight(two, new Track(two.trackPoints));
  ground = heights.heightAt(two.barn.x, two.barn.z);
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(300, 0.5, 300).setTranslation(two.barn.x, ground - 0.5, two.barn.z));
  const fixedBox = (x, y, z, hx, hy, hz, rotY = 0) => {
    boxes.push({ x, y, z, hx, hy, hz });
    return world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY)));
  };
  built = buildBarnShed({ scene: new THREE.Scene(), layout: two, heights: { heightAt: () => ground }, fixedBox, random: () => 0.5 });
});

describe('the barn on the new farm', () => {
  it('is one building 26 by 18 m filling the plan\'s rectangle, 498 to 524 by 319 to 337', () => {
    const a = frame.toWorld(shape.outer.minX, shape.outer.minZ);
    const b = frame.toWorld(shape.outer.maxX, shape.outer.maxZ);
    const plan = (p) => [p.x + PLAN_ORIGIN[0], p.z + PLAN_ORIGIN[1]];
    expect([plan(a), plan(b)].flat().sort((p, q) => p - q).map((v) => Math.round(v * 10) / 10)).toEqual([319, 337, 498, 524]);
  });
  it('has one pair of doors, in the long wall on the yard\'s side, wide enough for a tractor', () => {
    const doors = barnDoors(L);
    expect(doors.length).toBe(1);
    expect(doors[0].maxZ - doors[0].minZ).toBeGreaterThanOrEqual(5.5);
    expect(doors[0].height).toBeGreaterThanOrEqual(3.6);
    expect(detourBoxes(two).length).toBe(1);
    expect(localWallBoxes(L).map((w) => w.id).sort()).toEqual(['eastNorth', 'eastSouth', 'north', 'south', 'west']);
  });
  it('hangs a strip light in every bay between the frames but the end ones on both sides, none behind a tie, from three lights, one or two of them cooler', () => {
    const frames = barnFrameZs(shape.outer);
    expect(built.bulbs.length).toBe(2 * (frames.length - 1));
    const cool = built.bulbs.filter((b) => b.userData.lit !== 0xfff1c9).length;
    expect(cool).toBeGreaterThanOrEqual(1);
    expect(cool).toBeLessThanOrEqual(2);
    expect(built.lights.length).toBe(3);
    for (const b of built.bulbs) {
      const p = b.getWorldPosition(new THREE.Vector3());
      const local = built.group.worldToLocal(p.clone());
      expect(Math.min(...frames.map((z) => Math.abs(local.z - z)))).toBeGreaterThan(0.8); // the batten's half-length plus a little
    }
    // game.ts gives each light barnLampShare(BARN_BULB, lights): all of them together give what two bulbs did, on either layout.
    expect(barnLampShare(30, built.lights.length) * built.lights.length).toBeCloseTo(60, 9);
    expect(barnLampShare(30, 2) * 2).toBe(60);
    expect(barnLampShare(30, 2)).toBe(30); // today's two lights each give what one did
    expect(barnLampShare(30, 3)).toBeLessThan(30);
    for (const l of built.lights) expect(l.intensity).toBe(0); // dark until the generator runs
  });
  it('has two lamps that cast shadows, spotlights down from battens, with everything the issue names in the full light of one (#465)', () => {
    const spots = built.shadowLamps;
    expect(spots.length).toBe(2);
    expect(built.lights.every((l) => l.isPointLight && !l.castShadow)).toBe(true); // the points stay, to light the roof, and never cast (six passes each)
    for (const spot of spots) {
      expect(spot.isSpotLight).toBe(true);
      expect(spot.castShadow).toBe(true); // from the start: a light that starts casting later recompiles every shader
      expect(spot.intensity).toBe(0); // dark until the generator runs
      expect(built.bulbs.some((b) => Math.hypot(b.position.x - spot.position.x, b.position.z - spot.position.z) < 0.01)).toBe(true); // under a batten
      expect(spot.target.position.x).toBeCloseTo(spot.position.x, 6); // straight down
      expect(spot.target.position.z).toBeCloseTo(spot.position.z, 6);
      expect(spot.shadow.autoUpdate).toBe(false); // until game.ts finds the lamps lit and you near
    }
    // Each thing's top, in the barn's own frame (the group's), inside the full-light part of a cone (past it the penumbra dims the light and its shadow).
    const floor = built.floorY;
    const things = {
      bench: [L.bench, 0.92], shelf: [L.bottleShelf, 1.4], desk: [L.desk, 0.75], bay: [L.bay, 0.8], bigBay: [L.bay2, 0.8], pit: [L.shed.pit, 0],
      rusty: [L.rusty, 0.9], plover: [L.plover, 0.9], jumperRail: [L.jumperRail, L.jumperRail.y], helmetHooks: [L.helmetHooks, L.helmetHooks.y],
    };
    for (const [name, [p, top]] of Object.entries(things)) {
      const off = Math.min(...spots.map((spot) => Math.atan2(Math.hypot(p.x - spot.position.x, p.z - spot.position.z), spot.position.y - (floor + top)) - spot.angle * (1 - spot.penumbra)));
      expect(off, name).toBeLessThan(-0.01);
    }
  });
  it('redraws the lamp\'s shadows only while the lamps are lit and you are near the barn (#465)', () => {
    const reach = DEFAULT_BARN_PARAMS.lampShadowReach;
    expect(lampShadowLive(true, 0)).toBe(true);
    expect(lampShadowLive(true, reach)).toBe(true);
    expect(lampShadowLive(true, reach + 1)).toBe(false);
    expect(lampShadowLive(false, 0)).toBe(false);
    expect(lampShadowLive(true, 50, { lampShadowReach: 60 })).toBe(true);
    // game.ts lights the lamps through lightBarn: the spots take their share of the light and the points the rest; the shadows follow the lamps on and
    // off, and stop being redrawn out of reach.
    const shadow = { autoUpdate: false };
    const points = [{ intensity: 0 }, { intensity: 0 }];
    const spot = { intensity: 0, shadow };
    const barn = { shadowLamps: [spot] };
    const share = DEFAULT_BARN_PARAMS.lampShadowShare;
    lightBarn(barn, points, 20, 5);
    expect(points.map((l) => l.intensity)).toEqual([20 * (1 - share), 20 * (1 - share)]);
    expect(spot.intensity).toBeCloseTo(20 * share, 9);
    expect(shadow.autoUpdate).toBe(true);
    lightBarn(barn, points, 20, reach + 5);
    expect(shadow.autoUpdate).toBe(false);
    lightBarn(barn, points, 0, 5);
    expect(shadow.autoUpdate).toBe(false);
    expect(spot.intensity).toBe(0);
    lightBarn({}, points, 20, 5); // a barn with no shadow lamps keeps all the light in its points
    expect(points[0].intensity).toBe(20);
  });
  it('stands nothing tall on the floor away from the walls, so the way from the doors to the bays is open (#1389)', () => {
    // The roof's columns stood in pairs across the middle of the barn: their x had the barn's anchor in it twice, and the new barn's anchor is not 0.
    const group = built.group; // the barn as it stands on the farm, turned
    group.updateMatrixWorld(true);
    const standing = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      const box = new THREE.Box3().setFromObject(o); // in the world: a quarter turn keeps a box a box
      if (box.max.y - box.min.y < 1.5 || box.min.y > ground + 0.3) return; // only what stands up from the floor
      if (box.max.x - box.min.x > 1.5 || box.max.z - box.min.z > 1.5) return; // a post or a column, not a wall or a batch drawn over the whole barn
      const { x: cx, z: cz } = frame.toLocal((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2);
      const fromWall = Math.min(cx - shape.inner.minX, shape.inner.maxX - cx, cz - shape.inner.minZ, shape.inner.maxZ - cz);
      const inDoorway = cx > shape.inner.maxX - 1 && cz > shape.door.minZ + 0.3 && cz < shape.door.maxZ - 0.3; // the clear opening, inside the jambs
      if (fromWall > 0.6 || inDoorway) standing.push(`${o.name || o.geometry.type} at ${(cx - shape.x).toFixed(2)}, ${(cz - shape.z).toFixed(2)}`);
    });
    expect(standing).toEqual([]);
  });
  it('has no two faces on one plane, which would flicker', () => {
    const group = built.group;
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    group.updateMatrixWorld(true);
    // The jack and the axle stands are models of their own (workshop/jackModel.ts), looked at with theirs.
    const own = (o) => { for (let q = o; q; q = q.parent) if (q.name === 'trolley-jack' || q.name === 'axle-stand') return true; return false; };
    const fights = coplanarOverlaps(group, { gap: 0.003, minArea: 2e-5, textured: true, skip: own });
    expect(fights.map((f) => `${'xyz'[f.axis]}${f.dir > 0 ? '+' : '-'} at ${f.at.map((v) => v.toFixed(2))} area ${f.area.toFixed(4)}`)).toEqual([]);
  });
});

function walk(startLocal, endLocal) {
  const start = frame.toWorld(startLocal.x, startLocal.z);
  const end = frame.toWorld(endLocal.x, endLocal.z);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, ground + 0.05 + HALF_HEIGHT + CAPSULE_RADIUS, start.z));
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, CAPSULE_RADIUS), body);
  const ctl = world.createCharacterController(0.03);
  ctl.setUp({ x: 0, y: 1, z: 0 });
  ctl.enableAutostep(0.35, 0.2, false);
  ctl.enableSnapToGround(0.4);
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const len = Math.hypot(dx, dz);
  let vy = 0;
  let grounded = false;
  for (let i = 0; i < 900; i++) {
    vy = grounded ? -1 : vy - GRAVITY / 60;
    ctl.computeColliderMovement(collider, { x: (dx / len) * (WALK / 60), y: vy / 60, z: (dz / len) * (WALK / 60) });
    const m = ctl.computedMovement();
    const t = body.translation();
    body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    world.step();
    grounded = ctl.computedGrounded();
  }
  const p = body.translation();
  world.removeCharacterController(ctl);
  world.removeRigidBody(body);
  return frame.toLocal(p.x, p.z);
}

describe('getting into the barn', () => {
  it('lets a walking player in at the doors from the yard, right to the back wall', () => {
    const end = walk({ x: shape.outer.maxX + 4, z: shape.z }, { x: shape.x - 6, z: shape.z });
    expect(end.x).toBeLessThan(shape.x - 5); // through the doorway and across the floor
  });
  it('stops a walking player at the wall beside the doors', () => {
    const end = walk({ x: shape.outer.maxX + 4, z: shape.z + 8 }, { x: shape.x - 6, z: shape.z + 8 });
    expect(end.x).toBeGreaterThan(shape.outer.maxX); // outside the wall, not through it
  });
});

describe('the seats and the desk in the barn', async () => {
  const { barnBaleSeats } = await import('../src/world/barn.ts');
  const { DESK } = await import('../src/workshop/deskModel.ts');
  const inside = (p, m = 0.5) => insideBarn(two, p.x, p.z, m);
  it('has the girls sit on bale seats scattered inside, not in a row, all on the floor', () => {
    const seats = barnBaleSeats(two);
    expect(seats.length).toBeGreaterThanOrEqual(4);
    expect(new Set(seats.map((s) => s.id)).size).toBe(seats.length);
    for (const s of seats) {
      expect(s.kind).toBe('shelter');
      expect(inside(s, 1), s.id).toBe(true);
      expect(s.seat).toBe(two.baleSeat);
    }
    expect(seats.some((s) => s.via)).toBe(false); // none up a ladder or steps
    // Scattered: no two turned the same way, and not all on one line.
    expect(new Set(seats.map((s) => s.yaw.toFixed(2))).size).toBe(seats.length);
    const zs = seats.map((s) => frame.toLocal(s.x, s.z));
    expect(Math.max(...zs.map((p) => p.x)) - Math.min(...zs.map((p) => p.x))).toBeGreaterThan(0.8);
  });
  it('keeps each bale seat 1.5 m from the bench, the desk, the bays and the covered vehicles', () => {
    const local = (o) => ({ x: o.x, z: o.z });
    const things = [local(L.bench), local(L.desk), local(L.bay), local(L.bay2), local(L.rusty), local(L.plover)];
    for (const [x, z] of L.barnBaleSpots) for (const t of things) expect(Math.hypot(x - t.x, z - t.z)).toBeGreaterThan(1.5);
  });
  it('stands the desk against the back wall facing the doors, with its stool in front of it, and inside', () => {
    expect(L.desk.x - DESK.depth / 2).toBeGreaterThan(shape.inner.minX - 0.01);
    expect(L.desk.x - DESK.depth / 2).toBeLessThan(shape.inner.minX + 0.2);
    expect(L.desk.yaw).toBe(0);
    for (const p of [L.desk, L.bench, L.bay, L.bay2, L.jack, L.rusty, L.plover]) expect(inside(frame.toWorld(p.x, p.z), 0.3)).toBe(true);
    expect(boxes.some((b) => Math.abs(b.x - L.desk.x) < 0.01 && Math.abs(b.z - L.desk.z) < 0.01 || (b.hx === DESK.depth / 2 && b.hz === DESK.length / 2))).toBe(true); // the desk has a collider
  });
});

describe('the weather, the clock and the calendar in the barn', async () => {
  const { WeatherStation, WallClock, hangBarnBoards } = await import('../src/world/weatherStation.ts');
  it('has the thermometer, barometer and forecast as one board by the doors and the clock hung apart, on the bench\'s wall', () => {
    expect(L.weatherStation.x).toBeCloseTo(shape.inner.maxX, 6); // on the doors' wall
    expect(Math.abs(L.weatherStation.z - shape.z)).toBeGreaterThan(shape.door.maxZ - shape.z); // beside the doorway, not over it
    expect(L.clock.z).toBeCloseTo(shape.inner.minZ, 6); // on the wall the bench is on
    expect(L.clock.y).toBeGreaterThan(1.7); // over the bench at eye height, clear of what stands on it (found walking #1199: at 3.9 m it was hard to see)
    expect(L.clock.y).toBeLessThan(2.4);
    expect(Math.abs(L.clock.x - L.bench.x)).toBeLessThan(L.bench.length / 2); // above the bench itself
    expect(Math.hypot(L.clock.x - L.weatherStation.x, L.clock.z - L.weatherStation.z)).toBeGreaterThan(10); // far from the weather board
  });
  it('hangs the station with two dials and no clock when the layout has a clock of its own, and with three where it has none', () => {
    const scene = new THREE.Scene();
    const parts = hangBarnBoards(scene, two, 0);
    expect(parts.station.dials.map((d) => d.name)).toEqual(['thermo', 'baro']);
    expect(parts.wallClock).toBeInstanceOf(WallClock);
    expect(new WeatherStation(new THREE.Scene(), { x: 0, y: 0, z: 0 }).dials.map((d) => d.name)).toEqual(['clock', 'thermo', 'baro']);
  });
});

describe('what the yard keeps out of the barn', () => {
  it('has no jerry can, parking or away spot, quad spawn or rest spot inside the new barn', () => {
    const things = [...two.jerryCanSpots, ...two.spawn.away, ...two.spawn.quads, ...two.restSpots.filter((r) => !r.id.startsWith('barnBale'))];
    for (const t of things) expect(insideBarn(two, t.x, t.z, -0.5), JSON.stringify(t)).toBe(false);
  });
  it('has the can that stood by the silage behind the back wall, the silage now being out in Low Ley (#691)', () => {
    const can = two.jerryCanSpots.find((j) => j.where === 'behind the barn');
    expect(Math.hypot(can.x - two.barn.x, can.z - two.barn.z)).toBeLessThan(20);
    expect(insideBarn(two, can.x, can.z, -0.5)).toBe(false);
  });
});

// The girls' way onto the barn's bales (#1410): each climbs on from where she stands behind the seat (restStandAt), and #1389's columns stand against the walls.
// Found walking #1199: two of those places were in or behind the back wall and one against the side wall, so she walked about and never sat.
describe('the girls\' way onto the barn\'s straw bales', async () => {
  const { barnBaleSeats } = await import('../src/world/barn.ts');
  const { DESK } = await import('../src/workshop/deskModel.ts');
  const GIRL = 0.25; // her capsule's radius (npc/companion.ts CAPSULE_RADIUS): a girl's width is twice it
  const seats = barnBaleSeats(L); // in the barn's own frame, as the walls and columns below are
  const rect = (x, z, hx, hz, yaw = 0) => ({ x, z, hx, hz, yaw });
  // How far (x, z) is from a box turned by `yaw` (0 inside it).
  const away = (b, x, z) => {
    const dx = x - b.x;
    const dz = z - b.z;
    const u = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw); // along its x, turned as the box is
    const v = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
    return Math.hypot(Math.max(0, Math.abs(u) - b.hx), Math.max(0, Math.abs(v) - b.hz));
  };
  const walls = localWallBoxes(L).map((w) => rect(w.x, w.z, w.hx, w.hz));
  const columns = barnColumns(shape).map((c) => rect(c.x, c.z, c.hx, c.hz));
  // A bale lies on its side, its axis along (cos yaw, -sin yaw) (props.ts buildBales): half its length that way, its radius across.
  const bales = L.barnBaleSpots.map(([x, z, yaw]) => rect(x, z, BALE.length / 2, BALE.radius, yaw));
  const stands = seats.map((s) => restStandAt(s));
  // The rest of what she walks round on the way: the bench, the desk, the covered vehicles and the big bay (as solid, though she may cross its pit).
  const others = [
    rect(L.bench.x, L.bench.z, L.bench.length / 2, L.bench.depth / 2), rect(L.desk.x, L.desk.z, DESK.depth / 2, DESK.length / 2),
    rect(L.rusty.x, L.rusty.z, 1.4, 0.8, L.rusty.yaw), rect(L.plover.x, L.plover.z, 1.4, 0.8, L.plover.yaw), rect(L.bay2.x, L.bay2.z, L.bay2.halfX, L.bay2.halfZ),
  ];

  it('has each bale\'s way on clear of every wall, column and other bale by a girl\'s width', () => {
    for (const [i, p] of stands.entries()) {
      for (const b of [...walls, ...columns]) expect(away(b, p.x, p.z), `bale ${i}: wall or column at ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`).toBeGreaterThanOrEqual(GIRL * 2);
      for (const [j, b] of bales.entries()) expect(away(b, p.x, p.z), `bale ${i}'s way on, from bale ${j}`).toBeGreaterThanOrEqual(GIRL * 2);
    }
  });

  // A box's four corners, turned as it is (the inverse of `away`'s turn).
  const corners = (b) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, d]) => {
    const u = a * b.hx;
    const v = d * b.hz;
    return [b.x + u * Math.cos(b.yaw) + v * Math.sin(b.yaw), b.z - u * Math.sin(b.yaw) + v * Math.cos(b.yaw)];
  });
  it('stands no bale against a column', () => {
    for (const [i, b] of bales.entries()) {
      for (const c of columns) {
        const gap = Math.min(...corners(c).map(([x, z]) => away(b, x, z)), ...corners(b).map(([x, z]) => away(c, x, z))); // two boxes are nearest at a corner of one
        expect(gap, `bale ${i}`).toBeGreaterThanOrEqual(GIRL * 2);
      }
    }
  });

  it('reaches every bale\'s way on from the doorway, walking round the bales and everything else in the barn', () => {
    const step = 0.1;
    const { inner, door } = shape;
    const nx = Math.round((inner.maxX - inner.minX) / step);
    const nz = Math.round((inner.maxZ - inner.minZ) / step);
    const solid = [...walls, ...columns, ...bales, ...others];
    const free = (i, k) => solid.every((b) => away(b, inner.minX + (i + 0.5) * step, inner.minZ + (k + 0.5) * step) >= GIRL);
    const cell = (x, z) => [Math.floor((x - inner.minX) / step), Math.floor((z - inner.minZ) / step)];
    const seen = new Set();
    const [i0, k0] = cell(door.x - 0.6, (door.minZ + door.maxZ) / 2);
    expect(free(i0, k0)).toBe(true); // just in at the doors
    const queue = [[i0, k0]];
    seen.add(i0 * nz + k0);
    while (queue.length) {
      const [i, k] = queue.pop();
      for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + a;
        const nk = k + d;
        if (ni < 0 || nk < 0 || ni >= nx || nk >= nz || seen.has(ni * nz + nk) || !free(ni, nk)) continue;
        seen.add(ni * nz + nk);
        queue.push([ni, nk]);
      }
    }
    for (const [i, p] of stands.entries()) {
      const [ci, ck] = cell(p.x, p.z);
      expect(seen.has(ci * nz + ck), `bale ${i}'s way on at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(true);
    }
  });
});
