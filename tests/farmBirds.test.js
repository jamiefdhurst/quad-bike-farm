import { describe, it, expect } from 'vitest';
import { farSoundsDue, FarSounds, tractorCurve, planeLoud, farmBox, DEFAULT_FAR_SOUND_PARAMS, FAR_SOUND_PARAM_RANGES, TRACTOR_FROM, TRACTOR_SPELL, TRACTOR_SIDES, TRACTOR_EAST_FROM, PLANE_CROSS } from '../src/world/farmBirds.ts';
import { birdsDue, chorusSeason, ODD_SONG, ODD_SONG_UNTIL, songSpots, FarmBirds, SINGERS, DEFAULT_FARM_BIRD_PARAMS, FARM_BIRD_PARAM_RANGES, barnBirdsDue, BarnBirds, BARN_HEARD, MAX_SWALLOWS, MAX_BATS } from '../src/world/farmBirds.ts';
import { barnShape, barnFrame } from '../src/world/barn.ts';
import { createRandom } from '../src/core/random.ts';
import { boundary, gap } from '../src/world/fieldPlan.ts';

// The farm's birds by day (#124): the dawn chorus and the rooks at dusk. Nothing here makes a sound.
const sun = { sunrise: 7.25, sunset: 17.25 }; // an October day's
const april = { month: 3 };

describe('which birds are due', () => {
  it('has the chorus from about half an hour before sunrise to two hours after, and the rooks in the hour before sunset, neither at midday or midnight', () => {
    expect(birdsDue(sun.sunrise - 0.5, sun, april).chorus).toBe(1);
    expect(birdsDue(sun.sunrise, sun, april).chorus).toBe(1);
    expect(birdsDue(sun.sunrise + 0.75, sun, april).chorus).toBe(1);
    expect(birdsDue(sun.sunrise + 1.5, sun, april).chorus).toBeGreaterThan(0); // thinning to the odd song
    expect(birdsDue(sun.sunrise + 1.5, sun, april).chorus).toBeLessThan(0.5);
    expect(birdsDue(sun.sunrise + 2, sun, april).chorus).toBe(ODD_SONG); // the chorus gone, the odd song left
    expect(birdsDue(ODD_SONG_UNTIL, sun, april).chorus).toBe(0); // and by mid-morning that too
    expect(birdsDue(sun.sunrise - 1, sun, april).chorus).toBe(0);
    expect(birdsDue(sun.sunset - 0.5, sun, april).rooks).toBe(1);
    expect(birdsDue(sun.sunset - 1, sun, april).rooks).toBe(0);
    expect(birdsDue(sun.sunset + 0.1, sun, april).rooks).toBe(0);
    for (const hour of [12, 24, 0]) expect(birdsDue(hour, sun, april)).toEqual({ chorus: 0, rooks: 0 });
    expect(birdsDue(sun.sunset - 0.5, sun, april).chorus).toBe(0);
    expect(birdsDue(sun.sunrise, sun, april).rooks).toBe(0);
  });

  it('follows the day\'s own sunrise and sunset, so a summer dawn comes early', () => {
    const june = { sunrise: 4.75, sunset: 21.5 };
    expect(birdsDue(4.5, june, { month: 5 }).chorus).toBe(1);
    expect(birdsDue(7.25, june, { month: 5 }).chorus).toBe(ODD_SONG); // a game starting after it hears the odd song
    expect(birdsDue(8, june, { month: 5 }).chorus).toBeGreaterThan(0.05); // enough to start a song (FarmBirds sings above 0.05)
    expect(birdsDue(10.5, june, { month: 5 }).chorus).toBe(0);
    expect(birdsDue(21, june, { month: 5 }).rooks).toBe(1);
  });

  it('is thickest in spring, thinner in the winter and the late-summer moult, and quieter in the rain', () => {
    expect(chorusSeason(3)).toBe(1);
    expect(chorusSeason(11)).toBeLessThan(1);
    expect(chorusSeason(7)).toBeLessThan(chorusSeason(11));
    const dry = birdsDue(sun.sunrise, sun, april);
    const wet = birdsDue(sun.sunrise, sun, { month: 3, rain: 1 });
    expect(wet.chorus).toBeLessThan(dry.chorus * 0.5);
    expect(wet.rooks).toBe(0);
    expect(birdsDue(sun.sunset - 0.5, sun, { month: 3, rain: 1 }).rooks).toBe(0.5);
  });
});

describe('where they sing from', () => {
  const hedges = [boundary(-60, 0, 60, 0, [gap(52.5, 6)])]; // the gap is 52.5 m along, at x -7.5, where a spot would be
  const inGap = (h, s) => h.gaps.some((g) => Math.abs(s - g.at) < g.half);

  it('takes a spot every 15 m along a hedge, none in a gap, and every tree', () => {
    const s = songSpots(hedges, inGap, [[5, 30]]);
    const along = s.filter((p) => p.z === 0);
    expect(along.length).toBe(7); // 120 m: 8 spots, the one at the gap left out
    expect(along.some((p) => Math.abs(p.x + 7.5) < 3)).toBe(false);
    expect(s).toContainEqual({ x: 5, z: 30 });
  });
});

