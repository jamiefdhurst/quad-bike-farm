import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createBrook } from '../src/world/brook.ts';
import { villageSpots, villageHeard, pubLevel, garageLevel, loudestPart, describeVillageSound, DEFAULT_VILLAGE_SOUND_PARAMS as P, VILLAGE_SOUND_RANGES } from '../src/world/villageBed.ts';
import { VillageAudio } from '../src/audio/villageAudio.ts';
import { villageSoundPlaces } from '../src/console/gameHost.ts';
import { DEFAULT_SOUND_PARAMS, SOUND_PARAM_RANGES } from '../src/audio/audioParams.ts';
import { categoryInSource } from './helpers/tuneSource.js';
import { registerTuning, TUNE } from '../src/core/tuning.ts';
import { buildGameTree } from '../src/console/gameTree.ts';
import { resolve } from '../src/console/shell.ts';
import { stream } from '../src/core/random.ts';

// Nether Thornby's own sound (#1027): villageHeard (world/villageBed.ts) says how much of each part to play where you stand, VillageAudio plays it.
const brook = createBrook(LAYOUT);
const spots = villageSpots(LAYOUT, brook);
const places = villageSoundPlaces(spots);
const at = (p, state = {}) => villageHeard(spots, p.x, p.z, { hour: 12, wind: 0.5, ...state });

