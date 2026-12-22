import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { freshWalkProgress, walkProgress, describeWalkProgress, DEFAULT_WALK_STUCK_PARAMS as P, WALK_STUCK_PARAM_RANGES, GIVE_UP_GOALS } from '../src/npc/walkStuck.ts';
import { checkWalks, walkStuckFeature } from '../src/npc/walkStuckFeature.ts';
import { boxCorners } from '../src/world/farmPlacement.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { standInWalker, walkFor, rayHits, walkingWorld, farmSolids, inSolid } from './helpers/walkingGirl.js';

// A girl who gets nowhere on a walk for a few seconds re-routes, and gives up a walk of her own that keeps getting her nowhere (#615).

const walk = {};

/**
 * Checks twice a second for `seconds`, as the feature does, where she is going staying at (0, 0): `path(t)` is where she is at `t`. The
 * verdicts in order.
 */
function checks(p, seconds, path, { mayGiveUp = false, w = walk, to = () => [0, 0] } = {}) {
  const out = [];
  for (let t = 0; t < seconds; t += 0.5) {
    const [x, z] = path(t);
    const [toX, toZ] = to(t);
    out.push(walkProgress(p, { walk: w, x, z, toX, toZ, distance: Math.hypot(toX - x, toZ - z), mayGiveUp }, 0.5, P));
  }
  return out;
}
/** Pacing up and down 1.5 m either side of x 0, 10 m off: how she was behind the Dutch barn (2.4 m end to end). */
const pacing = (t) => [1.5 * Math.sin(t * 1.2), -10];