const spotsRound = (n = 40, r = 60) => Array.from({ length: n }, (_, i) => ({ x: Math.cos(i) * r * (0.3 + (i % 5) / 5), z: Math.sin(i) * r * (0.3 + (i % 5) / 5) }));
const run = (birds, seconds, due, you = { x: 0, z: 0 }, dt = 0.1) => {
  const events = [];
  let most = 0;
  for (let t = 0; t < seconds; t += dt) {
    events.push(...birds.update(dt, due, you));
    most = Math.max(most, birds.sounding());
  }
  return { events, most };
};

describe('the dawn chorus', () => {
  it('sings from spots near you, never more than six at once, blackbirds, robins and wrens all', () => {
    const far = { x: 500, z: 500 };
    const birds = new FarmBirds({ spots: [...spotsRound(), far], random: createRandom(4) });
    const { events, most } = run(birds, 120, { chorus: 1, rooks: 0 });
    const songs = events.filter((e) => e.kind === 'song');
    expect(songs.length).toBeGreaterThan(60);
    expect(most).toBeLessThanOrEqual(DEFAULT_FARM_BIRD_PARAMS.maxVoices);
    expect(most).toBeGreaterThanOrEqual(4); // thick at first light
    for (const s of songs) expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(DEFAULT_FARM_BIRD_PARAMS.singerReach);
    expect(new Set(songs.map((s) => s.species))).toEqual(new Set(Object.keys(SINGERS)));
  });

  it('thins to the odd song as it fades, and sings nothing at midday or where there is no hedge or tree in reach', () => {
    const thick = run(new FarmBirds({ spots: spotsRound(), random: createRandom(5) }), 120, { chorus: 1, rooks: 0 }).events.length;
    const thin = run(new FarmBirds({ spots: spotsRound(), random: createRandom(5) }), 120, { chorus: 0.1, rooks: 0 }).events.length;
    expect(thin).toBeLessThan(thick / 4);
    expect(thin).toBeGreaterThan(0);
    expect(run(new FarmBirds({ spots: spotsRound(), random: createRandom(5) }), 120, { chorus: 0, rooks: 0 }).events).toEqual([]);
    expect(run(new FarmBirds({ spots: spotsRound(), random: createRandom(5) }), 60, { chorus: 1, rooks: 0 }, { x: 900, z: 0 }).events).toEqual([]);
  });

  it('sings at midday for a minute and a half when started by hand, then stops', () => {
    const birds = new FarmBirds({ spots: spotsRound(), random: createRandom(6) });
    expect(birds.force('chorus')).toBe(true);
    expect(run(birds, 80, { chorus: 0, rooks: 0 }).events.length).toBeGreaterThan(30);
    run(birds, 20, { chorus: 0, rooks: 0 });
    expect(run(birds, 60, { chorus: 0, rooks: 0 }).events).toEqual([]);
    expect(birds.force('owl')).toBe(false);
  });
});

describe('rooks going over at dusk', () => {
  it('sends a flock now and then, each crossing the sky in one direction with its caws in order along it', () => {
    const birds = new FarmBirds({ spots: [], random: createRandom(7) });
    const flocks = run(birds, 3600, { chorus: 0, rooks: 1 }).events.filter((e) => e.kind === 'flock');
    expect(flocks.length).toBeGreaterThanOrEqual(10); // about one every 200 s
    expect(flocks.length).toBeLessThanOrEqual(30);
    for (const f of flocks) {
      expect(f.caws.length).toBeGreaterThanOrEqual(8);
      const dx = Math.cos(f.heading);
      const dz = Math.sin(f.heading);
      const along = f.caws.map((c) => c.x * dx + c.z * dz);
      for (let i = 1; i < f.caws.length; i++) {
        expect(f.caws[i].at).toBeGreaterThan(f.caws[i - 1].at);
        expect(along[i]).toBeGreaterThan(along[i - 1] - 17); // onward, give or take the flock's spread
      }
      expect(along[along.length - 1] - along[0]).toBeGreaterThan(120);
      const across = f.caws.map((c) => Math.abs(-c.x * dz + c.z * dx));
      expect(Math.min(...across)).toBeLessThan(70); // it passes near you
      expect(f.height).toBeGreaterThanOrEqual(30);
    }
  });

  it('never leaves a forced flock waiting for good at the fewest voices allowed', () => {
    const birds = new FarmBirds({ spots: [], random: createRandom(10), params: { ...DEFAULT_FARM_BIRD_PARAMS, maxVoices: FARM_BIRD_PARAM_RANGES.maxVoices[0] } });
    birds.force('rooks');
    expect(run(birds, 5, { chorus: 0, rooks: 0 }).events).toHaveLength(1);
  });

  it('sends none outside the evening, and one at once when sent over by hand', () => {
    const birds = new FarmBirds({ spots: [], random: createRandom(8) });
    expect(run(birds, 1200, { chorus: 0, rooks: 0 }).events).toEqual([]);
    birds.force('rooks');
    const once = run(birds, 600, { chorus: 0, rooks: 0 }).events;
    expect(once.length).toBe(1);
    expect(once[0].kind).toBe('flock');
  });

  it('waits for room among the voices rather than going over six', () => {
    const birds = new FarmBirds({ spots: spotsRound(), random: createRandom(9), params: { ...DEFAULT_FARM_BIRD_PARAMS, rookEvery: 20 } });
    const { most } = run(birds, 600, { chorus: 1, rooks: 1 });
    expect(most).toBeLessThanOrEqual(DEFAULT_FARM_BIRD_PARAMS.maxVoices);
  });
});

