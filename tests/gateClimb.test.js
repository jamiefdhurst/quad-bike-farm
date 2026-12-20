import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { Companion, STATES } from '../src/npc/companion.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { gateAhead, climbStyle, climbPlan, overGate, GATE_MOVES, DEFAULT_CLIMB_PARAMS as P } from '../src/npc/gateClimb.ts';
import { Gate } from '../src/world/gates.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { createRandom, chances } from '../src/core/random.ts';

// Over a shut gate on foot (#191): her way goes over it rather than round, she climbs it (Jess sometimes vaults it), and it stays shut.

/** A gate across z = 0 from x -2.45 to 2.45, its gateway's points 2.5 m either side, as fields.js and gates.js make them. */
function gateway() {
  const gap = { half: 2.45, gate: true, id: 'test' };
  const gate = new Gate({ id: 'test', x: 0, z: 0, open: false, gap });
  return { gate, gw: { a: 'south', pa: { x: 0, z: -2.5 }, b: 'north', pb: { x: 0, z: 2.5 }, gap } };
}

/** A stand-in girl on flat ground at height 0, walking with the real walkToward, nothing solid about but the gate. */
function girl(params = {}, gws = [gateway().gw]) {
  const her = Object.assign(Object.create(Companion.prototype), {
    chance: chances(1, 'test'),
    root: new THREE.Object3D(),
    heading: 0,
    world: { heightAt: () => 0, fields: { gateways: gws }, nextWaypoint: (from, to) => to },
    rig: { play: vi.fn(), setTimeScale: () => {}, mix: () => {}, poseSeat: null, legSpread: 0 },
    params: { ...DEFAULT_COMPANION_PARAMS, ...params },
    fsm: { is: (s) => s === 'walking' },
    tmpV: new THREE.Vector3(),
    lastPos: new THREE.Vector3(),
    paceBoost: 1,
    paceMul: 1,
    carryPace: 1,
    avoidTimer: 0,
    holdTimer: 0,
    stuckTimer: 0,
    avoidSide: 1,
    ground: null,
  });
  // The probe finds the gate's collider (0.2 m either side of z = 0, between its posts) when it reaches it, as the physics would.
  her.blocked = vi.fn((angle, d) => {
    const p = her.root.position;
    const t = Math.cos(angle) > 1e-6 ? (-0.2 - p.z) / Math.cos(angle) : Infinity; // its near face, 0.2 m out from its line
    return t >= 0 && t <= d && Math.abs(p.x + Math.sin(angle) * t) < 2.45;
  });
  her.root.position.set(0, 0, -6);
  her.lastPos.copy(her.root.position);
  return her;
}

/** Walks her at `target` for up to `seconds`; returns the highest her root got and whether she arrived. */
function walk(her, target, seconds = 20) {
  let top = 0;
  for (let t = 0; t < seconds; t += 0.05) {
    if (her.walkToward(0.05, target)) return { top, arrived: true };
    top = Math.max(top, her.root.position.y);
  }
  return { top, arrived: false };
}