describe('whether a walk is getting her anywhere (walkStuck.ts)', () => {
  it('re-routes after a few seconds pacing about no nearer, and not before', () => {
    const p = freshWalkProgress();
    const seen = checks(p, P.stuckSeconds + 0.5, pacing);
    expect(seen.slice(0, -1).every((v) => v === 'going')).toBe(true);
    expect(seen.at(-1)).toBe('reroute');
    expect(p.rerouted).toBe(1);
    expect(P.stuckSeconds).toBeGreaterThanOrEqual(2); // "a few seconds"
    expect(P.stuckSeconds).toBeLessThanOrEqual(6);
  });

  it('re-routes stood still too', () => {
    expect(checks(freshWalkProgress(), P.stuckSeconds + 0.5, () => [0, -10])).toContain('reroute');
  });

  it('never re-routes while she is getting nearer, however slowly', () => {
    expect(checks(freshWalkProgress(), 60, (t) => [0, -40 + t * 0.6]).every((v) => v === 'going')).toBe(true);
  });

  it('never re-routes while she is off over new ground further away, as along a wall to its end', () => {
    expect(checks(freshWalkProgress(), 20, (t) => [t * 1.3, -10]).every((v) => v === 'going')).toBe(true);
  });

  it('gives each re-route its hold to work in before judging her again', () => {
    const p = freshWalkProgress();
    const seen = checks(p, P.stuckSeconds + P.rerouteHold + P.stuckSeconds + 0.5, pacing);
    expect(seen.filter((v) => v === 'reroute')).toHaveLength(2);
    expect(seen.slice(0, -1).filter((v) => v === 'reroute')).toHaveLength(1); // not a moment before
  });

  it('starts counting again for a new walk, and while where she is going moves (following someone)', () => {
    const p = freshWalkProgress();
    checks(p, P.stuckSeconds - 1, pacing);
    expect(checks(p, 0.5, pacing, { w: {} })).toEqual(['going']); // a new walk
    expect(p.since).toBe(0);
    const following = checks(freshWalkProgress(), 20, (t) => [t * 1.4 - 3, 0], { to: (t) => [t * 1.4, 0] });
    expect(following.every((v) => v === 'going')).toBe(true); // at your heels at walking pace: not stuck
  });

  it('gives up a walk of her own that has got her no nearer than her best for a while, and never one that something waits on', () => {
    const own = freshWalkProgress();
    const seen = checks(own, P.giveUpSeconds + 0.5, pacing, { mayGiveUp: true });
    expect(seen.slice(0, -1)).not.toContain('giveUp');
    expect(seen.at(-1)).toBe('giveUp');
    expect(own.gaveUp).toBe(1);
    expect(own.rerouted).toBeGreaterThan(1); // it re-routed on the way
    const sent = freshWalkProgress();
    const kept = checks(sent, 120, pacing);
    expect(kept).not.toContain('giveUp');
    expect(kept.filter((v) => v === 'reroute').length).toBeGreaterThan(3);
    expect(GIVE_UP_GOALS).toEqual(['wander', 'rest', 'warm']);
  });

  it('gives up going round and round something she can never reach, which takes her somewhere new all the time', () => {
    const circling = (t) => [6 * Math.cos(t * 0.2), 6 * Math.sin(t * 0.2) + 2];
    const seen = checks(freshWalkProgress(), P.giveUpSeconds + 20, circling, { mayGiveUp: true, to: () => [0, 2] });
    expect(seen).toContain('giveUp');
  });

  it('getting nearer than her best starts the give-up count again', () => {
    const p = freshWalkProgress();
    checks(p, P.giveUpSeconds - 5, pacing, { mayGiveUp: true });
    expect(p.stale).toBeGreaterThan(P.giveUpSeconds - 10);
    checks(p, 0.5, () => [0, -8], { mayGiveUp: true });
    expect(p.stale).toBe(0);
    expect(p.reroutes).toBe(0);
  });

  it('says how it is going for the panel and the console', () => {
    const p = freshWalkProgress();
    expect(describeWalkProgress(p, false)).toBe('not walking (0 re-routes, 0 given up this game)');
    checks(p, 2, pacing);
    expect(describeWalkProgress(p, true)).toMatch(/^1\.5 s getting nowhere, 2 s no nearer than her best, 0 re-routes/);
    checks(p, P.stuckSeconds, pacing);
    expect(describeWalkProgress(p, true)).toMatch(/^going round the other way/);
  });

  it('has a range for every tunable, and is tuned with the girls moving about, on the half-second tier', () => {
    expect(Object.keys(WALK_STUCK_PARAM_RANGES).sort()).toEqual(Object.keys(P).sort());
    for (const [k, [lo, hi]] of Object.entries(WALK_STUCK_PARAM_RANGES)) {
      expect(P[k]).toBeGreaterThanOrEqual(lo);
      expect(P[k]).toBeLessThanOrEqual(hi);
    }
    const host = walkStuckFeature.setup({ companions: [] });
    const [group] = walkStuckFeature.tuning(host);
    expect(group.name).toBe('Getting nowhere on a walk');
    expect(group.params).toBe(host.params);
    expect(walkStuckFeature.tier).toBe('half');
  });
});

// A wall 16 m long across her way with nothing to say it is a building: her probes alone take her along it, and before #615 she paced up
// and down the middle of it for good. Where she is going is behind it.
const wall = [{ poly: boxCorners(0, 0, 8, 0.15), minX: -8, maxX: 8, minZ: -0.15, maxZ: 0.15 }];
const world = { heightAt: () => 0, nextWaypoint: (from, to) => to };

/** A stand-in girl at (x, z) on a walk with `goal` to `target`, with what the check and giving up read: her walk's data, her holds and her state. */
function walker(solids, x, z, target, goal, on = world) {
  const her = standInWalker(on, solids, x, z);
  let state = 'walking';
  her.fsm = { data: { goal, target: () => ({ position: target, facing: 0 }) }, is: (...s) => s.includes(state), transition: (s) => (state = s) };
  her.holds = new Map();
  her.walkStuck = freshWalkProgress();
  her.rerouteTimer = 0;
  return her;
}