describe('its tunables', () => {
  it('has a range for each, with the default inside it', () => {
    expect(Object.keys(FARM_BIRD_PARAM_RANGES).sort()).toEqual(Object.keys(DEFAULT_FARM_BIRD_PARAMS).sort());
    for (const [k, [lo, hi]] of Object.entries(FARM_BIRD_PARAM_RANGES)) {
      expect(DEFAULT_FARM_BIRD_PARAMS[k]).toBeGreaterThanOrEqual(lo);
      expect(DEFAULT_FARM_BIRD_PARAMS[k]).toBeLessThanOrEqual(hi);
    }
  });
});

// The barn's swallows and bats (#1246).
describe('swallows and bats round the barn: when', () => {
  const july = { sunrise: 5, sunset: 21.25 };
  const warmJuly = { month: 6, warmest: 22 };

  it('has swallows from mid-morning to sunset on a day at or above the warmth, and none on a cooler one', () => {
    expect(barnBirdsDue(9, july, warmJuly).swallows).toBe(0);
    expect(barnBirdsDue(10, july, warmJuly).swallows).toBe(1);
    expect(barnBirdsDue(15, july, warmJuly).swallows).toBe(1);
    expect(barnBirdsDue(july.sunset - 0.5, july, warmJuly).swallows).toBe(1);
    expect(barnBirdsDue(july.sunset, july, warmJuly).swallows).toBe(0);
    expect(barnBirdsDue(15, july, { month: 6, warmest: 17 }).swallows).toBe(1); // at the warmth counts
    expect(barnBirdsDue(15, july, { month: 6, warmest: 16.5 }).swallows).toBe(0);
    expect(barnBirdsDue(15, july, { month: 6, warmest: 19 }, 20).swallows).toBe(0); // the warmth is a tunable
    expect(DEFAULT_FARM_BIRD_PARAMS.swallowWarm).toBe(17);
  });

  it('has bats from sunset to an hour after, and none by day or later in the night', () => {
    expect(barnBirdsDue(july.sunset - 0.1, july, warmJuly).bats).toBe(0);
    expect(barnBirdsDue(july.sunset + 0.25, july, warmJuly).bats).toBe(1);
    expect(barnBirdsDue(july.sunset + 0.75, july, warmJuly).bats).toBe(1);
    expect(barnBirdsDue(july.sunset + 1, july, warmJuly).bats).toBe(0);
    expect(barnBirdsDue(15, july, warmJuly).bats).toBe(0);
    expect(barnBirdsDue(15, july, { month: 6, warmest: 8 }).bats).toBe(0);
    expect(barnBirdsDue(july.sunset + 0.5, july, { month: 6, warmest: 8 }).bats).toBe(1); // a cool evening still has its bats
  });

  it('keeps them to their months, and rain quietens both', () => {
    expect(barnBirdsDue(15, july, { month: 0, warmest: 22 }).swallows).toBe(0); // January: in Africa
    expect(barnBirdsDue(15, july, { month: 9, warmest: 22 }).swallows).toBe(0); // October: gone
    expect(barnBirdsDue(july.sunset + 0.5, july, { month: 9 }).bats).toBe(1); // October's bats still out
    expect(barnBirdsDue(july.sunset + 0.5, july, { month: 11 }).bats).toBe(0); // hibernating
    expect(barnBirdsDue(15, july, { ...warmJuly, rain: 1 }).swallows).toBeCloseTo(0.3);
    expect(barnBirdsDue(july.sunset + 0.5, july, { ...warmJuly, rain: 1 }).bats).toBeCloseTo(0.3);
  });
});