describe('Nether Thornby\'s sound (#1027)', () => {
  it('finds every place on the new farm: the bridge on the lane, the pub, the shop, the pumps, the A-road at the street\'s end', () => {
    expect(spots.bridge.x).toBe(LAYOUT.publicLane.x);
    expect(Math.abs(spots.bridge.z - brook.zAt(LAYOUT.publicLane.x))).toBeLessThan(0.01);
    for (const k of ['bridge', 'pub', 'shop', 'pumps', 'garage', 'road', 'dog']) expect(spots[k], k).toMatchObject({ x: expect.any(Number), z: expect.any(Number) });
    expect(spots.road.x).toBeGreaterThan(spots.street[spots.street.length - 1].x); // the A-road is past the street's end
    expect(villageSpots({ ...LAYOUT, village: null })).toBeNull();
    expect(villageHeard(null, 0, 0)).toMatchObject({ level: 0, carsEvery: Infinity });
  });

  it('is nothing out on the farm and comes in over the fade outside the village', () => {
    const a = spots.area;
    const open = { x: a.minX - P.fade - 20, z: (a.minZ + a.maxZ) / 2 };
    expect(at(open)).toMatchObject({ level: 0, pub: 0, brook: 0, carsEvery: Infinity, rooksEvery: Infinity });
    expect(at({ x: a.minX - P.fade / 2, z: open.z }).level).toBeGreaterThan(0);
    expect(at({ x: a.minX - P.fade / 2, z: open.z }).level).toBeLessThan(1);
    expect(at(places.pubdoor).level).toBe(1);
  });

  it('sounds like each place, and differently from the others: the bridge, the pub, the shop, the pumps and the street\'s east end', () => {
    // Noon on a working day for the shop and the pumps; the pub in the evening, when it is going.
    const want = { villagebridge: 'brook', pubdoor: 'pub', shopdoor: 'bell', pumps: 'pumps', streetend: 'road' };
    for (const [place, part] of Object.entries(want)) {
      const h = at(places[place], { hour: place === 'pubdoor' ? 20 : 12 });
      expect(loudestPart(h), place).toBe(part);
    }
    // Each place's own part is at most faint at every other place.
    for (const [place, part] of Object.entries(want)) {
      for (const other of Object.keys(want)) {
        if (other === place) continue;
        // At the hour the part is going (the pub at evening, the shop and the garage at noon), so each cross-check means something.
        const hour = part === 'pub' ? 20 : 12;
        expect(at(places[other], { hour })[part], `${part} at ${other}`).toBeLessThan(at(places[place], { hour })[part] * 0.5);
      }
    }
  });

  it('has the pub louder at evening than at noon, shut in the small hours and the morning', () => {
    expect(pubLevel(20)).toBeGreaterThan(pubLevel(12));
    expect(at(places.pubdoor, { hour: 20 }).pub).toBeGreaterThan(at(places.pubdoor, { hour: 12 }).pub);
    expect(at(places.pubdoor, { hour: 20 }).doorEvery).toBeLessThan(at(places.pubdoor, { hour: 12 }).doorEvery);
    for (const h of [3, 9, 23.75]) expect(pubLevel(h), `${h}:00`).toBe(0);
    expect(at(places.pubdoor, { hour: 9 })).toMatchObject({ pub: 0, doorEvery: Infinity, pubAt: null });
    // It never jumps: an hour at a time through the day it changes by under a half.
    for (let h = 0; h < 24; h += 0.25) expect(Math.abs(pubLevel(h + 0.25) - pubLevel(h)), `${h}`).toBeLessThan(0.5);
  });

  it('has the garage and the shop in their hours only: the pumps, the compressor and the bell from 08:00 to 18:00', () => {
    expect(garageLevel(12)).toBe(1);
    expect(garageLevel(22)).toBe(0);
    expect(garageLevel(6)).toBe(0);
    expect(at(places.pumps, { hour: 12 }).pumpEvery).toBeLessThan(Infinity);
    expect(at(places.pumps, { hour: 12 }).compressor).toBeGreaterThan(0);
    expect(at(places.pumps, { hour: 22 })).toMatchObject({ pumps: 0, pumpEvery: Infinity, compressor: 0, garageAt: null });
    expect(at(places.shopdoor, { hour: 12 }).bellEvery).toBeLessThan(Infinity);
    expect(at(places.shopdoor, { hour: 22 }).bellEvery).toBe(Infinity);
  });

  it('hears a car going through, panned from the street nearest you, fewer at night', () => {
    const h = at(places.pubdoor);
    expect(h.carsEvery).toBeLessThan(Infinity);
    expect(spots.street).toContainEqual(h.streetAt);
    expect(Math.abs(h.streetAt.x - places.pubdoor.x)).toBeLessThan(3);
    expect(at(places.pubdoor, { darkness: 1 }).carsEvery).toBeGreaterThan(h.carsEvery);
    // From the street, so fainter at the garage on its corner (#1520) and faint or gone at the bridge.
    expect(at(places.pumps).cars).toBeLessThan(h.cars * 0.75);
    expect(at(places.villagebridge).cars).toBeLessThan(h.cars * 0.5);
  });

  it('has the dog and the rooks by day only, fewer rooks in rain, and the slates only in a wind', () => {
    const dog = { x: spots.dog.x, z: spots.dog.z };
    expect(at(dog).dogEvery).toBeLessThan(Infinity);
    expect(at(dog, { darkness: 1 }).dogEvery).toBe(Infinity);
    const green = LAYOUT.village.green;
    expect(at(green).rooksEvery).toBeLessThan(Infinity);
    expect(at(green, { darkness: 1 }).rooksEvery).toBe(Infinity);
    expect(at(green, { rain: 1 }).rooks).toBeLessThan(at(green).rooks);
    expect(at(green, { wind: 0 }).slates).toBe(0);
    expect(at(green, { wind: 1 }).slates).toBeGreaterThan(at(green, { wind: 0.3 }).slates);
  });

  it('runs the brook louder in rain, from the bridge, and the A-road quieter at night', () => {
    expect(at(places.villagebridge, { rain: 1 }).brook).toBeGreaterThan(at(places.villagebridge).brook);
    expect(at(places.villagebridge).bridgeAt).toEqual(spots.bridge);
    expect(at(places.streetend, { darkness: 1 }).road).toBeLessThan(at(places.streetend).road);
    expect(at(places.streetend, { darkness: 1 }).road).toBeGreaterThan(0);
  });

  it('says on the console what is loudest where you stand', () => {
    expect(describeVillageSound(at(places.villagebridge))).toMatch(/^100% in: .*the brook \d+%/);
    expect(describeVillageSound(villageHeard(spots, -2000, -2000))).toBe('not heard here');
  });

  it('has its tunables with ranges in the Tune tab, and its level in the sound\'s', () => {
    for (const k of Object.keys(P)) expect(VILLAGE_SOUND_RANGES[k], k).toHaveLength(3);
    expect(categoryInSource('Village sound')).toBe(TUNE.world);
    expect(DEFAULT_SOUND_PARAMS.villageVolume).toBeGreaterThan(0);
    expect(SOUND_PARAM_RANGES.villageVolume).toEqual([0, 0.4, 0.005]);
  });

  it('is on the console: its level as tune.sound.villageVolume, the rest under tune.village-sound, and village.sound', () => {
    const sound = { ...DEFAULT_SOUND_PARAMS };
    const bed = { ...P };
    registerTuning(TUNE.world, 'Sound', sound, SOUND_PARAM_RANGES);
    registerTuning(TUNE.world, 'Village sound', bed, VILLAGE_SOUND_RANGES);
    const host = { units: [], companions: [], weather: {}, villageHost: { describe: () => 'x', describeSound: () => 'the brook 80%' } };
    const tree = buildGameTree(host, {});
    const level = resolve(tree, 'tune.sound.villageVolume');
    expect(level.error).toBeUndefined();
    level.node.set(0.2);
    expect(sound.villageVolume).toBe(0.2);
    const cars = resolve(tree, 'tune.village-sound.carsEvery');
    expect(cars.error).toBeUndefined();
    cars.node.set(60);
    expect(bed.carsEvery).toBe(60);
    const said = resolve(tree, 'village.sound');
    expect(said.error).toBeUndefined();
    expect(said.node.get()).toBe('the brook 80%');
  });
});