describe('a shut gate on her way, on foot (#191)', () => {
  it('a girl walking through a shut gate climbs it, up and over, and it stays shut', () => {
    const { gate, gw } = gateway();
    const her = girl({}, [gw]);
    const { top, arrived } = walk(her, new THREE.Vector3(0, 0, 6));
    expect(arrived).toBe(true);
    expect(her.climbsDone).toBe(1);
    expect(her.lastClimb).toBe('climb');
    expect(top).toBeGreaterThan(0.25); // up on the gate, not through it
    expect(gate.isOpen).toBe(false);
    expect(gw.gap.shut).toBe(true);
    expect(her.climb).toBe(null);
    expect(her.rig.legSpread).toBe(0);
  });

  it('does not steer round the gate she is going to climb, but still round anything else solid', () => {
    const her = girl();
    walk(her, new THREE.Vector3(0, 0, 6));
    expect(her.blocked.mock.results.some((r) => r.value)).toBe(false);
    expect(her.climbsDone).toBe(1);
    const away = girl({}, []); // the same solid thing ahead with no gate to climb: she goes round it
    walk(away, new THREE.Vector3(0, 0, 6), 3);
    expect(away.blocked.mock.results.some((r) => r.value)).toBe(true);
    expect(away.climbsDone ?? 0).toBe(0);
  });

  it('does not climb a gate when where she is going is this side of it', () => {
    const her = girl();
    const { top, arrived } = walk(her, new THREE.Vector3(0.3, 0, -0.5));
    expect(arrived).toBe(true);
    expect(her.climbsDone ?? 0).toBe(0);
    expect(top).toBe(0);
    expect(her.root.position.z).toBeLessThan(0);
  });

  it('still looks for anything solid between her and the gate, short of it', () => {
    const her = girl();
    walk(her, new THREE.Vector3(0, 0, 6), 3);
    const near = her.blocked.mock.calls.filter(([, d]) => d > 0.05);
    expect(near.length).toBeGreaterThan(0); // the probe still runs on the way up
    expect(her.blocked.mock.results.some((r) => r.value)).toBe(false); // but never as far as the gate's line
  });

  it('gets down on the side she is nearer if the gate is opened under her', () => {
    const { gate, gw } = gateway();
    const her = girl({}, [gw]);
    for (let t = 0; t < 30 && !(her.climb?.k > 0.2); t += 0.05) her.walkToward(0.05, new THREE.Vector3(0, 0, 6));
    gate.set(true);
    gate.update(10);
    her.walkToward(0.05, new THREE.Vector3(0, 0, 6));
    expect(her.climb).toBe(null);
    expect(her.root.position.y).toBe(0);
    expect(her.root.position.z).toBeLessThan(0); // back on her own side, then she walks through the open gate
    const { arrived } = walk(her, new THREE.Vector3(0, 0, 6));
    expect(arrived).toBe(true);
    expect(her.climbsDone).toBe(1);
  });

  it('walks straight through an open one', () => {
    const { gate, gw } = gateway();
    gate.set(true);
    gate.update(10);
    const her = girl({}, [gw]);
    const { top, arrived } = walk(her, new THREE.Vector3(0, 0, 6));
    expect(arrived).toBe(true);
    expect(her.climbsDone ?? 0).toBe(0);
    expect(top).toBe(0);
  });

  it('does not climb a shut gap that is not a gate (a river gate), nor with her hands full', () => {
    const river = { a: 'a', pa: { x: 0, z: -2.5 }, b: 'b', pb: { x: 0, z: 2.5 }, gap: { half: 3, shut: true } };
    expect(gateAhead([river], { x: 0, z: -0.5 }, 0)).toBe(null);
    const her = girl();
    her.carry = { kind: 'can' };
    walk(her, new THREE.Vector3(0, 0, 6), 6);
    expect(her.climbsDone ?? 0).toBe(0);
    expect(her.climbRoute()).toBe(undefined);
  });

  it('called away part-way over, she is put down on the far side, never left on the gate', () => {
    const her = girl();
    for (let t = 0; t < 30 && !(her.climb?.k > 0.6); t += 0.05) her.walkToward(0.05, new THREE.Vector3(0, 0, 6));
    expect(her.climb).toBeTruthy();
    expect(her.root.position.y).toBeGreaterThan(0.2);
    STATES.walking.exit.call(Object.assign(her, { endGait: () => {} }));
    expect(her.climb).toBe(null);
    expect(her.root.position.y).toBe(0);
    expect(her.root.position.z).toBeGreaterThan(0);
  });

  it('Jess sometimes vaults it and sometimes climbs; Amy always climbs', () => {
    const jess = CHARACTERS.find((c) => c.id === 'jess').params.vaultChance;
    const amy = CHARACTERS.find((c) => c.id === 'amy').params?.vaultChance ?? DEFAULT_COMPANION_PARAMS.vaultChance;
    expect(amy).toBe(0);
    const styles = (chance) => {
      const random = createRandom(191);
      const out = { climb: 0, vault: 0 };
      for (let i = 0; i < 40; i++) {
        const her = girl({ vaultChance: chance });
        her.climbRandom = random;
        walk(her, new THREE.Vector3(0, 0, 6));
        out[her.lastClimb]++;
      }
      return out;
    };
    const j = styles(jess);
    expect(j.vault).toBeGreaterThan(5);
    expect(j.climb).toBeGreaterThan(5);
    expect(styles(amy)).toEqual({ climb: 40, vault: 0 });
  });

  it('never lifts her hips above the top: a leg comes over by her drawing it up, so she is never floating over the bar', () => {
    for (const [style, move] of Object.entries(GATE_MOVES)) for (const k of move.keys) expect(k.lift ?? 0, `${style} at ${k.t}`).toBeLessThanOrEqual(1);
    expect(climbPlan({ cross: { x: 0, z: 0 }, dir: { x: 0, z: 1 } }, 'vault').top - P.railHeight).toBeLessThan(0.3); // hips close enough over the bar to keep her hands on it
  });

  it('a vault is quicker than a climb, lands further out and goes higher over the bar', () => {
    const ahead = { cross: { x: 0, z: 0 }, dir: { x: 0, z: 1 } };
    const climb = climbPlan(ahead, 'climb');
    const vault = climbPlan(ahead, 'vault');
    expect(vault.seconds).toBeLessThan(climb.seconds);
    expect(vault.end.z).toBeGreaterThan(climb.end.z);
    expect(vault.top).toBeGreaterThan(climb.top);
    expect(climb.top).toBeGreaterThan(P.railHeight); // sat on the bar, not through it
    expect(climbStyle(0, () => 0)).toBe('climb');
    expect(climbStyle(0.5, () => 0.2)).toBe('vault');
  });
});

describe('her way over a shut gate on the new farm (#191)', () => {
  const fields = createFields(LAYOUT);
  const gw = fields.gateways.find((g) => g.gap?.id === 'south');
  const out = (from, to, k) => ({ x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k });

  it('goes over a shut field gate on foot, and round by another way without the climb', () => {
    const was = { ...gw.gap };
    try {
      Object.assign(gw.gap, { shut: true, climb: true });
      const from = out(gw.pb, gw.pa, 4); // well into the field on pa's side
      const to = out(gw.pa, gw.pb, 4);
      const over = fields.route(from, to, { climb: P.climbCost });
      expect(over).toContain(gw.pa);
      expect(over).toContain(gw.pb);
      const round = fields.route(from, to);
      expect(round).not.toContain(gw.pa);
    } finally {
      Object.assign(gw.gap, was);
    }
  });

  it('overGate finds the nearest field gate and a spot beyond it from where she is', () => {
    const was = gw.gap.climb;
    gw.gap.climb = true;
    const from = out(gw.pb, gw.pa, 2);
    const o = overGate([gw], from);
    expect(o.gap).toBe(gw.gap);
    expect(Math.hypot(o.to.x - gw.pb.x, o.to.z - gw.pb.z)).toBeCloseTo(3);
    gw.gap.climb = was;
  });
});