describe('swallows and bats round the barn: where', () => {
  const layout = { barn: { x: -64, z: 60, yaw: 0, halfX: 5.2, halfZ: 4.6, wall: 0.2, wallHeight: 4.2, ridge: 6.3, door: { halfWidth: 2.3, height: 3.2 } } };
  const s = barnShape(layout);
  const run = (kind, random = createRandom(7)) => {
    const birds = new BarnBirds({ layout, random });
    birds.force(kind);
    const events = [];
    for (let i = 0; i < 6000; i++) events.push(...birds.update(0.05, { swallows: 0, bats: 0 }, { x: s.x + 8, z: s.z }));
    return { birds, events };
  };
  const near = (p, dist) => p.x > s.outer.minX - dist && p.x < s.outer.maxX + dist && p.z > s.outer.minZ - dist && p.z < s.outer.maxZ + dist;

  it('flies swallows along the eaves, in and out of the doorway and round the corners, quick as a swallow', () => {
    const { events } = run('swallows');
    const passes = events.filter((e) => e.kind === 'swallow');
    expect(passes.length).toBeGreaterThan(20);
    const doorway = (p) => Math.abs(p.x - s.door.x) < 0.5 && p.z > s.door.minZ && p.z < s.door.maxZ && p.y < s.door.height;
    expect(passes.some((e) => e.path.some(doorway))).toBe(true);
    const atEaves = (p) => Math.abs(p.y - s.wallHeight) < 1.6 && near(p, 2.5) && !near(p, -0.3);
    expect(passes.filter((e) => e.path.filter(atEaves).length >= 4).length).toBeGreaterThan(passes.length / 4);
    for (const e of passes) {
      expect(e.len).toBe(e.path[e.path.length - 1].t);
      for (let i = 1; i < e.path.length; i++) {
        const a = e.path[i - 1];
        const b = e.path[i];
        const v = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / (b.t - a.t);
        expect(v).toBeGreaterThan(7);
        expect(v).toBeLessThan(11);
      }
    }
  });

  it('flits bats round the barn\'s two ends, slower, a few metres up', () => {
    const { events } = run('bats');
    const passes = events.filter((e) => e.kind === 'bat');
    expect(passes.length).toBeGreaterThan(8); // in the minute and a half started by hand, two at a time
    const ends = new Set();
    for (const e of passes) {
      for (const p of e.path) {
        expect(p.y).toBeGreaterThanOrEqual(3);
        expect(p.y).toBeLessThanOrEqual(6);
        expect(near(p, 5.5)).toBe(true);
        expect(p.z > s.outer.maxZ || p.z < s.outer.minZ).toBe(true); // off an end wall, not over the roof
      }
      ends.add(e.path[0].z > s.z ? 'north' : 'south');
    }
    expect(ends.size).toBe(2);
  });

  it('follows the barn when it is turned', () => {
    const turned = { barn: { ...layout.barn, yaw: Math.PI / 2 } };
    const birds = new BarnBirds({ layout: turned, random: createRandom(3) });
    const f = barnFrame(turned);
    birds.force('bats');
    const out = [];
    for (let i = 0; i < 2000; i++) out.push(...birds.update(0.05, { swallows: 0, bats: 0 }, { x: s.x, z: s.z }));
    for (const p of out.flatMap((e) => e.path)) {
      const l = f.toLocal(p.x, p.z);
      expect(l.z > s.outer.maxZ || l.z < s.outer.minZ).toBe(true);
    }
  });

  it('keeps to three swallows and two bats at once, and starts none beyond earshot of the barn', () => {
    const birds = new BarnBirds({ layout, params: { ...DEFAULT_FARM_BIRD_PARAMS, swallowEvery: 0.5, batEvery: 0.5 }, random: createRandom(5) });
    let most = { swallow: 0, bat: 0 };
    for (let i = 0; i < 4000; i++) {
      birds.update(0.05, { swallows: 1, bats: 1 }, { x: s.x, z: s.z });
      most = { swallow: Math.max(most.swallow, birds.sounding('swallow')), bat: Math.max(most.bat, birds.sounding('bat')) };
    }
    expect(most).toEqual({ swallow: MAX_SWALLOWS, bat: MAX_BATS });
    const far = new BarnBirds({ layout, random: createRandom(5) });
    const heard = [];
    for (let i = 0; i < 4000; i++) heard.push(...far.update(0.05, { swallows: 1, bats: 1 }, { x: s.x + BARN_HEARD + 2, z: s.z }));
    expect(heard).toEqual([]);
  });

  it('comes more often with a shorter `swallowEvery`, and is started by hand by name only', () => {
    const count = (every) => {
      const birds = new BarnBirds({ layout, params: { ...DEFAULT_FARM_BIRD_PARAMS, swallowEvery: every }, random: createRandom(9) });
      let n = 0;
      for (let i = 0; i < 4000; i++) n += birds.update(0.05, { swallows: 1, bats: 0 }, { x: s.x, z: s.z }).length;
      return n;
    };
    expect(count(2)).toBeGreaterThan(count(10) * 2);
    const birds = new BarnBirds({ layout, random: createRandom(9) });
    expect(birds.force('owl')).toBe(false);
    expect(birds.force('bats')).toBe(true);
    birds.update(0.05, { swallows: 0, bats: 0 }, { x: s.x, z: s.z });
    expect(birds.describe()).toContain('bats 100% (started by hand)');
    for (const k of ['swallowVolume', 'batVolume', 'swallowWarm', 'swallowEvery', 'batEvery']) {
      const [lo, hi] = FARM_BIRD_PARAM_RANGES[k];
      expect(DEFAULT_FARM_BIRD_PARAMS[k]).toBeGreaterThanOrEqual(lo);
      expect(DEFAULT_FARM_BIRD_PARAMS[k]).toBeLessThanOrEqual(hi);
    }
  });
});

