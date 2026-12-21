import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createQuarry, dealtLayout } from '../src/world/quarry.ts';
import { pitHeard, MARTIN_MONTHS, DEFAULT_PIT_SOUND_PARAMS as P, PIT_SOUND_RANGES } from '../src/world/pitBed.ts';
import { PitAudio } from '../src/audio/pitAudio.ts';
import { DEFAULT_SOUND_PARAMS, SOUND_PARAM_RANGES } from '../src/audio/audioParams.ts';
import { categoryInSource } from './helpers/tuneSource.js';
import { registerTuning, TUNE } from '../src/core/tuning.ts';
import { buildGameTree } from '../src/console/gameTree.ts';
import { resolve } from '../src/console/shell.ts';
import { stream } from '../src/core/random.ts';

// The gravel pit's own sound (#1005): pitHeard (world/pitBed.ts) says how much of each part to play where you stand, PitAudio plays it.
const quarry = [1, 3, 77, 1234, 9001].map((seed) => createQuarry(dealtLayout(LAYOUT, seed))).find((q) => q.pit.plant);
const { pit, gate } = quarry;
const pond = pit.pond;
const SPRING = 3; // April
const floor = { x: pit.x, z: pit.z }; // the middle of the pit's floor
const at = (p, state = {}) => pitHeard(quarry, p.x, p.z, { month: SPRING, ...state });

/** A point on the line in through the lane gate: `d` metres inside it (negative out across the lane and beyond). */
const throughGate = (d) => ({ x: gate.x + gate.inward[0] * d, z: gate.z + gate.inward[1] * d });

describe('The gravel pit\'s sound (#1005)', () => {
  it('is nothing out in the open, and comes in with the pit\'s ground over the lane gate', () => {
    const open = throughGate(-80);
    expect(quarry.weight(open.x, open.z)).toBe(0);
    expect(at(open)).toMatchObject({ level: 0, wind: 0, crowsEvery: Infinity, martinsEvery: Infinity, tinEvery: Infinity, dripEvery: Infinity, carsEvery: Infinity });
    expect(at(open, { wind: 1 }).wind).toBe(0);
    expect(at(throughGate(10)).level).toBe(1);
    // Riding in from the open through the lane gate, the level is the pit's weight all the way and never falls.
    let before = 0;
    let between = 0;
    for (let d = -80; d <= 10; d += 2) {
      const p = throughGate(d);
      const h = at(p);
      expect(h.level).toBeCloseTo(quarry.weight(p.x, p.z), 6);
      expect(h.level).toBeGreaterThanOrEqual(before - 1e-9);
      if (h.level > 0.05 && h.level < 0.95) between++;
      before = h.level;
    }
    expect(between).toBeGreaterThan(2); // it fades in over the 40 m, not all at once
    expect(at(throughGate(-20)).level).toBeLessThan(at(throughGate(0)).level);
  });

  it('moans over the lip a little in a calm and more in a wind', () => {
    expect(at(floor, { wind: 0 }).wind).toBeGreaterThan(0);
    expect(at(floor, { wind: 1 }).wind).toBeGreaterThan(at(floor, { wind: 0 }).wind);
  });

  it('has its jackdaws and rooks by day, fewer in rain and none at night', () => {
    expect(at(floor).crowsEvery).toBeLessThan(Infinity);
    expect(at(floor, { darkness: 1 }).crowsEvery).toBe(Infinity);
    expect(at(floor, { rain: 1 }).crows).toBeLessThan(at(floor).crows);
  });

  it('follows the season: sand martins April to August only, frogs March to August, the drip all year', () => {
    for (let month = 0; month < 12; month++) {
      const summer = month >= MARTIN_MONTHS[0] && month <= MARTIN_MONTHS[1];
      expect(at(floor, { month }).martinsEvery < Infinity, `month ${month}`).toBe(summer);
    }
    expect(MARTIN_MONTHS).toEqual([3, 7]);
    const edge = { x: pond.x + pond.rx + 1, z: pond.z };
    expect(at(edge, { month: 5 }).frogsEvery).toBeLessThan(Infinity);
    expect(at(edge, { month: 11 }).frogsEvery).toBe(Infinity);
    expect(at(edge, { month: 11 }).dripEvery).toBeLessThan(Infinity);
    expect(at(edge).pondAt).toEqual({ x: pond.x, z: pond.z });
    const away = { x: pond.x + pond.rx + P.pondReach + 2, z: pond.z };
    expect(at(away).dripEvery).toBe(Infinity);
  });

  it('bangs the plant\'s tin and creaks the cabin door in a wind, by the plant, and not in a calm', () => {
    const plant = { x: pit.plant.x, z: pit.plant.z };
    expect(at(plant, { wind: 0 }).tinEvery).toBe(Infinity);
    expect(at(plant, { wind: 0 }).doorEvery).toBe(Infinity);
    expect(at(plant, { wind: 1 }).tinEvery).toBeLessThan(Infinity);
    expect(at(plant, { wind: 1 }).doorEvery).toBeLessThan(Infinity);
    expect(at(plant, { wind: 1 }).plantAt).toEqual(plant);
    const far = { x: plant.x + P.plantReach + 5, z: plant.z };
    expect(at(far, { wind: 1 }).tin).toBe(0);
    // A pit whose floor had no room for the plant has neither.
    const bare = { ...quarry, pit: { ...pit, plant: null } };
    expect(pitHeard(bare, plant.x, plant.z, { wind: 1 })).toMatchObject({ tin: 0, door: 0, plantAt: null });
  });

  it('hears a car on the lane now and then, from the lane gate, fewer at night', () => {
    expect(at(floor).carsEvery).toBeLessThan(Infinity);
    expect(at(floor).laneAt).toEqual({ x: gate.x, z: gate.z });
    expect(at(floor, { darkness: 1 }).carsEvery).toBeGreaterThan(at(floor).carsEvery);
  });

  it('has its tunables with ranges in the Tune tab, and its level in the sound\'s', () => {
    for (const k of Object.keys(P)) expect(PIT_SOUND_RANGES[k], k).toHaveLength(3);
    expect(categoryInSource('Pit sound')).toBe(TUNE.world);
    expect(DEFAULT_SOUND_PARAMS.pitVolume).toBeGreaterThan(0);
    expect(SOUND_PARAM_RANGES.pitVolume).toEqual([0, 0.4, 0.005]);
  });

  it('is on the console: its level as tune.sound.pitVolume and the rest under tune.pit-sound', () => {
    const sound = { ...DEFAULT_SOUND_PARAMS };
    const bed = { ...P };
    registerTuning(TUNE.world, 'Sound', sound, SOUND_PARAM_RANGES);
    registerTuning(TUNE.world, 'Pit sound', bed, PIT_SOUND_RANGES);
    const tree = buildGameTree({ units: [], companions: [], weather: {} }, {});
    const level = resolve(tree, 'tune.sound.pitVolume');
    expect(level.error).toBeUndefined();
    expect([level.node.min, level.node.max]).toEqual([0, 0.4]);
    level.node.set(0.2);
    expect(sound.pitVolume).toBe(0.2);
    const cars = resolve(tree, 'tune.pit-sound.carsEvery');
    expect(cars.error).toBeUndefined();
    cars.node.set(40);
    expect(bed.carsEvery).toBe(40);
  });
});

