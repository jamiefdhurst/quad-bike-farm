import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { SETUPS } from '../src/debug/sceneSetups.ts';
import { SCENES } from '../src/debug/scenes.ts';
import { Tea } from '../src/npc/tea.ts';
import { WorkLight } from '../src/npc/workLight.ts';
import { GirlBench } from '../src/npc/girlBench.ts';
import { runEveryScene } from '../tools/smokeActions.mjs';

// The scenes that have a girl leave her tea on a rack, bring you a light and work at the bench (#2011), on a stand-in game with the real rules of each:
// the game is handed the event at once, so the smoke test reaches what it does with it whatever the speed of the machine.
function standIn({ dark = 1, riding = false, rider = null } = {}) {
  const girl = (id) => {
    const holds = new Set();
    return { character: { id }, name: id, carry: null, endCarry() { this.carry = null; }, root: new THREE.Object3D(), holds, hold: (k) => holds.add(k), release: (k) => holds.delete(k), fsm: { is: (...s) => s.includes(riding ? 'driving' : 'idle') } };
  };
  const placed = [];
  const unit = { id: 'farm300', label: 'Farm 300', quad: { rider, driver: null, groundOffset: 0, scale: 1, physics: { reset: () => {} }, placeAt: (x, z) => placed.push({ x, z }) }, engine: { isRunning: false } };
  const events = [];
  const said = [];
  const random = () => 0.5;
  const g = {
    companions: [girl('amy'), girl('jess')],
    units: [unit],
    girlUnits: [unit],
    riddenUnit: null,
    player: { position: new THREE.Vector3(10, 0, 10) },
    world: { heightAt: () => 0, floorTopAt: () => 0, layout: { yard: { x: 0, z: 0 }, bay: { x: 12, z: 12, yaw: 0, halfX: 1, halfZ: 1.5 } } },
    settleGirl: () => {},
    graphics: {},
    removed: [],
    mugs: { remove: (m) => g.removed.push(m) },
    bench: { unitInBay: () => null },
    tea: new Tea(undefined, random),
    teaContext: () => ({ girls: [], quads: [{ id: 'mower', x: 3, z: 0, speed: 0, hasRack: false }, { id: 'farm300', x: 30, z: 5, speed: 0, rider, driver: null, hasRack: true }] }),
    handleTeaEvent: (e) => events.push(e),
    workLight: new WorkLight(undefined, random),
    workLightContext: () => ({ dark, you: { x: 500, z: 500, onFoot: true }, workAt: null, girls: [], vehicles: [{ id: 'mower', x: 3, z: 0, lights: true, free: true }, { id: 'farm300', x: 20, z: 0, lights: true, free: true }] }),
    handleWorkLight: (e) => events.push(e),
    girlBench: new GirlBench(undefined, undefined, random),
    handleGirlBench: (e) => events.push(e),
  };
  return { g, events, said, placed, say: (line) => said.push(line) };
}