// Far off (#1247): someone else's tractor working a far field, and an aeroplane over. Nothing here makes a sound.
describe('what is heard from beyond the farm', () => {
  const box = { minX: -500, maxX: 400, minZ: -350, maxZ: 480 };
  const run = (far, seconds, due, you = { x: 0, z: 0 }, dt = 0.5) => {
    const out = [];
    for (let t = 0; t < seconds; t += dt) out.push(...far.update(dt, due, you));
    return out;
  };

  it('has the tractor only from about 07:00 to sunset and only when it is dry, and an aeroplane at any hour', () => {
    const dry = { rain: 0, snow: 0 };
    expect(farSoundsDue(TRACTOR_FROM, sun, dry).tractor).toBe(1);
    expect(farSoundsDue(12, sun, dry).tractor).toBe(1);
    expect(farSoundsDue(sun.sunset - 0.1, sun, dry).tractor).toBe(1);
    for (const hour of [6.9, sun.sunset, 22, 2, 24 + 3]) expect(farSoundsDue(hour, sun, dry).tractor).toBe(0);
    expect(farSoundsDue(24 + 8, sun, dry).tractor).toBe(0); // past 24 is the same night going on: it never comes round to morning
    expect(farSoundsDue(12, sun, { rain: 0.3 }).tractor).toBe(0);
    expect(farSoundsDue(12, sun, { snow: 0.2 }).tractor).toBe(0);
    expect(farSoundsDue(12, sun, { rain: 0.02 }).tractor).toBe(1); // a spit of rain doesn't stop work
    for (const hour of [0, 3, 7, 12, 20, 23.5]) for (const w of [dry, { rain: 1 }]) expect(farSoundsDue(hour, sun, w).plane).toBe(1);
  });

  it('sends an aeroplane over a few times an hour by default, one at a time, each taking about half a minute', () => {
    expect(DEFAULT_FAR_SOUND_PARAMS.planeEvery).toBeGreaterThanOrEqual(600); // rare: no more than six an hour
    expect(DEFAULT_FAR_SOUND_PARAMS.planeEvery).toBeLessThanOrEqual(1800); // and at least two
    const far = new FarSounds({ box, random: createRandom(7) });
    const planes = [];
    let t = 0;
    for (; t < 4 * 3600; t += 0.5) for (const e of far.update(0.5, { tractor: 0, plane: 1 }, { x: 0, z: 0 })) if (e.kind === 'plane') planes.push({ t, e });
    const perHour = planes.length / 4;
    expect(perHour).toBeGreaterThanOrEqual(2);
    expect(perHour).toBeLessThanOrEqual(6);
    for (let i = 1; i < planes.length; i++) expect(planes[i].t - planes[i - 1].t).toBeGreaterThanOrEqual(PLANE_CROSS);
    for (const { e } of planes) expect(e.len).toBe(PLANE_CROSS);
    const quick = new FarSounds({ box, params: { ...DEFAULT_FAR_SOUND_PARAMS, planeEvery: 120 }, random: createRandom(7) });
    expect(run(quick, 3600, { tractor: 0, plane: 1 }).filter((e) => e.kind === 'plane').length).toBeGreaterThan(planes.length / 4 * 3); // planeEvery tells
  });

  it('flies an aeroplane high across the sky from one side of you to the other', () => {
    const far = new FarSounds({ box, random: createRandom(3) });
    for (let i = 0; i < 20; i++) {
      const you = { x: 100 * i, z: -50 * i };
      const p = far.planePass(you);
      expect(p.height).toBeGreaterThanOrEqual(1500);
      const mid = { x: (p.from.x + p.to.x) / 2 - you.x, z: (p.from.z + p.to.z) / 2 - you.z };
      const along = { x: p.to.x - p.from.x, z: p.to.z - p.from.z };
      expect(Math.hypot(along.x, along.z)).toBeGreaterThan(4000); // kilometres of sky crossed
      expect(Math.hypot(mid.x, mid.z)).toBeLessThanOrEqual(2000.001); // passing within a couple of km to one side
      expect(Math.abs(mid.x * along.x + mid.z * along.z)).toBeLessThan(1e-6 * Math.hypot(along.x, along.z) * 3000 + 1e-3); // the middle of its line is level with you
    }
    expect(planeLoud(0)).toBe(0);
    expect(planeLoud(1)).toBe(0);
    expect(planeLoud(0.5)).toBeGreaterThan(0.9);
    expect(planeLoud(0.1)).toBeLessThan(0.4);
    expect(planeLoud(0.9)).toBeLessThan(0.4);
    expect(planeLoud(0.55)).toBeGreaterThan(planeLoud(0.45)); // loudest just past the middle, the sound lagging the plane
  });

  it('puts the far tractor 300 to 800 m beyond the farm\'s edge, north, south or east, working runs and headland turns for a spell of minutes', () => {
    const far = new FarSounds({ box, random: createRandom(11) });
    const sides = new Set();
    for (let i = 0; i < 60; i++) {
      const s = far.tractorSpell();
      sides.add(s.side);
      const beyond = s.side === 'north' ? box.minZ - s.z : s.side === 'south' ? s.z - box.maxZ : s.x - box.maxX;
      expect(beyond).toBeGreaterThanOrEqual(300);
      expect(beyond).toBeLessThanOrEqual(800);
      expect(s.x).toBeGreaterThanOrEqual(box.minX); // never west, over the moor
      if (s.side === 'east') expect(s.x - box.maxX).toBeGreaterThanOrEqual(TRACTOR_EAST_FROM); // past the village and the A-road, not on them
      expect(s.len).toBeGreaterThanOrEqual(TRACTOR_SPELL[0]);
      expect(s.len).toBeLessThanOrEqual(TRACTOR_SPELL[1]);
      expect(s.legs.filter((l) => l.turn).length).toBeGreaterThanOrEqual(2);
    }
    expect([...sides].sort()).toEqual([...TRACTOR_SIDES].sort());
  });

  it('drops the tractor\'s revs through each headland turn and brings them back, fading in and out at the spell\'s ends', () => {
    const far = new FarSounds({ box, random: createRandom(5) });
    const s = far.tractorSpell();
    const turn = s.legs.find((l) => l.turn && l.at > 20);
    const runLeg = s.legs.find((l) => !l.turn && l.at > 0);
    expect(tractorCurve(s, runLeg.at + runLeg.len / 2).revs).toBe(1);
    expect(tractorCurve(s, turn.at + turn.len / 2).revs).toBeLessThan(0.7);
    expect(tractorCurve(s, turn.at + turn.len - 0.01).revs).toBeGreaterThan(0.99);
    expect(tractorCurve(s, 0).loud).toBe(0);
    expect(tractorCurve(s, s.len).loud).toBe(0);
    expect(tractorCurve(s, s.len + 1)).toEqual({ revs: 0, loud: 0 });
    const toward = s.legs.find((l) => !l.turn && l.toward && l.at > 10);
    const away = s.legs.find((l) => !l.turn && !l.toward && l.at > 10);
    expect(tractorCurve(s, toward.at + 5).loud).toBeGreaterThan(tractorCurve(s, away.at + 5).loud); // louder coming your way
  });

  it('works one far tractor at a time in its hours, knocks off at sunset or in the rain, and comes back after a gap', () => {
    const far = new FarSounds({ box, random: createRandom(2) });
    const working = { tractor: 1, plane: 0 };
    const events = run(far, 3 * 3600, working);
    const spells = events.filter((e) => e.kind === 'tractor');
    expect(spells.length).toBeGreaterThan(5);
    expect(spells.length).toBeLessThan(3 * 3600 / (TRACTOR_SPELL[0] + DEFAULT_FAR_SOUND_PARAMS.tractorEvery * 0.5));
    expect(events.some((e) => e.kind === 'stop')).toBe(false);
    expect(run(new FarSounds({ box, random: createRandom(2) }), 3 * 3600, { tractor: 0, plane: 0 }).length).toBe(0); // out of hours: none
    // Mid-spell, the hours end: it stops at once.
    const k = new FarSounds({ box, random: createRandom(2) });
    k.force('tractor');
    expect(k.update(0.5, working, { x: 0, z: 0 })[0].kind).toBe('tractor');
    expect(k.update(0.5, { tractor: 0, plane: 0 }, { x: 0, z: 0 })).toEqual([]); // one started by hand works on whatever the hour
    const own = new FarSounds({ box, random: createRandom(4) });
    let first = null;
    for (let t = 0; t < 2000 && !first; t += 0.5) first = own.update(0.5, working, { x: 0, z: 0 }).find((e) => e.kind === 'tractor');
    expect(first).toBeTruthy();
    run(own, 30, working); // well into its spell
    expect(own.update(0.5, { tractor: 0, plane: 0 }, { x: 0, z: 0 })).toEqual([{ kind: 'stop', what: 'tractor' }]);
    expect(own.tractor).toBe(null);
  });

  it('starts either by hand, a tractor in place of one working and an aeroplane after the one going over, and refuses anything else', () => {
    const far = new FarSounds({ box, random: createRandom(9) });
    const none = { tractor: 0, plane: 0 };
    expect(far.force('combine')).toBe(false);
    expect(far.force('tractor')).toBe(true);
    expect(far.update(0.5, none, { x: 0, z: 0 }).map((e) => e.kind)).toEqual(['tractor']);
    expect(far.describe()).toContain('started by hand');
    far.force('tractor');
    expect(far.update(0.5, none, { x: 0, z: 0 }).map((e) => e.kind)).toEqual(['stop', 'tractor']);
    far.force('plane');
    expect(far.update(0.5, none, { x: 0, z: 0 }).map((e) => e.kind)).toEqual(['plane']);
    far.force('plane');
    expect(run(far, PLANE_CROSS - 2, none).length).toBe(0); // waits for the one going over
    expect(run(far, 4, none).map((e) => e.kind)).toEqual(['plane']);
    expect(far.describe()).toMatch(/a tractor working \d+ m (north|south|east) of the farm .*; an aeroplane going over/);
  });

  it('has a range for every tunable, and the farm\'s edge from its outline', () => {
    for (const k of Object.keys(DEFAULT_FAR_SOUND_PARAMS)) {
      const [lo, hi] = FAR_SOUND_PARAM_RANGES[k];
      expect(DEFAULT_FAR_SOUND_PARAMS[k]).toBeGreaterThanOrEqual(lo);
      expect(DEFAULT_FAR_SOUND_PARAMS[k]).toBeLessThanOrEqual(hi);
    }
    expect(farmBox([[0, 0], [10, -5], [-3, 8]])).toEqual({ minX: -3, maxX: 10, minZ: -5, maxZ: 8 });
  });
});