/** A stand-in audio hub that makes nothing: it records each gain's target, each oscillator and noise source started, and what reaches the master. */
function fakeHub(now = 100) {
  const started = [];
  const targets = [];
  const toMaster = [];
  const panners = [];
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
    createPanner: () => { const p = node(); panners.push(p); return p; },
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => ({ ...node(), start: () => started.push('noise'), stop() {} }),
  };
  return { hub: { ctx, ready: true, paused: false, master, listenerPosition: { x: 0, y: 0, z: 0 } }, started, targets, toMaster, panners, ctx };
}

describe('VillageAudio', () => {
  it('makes nothing until the village is first heard, nor while the sound is not ready or paused', () => {
    const f = fakeHub();
    const a = new VillageAudio(f.hub, stream(1, 'test'));
    a.update(villageHeard(spots, -2000, -2000), 0.06);
    a.update(null, 0.06);
    expect(f.started).toEqual([]);
    f.hub.paused = true;
    a.update(at(places.pubdoor), 0.06);
    f.hub.ready = false;
    a.update(at(places.pubdoor), 0.06);
    expect(f.started).toEqual([]);
  });

  it('plays every place\'s sounds through the hub\'s master, and makes a panner a place, not one a sound', () => {
    const f = fakeHub();
    const a = new VillageAudio(f.hub, stream(1, 'test'));
    a.update(at(places.pumps), 0.06);
    expect(f.started).toContain('noise');
    expect(f.toMaster.length).toBeGreaterThan(0);
    const before = f.started.length;
    // Every clock has run once; walking the street over and over, each call due plays, and the panners stop growing after the first pass.
    let counted = 0;
    for (let round = 0; round < 3; round++) {
      for (const p of Object.values(places)) {
        f.ctx.currentTime += 1000;
        a.update(at(p, { hour: p === places.pubdoor ? 20 : 12, wind: 1 }), 0.06);
      }
      if (round === 1) counted = f.panners.length;
    }
    expect(f.started.length).toBeGreaterThan(before);
    expect(f.panners.length).toBe(counted);
    // Out again, every loop falls to nothing.
    f.targets.length = 0;
    a.update(villageHeard(spots, -2000, -2000), 0.06);
    expect(f.targets.slice(0, 7).every((v) => v === 0)).toBe(true);
  });

  it('swells the pub\'s murmur while its door stands open, then lets it fall back', () => {
    const f = fakeHub();
    const a = new VillageAudio(f.hub, stream(1, 'test'));
    const h = at(places.pubdoor, { hour: 20 });
    a.update(h, 0.06);
    a.next.door = 1; // the door's clock has run once, so the next call due opens it
    f.ctx.currentTime = 500;
    a.update({ ...h, doorEvery: 40 }, 0.06);
    expect(a.doorUntil).toBeGreaterThan(500);
    const shut = 0.06 * 1.3 * h.pub;
    const open = 0.06 * 3 * h.pub;
    const murmurAt = (t) => { f.targets.length = 0; f.ctx.currentTime = t; a.update({ ...h, doorEvery: Infinity }, 0.06); return f.targets[2]; };
    expect(murmurAt(501)).toBeCloseTo(open, 6); // a frame later it is still swelling
    expect(murmurAt(503)).toBeCloseTo(shut, 6); // shut again
  });

  it('runs the compressor a share of the garage\'s hours, cutting in and out', () => {
    const f = fakeHub();
    const a = new VillageAudio(f.hub, stream(1, 'test'));
    let on = 0;
    const steps = 20000;
    for (let i = 0; i < steps; i++) if (a.compressorRunning(i, 0.3)) on++;
    expect(on / steps).toBeGreaterThan(0.2);
    expect(on / steps).toBeLessThan(0.4);
    expect(a.compressorRunning(steps + 1, 0)).toBe(false);
  });
});