describe('the scenes of a girl getting on with something', () => {
  it.each([['racktea', 'rackTea'], ['lightup', 'lightUp'], ['girlbench', 'girlAtBench']])('has %s in the list, set up by %s', (id, setup) => {
    expect(SCENES.find((s) => s.id === id)?.setup).toBe(setup);
    expect(SETUPS[setup]).toBeTypeOf('function');
  });

  it('sends Jess to the parked quad with her tea, free to go, and puts you by it', () => {
    const { g, events, said, say } = standIn();
    SETUPS.rackTea(g, say);
    expect(events).toEqual([{ type: 'place', girl: 'jess', spec: 'farm300' }]);
    expect(g.companions[1].root.position.x).toBe(34);
    expect(g.companions[1].holds.size).toBe(0);
    expect(said).toEqual(['tp me 34.0 9.0 225']);
  });

  it('has Amy light the yard where you are put, not where the camera still is, with a quad and not the mower', () => {
    const { g, events, say } = standIn();
    const out = SETUPS.lightUp(g, say);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'bring', girl: 'amy', vehicle: 'farm300', target: { x: 0, z: 0 } });
    expect(out[0]).toMatch(/Farm 300/);
  });

  it('parks a quad in the bay and has Amy change its plug', () => {
    const { g, events, placed, say } = standIn();
    SETUPS.girlAtBench(g, say);
    expect(placed).toEqual([{ x: 12, z: 12 }]);
    expect(g.companions[0].root.position.distanceTo(new THREE.Vector3(12, 0, 12))).toBeLessThan(1.5); // at her spot in the bay, not by where you were
    expect(events[0]).toMatchObject({ type: 'go', girl: 'amy', unit: 'farm300', kind: 'plug' });
    g.girlBench.session = null;
    g.girlBench.pending = { girl: 'jess', unit: 'farm300', kind: 'plug', job: { def: { steps: [1, 2] }, index: 0 }, since: 0, nagged: 0 };
    expect(SETUPS.girlAtBench(g, say)[0]).toMatch(/the bench is taken/);
  });

  it('calls off what the last one left her at, so one can follow another and scene end leaves nothing going', () => {
    const { g, events, say } = standIn();
    SETUPS.rackTea(g, say);
    const mug = {};
    g.companions[1].carry = { kind: 'mug', model: mug };
    SETUPS.lightUp(g, say);
    expect(g.removed).toEqual([mug]);
    expect(g.companions[1].carry).toBeNull();
    SETUPS.girlAtBench(g, say);
    expect(events.map((e) => e.type)).toEqual(['place', 'bring', 'done', 'go']);
    SETUPS.end(g, say);
    expect(events.at(-1)).toMatchObject({ type: 'end', girl: 'amy' });
    expect([g.workLight.job, g.girlBench.session, g.tea.pending.jess]).toEqual([null, null, undefined]);
  });

  it('leaves a can she has picked up since in the world, and has her out of her boiler suit', () => {
    const { g, events, say } = standIn();
    SETUPS.rackTea(g, say);
    const can = { kind: 'can', model: {} };
    g.companions[1].carry = can;
    SETUPS.girlAtBench(g, say);
    expect(g.removed).toEqual([]);
    expect(g.companions[1].carry).toBe(can);
    g.girlBench.session.suited = true;
    SETUPS.end(g, say);
    expect(events.slice(-2)).toMatchObject([{ type: 'suit', girl: 'amy', on: false }, { type: 'end', girl: 'amy' }]);
  });

  it('uses the quad already in the bay, and the rack nearest the yard, and leaves a mug that is out', () => {
    const { g, events, placed, say } = standIn();
    const other = { ...g.units[0], id: 'bruin', label: 'Bruin', quad: { ...g.units[0].quad, placeAt: () => placed.push('bruin') } };
    g.girlUnits.push(other);
    g.bench.unitInBay = () => other;
    SETUPS.girlAtBench(g, say);
    expect(placed).toEqual(['bruin']);
    const quads = [...g.teaContext().quads, { id: 'bruin', x: 5, z: 0, speed: 0, rider: null, driver: null, hasRack: true }];
    g.teaContext = () => ({ girls: [], quads });
    SETUPS.rackTea(g, say);
    expect(events.at(-1)).toMatchObject({ type: 'place', spec: 'bruin' });
    g.tea.placed('jess', 'bruin');
    const sent = events.length;
    expect(SETUPS.rackTea(g, say)[0]).toMatch(/a mug out on a rack already/);
    expect(events).toHaveLength(sent);
  });

  it('says why when it can\'t, and hands the game nothing', () => {
    const light = standIn({ dark: 0 });
    expect(SETUPS.lightUp(light.g, light.say)[0]).toMatch(/light enough to see/);
    const taken = standIn({ rider: {} });
    expect(SETUPS.rackTea(taken.g, taken.say)[0]).toMatch(/no quad with a rack is free/);
    expect(SETUPS.girlAtBench(taken.g, taken.say)[0]).toMatch(/no quad is free/);
    const up = standIn({ riding: true });
    for (const s of ['rackTea', 'lightUp', 'girlAtBench']) expect(SETUPS[s](up.g, up.say)[0]).toMatch(/not on foot yet/);
    expect([...light.events, ...taken.events, ...up.events]).toEqual([]);
  });
});

// The smoke test's own turn at each scene (tools/smokeActions.mjs), which runs in the page: the game, its window and its clock are stood in for here.
describe('the smoke test running a scene that says a girl is not on foot yet', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function run(getsDownAfter, says = 'Jess not on foot yet (still getting down from something): run it again in a few seconds') {
    const told = [];
    let clock = 0;
    let up = true;
    const girl = (id) => ({ character: { id }, fsm: { is: (...s) => s.includes(id === 'jess' && up ? 'driving' : 'idle') } });
    const runs = [];
    vi.stubGlobal('window', {});
    vi.stubGlobal('smokeWait', async (s) => { clock += s; if (told.includes('jess') && clock >= getsDownAfter) up = false; });
    vi.stubGlobal('game', {
      companions: [girl('amy'), girl('jess')],
      boardUnit: null,
      settleGirl: (c) => told.push(c.character.id),
      console: { shell: {}, host: { scenes: () => [{ id: 'grips' }], runScene: (id) => { if (id === 'end') return []; runs.push(id); return [up ? says : 'both stood there']; } } },
    });
    return { r: await runEveryScene({ wait: 60 }), told, runs, clock: () => clock };
  }

  it('has both get down, waits for it and runs the scene again', async () => {
    const { r, told, runs, clock } = await run(3);
    expect(told).toEqual(['amy', 'jess']);
    expect(runs).toEqual(['grips', 'grips']);
    expect(r).toEqual({ ran: 1, listed: 1, problems: [] });
    expect(clock()).toBeLessThan(4);
  });

  it('does the same for a scene whose bay has a quad with a girl on it in the way (#2207)', async () => {
    const { r, runs } = await run(3, 'the Ursa is where the Farm 300 goes, with someone on it: get them off first');
    expect(runs).toEqual(['grips', 'grips']);
    expect(r).toEqual({ ran: 1, listed: 1, problems: [] });
  });

  it('gives up after 20 s of game time and names the scene', async () => {
    const { r, clock } = await run(Infinity);
    expect(r.problems).toEqual([expect.stringMatching(/refused twice.*grips/)]);
    expect(clock()).toBeLessThan(21);
  });
});