// The night (#1248): owls from an hour after sunset to an hour before sunrise, and a vixen in full dark.
import { nightDue, NightBirds, OWLS_AFTER, FOX_AFTER, FOX_NEAR, OWL_REACH, OWL_ANSWER } from '../src/world/farmBirds.ts';

describe('the night\'s owls and fox: when', () => {
  it('has the owls from an hour after sunset to an hour before sunrise, through midnight, and none by day or at dusk', () => {
    const at = (h) => nightDue(h, sun).owls;
    expect(at(sun.sunset + OWLS_AFTER + 0.3)).toBe(1);
    expect(at(23.5)).toBe(1);
    expect(at(2)).toBe(1); // a game started in the small hours
    expect(at(26)).toBe(1); // the same night going on past midnight
    expect(at(sun.sunrise - OWLS_AFTER - 0.3)).toBe(1); // fading out over the quarter hour before
    expect(at(sun.sunrise - OWLS_AFTER + 0.05)).toBe(0);
    expect(at(sun.sunset + 0.5)).toBe(0); // the bats' hour, not yet the owls'
    expect(at(12)).toBe(0);
    expect(at(sun.sunrise + 1)).toBe(0);
  });

  it('has the fox only in full dark, two hours after sunset to two before sunrise, a shorter night than the owls\'', () => {
    const at = (h) => nightDue(h, sun).fox;
    expect(at(sun.sunset + FOX_AFTER + 0.3)).toBe(1);
    expect(at(1)).toBe(1);
    expect(at(sun.sunset + OWLS_AFTER + 0.5)).toBe(0); // the owls are calling, but it isn't full dark yet
    expect(at(sun.sunrise - 1.5)).toBe(0);
    expect(at(12)).toBe(0);
    expect(nightDue(23, sun, { rain: 1 }).owls).toBeCloseTo(0.4);
    expect(nightDue(23, sun, { rain: 1 }).fox).toBeCloseTo(0.5);
  });

  it('screams far less often than the owls call over a night', () => {
    const trees = Array.from({ length: 20 }, (_, i) => ({ x: (i % 5) * 30 - 60, z: Math.floor(i / 5) * 30 - 45 }));
    const hedgeSpots = Array.from({ length: 30 }, (_, i) => ({ x: i * 15 - 225, z: 50 }));
    const night = new NightBirds({ trees, hedgeSpots, random: createRandom(5) });
    const count = { owls: 0, fox: 0 };
    for (let t = 0; t < 3600; t += 0.5) for (const e of night.update(0.5, nightDue(23, sun), { x: 0, z: 0 })) count[e.kind]++;
    expect(count.owls).toBeGreaterThan(20);
    expect(count.fox).toBeGreaterThan(1);
    expect(count.fox * 5).toBeLessThan(count.owls);
  });
});

