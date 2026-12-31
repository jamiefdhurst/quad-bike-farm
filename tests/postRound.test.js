import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { chances, createRandom } from '../src/core/random.ts';
import { Traffic, Visit, DEFAULT_TRAFFIC_PARAMS, visitPlaces } from '../src/world/traffic.ts';
import {
  POSTIE, DEFAULT_POST_PARAMS, POST_PARAM_RANGES, postieOutfit, postSteps, postRoutes, meetSpot, vanToWorld, worldToVan, doorAt, waveAt, freshJoke, tellJoke, JOKE_STEPS, LOOP_TO,
} from '../src/world/postRound.ts';
import { MeetPost } from '../src/npc/meetPost.ts';
import { OFFER_KINDS, choose } from '../src/npc/chooser.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { POSTIE_VOICE, JESS_POST_JOKE, JESS_POST_LINES } from '../src/npc/postieLines.ts';
import { OUTFITS } from '../src/npc/outfit.ts';
import { VanAudio } from '../src/audio/vanAudio.ts';
import { loadCompanionGltf } from './helpers/girlModels.js';

// The post's driver and her call (#122): who she is and what she wears, every step of her call (out of the cab, the back door, the parcel carried to
// the barn door, back in), her wave, the post once a day, and the running joke with Jess. What the traffic's host does with it is in tests/postHost.test.js.

const places = visitPlaces(LAYOUT);
const P = { ...DEFAULT_TRAFFIC_PARAMS, backEvery: 0, aRoadEvery: 0, passEvery: 0 };
const HALF_W = 1.0; // the post's Crag, over its body
const NOSE = 2.5;
const TAIL = -2.1;

/** Runs a post visit to its end, gathering its events and what the driver did at each step. */
function runPost({ parked = false, watchers = [], holdAtDoor = () => false, limit = 1500 } = {}) {
  const t = new Traffic({ places, params: P, random: createRandom(3) });
  const v = t.startVisit('post', false, { parked });
  const events = [];
  const acts = [];
  const poses = [];
  let time = 0;
  while (!v.done && time < limit) {
    const ev = v.update(0.1, { blockers: [], watchers, holdAtDoor: holdAtDoor(time, events) });
    for (const e of ev) events.push({ ...e, time });
    const a = v.driver.action;
    if (a && acts[acts.length - 1] !== a.kind) acts.push(a.kind);
    poses.push({ mode: v.driver.mode, x: v.driver.x, z: v.driver.z, carrying: v.driver.carrying, walking: v.driver.walking, doors: { ...v.doors }, step: v.current?.type, act: a?.kind });
    time += 0.1;
  }
  return { visit: v, events, acts, poses, time, traffic: t };
}

