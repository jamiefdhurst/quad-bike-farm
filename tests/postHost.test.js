import { describe, it, expect } from 'vitest';
import { Traffic, visitPlaces, DEFAULT_TRAFFIC_PARAMS } from '../src/world/traffic.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { MeetPost } from '../src/npc/meetPost.ts';
import { DEFAULT_POST_PARAMS, freshJoke, validJoke, tellJoke } from '../src/world/postRound.ts';
import { writeSave, readSave } from '../src/farm/farmSave.ts';
import { TrafficHost } from '../src/visitors/trafficHost.ts';
import { loadSounds } from '../src/audio/loadSounds.ts';
import { VanAudio } from '../src/audio/vanAudio.ts';
import { chances } from '../src/core/random.ts';

// The post's call as the traffic's host runs it (#122): the van's sounds, her recorded lines and the joke kept by the save. Apart from
// tests/postRound.test.js, which dresses her on her model (#1553): the host leads to most of the game, and a change to any of it would then
// have run every test that dresses a girl (tools/testReach.mjs).

describe('her call at the barn, as the host runs it (#122)', () => {
  it('leaves the van running while she is at the door, and waits about a minute there (found testing #1204)', () => {
    const calls = [];
    const host = Object.create(TrafficHost.prototype);
    Object.assign(host, {
      g: { weather: {}, companions: [] }, traffic: { visit: { kind: 'post' } }, later: [],
      van: { play: (s) => calls.push(s), ignition: (on) => calls.push(`ignition ${on}`), arrive: () => calls.push('arrive') },
      view: { dressPostie: () => {} },
    });
    for (const type of ['arrived', 'started']) host.onPostEvent({ type });
    for (const l of host.later) l.run();
    expect(calls).toEqual(['handbrakeOn', 'handbrakeOff']);
    expect(DEFAULT_TRAFFIC_PARAMS.parcelSeconds).toBeGreaterThanOrEqual(50);
  });

  it('loads her recorded lines while the post van is on the farm (found testing #1204)', () => {
    let loads = 0;
    const host = Object.create(TrafficHost.prototype);
    Object.assign(host, {
      g: { world: { groundHeightAt: () => 0 } }, places: { over: { x: 100, z: 100 } }, gridAlong: null,
      postSounds: { ensure: () => loads++ }, van: { update: () => {} }, surfaceAt: () => ({ dirt: 0 }),
    });
    host.postSound(1 / 30, { drive: { x: 0, z: 0, yaw: 0, speed: 0 } });
    expect(loads).toBe(1);
  });
});

describe('her word at the door (#1557)', () => {
  // The host's own doorstep on a stand-in farm: the call on its real steps, Jess busy as Bev gets to the door and free `after` seconds into the wait.
  const call = (after) => {
    const places = visitPlaces(LAYOUT);
    const said = [];
    let busy = true;
    const jess = {
      character: { id: 'jess' }, quad: null, root: { parent: null, position: { x: places.door.x + 4, y: 0, z: places.door.z + 2 }, getWorldPosition: () => {} }, fsm: { is: (s) => s === 'idle' },
      availability: () => ({ free: !busy, canRemark: !busy }), hold: () => {}, release: () => {}, walkTo: (to) => Object.assign(jess.root.position, { x: to.x, z: to.z }),
      voice: { say: (key) => said.push(key), lastSeconds: 2 },
    };
    const far = { x: 900, y: 0, z: 900 };
    const game = { seed: 1, farmSeed: 1, companions: [jess], units: [], player: { position: far }, farm: { day: 1 }, scene: null, notice: () => {}, spares: { deliver: () => false }, hud: { toast: () => {}, caption: (t) => said.push(t) }, world: { layout: LAYOUT, groundHeightAt: () => 0, props: { gates: [], gateParams: {} } } };
    const host = Object.create(TrafficHost.prototype);
    const idle = { update: () => {} };
    const postParams = { ...DEFAULT_POST_PARAMS };
    Object.assign(host, {
      g: game, gates: [{ update: () => {}, state: { p: { swingSeconds: 1 } } }], places, params: { ...DEFAULT_TRAFFIC_PARAMS }, postParams, later: [], joke: freshJoke(), chatting: false, bevSaid: new Map(), bevLast: new Map(), bevLines: () => 0,
      traffic: new Traffic({ places, params: { ...DEFAULT_TRAFFIC_PARAMS, passEvery: 0, aRoadEvery: 0, backEvery: 0 }, random: chances(1, 'test')('t'), postParams }),
      road: idle, mover: idle, collector: idle, turnRound: idle, kids: { update: () => [] }, van: { play: () => {}, arrive: () => {}, leave: () => {} },
      view: { update: () => {}, addParcel: () => {}, dressPostie: () => {} }, postSounds: { say: () => 2 }, sound: () => {}, shakePost: () => {},
    });
    host.meet = new MeetPost(postParams, { girls: [jess], you: far, fetching: () => false, stay: () => host.params.parcelSeconds });
    host.debugVisit('post', false, { parked: true });
    let atDoor = null;
    for (let t = 0; t < 150 && host.traffic.visit; t += 0.1) {
      if (atDoor === null && host.traffic.visit.current?.type === 'wait') atDoor = t;
      if (atDoor !== null && t - atDoor > after) busy = false;
      host.update(0.1);
    }
    return { said, joke: host.joke };
  };

  it('comes when Jess is free only in the middle of the wait, once, and moves the joke on', () => {
    const { said, joke } = call(20);
    expect(said.filter((s) => s.startsWith('postJoke'))).toEqual(['postJoke0']);
    expect(said.filter((s) => s.startsWith('Bev: '))).toHaveLength(1);
    expect(joke.told).toBe(1);
  });

  it('is not had with a girl still busy when Bev goes', () => {
    const { said, joke } = call(500);
    expect(said.filter((s) => s.startsWith('postJoke') || s.startsWith('Bev: '))).toEqual([]);
    expect(joke.told).toBe(0);
  });
});