describe('the night\'s owls and fox: where', () => {
  const trees = [{ x: 20, z: 0 }, { x: 60, z: 10 }, { x: 300, z: 0 }];
  const hedgeSpots = [{ x: 10, z: 0 }, { x: 45, z: 0 }, { x: 200, z: 0 }];
  const you = { x: 0, z: 0 };

  it('hoots from a tree near you and answers "ke-wick" from another tree, after the hoot, one pair at a time', () => {
    const night = new NightBirds({ trees, hedgeSpots, random: createRandom(2) });
    night.force('owls');
    const pairs = [];
    let overlap = false;
    let end = 0;
    for (let t = 0; t < 80; t += 0.25) {
      for (const e of night.update(0.25, { owls: 0, fox: 0 }, you)) {
        if (e.kind !== 'owls') continue;
        if (t < end) overlap = true;
        end = t + e.len;
        pairs.push(e);
      }
    }
    expect(pairs.length).toBeGreaterThan(0);
    expect(overlap).toBe(false);
    for (const e of pairs) {
      expect(trees).toContainEqual(e.hoot);
      expect(Math.hypot(e.hoot.x, e.hoot.z)).toBeLessThanOrEqual(OWL_REACH);
      const gap = Math.hypot(e.answer.x - e.hoot.x, e.answer.z - e.hoot.z);
      expect(gap).toBeGreaterThanOrEqual(OWL_ANSWER[0]);
      expect(gap).toBeLessThanOrEqual(OWL_ANSWER[1]);
      expect(e.answer.at).toBeGreaterThan(5.5); // after his hoot has finished
    }
    expect(night.describe()).toContain('owls 100% (started by hand)');
  });

  it('screams from a hedge 30 to 70 m off, one to three screams, and only when started or in full dark', () => {
    const night = new NightBirds({ trees, hedgeSpots, random: createRandom(3) });
    for (let t = 0; t < 600; t++) expect(night.update(1, nightDue(12, sun), you)).toEqual([]);
    expect(night.force('fox')).toBe(true);
    const [e] = night.update(0.1, nightDue(12, sun), you);
    expect(e).toMatchObject({ kind: 'fox', x: 45, z: 0 });
    const d = Math.hypot(e.x, e.z);
    expect(d).toBeGreaterThanOrEqual(FOX_NEAR[0]);
    expect(d).toBeLessThanOrEqual(FOX_NEAR[1]);
    expect(e.screams.length).toBeGreaterThanOrEqual(1);
    expect(e.screams.length).toBeLessThanOrEqual(3);
    expect(night.force('badger')).toBe(false);
  });

  it('screams near the spot a scene gives, and makes nothing with no hedge in earshot', () => {
    const night = new NightBirds({ trees, hedgeSpots, random: createRandom(4) });
    night.force('fox', { x: 160, z: 0 });
    expect(night.update(0.1, { owls: 0, fox: 0 }, you)[0]).toMatchObject({ x: 200, z: 0 });
    const bare = new NightBirds({ trees: [], hedgeSpots: [], random: createRandom(4) });
    bare.force('fox');
    bare.force('owls');
    expect(bare.update(0.1, { owls: 1, fox: 1 }, you)).toEqual([]);
  });

  it('calls more often with a shorter `owlEvery`', () => {
    const run = (owlEvery) => {
      const night = new NightBirds({ trees, hedgeSpots, params: { ...DEFAULT_FARM_BIRD_PARAMS, owlEvery }, random: createRandom(8) });
      let n = 0;
      for (let t = 0; t < 1800; t += 0.5) n += night.update(0.5, { owls: 1, fox: 0 }, you).length;
      return n;
    };
    expect(run(20)).toBeGreaterThan(run(200));
  });
});