describe('Bev, the post\'s driver (#122)', () => {
  it('has a name, in the glossary, and her own voice bank', async () => {
    expect(POSTIE.name).toBe('Bev');
    expect(POSTIE_VOICE.name).toBe('Bev');
    expect(POSTIE_VOICE.voiceBank).toBe('companion-voice-postie');
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('docs/glossary.md', 'utf8')).toMatch(/^\| Bev \|/m);
  });

  it('wears the post\'s red polo and shorts in any weather, her fleece when it is cool and the red jacket when cold or wet, and her hair is not Amy\'s', () => {
    const warm = postieOutfit({ temperature: 20, rain: 0 });
    const cool = postieOutfit({ temperature: 10, rain: 0 });
    const cold = postieOutfit({ temperature: 2, rain: 0 });
    const wet = postieOutfit({ temperature: 18, rain: 0.6 });
    for (const o of [warm, cool, cold, wet]) {
      expect(o.wears).toContain('polo');
      expect(o.wears).toContain('shorts');
      expect(o.wears).toContain('satchel');
      expect(o.outfit.polo).toBe('#c8102e');
      expect(o.outfit.colors.trousers).toBe('skin'); // bare legs under the shorts, whatever the weather
      expect(o.outfit.shorts).toBeTruthy();
    }
    expect(warm.wears).toEqual(['polo', 'shorts', 'satchel']);
    expect(cool.wears).toContain('fleece');
    expect(cool.outfit.jumper).toBeTruthy();
    expect(cold.wears).toContain('jacket');
    expect(wet.wears).toContain('jacket');
    expect(cold.outfit.coat).toMatch(/^#[a-f0-9]{6}$/);
    // Amy's hair is the model's own (OUTFITS.original has none of its own), Jess's black: Bev's is neither, and always tied back.
    expect(cold.outfit.style.ponytail).toBe(true);
    expect(warm.outfit.style.ponytail).toBe(true);
    expect(cold.outfit.colors.hair).not.toBe(OUTFITS.jessPolo.colors.hair);
    expect(cold.outfit.colors.hair).toBe(POSTIE.hair);
    expect(POSTIE.hair).toMatch(/^#[a-f0-9]{6}$/);
  });

  it('has a range for every tunable', () => {
    for (const k of Object.keys(DEFAULT_POST_PARAMS)) expect(POST_PARAM_RANGES[k], k).toHaveLength(3);
  });
});

describe('the van\'s frame', () => {
  it('turns points round with the van', () => {
    const van = { x: 10, z: -4, yaw: 0.7 };
    const w = vanToWorld(van, 1.2, -2.5);
    const back = worldToVan(van, w.x, w.z);
    expect(back.lx).toBeCloseTo(1.2, 6);
    expect(back.lz).toBeCloseTo(-2.5, 6);
    // Heading 0 faces +z, and the nearside (+x in the van's frame) is +x in the world.
    expect(vanToWorld({ x: 0, z: 0, yaw: 0 }, 0, 1).z).toBeCloseTo(1, 6);
    expect(vanToWorld({ x: 0, z: 0, yaw: 0 }, 1, 0).x).toBeCloseTo(1, 6);
  });

  it('takes her round the van to the barn door and back, never through it, whichever side the door is', () => {
    const van = { x: 0, z: 0, yaw: 0 };
    for (const door of [{ x: -4, z: -6 }, { x: 5, z: -5 }, { x: -6, z: 8 }, { x: 6, z: 9 }]) {
      const { toDoor, toCab } = postRoutes(van, door);
      for (const route of [[{ x: 0.35, z: -3.05 }, ...toDoor], toCab]) {
        for (let i = 1; i < route.length; i++) {
          for (let k = 0; k <= 20; k++) {
            const x = route[i - 1].x + ((route[i].x - route[i - 1].x) * k) / 20;
            const z = route[i - 1].z + ((route[i].z - route[i - 1].z) * k) / 20;
            const inside = Math.abs(x) < HALF_W + 0.15 && z > TAIL - 0.15 && z < NOSE + 0.15;
            expect(inside, `${JSON.stringify(door)}: through the van at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(false);
          }
        }
      }
      expect(toDoor[toDoor.length - 1]).toEqual(door);
    }
  });

  it('opens a door at the start of getting in or out and shuts it at the end', () => {
    expect(doorAt('openShut', 0)).toBe(0);
    expect(doorAt('openShut', 0.5)).toBe(1);
    expect(doorAt('openShut', 1)).toBe(0);
    expect(doorAt('open', 1)).toBe(1);
    expect(doorAt('shut', 1)).toBe(0);
  });
});

describe('her call at the barn (#122)', () => {
  it('plans it: out of the cab, the back door, the parcel, to the barn door, back in and off', () => {
    const steps = postSteps({ x: places.stop.x, z: places.stop.z, yaw: -Math.PI / 2 }, places.door);
    expect(steps.filter((s) => s.type === 'act').map((s) => s.act)).toEqual(['climbOut', 'stepBack', 'openBack', 'reach', 'shutBack', 'putDown', 'stepUp', 'climbIn']);
    expect(steps[0].event).toBe('arrived');
    expect(steps[steps.length - 1].event).toBe('started');
  });

  it('steps out of the cab with its door opened and shut round her, and climbs back in the same way', () => {
    const { acts, poses, events } = runPost();
    expect(acts[0]).toBe('climbOut');
    expect(acts[acts.length - 1]).toBe('climbIn');
    const out = poses.filter((p) => p.act === 'climbOut');
    expect(out[0].mode).toBe('foot');
    expect(Math.max(...out.map((p) => p.doors.driver))).toBe(1); // the door opened
    expect(out[out.length - 1].doors.driver).toBe(1); // and held open while she climbs down (#1707)
    const back = poses.filter((p) => p.act === 'stepBack');
    expect(back[back.length - 1].doors.driver).toBeLessThan(0.2); // then shut as she steps back clear of it
    // Back in: the door opened before she steps up to it, held open while she climbs in, and shut from the seat.
    const up = poses.filter((p) => p.act === 'stepUp');
    expect(up.find((p) => p.walking).doors.driver).toBeGreaterThan(0.95);
    const climbIn = poses.filter((p) => p.act === 'climbIn');
    expect(climbIn.filter((p) => climbIn.indexOf(p) < climbIn.length * 0.7).every((p) => p.doors.driver === 1)).toBe(true);
    const types = events.map((e) => e.type);
    expect(types.filter((t) => t === 'doorOpen')).toHaveLength(2);
    expect(types.filter((t) => t === 'doorShut')).toHaveLength(2);
    // In the seat again once she has climbed in, and the engine on after.
    const lastIn = poses.findLastIndex((p) => p.act === 'climbIn');
    expect(poses.slice(lastIn + 1).every((p) => p.mode === 'seat')).toBe(true);
    expect(types.indexOf('started')).toBeGreaterThan(types.lastIndexOf('doorShut'));
  });

  it('opens the back door with her hands on it, takes the parcel out, shuts it and carries the parcel to the barn door', () => {
    const { acts, poses, events } = runPost();
    expect(acts).toEqual(['climbOut', 'stepBack', 'openBack', 'reach', 'shutBack', 'putDown', 'stepUp', 'climbIn']);
    expect(poses.find((p) => p.act === 'reach').doors.back).toBeGreaterThan(0.95); // opened all the way before she leans in
    expect(poses.filter((p) => p.act === 'reach').every((p) => p.doors.back > 0.95)).toBe(true); // open while she leans in
    const afterShut = poses[poses.findLastIndex((p) => p.act === 'shutBack') + 1];
    expect(afterShut.doors.back).toBeLessThan(0.05);
    // She walks to the door carrying it, and has put it down by the time she waits there.
    const carried = poses.filter((p) => p.carrying && p.walking);
    expect(carried.length).toBeGreaterThan(5);
    const last = carried[carried.length - 1];
    expect(Math.hypot(last.x - places.door.x, last.z - places.door.z)).toBeLessThan(0.5);
    expect(poses.filter((p) => p.step === 'wait').every((p) => !p.carrying)).toBe(true);
    const types = events.map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(['backOpen', 'takeParcel', 'backShut', 'parcel', 'atDoor']));
    expect(types.indexOf('takeParcel')).toBeLessThan(types.indexOf('parcel'));
    const parcel = events.find((e) => e.type === 'parcel');
    expect(Math.hypot(parcel.x - places.door.x, parcel.z - places.door.z)).toBeLessThan(0.1);
  });

  it('stays at the door while a word is going on, and no longer than the hold', () => {
    const quick = runPost();
    const held = runPost({ holdAtDoor: () => true });
    const waited = (r) => r.poses.filter((p) => p.step === 'wait').length * 0.1;
    expect(waited(held)).toBeGreaterThan(waited(quick) + 5);
    expect(waited(held)).toBeLessThan(DEFAULT_TRAFFIC_PARAMS.parcelSeconds + DEFAULT_POST_PARAMS.chatHoldSeconds + 0.5);
  });

  it('keeps the van\'s engine idling stood at the barn for as long as she is out (found testing #1204)', () => {
    const van = new VanAudio(null, chances(1, 'test'));
    van.voice = { update: () => {} }; // no sound in a test
    van.arrive();
    for (let t = 0; t < 120; t += 1 / 30) van.update(1 / 30, { speed: 0 }, { x: 0, y: 0, z: 0 });
    expect(van.engine.isRunning).toBe(true);
  });

  it('can start stood at the barn, just arrived (the scene and the panel\'s button)', () => {
    const { events, acts } = runPost({ parked: true });
    expect(events[0].type).toBe('arrived');
    expect(events[0].time).toBeLessThan(0.2);
    expect(acts[0]).toBe('climbOut');
  });

  it('waves at you or a girl beside the drive as she goes by, once a while each, and not at someone behind her', () => {
    const drive = { x: 0, z: 0, yaw: 0, speed: 6 };
    const ahead = { id: 'amy', x: 3, z: 12 };
    expect(waveAt({ drive, watchers: [ahead], now: 0 })).toBe(ahead);
    expect(waveAt({ drive, watchers: [ahead], waved: { amy: 0 }, now: 10 })).toBe(null);
    expect(waveAt({ drive, watchers: [ahead], waved: { amy: 0 }, now: DEFAULT_POST_PARAMS.waveEvery + 1 })).toBe(ahead);
    expect(waveAt({ drive, watchers: [{ id: 'you', x: 0, z: -12 }], now: 0 })).toBe(null);
    expect(waveAt({ drive: { ...drive, speed: 20 }, watchers: [ahead], now: 0 })).toBe(null); // too quick: both hands on the wheel
    expect(waveAt({ drive, watchers: [{ id: 'jess', x: 0, z: 80 }], now: 0 })).toBe(null);
    // On a real call, standing by the drive.
    const by = { id: 'you', x: places.over.x - 20, z: places.road.z + 4 };
    const { events } = runPost({ watchers: [by] });
    expect(events.some((e) => e.type === 'wave' && e.at === 'you')).toBe(true);
  });

  it('comes once a day: after the post has called, the visitors dealt that day are the neighbour', () => {
    const t = new Traffic({ places, params: { ...P, postShare: 1 }, random: createRandom(9) });
    t.day = 4;
    expect(t.startVisit().kind).toBe('post');
    for (let i = 0; i < 10; i++) {
      t.visit = null;
      expect(t.startVisit().kind).toBe('neighbour');
    }
    t.day = 5;
    t.visit = null;
    expect(t.startVisit().kind).toBe('post');
  });
});

// Jess coming over to meet her (#1557), on a stand-in host: the call on its real steps, and the girls and you stood about the yard. She walks at 2 m/s.
describe('Jess meeting the post at the barn door (#1557)', () => {
  const door = places.door;
  const near = (m) => ({ x: door.x + m, z: door.z + 1 });
  const girl = (id, at, why = null) => {
    const c = {
      character: { id }, root: { position: { ...at } }, holds: new Map(), why, to: null, state: 'idle',
      fsm: { is: (...s) => s.includes(c.state), data: null },
      availability: () => ({ free: !c.why && c.state === 'idle' && !c.holds.size, canRemark: c.state === 'idle' && !c.why }),
      hold: (k, v) => c.holds.set(k, v), release: (k) => c.holds.delete(k),
      walkTo: (to) => {
        Object.assign(c, { to, state: 'walking' });
        c.fsm.data = { goal: 'stand' };
      },
      step(dt) {
        if (c.state !== 'walking') return;
        const p = c.root.position;
        const d = Math.hypot(c.to.x - p.x, c.to.z - p.z);
        const k = Math.min(1, (2 * dt) / Math.max(d, 1e-6));
        p.x += (c.to.x - p.x) * k;
        p.z += (c.to.z - p.z) * k;
        if (d < 0.05) c.state = 'idle';
      },
    };
    return c;
  };

  /** Runs a call; `each(time, atDoor)` changes things as it goes. She takes her offer as soon as she has one (`chooses: false` never). A word lasts 5 s. */
  function call({ girls = [], you = { x: 500, z: 500 }, chooses = true, fetching = () => false, each = () => {} } = {}) {
    const visit = new Traffic({ places, params: P, random: createRandom(3) }).startVisit('post', false, { parked: true });
    const meet = new MeetPost({ ...DEFAULT_POST_PARAMS }, { girls, you, fetching, stay: () => P.parcelSeconds });
    const words = [];
    let atDoor = null;
    let waited = 0;
    let chat = 0;
    for (let time = 0; time < 200 && !visit.done; time += 0.1) {
      for (const e of visit.update(0.1, { blockers: [], watchers: [], holdAtDoor: chat > 0 || meet.holding })) {
        if (e.type === 'arrived') meet.start(door, meetSpot(visit.drive, door));
        if (e.type === 'atDoor') {
          atDoor = time;
          meet.reached();
        }
      }
      if (visit.current?.type === 'wait') waited += 0.1;
      else if (atDoor !== null) meet.end();
      each(time, atDoor === null ? null : time - atDoor);
      if (chooses && meet.offers().length) meet.take();
      for (const c of girls) c.step(0.1);
      chat = Math.max(0, chat - 0.1);
      const who = meet.update(0.1, chat > 0);
      if (who) {
        words.push({ who, after: time - atDoor, at: { ...girls.find((c) => c.character.id === who)?.root.position } });
        chat = 5;
      }
    }
    return { words, waited, meet };
  }
  const who = (r) => r.words.map((w) => w.who);
  const quiet = call().waited;

  it('brings Jess, near and free as the van stops, to the barn door for the joke, and lets her go after it', () => {
    const jess = girl('jess', near(20));
    const r = call({ girls: [jess, girl('amy', near(3))], you: near(5) });
    expect(who(r)).toEqual(['jess']); // one word a call, however many are there
    expect(r.words[0].after).toBeLessThan(1); // she was there before Bev was
    const at = r.words[0].at;
    expect(Math.hypot(at.x - door.x, at.z - door.z)).toBeCloseTo(DEFAULT_POST_PARAMS.meetAhead, 1);
    expect(jess.holds.size).toBe(0);
    expect(r.waited).toBeCloseTo(quiet, 1);
  });

  it('stands her outside the barn, in front of Bev and facing her', () => {
    const s = meetSpot({ ...places.stop, yaw: -Math.PI / 2 }, door);
    const to = Math.atan2(door.x - s.x, door.z - s.z);
    expect(Math.cos(to - s.facing)).toBeCloseTo(1, 5);
    const { barn } = LAYOUT;
    expect(s.z).toBeGreaterThan(barn.z + barn.halfX - 0.01); // (it is turned a quarter: its front is along +z)
  });

  it('has the word with her when she comes in the middle of the wait, or only as it ends', () => {
    for (const freeAt of [15, 52]) {
      const jess = girl('jess', near(25), 'driving');
      const r = call({ girls: [jess], each: (t, door) => door > freeAt && (jess.why = null) });
      expect(who(r), `free at ${freeAt} s`).toEqual(['jess']);
      expect(r.words[0].after).toBeGreaterThan(freeAt + 5);
      expect(r.waited).toBeLessThanOrEqual(P.parcelSeconds + DEFAULT_POST_PARAMS.chatHoldSeconds + 0.2);
    }
  });

  it('keeps the word for her while she fetches a jumper, which she isn\'t stopped from, but not for ever', () => {
    const run = (back) => {
      const jess = girl('jess', near(6), 'up to something');
      return call({ girls: [jess, girl('amy', near(4))], you: near(5), fetching: () => !!jess.why, each: (t, door) => door > back && (jess.why = null) });
    };
    expect(who(run(12))).toEqual(['jess']);
    const late = run(50);
    expect(who(late)).toEqual(['amy']);
    expect(late.words[0].after).toBeCloseTo(DEFAULT_POST_PARAMS.fetchSeconds, 0);
  });

  it('leaves a girl who is busy where she is, and turns to Amy, then you, at once', () => {
    const jess = girl('jess', near(6), 'driving');
    const both = call({ girls: [jess, girl('amy', near(4))], you: near(5) });
    expect(who(both)).toEqual(['amy']);
    expect(both.words[0].after).toBeLessThan(1);
    expect(jess.root.position).toEqual(near(6));
    expect(jess.to).toBeNull();
    expect(who(call({ girls: [jess, girl('amy', near(4), 'driving')], you: near(5) }))).toEqual(['you']);
  });

  it('has the word with her from where she is if she doesn\'t choose to come over', () => {
    const r = call({ girls: [girl('jess', near(12))], you: near(5), chooses: false });
    expect(who(r)).toEqual(['jess']);
    expect(r.words[0].after).toBeCloseTo(DEFAULT_POST_PARAMS.noticeSeconds, 0);
  });

  it('turns to you when something you asked of her takes her off it, and holds her no longer', () => {
    const jess = girl('jess', near(25));
    const r = call({ girls: [jess], you: near(5), each: (t) => t > 4 && Object.assign(jess, { state: 'mounting' }) });
    expect(who(r)).toEqual(['you']);
    expect(jess.holds.size).toBe(0);
  });

  it('keeps the word for her until she is back out in the jumper, not only until it is on', () => {
    const jess = girl('jess', near(6), 'up to something');
    const r = call({ girls: [jess, girl('amy', near(4))], you: near(5), fetching: () => !!jess.on, each: (t, door) => {
      jess.on = door === null || door < 10; // it is on at 10 s, and she is stood about again at 13
      if (door > 13) jess.why = null;
    } });
    expect(who(r)).toEqual(['jess']);
  });

  it('turns to you when you call her away on foot, and holds her no longer', () => {
    const jess = girl('jess', near(25));
    let called = false;
    const r = call({ girls: [jess], you: near(5), each: (t, door) => {
      if (called || door === null) return;
      called = true;
      jess.walkTo(near(29), 0);
      expect(jess.holds.size).toBe(1);
      jess.why = 'coming to you';
    } });
    expect(called).toBe(true);
    expect(who(r)).toEqual(['you']);
    expect(r.words[0].after).toBeLessThan(1); // at once, not once she has got to where you called her
    expect(jess.holds.size).toBe(0);
  });

  it('comes over when the panel asks, only while there is a word to have', () => {
    const jess = girl('jess', near(12));
    const meet = new MeetPost({ ...DEFAULT_POST_PARAMS }, { girls: [jess], you: near(5), fetching: () => false, stay: () => 60 });
    expect(meet.force()).toMatch(/not at the barn/);
    expect(jess.to).toBeNull();
    meet.start(door, { x: door.x - 1, z: door.z, facing: 0 });
    expect(meet.force()).toMatch(/coming over/);
    expect(meet.force()).toMatch(/already/);
  });

  it('goes as soon as ever when nobody is about, or nobody comes', () => {
    expect(quiet).toBeCloseTo(P.parcelSeconds, 0);
    expect(call({ girls: [girl('jess', near(60)), girl('amy', near(70))] }).waited).toBeCloseTo(quiet, 1);
    expect(call({ girls: [girl('jess', near(6), 'driving')] }).waited).toBeCloseTo(quiet, 1);
  });

  it('waits out only her hold for a Jess who never gets there', () => {
    const jess = girl('jess', near(25));
    jess.step = () => {};
    const r = call({ girls: [jess] });
    expect(who(r)).toEqual([]);
    expect(r.waited).toBeCloseTo(P.parcelSeconds + DEFAULT_POST_PARAMS.chatHoldSeconds, 0);
    expect(jess.holds.size).toBe(0);
  });

  it('is her own choice among the rest, and one she nearly always makes, a jumper wanted or not', () => {
    const random = createRandom(5);
    const needs = { purpose: 0.3, company: 0.3, excitement: 0.3, warmth: 0.6 };
    const offers = [{ key: 'meetPost', weight: DEFAULT_POST_PARAMS.meetWeight }, { key: 'jumper', weight: 1 }, { key: 'wander', weight: 1 }];
    const picks = Array.from({ length: 200 }, () => choose(needs, offers, DEFAULT_COMPANION_PARAMS, random).pick?.key);
    expect(OFFER_KINDS.meetPost.pace).toBe('brisk');
    expect(picks.filter((k) => k === 'meetPost').length).toBeGreaterThan(150);
  });
});

describe('the running joke with Jess (#122)', () => {
  it('has a line of Jess\'s and an answer of Bev\'s for every step', () => {
    expect(JESS_POST_JOKE).toHaveLength(JOKE_STEPS);
    for (let i = 0; i < JOKE_STEPS; i++) {
      expect(JESS_POST_LINES[`postJoke${i}`]).toEqual([JESS_POST_JOKE[i]]);
      expect(POSTIE_VOICE.lines[`joke${i}`].lines).toHaveLength(1);
    }
    expect(POSTIE_VOICE.lines.jokeAgain.lines.length).toBeGreaterThan(0);
  });

  it('moves on one step a day, repeats the day\'s on a second word, and runs on from the loop after the last', () => {
    const j = freshJoke();
    expect(tellJoke(j, 1)).toEqual({ step: 0, again: false });
    expect(tellJoke(j, 1)).toEqual({ step: 0, again: true });
    expect(tellJoke(j, 2)).toEqual({ step: 1, again: false });
    for (let d = 3; d < 3 + JOKE_STEPS - 2; d++) tellJoke(j, d);
    expect(j.step).toBe(LOOP_TO);
    expect(j.told).toBe(JOKE_STEPS);
  });
});

describe('the post on its visit (traffic.ts)', () => {
  it('builds the visit with the post\'s own steps only for the post', () => {
    const v = new Visit({ kind: 'neighbour', places, from: 1, to: 1, leaveOpen: false, params: P, colour: 0 });
    expect(v.steps.some((s) => s.type === 'act')).toBe(false);
  });
});

describe('Bev\'s satchel strap (#1503)', () => {
  it('bridges a hollow between two rises and never goes inside what it lies on', async () => {
    const { bridge } = await import('../src/world/postieStrap.ts');
    const surface = [0.05, 0.1, 0.16, 0.18, 0.12, 0.08, 0.13, 0.19, 0.15, 0.09]; // two breasts with the gap between
    const laid = bridge(surface);
    for (let i = 0; i < surface.length; i++) expect(laid[i]).toBeGreaterThanOrEqual(surface[i] - 1e-12);
    expect(laid[5]).toBeGreaterThan(0.17); // across the gap, not down into it
    expect(laid[0]).toBe(surface[0]);
    expect(laid[9]).toBe(surface[9]);
  });

  it('starts both halves at one point on her shoulder and ends both on the bag, the front out in front of her and the back behind', async () => {
    const { strapHalves, STRAP_OFF } = await import('../src/world/postieStrap.ts');
    const top = [0.15, 1.42, 0];
    const bag = [-0.19, 0.95, 0.03];
    const front = [[0.1, 1.35, 0.1], [0, 1.2, 0.08], [-0.1, 1.05, 0.11]];
    const back = [[0.1, 1.35, -0.09], [0, 1.2, -0.1], [-0.1, 1.05, -0.08]];
    const s = strapHalves({ top, front, back, bag });
    expect(s.front[0]).toBe(top);
    expect(s.back[0]).toBe(top);
    expect(s.front[s.front.length - 1]).toBe(bag);
    expect(s.back[s.back.length - 1]).toBe(bag);
    for (let i = 0; i < front.length; i++) {
      expect(s.front[i + 1][2]).toBeGreaterThanOrEqual(front[i][2] + STRAP_OFF - 1e-12); // never inside her
      expect(s.back[i + 1][2]).toBeLessThanOrEqual(back[i][2] - STRAP_OFF + 1e-12);
    }
    expect(s.front[2][2]).toBeGreaterThan(front[1][2] + STRAP_OFF); // bridged over the hollow between the other two
  });
});

describe('Bev\'s hands on the parcel (#1553)', () => {
  it('keeps her hands and forearms outside it from the van to the barn door, her palms at its sides', async () => {
    const THREE = await import('three');
    const { PostieFigure, PARCEL } = await import('../src/visitors/postieView.ts');
    const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
    const gltf = await loadCompanionGltf({ paint: true });
    const bev = new PostieFigure(gltf, new THREE.Scene());
    const body = buildVehicleBody('postCrag', 0xc8102e, 'G342 TVR');
    const van = { object: body.object, seat: body.object };
    const v = new Traffic({ places, params: P, random: createRandom(3) }).startVisit('post', false, { parked: true });
    const inside = [];
    const squat = []; // how far apart in height her feet are, squatting
    let lowest = Infinity; // the parcel's underside as she lets it go
    const seen = new Set();
    const p = new THREE.Vector3();
    const elbow = new THREE.Vector3();
    for (let time = 0; !v.done && time < 400 && !(seen.has('putDown') && v.driver.action?.kind !== 'putDown'); time += 1 / 30) {
      v.update(1 / 30, { blockers: [], watchers: [], holdAtDoor: false });
      body.object.position.set(v.drive.x, 0, v.drive.z);
      body.object.rotation.y = v.drive.yaw;
      body.object.updateMatrixWorld(true);
      bev.place(v, van, () => 0);
      bev.rig.update(1 / 30);
      bev.afterRig(v);
      if (v.driver.mode !== 'foot' || !bev.parcel.visible) continue;
      if (v.driver.action?.kind === 'putDown') {
        const { k } = v.driver.action;
        const feet = ['Left', 'Right'].map((s) => bev.rig.bones[`${s}Foot`].getWorldPosition(p).y);
        if (k > 0.3 && k < 0.7) squat.push(Math.abs(feet[0] - feet[1]));
        if (k <= 0.5) lowest = bev.parcel.position.y - PARCEL.h / 2;
      }
      bev.rig.root.updateMatrixWorld(true);
      bev.parcel.updateMatrixWorld(true);
      const what = v.driver.action?.kind ?? (v.driver.walking ? 'walk' : 'stand');
      seen.add(what);
      const into = bev.parcel.matrixWorld.clone().invert();
      const check = (name, at) => {
        const deep = Math.min(PARCEL.w / 2 - Math.abs(at.x), PARCEL.h / 2 - Math.abs(at.y), PARCEL.d / 2 - Math.abs(at.z));
        if (deep > 0) inside.push(`${what} ${v.driver.action?.k.toFixed(2) ?? ''}: ${name} ${Math.round(deep * 1000)} mm in`);
      };
      for (const side of ['Left', 'Right']) {
        for (const [name, bone] of Object.entries(bev.rig.bones)) if (name.startsWith(`${side}Hand`)) check(name, bone.getWorldPosition(p).applyMatrix4(into));
        bev.rig.bones[`${side}ForeArm`].getWorldPosition(elbow).applyMatrix4(into);
        const wrist = bev.rig.bones[`${side}Hand`].getWorldPosition(new THREE.Vector3()).applyMatrix4(into);
        for (let i = 0; i < 10; i++) check(`${side}ForeArm`, p.copy(elbow).lerp(wrist, i / 10)); // all along it, not only its elbow
        if (what === 'walk') expect(Math.abs(wrist.x) - PARCEL.w / 2, 'a palm off the side it holds').toBeLessThan(0.04);
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['reach', 'shutBack', 'walk', 'putDown']));
    expect(inside, inside.slice(0, 12).join('\n')).toEqual([]);
    expect(lowest, 'the parcel is all but on the ground as she lets it go').toBeLessThan(0.06);
    expect(Math.max(...squat), 'both feet on the ground as she squats').toBeLessThan(0.03);
  }, 60000);
});

describe('the console\'s lane.post (found testing #1204)', () => {
  it('reads back on once the post is on the farm, and off when a visitor still here keeps it from coming', async () => {
    const { buildGameTree } = await import('../src/console/gameTree.ts');
    const trafficHost = { traffic: { visit: null }, debugVisit(kind) { if (this.traffic.visit) return false; this.traffic.visit = { kind }; return true; } };
    const post = () => buildGameTree({ units: [], companions: [], weather: {}, trafficHost }, {}).children().lane.children().post;
    expect(post().get()).toBe(false);
    post().set(true);
    expect(post().get()).toBe(true);
    trafficHost.traffic.visit = { kind: 'neighbour' };
    post().set(true);
    expect(post().get()).toBe(false);
  });
});

describe('the post\'s Crag, whole (#1554)', () => {
  const trianglesOf = (m) => (m.geometry.index ? Math.min(m.geometry.index.count, m.geometry.drawRange.count) : m.geometry.attributes.position.count) / 3;
  /** Every shown mesh under `o` that puts something in the picture. */
  const drawn = (o) => {
    const out = [];
    const walk = (x) => {
      if (!x.visible) return;
      if (x.isMesh && x.material.visible && x.material.colorWrite) out.push(x);
      x.children.forEach(walk);
    };
    walk(o);
    return out;
  };
  const triangles = (o) => drawn(o).reduce((n, m) => n + trianglesOf(m), 0);
  /** A post's Crag as the traffic stocks it, stood at the barn with Bev in it. */
  async function call() {
    const THREE = await import('three');
    const { TrafficView } = await import('../src/visitors/trafficView.ts');
    const { VISITOR_KINDS } = await import('../src/world/traffic.ts');
    const scene = new THREE.Scene();
    const view = new TrafficView(scene, () => 0, await loadCompanionGltf({ paint: true }));
    const { colour, regs } = VISITOR_KINDS.post;
    const body = view.make('postCrag', colour, false, regs[0]);
    view.shelve(body);
    const visit = new Traffic({ places, params: P, random: createRandom(3) }).startVisit('post', false, { parked: true });
    const step = (dt) => {
      visit.update(dt, { blockers: [], watchers: [], holdAtDoor: false });
      if (!visit.done) view.update(dt, { vehicles: [], visit }, 0);
      scene.updateMatrixWorld(true);
    };
    return { THREE, view, visit, step, object: body.object };
  }

  it('has every named part the farm\'s own Crag has, as many of each, and every triangle of it', async () => {
    await loadCompanionGltf(); // and the canvas the textures are drawn on
    const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
    const { readyPostVan } = await import('../src/visitors/postVan.ts');
    const names = (o) => {
      const count = new Map();
      o.traverse((x) => x.name && count.set(x.name, (count.get(x.name) ?? 0) + 1));
      return count;
    };
    const farm = buildVehicleBody('crag', 0xc8102e, 'G342 TVR').object;
    const post = buildVehicleBody('postCrag', 0xc8102e, 'G342 TVR').object;
    const has = names(post);
    expect(names(farm).size).toBeGreaterThan(100);
    expect([...names(farm)].filter(([n, k]) => (has.get(n) ?? 0) < k).map(([n, k]) => `${n}: ${has.get(n) ?? 0} of ${k}`)).toEqual([]);
    const logos = 2 * trianglesOf(post.getObjectByName('postLogo'));
    expect(triangles(post)).toBe(triangles(farm) + logos);
    // And as it is sent out, merged into a few meshes: nothing is lost in the merging, only the load is added.
    const load = 5 * 12 * 2 - 4 * 12; // three parcels, a box and its tape each
    const calls = drawn(post).length;
    readyPostVan(post);
    expect(triangles(post)).toBe(triangles(farm) + logos + load);
    expect(drawn(post).length).toBeLessThan(calls / 2);
    for (const n of ['body', 'bodyRoot', 'doorLeft', 'doorRight', 'backDoor', 'parkBrakeLever', 'postParcel', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) expect(post.getObjectByName(n), n).toBeTruthy(); // what moves on it
    expect(post.getObjectsByProperty('name', 'postLogo')).toHaveLength(2);
  });

  it('has the parcel in the back until it is in her hands, never in both and never in neither, and two boxes of other sizes that stay', async () => {
    const { visit, step, object, view, THREE } = await call();
    const { PARCEL } = await import('../src/visitors/postieView.ts');
    const { ROUND_BOXES } = await import('../src/visitors/postVan.ts');
    const { DEF_LOAD_ROOM, DEF_BACK_DOOR } = await import('../src/vehicle/cragBody.ts');
    const parcel = object.getObjectByName('postParcel');
    for (const b of ROUND_BOXES) expect(Object.values(b.size)).not.toEqual(Object.values(PARCEL));
    const at = new THREE.Vector3();
    const was = new THREE.Vector3();
    const jumps = [];
    let taken = false;
    let before = false;
    const bev = () => view.rigs.post.figure;
    for (let t = 0; !visit.done && t < 400; t += 1 / 60) {
      step(1 / 60);
      if (visit.done) break;
      const inBack = parcel.visible;
      const held = bev().parcel.visible;
      const act = visit.driver.action?.kind;
      if (held) taken = true;
      if (!taken) expect(inBack, `in the back at ${act}`).toBe(true);
      expect(inBack && held, `in both at ${act}`).toBe(false);
      if (act === 'reach' || act === 'shutBack') expect(inBack || held, `in neither at ${act}`).toBe(true);
      if (taken) expect(inBack, 'put back').toBe(false);
      (held ? bev().parcel : parcel).getWorldPosition(at);
      if (before && act === 'reach') jumps.push(at.distanceTo(was));
      if (act === 'reach' && held) {
        // Out through the open back, over the floor, inside the opening's edges and clear of the boxes that stay.
        const p = object.getObjectByName('bodyRoot').worldToLocal(at.clone());
        if (p.z + PARCEL.d / 2 > -1.8) {
          expect(p.y - PARCEL.h / 2, 'over the floor').toBeGreaterThan(0.905);
          expect(p.x + PARCEL.w / 2, 'inside the opening').toBeLessThan(-DEF_BACK_DOOR.hingeX);
          expect(p.x - PARCEL.w / 2, 'clear of the boxes').toBeGreaterThan(-0.155);
        }
      }
      was.copy(at);
      before = act === 'reach';
    }
    expect(taken).toBe(true);
    expect(Math.max(...jumps), 'it moves a little each frame').toBeLessThan(0.05);
    // As it stands, it and the boxes are inside the load space.
    for (const name of ['bedCargo0', 'bedCargo1']) {
      const spot = object.getObjectByName(name);
      const box = new THREE.Box3().setFromObject(spot).applyMatrix4(object.matrixWorld.clone().invert());
      expect(box.min.x).toBeGreaterThan(DEF_LOAD_ROOM.x0);
      expect(box.max.x).toBeLessThan(DEF_LOAD_ROOM.x1);
      expect(box.min.z).toBeGreaterThan(DEF_LOAD_ROOM.z0);
      expect(box.max.z).toBeLessThan(DEF_LOAD_ROOM.z1);
    }
  }, 60000);

  it('brings both her palms to the parcel\'s sides where it stands before she lifts it', async () => {
    const { visit, step, object, view, THREE } = await call();
    const { PARCEL, PICK } = await import('../src/visitors/postieView.ts');
    const load = object.getObjectByName('postParcel');
    // Someone else posed after her each frame, facing another way, as the girls are in the game: her hands go by her own heading.
    step(1 / 60);
    view.rigFor('tuner');
    const other = view.rigs.tuner.rig;
    const p = new THREE.Vector3();
    let seen = 0;
    for (let t = 0; t < 60 && seen < 1; t += 1 / 60) {
      other.root.rotation.y = 2;
      other.root.visible = true;
      other.pose = { bones: { Spine: [0.1, 0, 0] } };
      step(1 / 60);
      const act = visit.driver.action;
      if (act?.kind !== 'reach' || act.k < PICK - 0.015) continue;
      seen++;
      for (const s of ['Left', 'Right']) {
        view.rigs.post.rig.bones[`${s}Hand`].getWorldPosition(p);
        load.worldToLocal(p);
        expect(Math.abs(Math.abs(p.x) - PARCEL.w / 2 - 0.032), `${s} off its side`).toBeLessThan(0.03);
        expect(Math.abs(p.y - (0.058 - PARCEL.h / 2)), `${s} up it`).toBeLessThan(0.03);
        expect(Math.abs(p.z - (0.04 - PARCEL.d / 2)), `${s} along it`).toBeLessThan(0.03);
      }
    }
    expect(seen).toBe(1);
  }, 60000);

  it('casts its shadow from a few meshes the camera never draws, only while it is out', async () => {
    const { shadowOnly, StaticMerge } = await import('../src/world/staticMerge.ts');
    shadowOnly.clear(); // what the calls above left out on their farms
    const { visit, step, object, view } = await call();
    step(1 / 60);
    const own = object.getObjectsByProperty('name', 'postShadow');
    expect([...shadowOnly].sort((a, b) => a.id - b.id)).toEqual([...own].sort((a, b) => a.id - b.id));
    expect(own.every((m) => !m.visible && m.castShadow)).toBe(true);
    const merge = new StaticMerge();
    merge.shadowPass(true);
    expect(own.every((m) => m.visible)).toBe(true);
    merge.shadowPass(false);
    expect(own.every((m) => !m.visible)).toBe(true);
    visit.done = true;
    view.update(1 / 60, { vehicles: [], visit: null }, 0);
    expect(shadowOnly.size).toBe(0);
  }, 60000);

  it('casts the whole shadow the farm\'s own does as the renderer walks it, hidden meshes and all', async () => {
    const { THREE, view, step, object } = await call();
    const { FarDetail, isSmallPart } = await import('../src/world/farDetail.ts');
    const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
    const { scene } = view;
    const { DEFAULT_GRAPHICS_PARAMS } = await import('../src/core/graphics.ts');
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
    const camera = new THREE.PerspectiveCamera();
    const cast = (o) => {
      let n = 0;
      const walk = (x) => {
        if (!x.visible) return;
        if (x.isMesh && x.castShadow && x.material.visible && x.layers.test(camera.layers)) n += trianglesOf(x);
        x.children.forEach(walk);
      };
      walk(o);
      return n;
    };
    let shadow = 0;
    const renderer = {
      render(s, c) { s.updateMatrixWorld(); s.onBeforeRender(renderer, s, c, null); renderer.shadowMap.render(); },
      shadowMap: { render() { shadow = cast(object); } },
    };
    far.drawShadowsWith(renderer);
    far.standing.drawWith(renderer, scene);
    step(1 / 60);
    camera.position.copy(object.position).add(new THREE.Vector3(4, 1.7, 0));
    camera.updateMatrixWorld();
    far.update(camera.position, 0, true, true);
    renderer.render(scene, camera);
    const farm = buildVehicleBody('crag', 0xc8102e, 'G342 TVR').object;
    farm.traverse((m) => { if (m.isMesh && isSmallPart(m)) m.castShadow = false; });
    expect(shadow).toBeGreaterThanOrEqual(cast(farm));
  }, 60000);

  it('shakes its body as its engine idles, over wheels that stand still, and stops with the engine', async () => {
    const { visit, step, object, view } = await call();
    const { VibrationModel } = await import('../src/vibration/vibrationModel.ts');
    const { DEFAULT_VIBRATION_PARAMS } = await import('../src/vibration/vibrationParams.ts');
    const { CRAG_SPEC } = await import('../src/vehicle/quadSpecs.ts');
    const van = new VanAudio({ params: {} }, chances(3, 'postVan'));
    van.voice.update = () => {};
    van.arrive();
    const shake = new VibrationModel({ ...DEFAULT_VIBRATION_PARAMS, ...CRAG_SPEC.vibration }, { random: createRandom(5) });
    view.postShake = shake.body;
    step(1 / 60);
    const wheel = object.getObjectByName('wheel_fl');
    const body = object.getObjectByName('body');
    const stood = wheel.matrixWorld.toArray();
    // What moves with the body: Bev's seat, the doors her hands go on, and the parcel she reaches for.
    const under = (o) => !!o && (o === body || under(o.parent));
    for (const o of [view.shown.get(visit).seat, object.getObjectByName('doorRight'), object.getObjectByName('backDoor'), object.getObjectByName('postParcel')]) expect(under(o)).toBe(true);
    expect(under(wheel)).toBe(false);
    const run = (seconds) => {
      let most = 0;
      for (let t = 0; t < seconds; t += 1 / 60) {
        van.update(1 / 60, { speed: 0 }, { x: 0, y: 0, z: 0 });
        shake.update(1 / 60, van.engine);
        view.update(1 / 60, { vehicles: [], visit }, 0);
        object.updateMatrixWorld(true);
        expect(wheel.matrixWorld.toArray()).toEqual(stood);
        // How far its nose is off its rest: 1.8 m out from the middle it pitches about.
        most = Math.max(most, Math.abs(body.position.y) + 1.8 * Math.abs(body.rotation.x));
      }
      return most;
    };
    const idling = run(4);
    expect(idling, 'you can see it shake').toBeGreaterThan(0.001);
    expect(idling, 'and no more than an engine does').toBeLessThan(0.012);
    expect(object.getObjectByName('parkBrakeLever').rotation.x, 'the handbrake on').toBeLessThan(0);
    van.ignition(false);
    run(5);
    expect(run(1)).toBeLessThan(0.0001);
  }, 60000);
});