describe('the van\'s and the doors\' noises (#1555)', () => {
  it('are made behind the start card, so the van pulling up makes no sound\'s samples in the frame', async () => {
    let made = 0;
    const param = () => ({ value: 0 });
    const node = () => ({ gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (to) => to, disconnect: () => {}, start: () => {} });
    const ctx = {
      sampleRate: 8000, currentTime: 0, createGain: node, createBiquadFilter: node, createBufferSource: node,
      createBuffer: (channels, length) => (made++, { getChannelData: () => new Float32Array(length), copyToChannel: () => {} }),
    };
    const hub = { ctx, params: { latency: 0 }, chance: chances(1, 'sound'), rideBuffers: { grit: {}, loading: Promise.resolve() }, prepare: () => Promise.resolve() };
    await loadSounds({ audioHub: hub, player: { position: { x: 0, y: 0, z: 0 } }, units: [], companions: [] }, () => {});
    const behindTheCard = made;
    expect(behindTheCard).toBeGreaterThan(8); // the vans' eight and the farm's doors'
    expect(Object.keys(hub.doorBuffers)).toContain('car');
    for (const who of ['post', 'tuner']) {
      const van = new VanAudio(hub, chances(1, who));
      van.voice.path = { input: node() };
      for (const kind of ['handbrakeOn', 'doorOpen', 'doorShut', 'backOpen', 'backShut', 'handbrakeOff']) van.play(kind);
      expect(van.buffers).toBe(hub.vanBuffers);
    }
    expect(made).toBe(behindTheCard);
  });
});

describe('the running joke with Jess (#122), on the host', () => {
  it('is kept by the farm save from one day to the next', () => {
    // The host's own save and restore, on a stand-in with nothing but the joke.
    const host = Object.create(TrafficHost.prototype);
    host.joke = freshJoke();
    tellJoke(host.joke, 1);
    tellJoke(host.joke, 2);
    tellJoke(host.joke, 3);
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    expect(writeSave(storage, { day: 3, farmSeed: 7, savedAt: 1, fleet: [], vehicles: {}, post: host.postSave() })).toBe(true);
    const read = readSave(storage);
    const next = Object.create(TrafficHost.prototype);
    next.restorePost(read.post);
    expect(next.joke).toEqual(host.joke);
    expect(tellJoke(next.joke, 4)).toEqual({ step: 3, again: false });
    // An old save without it, or one made a nonsense, starts it again.
    next.restorePost(undefined);
    expect(next.joke).toEqual(freshJoke());
    expect(validJoke({ step: 99, day: 'x' })).toEqual(freshJoke());
  });
});