describe('the night\'s tunables', () => {
  it('has a volume and how often for the owls and the fox, each with a range, on the console under tune.farm-birds', async () => {
    const { registerTuning, TUNE } = await import('../src/core/tuning.ts');
    const { buildGameTree } = await import('../src/console/gameTree.ts');
    const { resolve } = await import('../src/console/shell.ts');
    const params = { ...DEFAULT_FARM_BIRD_PARAMS };
    registerTuning(TUNE.world, 'Farm birds', params, FARM_BIRD_PARAM_RANGES);
    const tree = buildGameTree({ units: [], companions: [], weather: {} }, {});
    for (const [key, to] of [['owlVolume', 0.5], ['foxVolume', 2], ['owlEvery', 30], ['foxEvery', 120]]) {
      const [lo, hi] = FARM_BIRD_PARAM_RANGES[key];
      expect(DEFAULT_FARM_BIRD_PARAMS[key]).toBeGreaterThanOrEqual(lo);
      expect(DEFAULT_FARM_BIRD_PARAMS[key]).toBeLessThanOrEqual(hi);
      const { node, error } = resolve(tree, `tune.farm-birds.${key}`);
      expect(error, key).toBeUndefined();
      node.set(to);
      expect(params[key]).toBe(to);
    }
  });
});