/** Walks her for up to `seconds` with the check run twice a second as the feature runs it; whether and when she got there or gave up. */
function walkChecked(her, target, seconds) {
  for (let k = 0; k * 0.1 < seconds; k++) {
    if (k % 5 === 0) checkWalks([her], 0.5, P);
    if (!her.fsm.is('walking')) return { arrived: false, gaveUp: true, t: k * 0.1 };
    if (her.walkToward(0.1, target)) return { arrived: true, gaveUp: false, t: k * 0.1 };
  }
  return { arrived: false, gaveUp: false, t: seconds };
}

describe('a girl who gets nowhere frees herself (#615)', () => {
  const target = new THREE.Vector3(0.5, 0, 6);

  it('without the check she paces the wall for good', () => {
    const r = walkFor(walker(wall, 0.5, -3, target, 'stand'), target, 60);
    expect(r.arrived).toBe(false);
    expect(r.pinned).toBe(true);
  });

  it('with it she gives up the way she held, goes round the other way and gets there', () => {
    const her = walker(wall, 0.5, -3, target, 'stand');
    const r = walkChecked(her, target, 60);
    expect(r.arrived).toBe(true);
    expect(her.walkStuck.rerouted).toBeGreaterThan(0);
    expect(her.walkStuck.gaveUp).toBe(0); // sent to stand there: something waits on her, so she never gives it up
  });

  it('never gives up a walk of her own that is on its way round by a gateway, though it takes her further off for a while', async () => {
    // Every 8 m along Home Ground's rails, 1.5 m either side, going to sit down 6 m across them: along the rails to a gateway and back.
    const farm = walkingWorld(createFields(LAYOUT));
    const solids = await farmSolids();
    const bad = [];
    let walks = 0;
    for (const b of LAYOUT.boundaries.filter((r) => r.kind === 'rail')) {
      for (let i = 0; i + 1 < b.points.length; i++) {
        const [x0, z0] = b.points[i];
        const [x1, z1] = b.points[i + 1];
        const len = Math.hypot(x1 - x0, z1 - z0);
        const [nx, nz] = [-(z1 - z0) / len, (x1 - x0) / len];
        for (let a = 4; a < len; a += 8) {
          for (const side of [-1.5, 1.5]) {
            const x = x0 + ((x1 - x0) * a) / len + nx * side;
            const z = z0 + ((z1 - z0) * a) / len + nz * side;
            if (inSolid(solids, x, z)) continue;
            const to = new THREE.Vector3(x - nx * side * 5, 0, z - nz * side * 5);
            if (inSolid(solids, to.x, to.z)) continue;
            walks++;
            const her = walker(solids, x, z, to, 'rest', farm);
            const r = walkChecked(her, to, 240);
            if (!r.arrived) bad.push(`from (${x.toFixed(1)}, ${z.toFixed(1)}): ${r.gaveUp ? `gave up at ${r.t.toFixed(0)} s` : 'not there'}`);
          }
        }
      }
    }
    expect(walks).toBeGreaterThan(40);
    expect(bad, `${bad.length} of ${walks}`).toEqual([]);
  });

  it('gives up a walk of her own she can never finish, and stands where she is', () => {
    // Where she is going is shut in on every side: a stroll she picked into the middle of something solid.
    const box = [{ poly: boxCorners(0, 6, 2, 2), minX: -2, maxX: 2, minZ: 4, maxZ: 8 }];
    const her = walker(box, 0, -3, target, 'wander');
    her.stuckTimer = -Infinity; // her old push-through would walk her into it in the end; here only the new check is tried
    const r = walkChecked(her, target, 120);
    expect(r.gaveUp).toBe(true);
    expect(her.fsm.is('idle')).toBe(true);
    expect(her.walkStuck.gaveUp).toBe(1);
    expect(r.t).toBeLessThan(P.giveUpSeconds + 15); // and the walk up to it
    expect(rayHits(her.root.position.x, her.root.position.z, 1, 0, 0, box[0].poly)).toBe(false);
  });
});