/** A stand-in audio hub that makes nothing: it records each gain's target, each oscillator and noise source started, and what reaches the master. */
function fakeHub(now = 100) {
  const started = [];
  const targets = [];
  const toMaster = [];
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime: (v) => targets.push(v), linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const master = { connect: (n) => n };
  const node = () => ({ connect: (n) => { if (n === master) toMaster.push(n); return n; }, frequency: param(), gain: param(), pan: param(), Q: param(), positionX: param(), positionY: param(), positionZ: param() });
  const ctx = {
    currentTime: now,
    sampleRate: 8000,
    createOscillator: () => ({ ...node(), start: () => started.push('osc'), stop() {} }),
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createPanner: node,
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => ({ ...node(), start: () => started.push('noise'), stop() {} }),
  };
  return { hub: { ctx, ready: true, paused: false, master, listenerPosition: { x: 0, y: 0, z: 0 } }, started, targets, toMaster, ctx };
}

describe('PitAudio', () => {
  it('makes nothing until the pit is first heard, nor while the sound is not ready or paused', () => {
    const f = fakeHub();
    const a = new PitAudio(f.hub, stream(1, 'test'));
    a.update(at(throughGate(-80)), 0.06);
    a.update(null, 0.06);
    expect(f.started).toEqual([]);
    f.hub.paused = true;
    a.update(at(floor), 0.06);
    f.hub.ready = false;
    a.update(at(floor), 0.06);
    expect(f.started).toEqual([]);
  });

  it('plays everything through the hub\'s master, so its volume and muted hold for it', () => {
    const f = fakeHub();
    const a = new PitAudio(f.hub, stream(1, 'test'));
    const plant = { x: pit.plant.x, z: pit.plant.z };
    a.update(at(plant, { wind: 1, month: 5 }), 0.06);
    expect(f.started).toContain('noise');
    expect(f.toMaster.length).toBeGreaterThan(0);
    // Every clock has run once; the next call due on each plays.
    f.ctx.currentTime = 1000;
    const before = f.started.length;
    a.update(at(plant, { wind: 1, month: 5 }), 0.06);
    expect(f.started.length).toBeGreaterThan(before);
    // Out again, the bed falls to nothing.
    f.targets.length = 0;
    a.update(at(throughGate(-80)), 0.06);
    expect(f.targets.slice(0, 2)).toEqual([0, 0]);
  });
});
